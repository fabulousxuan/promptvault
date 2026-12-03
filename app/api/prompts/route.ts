import type { NextRequest } from "next/server";
import { createPrompt, listPrompts } from "@/lib/vault";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const result = listPrompts({
      query: sp.get("q") ?? undefined,
      category: sp.get("category") ?? undefined,
      tag: sp.get("tag") ?? undefined,
      model: sp.get("model") ?? undefined,
      favoritesOnly: sp.get("favorite") === "true",
    });
    return Response.json(result);
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to load prompts" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const prompt = createPrompt(body);
    return Response.json({ prompt }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create prompt";
    const status = message.includes("required") ? 400 : 500;
    return Response.json({ error: message }, { status });
  }
}
