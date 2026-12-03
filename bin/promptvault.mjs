#!/usr/bin/env node
/**
 * PromptVault CLI
 * Manage, search, render, export prompts from your terminal or launch the MCP server.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  extractVariables,
  renderTemplate,
  estimateTokens,
  exportPromptAsMarkdown,
  exportPromptAsSkill,
} from "../lib/core.mjs";
import {
  listPrompts,
  findPrompt,
  createPrompt,
  updatePrompt,
  deletePrompt,
  importPrompts,
  getVaultPath,
} from "../lib/store.mjs";
import { startMcpServer, SERVER_INFO } from "../mcp/server.mjs";

const HELP_TEXT = `PromptVault CLI v${SERVER_INFO.version} — Local-first AI Prompt Manager & MCP Server

Usage:
  promptvault <command> [options]

Commands:
  list                          List prompts (--category, --tag, --model, --favorites, --json)
  search <query>                Full-text search prompts (--category, --tag, --json)
  show <id-or-slug>             Show prompt details (--markdown, --skill, --json)
  render <id-or-slug>           Render template variables (--var key=value, --with-system, --strict)
  add                           Add a new prompt (--title, --content | --content-file, --category, --tags, --system, --model)
  delete <id-or-slug>           Delete a prompt from the vault
  export                        Export vault or prompt (--format json|markdown|skill, --id <slug>, --out <file>)
  import <file>                 Import prompts from JSON (--mode merge|replace)
  stats                         Show vault counts by category, tag, and model (--json)
  mcp                           Start the stdio MCP server for Qoder / Claude Code / Cursor

Global Options:
  --vault <path>                Override vault JSON path (or set PROMPTVAULT_DATA_PATH)
  -h, --help                    Show this help message
  -v, --version                 Print CLI version

Examples:
  promptvault list --category Review
  promptvault render pr-security-review --var language=Go --var diff="git diff"
  promptvault show mcp-tool-spec --skill > SKILL.md
  promptvault mcp
`;

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  const vars = {};

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--var" || arg === "-V") {
      const pair = argv[i + 1];
      if (!pair || !pair.includes("=")) {
        throw new Error(`Expected key=value after ${arg}`);
      }
      const eqIdx = pair.indexOf("=");
      vars[pair.slice(0, eqIdx)] = pair.slice(eqIdx + 1);
      i += 1;
    } else if (arg.startsWith("--var=")) {
      const pair = arg.slice("--var=".length);
      const eqIdx = pair.indexOf("=");
      if (eqIdx === -1) throw new Error(`Expected key=value in ${arg}`);
      vars[pair.slice(0, eqIdx)] = pair.slice(eqIdx + 1);
    } else if (arg.startsWith("--")) {
      const eqIdx = arg.indexOf("=");
      if (eqIdx !== -1) {
        flags[arg.slice(2, eqIdx)] = arg.slice(eqIdx + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith("-")) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
    } else if (arg === "-h") {
      flags.help = true;
    } else if (arg === "-v") {
      flags.version = true;
    } else {
      positionals.push(arg);
    }
  }

  return { positionals, flags, vars };
}

function formatTable(prompts) {
  if (prompts.length === 0) return "No prompts matched.";
  const lines = [];
  for (const p of prompts) {
    const star = p.favorite ? "*" : " ";
    const vars = extractVariables(p.systemPrompt, p.content);
    const varLabel = vars.length > 0 ? ` [${vars.length} vars]` : "";
    const tagLabel = p.tags.length > 0 ? ` #${p.tags.join(" #")}` : "";
    lines.push(
      `${star} ${p.slug.padEnd(26)} | ${p.category.padEnd(13)} | v${p.currentVersion} | ${p.title}${varLabel}${tagLabel}`,
    );
  }
  return lines.join("\n");
}

export function runCli(argv = process.argv.slice(2)) {
  const { positionals, flags, vars } = parseArgs(argv);
  const vaultPath = typeof flags.vault === "string" ? flags.vault : undefined;

  if (flags.version) {
    return { code: 0, stdout: `${SERVER_INFO.version}\n` };
  }

  const command = positionals[0];
  if (!command || command === "help" || flags.help) {
    return { code: 0, stdout: HELP_TEXT };
  }

  switch (command) {
    case "list": {
      const { prompts } = listPrompts(
        {
          category: typeof flags.category === "string" ? flags.category : undefined,
          tag: typeof flags.tag === "string" ? flags.tag : undefined,
          model: typeof flags.model === "string" ? flags.model : undefined,
          favoritesOnly: Boolean(flags.favorites),
        },
        vaultPath,
      );
      const out = flags.json
        ? JSON.stringify(prompts, null, 2)
        : formatTable(prompts);
      return { code: 0, stdout: `${out}\n` };
    }

    case "search": {
      const query = positionals.slice(1).join(" ");
      if (!query) {
        return { code: 1, stderr: "Error: please provide a search query.\n" };
      }
      const { prompts } = listPrompts(
        {
          query,
          category: typeof flags.category === "string" ? flags.category : undefined,
          tag: typeof flags.tag === "string" ? flags.tag : undefined,
        },
        vaultPath,
      );
      const out = flags.json
        ? JSON.stringify(prompts, null, 2)
        : formatTable(prompts);
      return { code: 0, stdout: `${out}\n` };
    }

    case "show": {
      const target = positionals[1];
      if (!target) {
        return { code: 1, stderr: "Error: specify a prompt id or slug.\n" };
      }
      const prompt = findPrompt(target, vaultPath);
      if (!prompt) {
        return { code: 1, stderr: `Error: prompt not found: ${target}\n` };
      }
      if (flags.json) {
        return { code: 0, stdout: `${JSON.stringify(prompt, null, 2)}\n` };
      }
      if (flags.skill) {
        return { code: 0, stdout: `${exportPromptAsSkill(prompt)}\n` };
      }
      if (flags.markdown) {
        return { code: 0, stdout: `${exportPromptAsMarkdown(prompt)}\n` };
      }
      const extracted = extractVariables(prompt.systemPrompt, prompt.content);
      const tokens = estimateTokens(`${prompt.systemPrompt}\n${prompt.content}`);
      const details = [
        `Title:       ${prompt.title} (v${prompt.currentVersion})`,
        `Slug / ID:   ${prompt.slug} (${prompt.id})`,
        `Category:    ${prompt.category} | Model: ${prompt.model}`,
        `Tags:        ${prompt.tags.join(", ") || "(none)"}`,
        `Variables:   ${extracted.map((v) => (v.defaultValue ? `${v.name}=${v.defaultValue}` : v.name)).join(", ") || "(none)"}`,
        `Est. Tokens: ~${tokens}`,
        "",
        ...(prompt.systemPrompt ? ["--- System Prompt ---", prompt.systemPrompt, ""] : []),
        "--- Prompt Template ---",
        prompt.content,
      ].join("\n");
      return { code: 0, stdout: `${details}\n` };
    }

    case "render": {
      const target = positionals[1];
      if (!target) {
        return { code: 1, stderr: "Error: specify a prompt id or slug.\n" };
      }
      const prompt = findPrompt(target, vaultPath);
      if (!prompt) {
        return { code: 1, stderr: `Error: prompt not found: ${target}\n` };
      }
      const sysRes = renderTemplate(prompt.systemPrompt, vars);
      const userRes = renderTemplate(prompt.content, vars);
      const missing = Array.from(new Set([...sysRes.missing, ...userRes.missing]));
      if (flags.strict && missing.length > 0) {
        return {
          code: 2,
          stderr: `Error: missing required variables: ${missing.join(", ")}\n`,
        };
      }
      updatePrompt(prompt.id, { incrementUsage: true }, vaultPath);
      const combined =
        flags["with-system"] && sysRes.rendered.trim()
          ? `${sysRes.rendered.trim()}\n\n${userRes.rendered.trim()}`
          : userRes.rendered;
      return {
        code: 0,
        stdout: `${combined}\n`,
        stderr:
          missing.length > 0
            ? `[PromptVault] Unfilled variables kept as placeholders: ${missing.join(", ")}\n`
            : "",
      };
    }

    case "add": {
      const title = typeof flags.title === "string" ? flags.title : "";
      let content = typeof flags.content === "string" ? flags.content : "";
      if (!content && typeof flags["content-file"] === "string") {
        content = fs.readFileSync(path.resolve(flags["content-file"]), "utf8");
      }
      if (!title || !content) {
        return {
          code: 1,
          stderr: "Error: --title and --content (or --content-file) are required.\n",
        };
      }
      const created = createPrompt(
        {
          title,
          content,
          slug: typeof flags.slug === "string" ? flags.slug : undefined,
          category: typeof flags.category === "string" ? flags.category : "Coding",
          description: typeof flags.description === "string" ? flags.description : "",
          systemPrompt: typeof flags.system === "string" ? flags.system : "",
          tags: typeof flags.tags === "string" ? flags.tags : "",
          model: typeof flags.model === "string" ? flags.model : "Any",
          favorite: Boolean(flags.favorite),
        },
        vaultPath,
      );
      const out = flags.json
        ? JSON.stringify(created, null, 2)
        : `Created prompt "${created.title}" (slug: ${created.slug}, id: ${created.id})`;
      return { code: 0, stdout: `${out}\n` };
    }

    case "delete": {
      const target = positionals[1];
      if (!target) {
        return { code: 1, stderr: "Error: specify a prompt id or slug.\n" };
      }
      const removed = deletePrompt(target, vaultPath);
      if (!removed) {
        return { code: 1, stderr: `Error: prompt not found: ${target}\n` };
      }
      return { code: 0, stdout: `Deleted prompt "${removed.title}" (${removed.slug})\n` };
    }

    case "export": {
      const format = typeof flags.format === "string" ? flags.format.toLowerCase() : "json";
      let output;
      if (typeof flags.id === "string") {
        const prompt = findPrompt(flags.id, vaultPath);
        if (!prompt) {
          return { code: 1, stderr: `Error: prompt not found: ${flags.id}\n` };
        }
        if (format === "skill") output = exportPromptAsSkill(prompt);
        else if (format === "markdown" || format === "md") output = exportPromptAsMarkdown(prompt);
        else output = JSON.stringify(prompt, null, 2);
      } else {
        const { prompts } = listPrompts({}, vaultPath);
        if (format === "markdown" || format === "md") {
          output = prompts.map(exportPromptAsMarkdown).join("\n---\n\n");
        } else {
          output = JSON.stringify(
            { exportedAt: new Date().toISOString(), count: prompts.length, prompts },
            null,
            2,
          );
        }
      }
      if (typeof flags.out === "string") {
        const outPath = path.resolve(flags.out);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, output, "utf8");
        return { code: 0, stdout: `Exported to ${outPath}\n` };
      }
      return { code: 0, stdout: `${output}\n` };
    }

    case "import": {
      const file = positionals[1];
      if (!file) {
        return { code: 1, stderr: "Error: specify a JSON file path to import.\n" };
      }
      const payload = JSON.parse(fs.readFileSync(path.resolve(file), "utf8"));
      const mode = flags.mode === "replace" ? "replace" : "merge";
      const summary = importPrompts(payload, mode, vaultPath);
      return {
        code: 0,
        stdout: `Imported ${summary.imported} prompt(s) (${summary.skipped} skipped). Total in vault: ${summary.total}\n`,
      };
    }

    case "stats": {
      const { stats } = listPrompts({}, vaultPath);
      if (flags.json) {
        return {
          code: 0,
          stdout: `${JSON.stringify({ vaultPath: getVaultPath(vaultPath), ...stats }, null, 2)}\n`,
        };
      }
      const lines = [
        `Vault Path:     ${getVaultPath(vaultPath)}`,
        `Total Prompts:  ${stats.total} (Favorites: ${stats.favorites}, Versions: ${stats.totalVersions})`,
        `Categories:     ${Object.entries(stats.categories).map(([k, v]) => `${k}(${v})`).join(", ")}`,
        `Target Models:  ${Object.entries(stats.models).map(([k, v]) => `${k}(${v})`).join(", ")}`,
      ];
      return { code: 0, stdout: `${lines.join("\n")}\n` };
    }

    case "mcp": {
      startMcpServer(vaultPath);
      return { code: 0, keepAlive: true };
    }

    default:
      return {
        code: 1,
        stderr: `Unknown command: ${command}\nRun "promptvault --help" for usage.\n`,
      };
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  try {
    const res = runCli(process.argv.slice(2));
    if (res.stdout) process.stdout.write(res.stdout);
    if (res.stderr) process.stderr.write(res.stderr);
    if (!res.keepAlive) process.exit(res.code);
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}
