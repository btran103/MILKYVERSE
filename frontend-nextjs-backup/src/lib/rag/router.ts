import { normalizeVi } from "./vector";

/**
 * Phân luồng: thao tác nghiệp vụ (giỏ hàng, đơn hàng, mã giảm giá, tự pha có báo giá)
 * được chuyển cho Agent .NET hiện có; còn lại đi qua RAG.
 */
const ACTION_PATTERNS: RegExp[] = [
  /\b(xem|kiem tra|tra cuu|trang thai)\b.*\b(gio hang|don hang|don)\b/,
  /\b(gio hang|don hang) (cua toi|gan nhat|hien tai)\b/,
  /\b(them|bo|cho|dat|mua|order|goi)\b.*\b(vao gio|\d+\s*(ly|chai|phan|mon|combo))\b/,
  /\b(xoa|bo)\b.*\b(khoi gio|trong gio|gio hang)\b/,
  /\b(ap|dung|nhap)\b.*\bma\b/,
  /\btu pha\b.*\b(size|%|duong)\b/,
  /\b(thanh toan|dat hang|checkout)\b.*\b(giup|cho toi|ngay|luon)\b/,
];

const CONFIRM_PATTERN = /^(ok|oke|okay|dong y|co|xac nhan|yes|y|u|uh|duoc|chot|dat di)\b/;

export type Route = "agent" | "rag";

export function routeMessage(message: string, lastRoute?: Route): Route {
  const n = normalizeVi(message);
  if (ACTION_PATTERNS.some((p) => p.test(n))) return "agent";
  // Lời xác nhận ngắn ngay sau một lượt do Agent xử lý -> tiếp tục với Agent
  if (lastRoute === "agent" && n.length <= 40 && CONFIRM_PATTERN.test(n)) return "agent";
  return "rag";
}

/** Trích ngân sách: "40k", "40.000đ", "dưới 50 nghìn"... */
export function extractBudget(message: string): number | null {
  const n = normalizeVi(message);
  const k = n.match(/(\d{2,3})\s?(k|nghin|ngan)\b/);
  if (k) return Number(k[1]) * 1000;
  const full = n.match(/(\d{2,3})[.,](\d{3})\s?(d|vnd|dong)?\b/);
  if (full) return Number(full[1] + full[2]);
  return null;
}
