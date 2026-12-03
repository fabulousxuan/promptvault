# Contributing to PromptVault

Thanks for your interest in contributing to **PromptVault**!

## Development Setup

```bash
git clone https://github.com/fabulousxuan/promptvault.git
cd promptvault
npm ci
npm run dev
```

Open `http://localhost:3000/vault` to use the interactive workspace.

## Project Architecture

PromptVault shares a single zero-dependency ESM core across all interfaces:

- `lib/core.mjs` (+ `lib/core.d.ts`) — template variable extraction/rendering, bilingual token estimation, LCS line diff, ranked search, Markdown & `SKILL.md` export.
- `lib/store.mjs` (+ `lib/store.d.ts`) — atomic local JSON vault persistence, version snapshots, restore, and merge/replace import.
- `app/api/prompts/**` — Next.js 16 REST API handlers backed by `lib/vault.ts`.
- `components/vault/**` & `app/vault/page.tsx` — interactive 3-pane Web workspace.
- `bin/promptvault.mjs` — terminal CLI (`list`, `search`, `show`, `render`, `add`, `delete`, `export`, `import`, `stats`, `mcp`).
- `mcp/server.mjs` — zero-dependency stdio JSON-RPC 2.0 Model Context Protocol server.

## Verification Checklist Before Opening a PR

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Please keep dependencies minimal, include tests in `tests/` for core/CLI/MCP changes, and avoid committing personal data or secrets to `data/prompts.json`.
