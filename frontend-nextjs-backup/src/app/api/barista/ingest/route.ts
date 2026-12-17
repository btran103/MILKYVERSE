import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { runIngest } from "@/lib/rag/ingest";
import { indexStats } from "@/lib/rag/store";
import { ragConfig } from "@/lib/rag/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(req: Request): boolean {
  const expected = ragConfig.adminToken;
  const given = req.headers.get("x-rag-admin-token") || "";
  if (!expected || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** Xây/cập nhật chỉ mục RAG (chỉ quản trị, cần header x-rag-admin-token). */
export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  try {
    const report = await runIngest();
    return NextResponse.json({ data: report });
  } catch (err) {
    console.error("[barista/ingest]", err);
    return NextResponse.json({ message: err instanceof Error ? err.message : "Ingest lỗi" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  if (!authorized(req)) return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  return NextResponse.json({ data: await indexStats() });
}
