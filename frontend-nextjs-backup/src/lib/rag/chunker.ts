import { ragConfig } from "./config";

/** Làm sạch văn bản: bỏ HTML, chuẩn hoá khoảng trắng. */
export function cleanText(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Chia văn bản thành các chunk theo đoạn/câu, có overlap để giữ ngữ cảnh.
 * Văn bản ngắn hơn chunkSize được giữ nguyên thành 1 chunk.
 */
export function chunkText(
  text: string,
  size = ragConfig.chunkSize,
  overlap = ragConfig.chunkOverlap
): string[] {
  const clean = cleanText(text);
  if (!clean) return [];
  if (clean.length <= size) return [clean];

  const units = clean.split(/(?<=[.!?。])\s+|\n{2,}|\n(?=[-*#\d])/).filter((u) => u.trim());
  const chunks: string[] = [];
  let current = "";

  for (const unit of units) {
    if ((current + " " + unit).length > size && current) {
      chunks.push(current.trim());
      current = current.slice(Math.max(0, current.length - overlap)) + " " + unit;
    } else {
      current = current ? current + " " + unit : unit;
    }
    while (current.length > size * 1.5) {
      chunks.push(current.slice(0, size).trim());
      current = current.slice(size - overlap);
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}
