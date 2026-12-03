"use client";

import { useState } from "react";

type TabId = "cli" | "mcp" | "skill";

const TABS: Array<{ id: TabId; label: string; filename: string; code: string }> = [
  {
    id: "mcp",
    label: "MCP Server",
    filename: "mcp-config.json (Qoder / Claude Code / Cursor)",
    code: `{
  "mcpServers": {
    "promptvault": {
      "command": "node",
      "args": ["/path/to/promptvault/mcp/server.mjs"],
      "env": {
        "PROMPTVAULT_DATA_PATH": "/path/to/promptvault/data/prompts.json"
      }
    }
  }
}`,
  },
  {
    id: "cli",
    label: "CLI Piping",
    filename: "terminal",
    code: `# List & filter prompts from your local vault
npm run cli -- list --category Review

# Render {{variables}} and pipe directly into clipboard or any LLM CLI
npm run cli -- render pr-security-review \\
  --var language=TypeScript \\
  --var service_name=checkout-api \\
  --var diff="$(git diff HEAD~1)"

# Export any prompt as an Agent Skill (SKILL.md)
npm run cli -- show mcp-tool-spec --skill > SKILL.md`,
  },
  {
    id: "skill",
    label: "SKILL.md Export",
    filename: "SKILL.md",
    code: `---
name: mcp-tool-spec
description: "Design clean JSON Schema tool definitions and guardrails for MCP servers."
---

# MCP Tool & Agent Skill Designer

## Expected Inputs
- \`tool_name\` (required)
- \`goal\` (required)
- \`constraints\` (default: \`Read-only by default, bounded output under 8KB\`)

## Prompt Workflow
Design an MCP tool specification for \`{{tool_name}}\`...`,
  },
];

export function HomePreviewTabs() {
  const [active, setActive] = useState<TabId>("mcp");
  const [copied, setCopied] = useState(false);

  const current = TABS.find((t) => t.id === active) ?? TABS[0];

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(current.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mt-14 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60 shadow-2xl shadow-black/40">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/90 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActive(tab.id);
                setCopied(false);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                active === tab.id
                  ? "bg-zinc-100 text-zinc-950"
                  : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs font-mono text-zinc-500 sm:inline">
            {current.filename}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="rounded-md border border-zinc-700 bg-zinc-800/80 px-2.5 py-1 text-xs text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-800 cursor-pointer"
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      <pre className="overflow-x-auto p-5 text-left text-xs leading-relaxed text-zinc-200 sm:text-sm font-mono">
        <code>{current.code}</code>
      </pre>
    </div>
  );
}
