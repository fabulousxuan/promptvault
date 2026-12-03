# PromptVault

> **Local-first open-source AI Prompt Management Platform** — Web Workspace, Terminal CLI, and Zero-Dependency MCP Server powered by one shared ESM/TypeScript core.

English | [简体中文](./README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-zinc.svg)](./LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-emerald.svg)](https://nodejs.org)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black.svg)](https://nextjs.org)

---

## Why PromptVault?

Reusable AI prompts quickly get scattered across chat histories, sticky notes, and ad-hoc markdown files. **PromptVault** gives engineers and AI builders one Git-friendly, local-first prompt library that works everywhere:

- **Web Workspace (`/vault`)**: 3-pane dark workspace with categories, tags, model filters, `Ctrl/Cmd+K` instant search, interactive `{{variable:default}}` playground, bilingual token estimator, and 1-click copy.
- **Revision History & LCS Line Diff**: Every template edit creates a numbered revision (`v1`, `v2`, ...) with commit-style notes, line-by-line diffing, and 1-click restore.
- **Zero-Dependency CLI (`bin/promptvault.mjs`)**: Search, add, export, and render prompts directly from the shell (`--var key=value`) to pipe into clipboard or LLM CLIs.
- **Built-in stdio MCP Server (`mcp/server.mjs`)**: Expose your vault directly to **Qoder**, **Claude Code**, **Cursor**, **Antigravity**, or any MCP client as native MCP **Tools**, **Prompts**, and **Resources** — with zero extra runtime dependencies.
- **Markdown & Agent Skill (`SKILL.md`) Interop**: Export any prompt as YAML-frontmatter `.prompt.md` or as an Agent Skill (`SKILL.md`), and import/export full JSON vault bundles.

---

## Architecture

```text
promptvault/
├── lib/
│   ├── core.mjs (+ .d.ts)      # Template {{var:default}} engine, token estimator, LCS diff, search, MD/SKILL export
│   ├── store.mjs (+ .d.ts)     # Atomic JSON vault persistence, revision snapshots, restore, import/export
│   └── vault.ts                # Typed barrel for Next.js Server Components & Route Handlers
├── app/
│   ├── page.tsx                # Product landing page with live vault stats & CLI/MCP tabs
│   ├── vault/page.tsx          # Interactive 3-pane PromptVault Workspace
│   └── api/prompts/**          # REST API (GET/POST/PATCH/DELETE + /export + /import)
├── bin/promptvault.mjs         # Zero-dependency terminal CLI
├── mcp/server.mjs              # Zero-dependency JSON-RPC 2.0 stdio MCP Server
└── tests/                      # Automated unit, CLI, and MCP end-to-end tests (node --test)
```

---

## Quick Start

### 1. Run the Web Workspace

```bash
git clone https://github.com/fabulousxuan/promptvault.git
cd promptvault
npm ci
npm run dev
```

Open **http://localhost:3000** for the overview or **http://localhost:3000/vault** for the workspace.

On first launch, PromptVault seeds `data/prompts.json` with 6 curated engineering prompts (PR Security Review, Root Cause Debugger, MCP Tool Designer, SQL Optimizer, RFC Doc, Edge-Case Tests). Point to any custom file path via:

```bash
export PROMPTVAULT_DATA_PATH="$HOME/.promptvault/prompts.json"
```

### 2. Use the Terminal CLI

```bash
# List all prompts (or filter by category / tag / model)
npm run cli -- list --category Review

# Full-text search
npm run cli -- search security

# Render {{variables}} with defaults + overrides
npm run cli -- render pr-security-review \
  --var language=TypeScript \
  --var service_name=checkout-api \
  --var diff="git diff HEAD~1"

# Strict mode (exits with code 2 if any required variable is missing)
npm run cli -- render pr-security-review --strict

# Export any prompt as an Agent Skill (SKILL.md)
npm run cli -- show mcp-tool-spec --skill > SKILL.md

# Add a prompt directly from the terminal
npm run cli -- add \
  --title "Changelog Drafter" \
  --category Writing \
  --tags "release,docs" \
  --content "Summarize {{commits}} for release {{version:v1.0.0}}."
```

You can also link the binary globally via `npm link` and run `promptvault ...` directly.

### 3. Connect the Built-in MCP Server

Add PromptVault to your MCP client config (**Qoder**, **Claude Code**, **Cursor**, **Claude Desktop**, etc.):

```json
{
  "mcpServers": {
    "promptvault": {
      "command": "node",
      "args": ["/absolute/path/to/promptvault/mcp/server.mjs"],
      "env": {
        "PROMPTVAULT_DATA_PATH": "/absolute/path/to/promptvault/data/prompts.json"
      }
    }
  }
}
```

#### Exposed MCP Capabilities

| Capability | Name / URI | Description |
| :--- | :--- | :--- |
| **Tools** | `search_prompts` | Ranked search by keyword, category, tag, or target model |
| **Tools** | `get_prompt` | Fetch full prompt metadata, extracted `{{variables}}`, and token estimate |
| **Tools** | `render_prompt` | Substitute `{{variable}}` & `{{variable:default}}` placeholders and return rendered output |
| **Tools** | `save_prompt` | Create a new prompt or append a new revision to an existing prompt |
| **Tools** | `list_categories` | Return vault statistics by category, tag, and model |
| **Prompts** | `<slug>` | Every saved prompt exposed natively with its `{{variables}}` mapped to MCP prompt arguments |
| **Resources** | `promptvault://prompts` | JSON catalog of the entire vault |
| **Resources** | `promptvault://prompts/<slug>` | YAML-frontmatter Markdown representation of a specific prompt |

---

## REST API Reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/prompts` | `GET` | List/search prompts (`?q=`, `?category=`, `?tag=`, `?model=`, `?favorite=true`) + vault stats |
| `/api/prompts` | `POST` | Create a new prompt |
| `/api/prompts/:id` | `GET` | Fetch prompt by ID or slug |
| `/api/prompts/:id` | `PATCH` | Update fields (auto-snapshots revision on content change), toggle `favorite`, `incrementUsage`, or `restoreVersion` |
| `/api/prompts/:id` | `DELETE` | Delete prompt by ID or slug |
| `/api/prompts/export` | `GET` | Export vault or single prompt (`?format=json\|markdown\|skill&id=<slug>`) |
| `/api/prompts/import` | `POST` | Import JSON prompt bundle (`mode: "merge" \| "replace"`) |

---

## Verification & Testing

PromptVault uses Node's built-in test runner (`node:test`) with zero external test dependencies:

```bash
npm run lint       # ESLint (Next.js core-web-vitals + TypeScript)
npm run typecheck  # TypeScript strict check
npm test           # Unit tests + CLI end-to-end + stdio MCP protocol tests
npm run build      # Production Next.js build
```

---

## Contributing & License

Contributions are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines.

Licensed under the [MIT License](./LICENSE).
