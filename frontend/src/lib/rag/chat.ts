import { embedQuery, generateAnswer, type ChatTurn } from "./gemini";
import { retrieveTopK, type RetrievedChunk } from "./store";
import { getLiveProducts, getProductIdsWithinBudget, getActivePromotions, type LiveProduct, type LivePromotion } from "./live";
import { normalizeVi } from "./vector";
import { BARISTA_SYSTEM_PROMPT, buildUserPrompt } from "./prompt";
import { extractBudget } from "./router";
import { extractPrefs } from "./prefs";
import { analyzeNeeds, containsExcluded } from "./safety";
import { ragConfig } from "./config";

export interface RagResult {
  reply: string;
  suggestedDrinks: {
    productId: number;
    name: string;
    description: string;
    estimatedPrice: number;
    sugarRecommend: string;
    iceRecommend: string;
    recommendedToppings: string[];
    reason: string;
    slug: string;
    imageUrl: string;
    productType: string;
    categoryName: string;
    isInStock: boolean;
  }[];
  sources: { title: string; type: string; score: number }[];
  executedTools: { toolName: string; success: boolean; summary: string }[];
}

const vnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")}đ`;

function buildLiveBlock(products: LiveProduct[], excludeTerms: string[] = []): string {
  return products
    .filter((p) => p.isActive)
    .map((p) => {
      const status = !p.inStock
        ? p.hasDepletedIngredient
          ? "tạm hết hàng (thiếu nguyên liệu, KHÔNG đề xuất)"
          : "tạm hết hàng (KHÔNG đề xuất)"
        : "còn hàng";
      const ingr = p.ingredients.length
        ? `nguyên liệu: ${p.ingredients.join(", ")}`
        : "nguyên liệu: CHƯA có dữ liệu công thức";
      const excluded = containsExcluded(p.ingredients, p.name, excludeTerms)
        ? " | ⚠ chứa nguyên liệu khách muốn tránh – KHÔNG đề xuất"
        : "";
      return `- ${p.name} (mã ${p.id}) | danh mục: ${p.category} | giá hiện tại: ${vnd(p.price)} | tình trạng: ${status} | ${ingr}${excluded}`;
    })
    .join("\n");
}

const PROMO_INTENT = /\b(khuyen mai|giam gia|ma giam|voucher|coupon|uu dai|sale|promo|ma khuyen)\b/;

function buildPromoBlock(promos: LivePromotion[], subtotal?: number): string {
  if (promos.length === 0) return "Khuyến mãi: hiện KHÔNG có mã giảm giá nào đang hiệu lực.";
  const lines = promos.map((p) => {
    const value =
      p.discountPercent > 0 ? `giảm ${p.discountPercent}%` : `giảm ${vnd(p.discountAmount)}`;
    let line = `- Mã ${p.code}: ${value}, đơn tối thiểu ${vnd(p.minOrderValue)}, hết hạn ${p.endDate}${
      p.description ? ` (${p.description})` : ""
    }`;
    if (subtotal && subtotal > 0) {
      if (subtotal >= p.minOrderValue) {
        const d = p.discountPercent > 0 ? (subtotal * p.discountPercent) / 100 : p.discountAmount;
        line += ` | với giỏ hiện tại ${vnd(subtotal)}: ĐỦ điều kiện, giảm khoảng ${vnd(Math.min(d, subtotal))}`;
      } else {
        line += ` | với giỏ hiện tại ${vnd(subtotal)}: CHƯA đủ, cần thêm ${vnd(p.minOrderValue - subtotal)}`;
      }
    }
    return line;
  });
  return `Khuyến mãi đang hiệu lực (dữ liệu trực tiếp):\n${lines.join("\n")}`;
}

/** Pipeline RAG: query → embedding → cosine Top-K → (dữ liệu live) → Gemini. */
export async function answerWithRag(
  message: string,
  history: ChatTurn[],
  opts: { cartSubtotal?: number } = {}
): Promise<RagResult> {
  // Câu hỏi ngắn kiểu nối tiếp ("còn món nào ít béo hơn?") được bổ sung ngữ cảnh lượt trước để truy xuất tốt hơn.
  const lastUser = [...history].reverse().find((t) => t.role === "user");
  const retrievalText =
    message.length < 40 && lastUser ? `${lastUser.content}\n${message}` : message;

  const queryVector = await embedQuery(retrievalText);

  // Lọc theo ngân sách bằng dữ liệu thật trong MySQL (không dựa vào vector cũ)
  const budget = extractBudget(message);
  const allowed = budget ? new Set(await getProductIdsWithinBudget(budget)) : undefined;

  const chunks: RetrievedChunk[] = await retrieveTopK(queryVector, {
    k: ragConfig.topK,
    allowedProductIds: allowed,
    queryText: retrievalText,
  });

  const productIds = [
    ...new Set(
      chunks
        .map((c) => c.meta.productId)
        .filter((id): id is number => typeof id === "number")
    ),
  ].slice(0, 6);
  const live = await getLiveProducts(productIds);

  const prefs = extractPrefs(history, message);
  const prefsLine = [
    prefs.sugar ? `mức đường ${prefs.sugar}` : "",
    prefs.ice ? `lượng đá ${prefs.ice}` : "",
  ]
    .filter(Boolean)
    .join(", ");

  const wantsPromo = PROMO_INTENT.test(normalizeVi(message));
  const promoBlock = wantsPromo ? buildPromoBlock(await getActivePromotions(), opts.cartSubtotal) : "";

  const needs = analyzeNeeds(history, message);
  const excludeTerms = [...needs.allergies, ...needs.dislikes];
  const needsBlock = [
    needs.allergies.length ? `Khách DỊ ỨNG với: ${needs.allergies.join(", ")}.` : "",
    needs.dislikes.length ? `Khách KHÔNG THÍCH: ${needs.dislikes.join(", ")}.` : "",
    ...needs.notes.map((n) => `LƯU Ý XỬ LÝ: ${n}`),
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = buildUserPrompt({
    question: message,
    contextBlocks: chunks.map((c) => c.content),
    liveBlock:
      buildLiveBlock(live, excludeTerms) +
      (promoBlock ? `\n${promoBlock}` : "") +
      (prefsLine ? `\nSở thích khách đã nêu (hãy tuân theo, nhắc lại ngắn gọn): ${prefsLine}.` : "") +
      (needsBlock ? `\n${needsBlock}` : ""),
  });

  const reply = await generateAnswer(BARISTA_SYSTEM_PROMPT, history.slice(-10), userPrompt);

  const suggestedDrinks = needs.suppressCards
    ? []
    : live
    .filter(
      (p) =>
        p.isActive &&
        p.inStock &&
        p.productType !== "COMBO" &&
        !containsExcluded(p.ingredients, p.name, excludeTerms)
    )
    .slice(0, 3)
    .map((p) => ({
      productId: p.id,
      name: p.name,
      description: p.description,
      estimatedPrice: p.price,
      sugarRecommend: prefs.sugar ?? "50%",
      iceRecommend: prefs.ice ?? "70%",
      recommendedToppings: [] as string[],
      reason: p.description.slice(0, 120),
      slug: p.slug,
      imageUrl: p.imageUrl,
      productType: p.productType,
      categoryName: p.category,
      isInStock: p.inStock,
    }));

  return {
    reply,
    suggestedDrinks,
    sources: chunks.map((c) => ({ title: c.title, type: String(c.meta.type), score: Number(c.score.toFixed(3)) })),
    executedTools: [
      {
        toolName: "rag_retrieve",
        success: true,
        summary: `Top-${chunks.length} đoạn tri thức (cosine)${budget ? `, lọc ngân sách ≤ ${vnd(budget)}` : ""}`,
      },
      { toolName: "live_product_lookup", success: true, summary: `Kiểm tra giá/tồn kho trực tiếp ${live.length} món` },
    ],
  };
}
