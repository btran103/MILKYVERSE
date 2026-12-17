import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import type { RowDataPacket } from "mysql2";
import { getPool } from "./db";
import { chunkText, estimateTokens } from "./chunker";
import { embedDocuments } from "./gemini";
import { ragConfig } from "./config";
import { invalidateIndexCache, type ChunkMeta } from "./store";

interface SourceDoc {
  title: string;
  sourceType: string;
  sourcePath: string;
  text: string;
  meta: ChunkMeta;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** 1. Thu thập dữ liệu từ DB + tài liệu hướng dẫn. Giá/tồn kho cố tình KHÔNG đưa vào vector. */
async function collectSources(): Promise<SourceDoc[]> {
  const pool = getPool();
  const docs: SourceDoc[] = [];

  // Sản phẩm + thành phần (qua công thức) + dị ứng đã xác minh (nếu có)
  const [products] = await pool.query<RowDataPacket[]>(
    `SELECT p.Id, p.Name, p.Description, p.IsBestSeller, p.IsNew, p.ProductType, p.PortionDescription,
            c.Name AS CategoryName,
            (SELECT GROUP_CONCAT(DISTINCT i.Name ORDER BY i.Name SEPARATOR ', ')
               FROM Recipes r
               JOIN RecipeIngredients ri ON ri.RecipeId = r.Id
               JOIN Ingredients i ON i.Id = ri.IngredientId
              WHERE r.ProductId = p.Id) AS IngredientNames,
            (SELECT GROUP_CONCAT(DISTINCT CONCAT(at.Name) ORDER BY at.Name SEPARATOR ', ')
               FROM Recipes r
               JOIN RecipeIngredients ri ON ri.RecipeId = r.Id
               JOIN AIIngredientAllergens ia ON ia.IngredientId = ri.IngredientId
               JOIN AIAllergenTypes at ON at.Id = ia.AllergenTypeId
              WHERE r.ProductId = p.Id) AS Allergens
       FROM Products p JOIN Categories c ON c.Id = p.CategoryId
      WHERE p.IsActive = 1`
  );
  for (const p of products) {
    const lines = [
      `Sản phẩm: ${p.Name}`,
      `Danh mục: ${p.CategoryName}. Loại: ${p.ProductType}.`,
      `Mô tả: ${p.Description || "Chưa có mô tả."}`,
      p.IngredientNames
        ? `Nguyên liệu theo công thức: ${p.IngredientNames}.`
        : "Nguyên liệu: chưa có dữ liệu công thức trong hệ thống.",
      p.Allergens
        ? `Thông tin dị ứng đã xác minh: chứa/liên quan ${p.Allergens}.`
        : "Thông tin dị ứng: CHƯA có dữ liệu xác minh.",
      p.IsBestSeller ? "Là món bán chạy." : "",
      p.IsNew ? "Là món mới." : "",
      p.PortionDescription ? `Khẩu phần: ${p.PortionDescription}.` : "",
    ].filter(Boolean);
    docs.push({
      title: `Sản phẩm: ${p.Name}`,
      sourceType: "product",
      sourcePath: `Products/${p.Id}`,
      text: lines.join("\n"),
      meta: { type: "product", productId: p.Id, name: p.Name, category: p.CategoryName },
    });
  }

  // Toppings (không kèm giá)
  const [toppings] = await pool.query<RowDataPacket[]>(
    `SELECT Id, Name FROM Toppings WHERE IsAvailable = 1`
  );
  if (toppings.length) {
    docs.push({
      title: "Danh sách topping",
      sourceType: "topping",
      sourcePath: "Toppings",
      text: `Các topping có thể thêm vào đồ uống tại MILKYVERSE: ${toppings.map((t) => t.Name).join(", ")}.`,
      meta: { type: "topping", title: "Topping" },
    });
  }

  // FAQ
  const [faqs] = await pool.query<RowDataPacket[]>(
    `SELECT Id, Question, Answer, Category FROM AIFAQs WHERE IsActive = 1`
  );
  for (const f of faqs) {
    docs.push({
      title: `FAQ: ${f.Question}`.slice(0, 250),
      sourceType: "faq",
      sourcePath: `AIFAQs/${f.Id}`,
      text: `Câu hỏi: ${f.Question}\nTrả lời: ${f.Answer}`,
      meta: { type: "faq", title: f.Question, category: f.Category },
    });
  }

  // Tài liệu Markdown: hướng dẫn website, DIY, chính sách, kiến thức đồ uống
  const dir = path.join(process.cwd(), "src", "lib", "rag", "knowledge");
  const files = await fs.readdir(dir).catch(() => [] as string[]);
  for (const file of files.filter((f) => f.endsWith(".md"))) {
    const raw = await fs.readFile(path.join(dir, file), "utf8");
    if (/^\s*<!--\s*draft\s*-->/i.test(raw)) continue; // bỏ qua tài liệu nháp chưa được duyệt
    const kind = file.startsWith("policy") ? "policy" : file.startsWith("recipe") ? "recipe" : "guide";
    docs.push({
      title: file.replace(/\.md$/, ""),
      sourceType: kind,
      sourcePath: `knowledge/${file}`,
      text: raw,
      meta: { type: kind, title: file },
    });
  }
  return docs;
}

export interface IngestReport {
  documents: number;
  skippedUnchanged: number;
  chunksCreated: number;
  removedStale: number;
}

/** 2-4. Tiền xử lý → Chunking → Embedding → lưu MySQL. Chạy tăng dần theo ContentHash. */
export async function runIngest(): Promise<IngestReport> {
  const pool = getPool();
  const sources = await collectSources();
  const report: IngestReport = { documents: sources.length, skippedUnchanged: 0, chunksCreated: 0, removedStale: 0 };
  const seenHashes = new Set<string>();

  for (const doc of sources) {
    const hash = sha256(`${ragConfig.embedModel}:${ragConfig.embedDimensions}:${doc.sourcePath}:${doc.text}`);
    seenHashes.add(hash);

    const [existing] = await pool.query<RowDataPacket[]>(
      `SELECT Id, Status FROM AIKnowledgeDocuments WHERE ContentHash = ?`,
      [hash]
    );
    if (existing.length && existing[0].Status === "Ready") {
      report.skippedUnchanged++;
      continue;
    }

    // Xoá bản cũ của cùng nguồn (nội dung đã đổi) để tránh dữ liệu vector lỗi thời.
    await pool.query(`DELETE FROM AIKnowledgeDocuments WHERE SourcePath = ? OR ContentHash = ?`, [
      doc.sourcePath,
      hash,
    ]);

    const chunks = chunkText(doc.text);
    if (chunks.length === 0) continue;
    const vectors = await embedDocuments(chunks.map((c) => `${doc.title}\n${c}`));

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [ins] = await conn.query<import("mysql2").ResultSetHeader>(
        `INSERT INTO AIKnowledgeDocuments (Title, SourceType, SourcePath, ContentHash, Status, UpdatedAt)
         VALUES (?, ?, ?, ?, 'Pending', NOW())`,
        [doc.title.slice(0, 255), doc.sourceType, doc.sourcePath, hash]
      );
      const documentId = ins.insertId;
      for (let i = 0; i < chunks.length; i++) {
        const [c] = await conn.query<import("mysql2").ResultSetHeader>(
          `INSERT INTO AIKnowledgeChunks (DocumentId, ChunkIndex, Content, TokenCount, MetadataJson)
           VALUES (?, ?, ?, ?, ?)`,
          [documentId, i, chunks[i], estimateTokens(chunks[i]), JSON.stringify(doc.meta)]
        );
        await conn.query(
          `INSERT INTO AIEmbeddings (ChunkId, Provider, Model, Dimensions, VectorJson)
           VALUES (?, 'gemini', ?, ?, ?)`,
          [c.insertId, ragConfig.embedModel, ragConfig.embedDimensions, JSON.stringify(vectors[i])]
        );
      }
      await conn.query(`UPDATE AIKnowledgeDocuments SET Status = 'Ready' WHERE Id = ?`, [documentId]);
      await conn.commit();
      report.chunksCreated += chunks.length;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  // Xoá tài liệu không còn nguồn (sản phẩm bị ẩn/xoá, file bị gỡ)
  const [all] = await pool.query<RowDataPacket[]>(`SELECT Id, ContentHash FROM AIKnowledgeDocuments`);
  const stale = all.filter((r) => !seenHashes.has(r.ContentHash)).map((r) => r.Id as number);
  if (stale.length) {
    await pool.query(`DELETE FROM AIKnowledgeDocuments WHERE Id IN (?)`, [stale]);
    report.removedStale = stale.length;
  }

  invalidateIndexCache();
  return report;
}
