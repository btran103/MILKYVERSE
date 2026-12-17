// Cáº¥u hÃ¬nh RAG â€“ chá»‰ cháº¡y phÃ­a server (Next.js API Routes). KHÃ”NG import file nÃ y trong client component.
export const ragConfig = {
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiBase: "https://generativelanguage.googleapis.com/v1beta",
  embedModel: process.env.GEMINI_EMBED_MODEL || "gemini-embedding-001",
  embedDimensions: Number(process.env.GEMINI_EMBED_DIMENSIONS || 768),
  chatModel: process.env.GEMINI_CHAT_MODEL || "gemini-3.5-flash-lite",

  topK: Number(process.env.RAG_TOP_K || 5),
  minScore: Number(process.env.RAG_MIN_SCORE || 0.45),
  chunkSize: Number(process.env.RAG_CHUNK_SIZE || 700), // kÃ½ tá»±
  chunkOverlap: Number(process.env.RAG_CHUNK_OVERLAP || 80),

  backendApiUrl:
    process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api",
  adminToken: process.env.RAG_ADMIN_TOKEN || "",

  mysql: {
    host: process.env.MYSQL_HOST || "localhost",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "milkyverse_db",
  },
};

export function assertGeminiConfigured(): void {
  if (!ragConfig.geminiApiKey) {
    throw new Error("GEMINI_API_KEY chÆ°a Ä‘Æ°á»£c cáº¥u hÃ¬nh á»Ÿ phÃ­a server.");
  }
}
