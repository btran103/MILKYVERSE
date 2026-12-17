import { normalizeVi } from "./vector";
import type { ChatTurn } from "./gemini";

export interface DrinkPrefs {
  sugar?: string; // "0%" | "30%" | "50%" | "70%" | "100%"
  ice?: string;
}

function parseOne(message: string): DrinkPrefs {
  const n = normalizeVi(message);
  const out: DrinkPrefs = {};

  // --- Đá
  const iceNum = n.match(/(\d{1,3})\s?%\s?da\b|\bda\s?(\d{1,3})\s?%/);
  if (iceNum) out.ice = `${iceNum[1] || iceNum[2]}%`;
  else if (/\b(khong|ko|k|bo|0)\s?da\b|\bkhong co da\b|\bda rieng\b/.test(n)) out.ice = "0%";
  else if (/\b(it|giam)\s?da\b/.test(n)) out.ice = "30%";
  else if (/\b(nhieu|them)\s?da\b/.test(n)) out.ice = "100%";

  // --- Đường
  const sugarNum = n.match(/(\d{1,3})\s?%\s?(duong|ngot)\b|\b(duong|ngot)\s?(\d{1,3})\s?%/);
  if (sugarNum) out.sugar = `${sugarNum[1] || sugarNum[4]}%`;
  else if (/\b(khong|ko|k|bo|0)\s?(duong|ngot)\b/.test(n)) out.sugar = "0%";
  else if (/\b(it|giam|bot)\s?(duong|ngot)\b/.test(n)) out.sugar = "30%";
  else if (/\b(nhieu|them)\s?(duong|ngot)\b|\bngot dam\b/.test(n)) out.sugar = "100%";
  else if (/\bngot vua\b|\bngot binh thuong\b|\bbinh thuong\b/.test(n)) out.sugar = "50%";

  return out;
}

/** Gộp sở thích từ các lượt user (lượt mới ghi đè lượt cũ). */
export function extractPrefs(history: ChatTurn[], message: string): DrinkPrefs {
  const merged: DrinkPrefs = {};
  for (const t of [...history.filter((h) => h.role === "user"), { role: "user" as const, content: message }]) {
    const p = parseOne(t.content);
    if (p.sugar) merged.sugar = p.sugar;
    if (p.ice) merged.ice = p.ice;
  }
  return merged;
}
