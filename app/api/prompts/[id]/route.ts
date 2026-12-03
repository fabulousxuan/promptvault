import type { NextRequest } from "next/server";
import { deletePrompt, findPrompt, updatePrompt } from "@/lib/vault";

export const dynamic = "force-dynamic";

type RouteParams = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const prompt = findPrompt(decodeURIComponent(id));
    if (!prompt) {
      return Response.json({ error: "Prompt not found" }, { status: 404 });
    }
    return Response.json({ prompt });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to load prompt" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const body = await request.json();
    const updated = updatePrompt(decodeURIComponent(id), body);
    if (!updated) {
      return Response.json({ error: "Prompt not found" }, { status: 404 });
    }
    return Response.json({ prompt: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update prompt";
    const status =
      message.includes("cannot be empty") || message.includes("not found") ? 400 : 500;
    return Response.json({ error: message }, { status });
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const removed = deletePrompt(decodeURIComponent(id));
    if (!removed) {
      return Response.json({ error: "Prompt not found" }, { status: 404 });
    }
    return Response.json({ deleted: true, id: removed.id, slug: removed.slug });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to delete prompt" },
      { status: 500 },
    );
  }
}
