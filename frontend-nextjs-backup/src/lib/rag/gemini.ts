import { assertGeminiConfigured, ragConfig } from "./config";

type TaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

class GeminiHttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Gọi Gemini, tự thử lại (backoff) khi model quá tải 429/5xx. */
async function geminiFetch<T>(path: string, body: unknown, timeoutMs = 30000, maxRetries = 2): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await geminiFetchOnce<T>(path, body, timeoutMs);
    } catch (err) {
      const retryable = err instanceof GeminiHttpError && RETRYABLE.has(err.status);
      if (!retryable || attempt >= maxRetries) throw err;
      await sleep(800 * 2 ** attempt + Math.random() * 400);
    }
  }
}

async function geminiFetchOnce<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
  assertGeminiConfigured();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${ragConfig.geminiBase}/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": ragConfig.geminiApiKey, // chỉ ở server, không bao giờ gửi xuống trình duyệt
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new GeminiHttpError(res.status, `Gemini API ${res.status}: ${text.slice(0, 300)}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeVector(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}

/** Embedding hàng loạt cho các chunk tài liệu. */
export async function embedDocuments(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  const model = `models/${ragConfig.embedModel}`;
  for (let i = 0; i < texts.length; i += 50) {
    const batch = texts.slice(i, i + 50);
    const data = await geminiFetch<{ embeddings: { values: number[] }[] }>(
      `${model}:batchEmbedContents`,
      {
        requests: batch.map((text) => ({
          model,
          content: { parts: [{ text }] },
          taskType: "RETRIEVAL_DOCUMENT" as TaskType,
          outputDimensionality: ragConfig.embedDimensions,
        })),
      },
      60000
    );
    for (const e of data.embeddings) out.push(normalizeVector(e.values));
  }
  return out;
}

/** Embedding cho câu hỏi của khách hàng. */
export async function embedQuery(text: string): Promise<number[]> {
  const model = `models/${ragConfig.embedModel}`;
  const data = await geminiFetch<{ embedding: { values: number[] } }>(`${model}:embedContent`, {
    model,
    content: { parts: [{ text }] },
    taskType: "RETRIEVAL_QUERY" as TaskType,
    outputDimensionality: ragConfig.embedDimensions,
  });
  return normalizeVector(data.embedding.values);
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** Sinh câu trả lời tiếng Việt từ ngữ cảnh đã truy xuất. */
export async function generateAnswer(
  systemPrompt: string,
  history: ChatTurn[],
  userPrompt: string
): Promise<string> {
  const contents = [
    ...history.map((t) => ({
      role: t.role === "assistant" ? "model" : "user",
      parts: [{ text: t.content }],
    })),
    { role: "user", parts: [{ text: userPrompt }] },
  ];
  // Model chính quá tải -> lần lượt chuyển sang model dự phòng.
  const fallbacks = (process.env.GEMINI_CHAT_FALLBACK_MODELS || "gemini-3.1-flash-lite")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  const models = [...new Set([ragConfig.chatModel, ...fallbacks])];

  let lastErr: unknown;
  for (const model of models) {
    try {
      const data = await geminiFetch<{
        candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
      }>(`models/${model}:generateContent`, {
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.4, topP: 0.9, maxOutputTokens: 1024 },
      });
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
      if (!text) throw new Error("Gemini không trả về nội dung.");
      return text;
    } catch (err) {
      lastErr = err;
      if (!(err instanceof GeminiHttpError && RETRYABLE.has(err.status))) throw err;
    }
  }
  throw lastErr;
}
