"use client";

import { useState } from "react";
import type { PromptRecord } from "@/lib/core.mjs";
import { extractVariables } from "@/lib/core.mjs";

interface McpGuideModalProps {
  open: boolean;
  onClose: () => void;
  selectedPrompt: PromptRecord | null;
}

export function McpGuideModal({ open, onClose, selectedPrompt }: McpGuideModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        promptvault: {
          command: "node",
          args: ["./mcp/server.mjs"],
          env: {
            PROMPTVAULT_DATA_PATH: "./data/prompts.json",
          },
        },
      },
    },
    null,
    2,
  );

  const vars = selectedPrompt
    ? extractVariables(selectedPrompt.systemPrompt, selectedPrompt.content)
    : [];
  const varFlags = vars
    .map((v) => `--var ${v.name}=${JSON.stringify(v.defaultValue || `<${v.name}>`)}`)
    .join(" ");
  const cliSnippet = selectedPrompt
    ? `npm run cli -- render ${selectedPrompt.slug}${varFlags ? ` ${varFlags}` : ""}`
    : `npm run cli -- list`;

  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setCopiedKey(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="CLI & MCP Integration"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-zinc-800 bg-zinc-950 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">CLI &amp; MCP Server Integration</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Connect PromptVault directly to Qoder, Claude Code, Cursor, or any MCP-compatible
              client via stdio JSON-RPC.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-800 px-2.5 py-1 text-xs text-zinc-400 hover:border-zinc-600 hover:text-zinc-100 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-300">
                1. MCP Client Config (replace with absolute repo path)
              </span>
              <button
                type="button"
                onClick={() => copy("mcp", mcpSnippet)}
                className="rounded-md border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                {copiedKey === "mcp" ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 text-xs font-mono text-zinc-200">
              <code>{mcpSnippet}</code>
            </pre>
            <p className="mt-1.5 text-[11px] text-zinc-500">
              Exposes 5 MCP tools (<code className="font-mono">search_prompts</code>,{" "}
              <code className="font-mono">get_prompt</code>,{" "}
              <code className="font-mono">render_prompt</code>,{" "}
              <code className="font-mono">save_prompt</code>,{" "}
              <code className="font-mono">list_categories</code>), native MCP Prompts, and{" "}
              <code className="font-mono">promptvault://prompts</code> resources.
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-300">
                2. Render Current Prompt from Terminal CLI
              </span>
              <button
                type="button"
                onClick={() => copy("cli", cliSnippet)}
                className="rounded-md border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
              >
                {copiedKey === "cli" ? "Copied" : "Copy CLI"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5 text-xs font-mono text-emerald-300">
              <code>{cliSnippet}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
