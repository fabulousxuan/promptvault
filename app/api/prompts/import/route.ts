import type { NextRequest } from "next/server";
import { importPrompts } from "@/lib/vault";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const mode = body?.mode === "replace" ? "replace" : "merge";
    const summary = importPrompts(body, mode);
    return Response.json(summary, { status: 200 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to import prompts" },
      { status: 400 },
    );
  }
}
