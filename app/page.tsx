import Link from "next/link";
import { extractVariables } from "@/lib/core.mjs";
import { listPrompts } from "@/lib/vault";
import { HomePreviewTabs } from "@/components/HomePreviewTabs";

export const dynamic = "force-dynamic";

const FEATURES = [
  {
    title: "Template Variable Playground",
    desc: "Auto-detects {{variable}} and {{variable:default}} placeholders with live rendering and bilingual token estimation.",
  },
  {
    title: "Revision History & LCS Diff",
    desc: "Every template edit snapshots a numbered revision with commit-style notes, line-by-line diffing, and 1-click restore.",
  },
  {
    title: "Zero-Dependency MCP Server",
    desc: "Expose your entire vault directly to Qoder, Claude Code, and Cursor as native MCP Tools, Prompts, and Resources over stdio.",
  },
  {
    title: "Scriptable Terminal CLI",
    desc: "Search, add, export, and render prompts from the shell with --var key=value flags ready to pipe into any workflow.",
  },
  {
    title: "Local-First JSON Vault",
    desc: "No external database required. Prompts persist atomically to Git-friendly JSON and can be pointed anywhere via PROMPTVAULT_DATA_PATH.",
  },
  {
    title: "Markdown & SKILL.md Interop",
    desc: "Export any prompt as YAML-frontmatter .prompt.md or an Agent Skill (SKILL.md), or import/export full JSON bundles.",
  },
];

export default function Home() {
  const { prompts, stats } = listPrompts();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-xs font-bold text-zinc-950">
              PV
            </span>
            <span>PromptVault</span>
            <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] font-mono text-zinc-400">
              v1.0
            </span>
          </Link>

          <nav className="flex items-center gap-5 text-sm text-zinc-400">
            <Link href="/vault" className="transition-colors hover:text-zinc-100">
              Workspace
            </Link>
            <a href="#features" className="hidden transition-colors hover:text-zinc-100 sm:inline">
              Features
            </a>
            <a href="#templates" className="hidden transition-colors hover:text-zinc-100 sm:inline">
              Vault ({stats.total})
            </a>
            <a
              href="https://github.com/fabulousxuan/promptvault"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-900"
            >
              GitHub
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-24 pt-16 sm:pt-20">
        <section className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-3.5 py-1 text-xs text-zinc-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>
              Local-First Vault · {stats.total} Prompts · {Object.keys(stats.categories).length}{" "}
              Categories · Built-in CLI &amp; MCP Server
            </span>
          </div>

          <h1 className="mt-6 text-4xl font-bold tracking-tight text-white sm:text-6xl">
            Version, Render &amp; Serve Your AI Prompts Anywhere
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            An open-source, zero-database prompt management workspace built with Next.js and
            Node.js. Organize reusable{" "}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-sm text-emerald-300">
              {"{{variable}}"}
            </code>{" "}
            templates, diff revisions, render from the CLI, or connect directly to coding agents
            via stdio MCP.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/vault"
              className="rounded-lg bg-zinc-100 px-6 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-white"
            >
              Open Workspace →
            </Link>
            <Link
              href="/vault?new=1"
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-6 py-3 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-800"
            >
              Create Prompt
            </Link>
            <a
              href="https://github.com/fabulousxuan/promptvault"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-zinc-800 px-5 py-3 text-sm font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100"
            >
              Star on GitHub
            </a>
          </div>
        </section>

        <HomePreviewTabs />

        <section id="features" className="mt-24">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-white">
                Built for Daily AI Engineering Workflows
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                One shared TypeScript/ESM core powers the Web Workspace, REST API, CLI, and MCP
                Server.
              </p>
            </div>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-zinc-800/90 bg-zinc-900/40 p-6 transition-colors hover:border-zinc-700"
              >
                <h3 className="text-base font-semibold text-zinc-100">{item.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-zinc-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="templates" className="mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-white">
                Inside Your Local Vault
              </h2>
              <p className="mt-2 text-sm text-zinc-400">
                Click any template to open its interactive variable playground, edit revisions, or
                export as <code className="font-mono text-zinc-300">SKILL.md</code>.
              </p>
            </div>
            <Link
              href="/vault"
              className="text-sm font-medium text-emerald-400 transition-colors hover:text-emerald-300"
            >
              Browse all {stats.total} prompts →
            </Link>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {prompts.slice(0, 6).map((prompt) => {
              const vars = extractVariables(prompt.systemPrompt, prompt.content);
              return (
                <Link
                  key={prompt.id}
                  href={`/vault?prompt=${encodeURIComponent(prompt.slug)}`}
                  className="group flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 p-5 transition-all hover:border-zinc-600 hover:bg-zinc-900/80"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="rounded-md bg-zinc-800 px-2 py-0.5 font-medium text-zinc-300">
                        {prompt.category}
                      </span>
                      <span className="font-mono text-zinc-500">
                        v{prompt.currentVersion} · {prompt.model}
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-semibold text-zinc-100 group-hover:text-white">
                      {prompt.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-sm text-zinc-400">
                      {prompt.description}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3 text-xs text-zinc-500">
                    <span className="font-mono">{prompt.slug}</span>
                    <span>{vars.length} vars</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-900 py-8 text-center text-xs text-zinc-500">
        PromptVault · MIT License · Local-First AI Prompt Management Platform
      </footer>
    </div>
  );
}
