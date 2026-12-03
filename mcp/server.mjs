#!/usr/bin/env node
/**
 * PromptVault stdio Model Context Protocol (MCP) Server
 * Zero external dependencies — standard JSON-RPC 2.0 over stdio.
 *
 * Exposes saved prompts as:
 * - MCP Tools (search_prompts, get_prompt, render_prompt, save_prompt, list_categories)
 * - MCP Prompts (every vault prompt with {{variables}} mapped to prompt arguments)
 * - MCP Resources (promptvault://prompts catalog & promptvault://prompts/<slug>)
 */

import readline from "node:readline";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  extractVariables,
  renderTemplate,
  estimateTokens,
  exportPromptAsMarkdown,
} from "../lib/core.mjs";
import {
  listPrompts,
  findPrompt,
  createPrompt,
  updatePrompt,
} from "../lib/store.mjs";

export const SERVER_INFO = {
  name: "promptvault",
  version: "1.0.0",
};

const SUPPORTED_PROTOCOLS = new Set(["2025-03-26", "2024-11-05"]);

const TOOL_DEFINITIONS = [
  {
    name: "search_prompts",
    description:
      "Search saved prompts in PromptVault by keyword, category, tag, or target model.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Full-text search query across title, slug, tags, description, and body.",
        },
        category: {
          type: "string",
          description: "Optional category filter (e.g. Coding, Review, Agent System, SQL & Data).",
        },
        tag: {
          type: "string",
          description: "Optional tag filter (e.g. security, mcp, debugging).",
        },
        model: {
          type: "string",
          description: "Optional target model filter (e.g. Claude, GPT, Gemini, Qwen, DeepSeek).",
        },
        limit: {
          type: "number",
          description: "Maximum number of results to return (default 10, max 50).",
        },
      },
    },
  },
  {
    name: "get_prompt",
    description:
      "Fetch full details of a prompt by its id or slug, including extracted {{variables}} and version metadata.",
    inputSchema: {
      type: "object",
      properties: {
        idOrSlug: {
          type: "string",
          description: "Prompt ID (e.g. pv-pr-security-review) or slug (e.g. pr-security-review).",
        },
      },
      required: ["idOrSlug"],
    },
  },
  {
    name: "render_prompt",
    description:
      "Render a PromptVault template by substituting {{variable}} and {{variable:default}} placeholders.",
    inputSchema: {
      type: "object",
      properties: {
        idOrSlug: {
          type: "string",
          description: "Prompt ID or slug.",
        },
        variables: {
          type: "object",
          description: "Key-value map of variable values to interpolate.",
          additionalProperties: { type: "string" },
        },
        includeSystem: {
          type: "boolean",
          description: "Whether to include the rendered system prompt alongside the user prompt (default true).",
        },
      },
      required: ["idOrSlug"],
    },
  },
  {
    name: "save_prompt",
    description:
      "Create a new prompt or update an existing prompt (automatically recording a version snapshot).",
    inputSchema: {
      type: "object",
      properties: {
        idOrSlug: {
          type: "string",
          description: "If provided and found, updates the existing prompt and appends a new version.",
        },
        title: {
          type: "string",
          description: "Prompt title (required when creating a new prompt).",
        },
        content: {
          type: "string",
          description: "Main prompt template body supporting {{var}} and {{var:default}}.",
        },
        systemPrompt: {
          type: "string",
          description: "Optional system instruction paired with the prompt.",
        },
        description: {
          type: "string",
          description: "Short summary of when to use this prompt.",
        },
        category: {
          type: "string",
          description: "Category name (default: Coding).",
        },
        tags: {
          type: "array",
          items: { type: "string" },
          description: "List of tags for discovery.",
        },
        model: {
          type: "string",
          description: "Recommended target model (default: Any).",
        },
        versionNote: {
          type: "string",
          description: "Commit-style note describing what changed in this revision.",
        },
      },
    },
  },
  {
    name: "list_categories",
    description:
      "List vault summary statistics including counts per category, tag, and target model.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

function jsonRpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcError(id, code, message, data) {
  const err = { code, message };
  if (data !== undefined) err.data = data;
  return { jsonrpc: "2.0", id, error: err };
}

function toolText(payload, isError = false) {
  const text = typeof payload === "string" ? payload : JSON.stringify(payload, null, 2);
  return {
    content: [{ type: "text", text }],
    ...(isError ? { isError: true } : {}),
  };
}

function handleToolCall(name, args = {}, vaultPath) {
  switch (name) {
    case "search_prompts": {
      const limit = Math.min(50, Math.max(1, Number(args.limit) || 10));
      const { prompts, stats } = listPrompts(
        {
          query: args.query,
          category: args.category,
          tag: args.tag,
          model: args.model,
        },
        vaultPath,
      );
      const items = prompts.slice(0, limit).map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        description: p.description,
        category: p.category,
        tags: p.tags,
        model: p.model,
        version: p.currentVersion,
        variables: extractVariables(p.systemPrompt, p.content),
      }));
      return toolText({ count: items.length, totalVaultPrompts: stats.total, items });
    }

    case "get_prompt": {
      if (!args.idOrSlug) {
        return toolText("Missing required argument: idOrSlug", true);
      }
      const prompt = findPrompt(args.idOrSlug, vaultPath);
      if (!prompt) {
        return toolText(`Prompt not found: ${args.idOrSlug}`, true);
      }
      return toolText({
        ...prompt,
        variables: extractVariables(prompt.systemPrompt, prompt.content),
        estimatedTokens: estimateTokens(`${prompt.systemPrompt}\n${prompt.content}`),
      });
    }

    case "render_prompt": {
      if (!args.idOrSlug) {
        return toolText("Missing required argument: idOrSlug", true);
      }
      const prompt = findPrompt(args.idOrSlug, vaultPath);
      if (!prompt) {
        return toolText(`Prompt not found: ${args.idOrSlug}`, true);
      }
      const vars = args.variables && typeof args.variables === "object" ? args.variables : {};
      const renderedSystem = renderTemplate(prompt.systemPrompt, vars);
      const renderedUser = renderTemplate(prompt.content, vars);
      const missing = Array.from(new Set([...renderedSystem.missing, ...renderedUser.missing]));
      const includeSystem = args.includeSystem !== false;

      updatePrompt(prompt.id, { incrementUsage: true }, vaultPath);

      const combined =
        includeSystem && renderedSystem.rendered.trim()
          ? `[System]\n${renderedSystem.rendered.trim()}\n\n[User]\n${renderedUser.rendered.trim()}`
          : renderedUser.rendered.trim();

      return toolText({
        slug: prompt.slug,
        title: prompt.title,
        version: prompt.currentVersion,
        systemPrompt: includeSystem ? renderedSystem.rendered : undefined,
        prompt: renderedUser.rendered,
        combined,
        missingVariables: missing,
        estimatedTokens: estimateTokens(combined),
      });
    }

    case "save_prompt": {
      try {
        if (args.idOrSlug) {
          const existing = findPrompt(args.idOrSlug, vaultPath);
          if (existing) {
            const updated = updatePrompt(
              existing.id,
              {
                title: args.title,
                content: args.content,
                systemPrompt: args.systemPrompt,
                description: args.description,
                category: args.category,
                tags: args.tags,
                model: args.model,
                versionNote: args.versionNote || "Updated via MCP",
              },
              vaultPath,
            );
            return toolText({ action: "updated", prompt: updated });
          }
        }
        const created = createPrompt(
          {
            title: args.title,
            content: args.content,
            systemPrompt: args.systemPrompt,
            description: args.description,
            category: args.category,
            tags: args.tags,
            model: args.model,
            versionNote: args.versionNote || "Created via MCP",
          },
          vaultPath,
        );
        return toolText({ action: "created", prompt: created });
      } catch (err) {
        return toolText(err instanceof Error ? err.message : String(err), true);
      }
    }

    case "list_categories": {
      const { stats } = listPrompts({}, vaultPath);
      return toolText(stats);
    }

    default:
      return toolText(`Unknown tool: ${name}`, true);
  }
}

/**
 * Pure JSON-RPC dispatcher for PromptVault MCP requests.
 * Returns a response object, or null for notifications that expect no reply.
 */
export function handleJsonRpcMessage(message, vaultPath) {
  if (!message || typeof message !== "object" || message.jsonrpc !== "2.0") {
    return jsonRpcError(message?.id ?? null, -32600, "Invalid JSON-RPC 2.0 request");
  }

  const { id, method, params = {} } = message;
  const isNotification = id === undefined || id === null;

  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return null;
  }

  try {
    switch (method) {
      case "initialize": {
        const requested = params?.protocolVersion;
        const protocolVersion = SUPPORTED_PROTOCOLS.has(requested)
          ? requested
          : "2024-11-05";
        return jsonRpcResult(id, {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
            prompts: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: SERVER_INFO,
        });
      }

      case "ping":
        return jsonRpcResult(id, {});

      case "tools/list":
        return jsonRpcResult(id, { tools: TOOL_DEFINITIONS });

      case "tools/call": {
        const result = handleToolCall(params?.name, params?.arguments, vaultPath);
        return jsonRpcResult(id, result);
      }

      case "prompts/list": {
        const { prompts } = listPrompts({}, vaultPath);
        return jsonRpcResult(id, {
          prompts: prompts.map((p) => ({
            name: p.slug,
            description: p.description || p.title,
            arguments: extractVariables(p.systemPrompt, p.content).map((v) => ({
              name: v.name,
              description: v.defaultValue
                ? `Default: ${v.defaultValue}`
                : `Value for {{${v.name}}}`,
              required: !v.defaultValue,
            })),
          })),
        });
      }

      case "prompts/get": {
        const name = params?.name;
        const prompt = findPrompt(name, vaultPath);
        if (!prompt) {
          return jsonRpcError(id, -32602, `Prompt not found: ${name}`);
        }
        const args = params?.arguments && typeof params.arguments === "object"
          ? params.arguments
          : {};
        const sys = renderTemplate(prompt.systemPrompt, args).rendered.trim();
        const usr = renderTemplate(prompt.content, args).rendered.trim();
        const messages = [];
        if (sys) {
          messages.push({
            role: "user",
            content: { type: "text", text: `System Instruction:\n${sys}\n\n---\n\n${usr}` },
          });
        } else {
          messages.push({
            role: "user",
            content: { type: "text", text: usr },
          });
        }
        return jsonRpcResult(id, {
          description: prompt.description || prompt.title,
          messages,
        });
      }

      case "resources/list": {
        const { prompts } = listPrompts({}, vaultPath);
        const resources = [
          {
            uri: "promptvault://prompts",
            name: "PromptVault Catalog",
            description: "JSON index of all prompts stored in PromptVault.",
            mimeType: "application/json",
          },
          ...prompts.map((p) => ({
            uri: `promptvault://prompts/${p.slug}`,
            name: p.title,
            description: p.description || `${p.category} prompt template`,
            mimeType: "text/markdown",
          })),
        ];
        return jsonRpcResult(id, { resources });
      }

      case "resources/read": {
        const uri = String(params?.uri ?? "");
        if (uri === "promptvault://prompts") {
          const { prompts, stats } = listPrompts({}, vaultPath);
          return jsonRpcResult(id, {
            contents: [
              {
                uri,
                mimeType: "application/json",
                text: JSON.stringify({ stats, prompts }, null, 2),
              },
            ],
          });
        }
        const prefix = "promptvault://prompts/";
        if (uri.startsWith(prefix)) {
          const slug = uri.slice(prefix.length);
          const prompt = findPrompt(slug, vaultPath);
          if (!prompt) {
            return jsonRpcError(id, -32602, `Resource not found: ${uri}`);
          }
          return jsonRpcResult(id, {
            contents: [
              {
                uri,
                mimeType: "text/markdown",
                text: exportPromptAsMarkdown(prompt),
              },
            ],
          });
        }
        return jsonRpcError(id, -32602, `Unsupported resource URI: ${uri}`);
      }

      default:
        if (isNotification) return null;
        return jsonRpcError(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    if (isNotification) return null;
    return jsonRpcError(
      id,
      -32603,
      err instanceof Error ? err.message : "Internal server error",
    );
  }
}

export function startMcpServer(vaultPath) {
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on("line", (rawLine) => {
    const line = rawLine.trim();
    if (!line) return;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      const errResp = jsonRpcError(null, -32700, "Parse error: invalid JSON");
      process.stdout.write(`${JSON.stringify(errResp)}\n`);
      return;
    }

    const response = handleJsonRpcMessage(parsed, vaultPath);
    if (response) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  });

  process.stderr.write(
    `[PromptVault MCP] Ready over stdio (v${SERVER_INFO.version})\n`,
  );
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  startMcpServer();
}
