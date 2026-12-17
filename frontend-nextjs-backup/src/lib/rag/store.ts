import type { RowDataPacket } from "mysql2";
import { getPool } from "./db";
import { ragConfig } from "./config";
import { cosineSimilarity, normalizeVi } from "./vector";

export interface ChunkMeta {
  type: "product" | "topping" | "faq" | "guide" | "policy" | "recipe" | "manual" | string;
  productId?: number;
  name?: string;
  title?: string;
  [k: string]: unknown;
}

export interface IndexedChunk {
  id: number;
  documentId: number;
  title: string;
  content: string;
  meta: ChunkMeta;
  vector: number[];
  nameKey?: string;
}

export interface RetrievedChunk extends IndexedChunk {
  score: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const g = globalThis as unknown as { __ragCache?: { at: number; chunks: IndexedChunk[] } };

export function invalidateIndexCache(): void {
  g.__ragCache = undefined;
}

async function loadIndex(): Promise<IndexedChunk[]> {
  if (g.__ragCache && Date.now() - g.__ragCache.at < CACHE_TTL_MS) return g.__ragCache.chunks;

  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT c.Id, c.DocumentId, d.Title, c.Content, c.MetadataJson, e.VectorJson
       FROM AIKnowledgeChunks c
       JOIN AIKnowledgeDocuments d ON d.Id = c.DocumentId AND d.Status = 'Ready'
       JOIN AIEmbeddings e ON e.ChunkId = c.Id
      WHERE e.Model = ? AND e.Dimensions = ?`,
    [ragConfig.embedModel, ragConfig.embedDimensions]
  );

  const chunks: IndexedChunk[] = rows.map((r) => {
    let meta: ChunkMeta = { type: "manual" };
    try {
      if (r.MetadataJson) meta = JSON.parse(r.MetadataJson);
    } catch {
      /* metadata hỏng -> dùng mặc định */
    }
    return {
      id: r.Id,
      documentId: r.DocumentId,
      title: r.Title,
      content: r.Content,
      meta,
      vector: JSON.parse(r.VectorJson) as number[],
      nameKey: meta.name ? normalizeVi(String(meta.name)) : undefined,
    };
  });

  g.__ragCache = { at: Date.now(), chunks };
  return chunks;
}

export interface RetrieveOptions {
  k?: number;
  minScore?: number;
  /** Nếu có: chunk loại 'product' chỉ được giữ khi productId nằm trong tập này (lọc theo ngân sách...). */
  allowedProductIds?: Set<number>;
  queryText?: string;
}

/** Top-K Retrieval bằng Cosine Similarity (+ boost nhỏ khi câu hỏi nhắc đúng tên món). */
export async function retrieveTopK(
  queryVector: number[],
  opts: RetrieveOptions = {}
): Promise<RetrievedChunk[]> {
  const k = opts.k ?? ragConfig.topK;
  const minScore = opts.minScore ?? ragConfig.minScore;
  const index = await loadIndex();
  const q = opts.queryText ? normalizeVi(opts.queryText) : "";

  const scored: RetrievedChunk[] = [];
  for (const chunk of index) {
    if (
      opts.allowedProductIds &&
      chunk.meta.type === "product" &&
      chunk.meta.productId !== undefined &&
      !opts.allowedProductIds.has(chunk.meta.productId)
    ) {
      continue;
    }
    let score = cosineSimilarity(queryVector, chunk.vector);
    if (q && chunk.nameKey && chunk.nameKey.length >= 4 && q.includes(chunk.nameKey)) score += 0.25;
    if (score >= minScore) scored.push({ ...chunk, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k);
}

export async function indexStats(): Promise<{ chunks: number }> {
  return { chunks: (await loadIndex()).length };
}
