import type { NextRequest } from "next/server";
import {
  exportPromptAsMarkdown,
  exportPromptAsSkill,
  findPrompt,
  listPrompts,
} from "@/lib/vault";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const format = (sp.get("format") || "json").toLowerCase();
    const id = sp.get("id");

    if (id) {
      const prompt = findPrompt(id);
      if (!prompt) {
        return Response.json({ error: "Prompt not found" }, { status: 404 });
      }
      if (format === "skill") {
        return new Response(exportPromptAsSkill(prompt), {
          headers: {
            "Content-Type": "text/markdown; charset=utf-8",
            "Content-Disposition": `attachment; filename="SKILL.md"`,
          },
        });
      }
      if (format === "markdown" || format === "md") {
        return new Response(exportPromptAsMarkdown(prompt), {
          headers: {
            "Content-Type": "text/markdown; charset=utf-8",
            "Content-Disposition": `attachment; filename="${prompt.slug}.prompt.md"`,
          },
        });
      }
      return new Response(JSON.stringify(prompt, null, 2), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${prompt.slug}.json"`,
        },
      });
    }

    const { prompts } = listPrompts();
    if (format === "markdown" || format === "md") {
      const body = prompts.map(exportPromptAsMarkdown).join("\n---\n\n");
      return new Response(body, {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="promptvault-export.md"`,
        },
      });
    }

    return new Response(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          count: prompts.length,
          prompts,
        },
        null,
        2,
      ),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="promptvault-export.json"`,
        },
      },
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to export vault" },
      { status: 500 },
    );
  }
}
