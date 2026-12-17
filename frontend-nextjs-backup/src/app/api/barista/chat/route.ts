import { NextResponse } from "next/server";
import { z } from "zod";
import { answerWithRag } from "@/lib/rag/chat";
import { routeMessage } from "@/lib/rag/router";
import { ragConfig } from "@/lib/rag/config";
import { rateLimit } from "@/lib/rag/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  message: z.string().trim().min(1).max(1000),
  sessionId: z.number().int().optional(),
  clientCart: z.array(z.any()).max(50).optional(),
  lastRoute: z.enum(["agent", "rag"]).optional(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(2000) }))
    .max(12)
    .optional(),
});

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  // Khoá giới hạn theo token (người dùng) nếu có, nếu không theo IP
  if (!rateLimit(auth ? `t:${auth.slice(-24)}` : `ip:${ip}`)) {
    return NextResponse.json({ message: "Bạn gửi quá nhanh, vui lòng thử lại sau ít giây." }, { status: 429 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Yêu cầu không hợp lệ." }, { status: 400 });
  }
  const { message, sessionId, clientCart, history = [], lastRoute } = parsed.data;

  // --- Luồng nghiệp vụ: giỏ hàng / đơn hàng / mã giảm giá → Agent .NET (có xác nhận & kiểm tra tồn kho ở backend)
  if (routeMessage(message, lastRoute) === "agent") {
    try {
      const upstream = await fetch(`${ragConfig.backendApiUrl}/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(auth ? { Authorization: auth } : {}) },
        body: JSON.stringify({
          message,
          sessionId: sessionId && sessionId > 0 ? sessionId : undefined,
          clientCart,
        }),
        cache: "no-store",
      });
      const json = await upstream.json().catch(() => ({}));
      const data = json?.data ?? json;
      return NextResponse.json(
        upstream.ok ? { data: { ...data, route: "agent" } } : json,
        { status: upstream.status }
      );
    } catch {
      return NextResponse.json(
        { message: "Không kết nối được máy chủ nghiệp vụ. Vui lòng thử lại sau." },
        { status: 502 }
      );
    }
  }

  // --- Luồng tri thức: RAG
  try {
    const subtotal = (clientCart ?? []).reduce(
      (s: number, i: { totalPrice?: number }) => s + (Number(i?.totalPrice) || 0),
      0
    );
    const result = await answerWithRag(message, history, { cartSubtotal: subtotal });
    return NextResponse.json({
      data: {
        sessionId: sessionId ?? 0,
        reply: result.reply,
        suggestedDrinks: result.suggestedDrinks,
        executedTools: result.executedTools,
        isAiModelLive: true,
        modelName: `RAG • ${ragConfig.chatModel}`,
        route: "rag",
        sources: result.sources,
      },
    });
  } catch (err) {
    console.error("[barista/chat]", err);
    // Production: không lộ chi tiết lỗi. Dev: kèm nguyên nhân thật để dễ gỡ lỗi.
    const detail =
      process.env.NODE_ENV !== "production" && err instanceof Error ? ` [DEV: ${err.message.slice(0, 250)}]` : "";
    return NextResponse.json(
      { message: `Trợ lý đang bận, bạn vui lòng thử lại sau một chút nhé.${detail}` },
      { status: 503 }
    );
  }
}
