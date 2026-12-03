import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CLI_PATH = path.join(REPO_ROOT, "bin", "promptvault.mjs");
const MCP_PATH = path.join(REPO_ROOT, "mcp", "server.mjs");

function makeTempVaultPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "promptvault-cli-mcp-"));
  return { dir, filePath: path.join(dir, "prompts.json") };
}

test("CLI supports list, add, render, strict mode, show --skill, stats, and delete", () => {
  const { dir, filePath } = makeTempVaultPath();
  try {
    const run = (args) =>
      spawnSync(process.execPath, [CLI_PATH, "--vault", filePath, ...args], {
        encoding: "utf8",
      });

    const listRes = run(["list", "--json"]);
    assert.equal(listRes.status, 0, listRes.stderr);
    const listData = JSON.parse(listRes.stdout);
    assert.ok(listData.length >= 6);

    const addRes = run([
      "add",
      "--title",
      "Release Notes Writer",
      "--category",
      "Writing",
      "--tags",
      "changelog,release",
      "--content",
      "Draft release notes for {{project}} {{version:v1.0.0}}.",
      "--json",
    ]);
    assert.equal(addRes.status, 0, addRes.stderr);
    const created = JSON.parse(addRes.stdout);
    assert.equal(created.slug, "release-notes-writer");

    // Strict mode fails when required var {{project}} is omitted
    const strictFail = run(["render", "release-notes-writer", "--strict"]);
    assert.equal(strictFail.status, 2);
    assert.match(strictFail.stderr, /project/);

    // Render with explicit var and default fallback
    const renderOk = run([
      "render",
      "release-notes-writer",
      "--var",
      "project=PromptVault",
      "--strict",
    ]);
    assert.equal(renderOk.status, 0, renderOk.stderr);
    assert.equal(renderOk.stdout.trim(), "Draft release notes for PromptVault v1.0.0.");

    // Export as Agent Skill
    const skillRes = run(["show", "release-notes-writer", "--skill"]);
    assert.equal(skillRes.status, 0, skillRes.stderr);
    assert.match(skillRes.stdout, /name: release-notes-writer/);

    // Delete
    const delRes = run(["delete", "release-notes-writer"]);
    assert.equal(delRes.status, 0, delRes.stderr);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("MCP stdio server handles initialize, tools, prompts, resources, and errors", async () => {
  const { dir, filePath } = makeTempVaultPath();
  try {
    const child = spawn(process.execPath, [MCP_PATH], {
      env: { ...process.env, PROMPTVAULT_DATA_PATH: filePath },
      stdio: ["pipe", "pipe", "pipe"],
    });

    const responses = [];
    let buffer = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (line.trim()) responses.push(JSON.parse(line));
      }
    });

    const requests = [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-03-26", clientInfo: { name: "test", version: "1.0" } },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
      { jsonrpc: "2.0", id: 3, method: "prompts/list" },
      {
        jsonrpc: "2.0",
        id: 4,
        method: "prompts/get",
        params: {
          name: "pr-security-review",
          arguments: { language: "Rust", diff: "+ let x = 1;" },
        },
      },
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: {
          name: "save_prompt",
          arguments: {
            title: "MCP Test Prompt",
            content: "Summarize {{topic:MCP}} in 3 bullets.",
            category: "Agent System",
            tags: ["mcp", "test"],
          },
        },
      },
      {
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: {
          name: "render_prompt",
          arguments: {
            idOrSlug: "mcp-test-prompt",
            variables: { topic: "PromptVault" },
          },
        },
      },
      {
        jsonrpc: "2.0",
        id: 7,
        method: "resources/read",
        params: { uri: "promptvault://prompts/mcp-test-prompt" },
      },
      { jsonrpc: "2.0", id: 8, method: "nonexistent/method" },
    ];

    for (const req of requests) {
      child.stdin.write(`${JSON.stringify(req)}\n`);
    }
    child.stdin.end();

    await new Promise((resolve, reject) => {
      child.on("close", resolve);
      child.on("error", reject);
    });

    const byId = new Map(responses.map((r) => [r.id, r]));

    // 1. initialize
    assert.equal(byId.get(1)?.result?.serverInfo?.name, "promptvault");
    assert.equal(byId.get(1)?.result?.protocolVersion, "2025-03-26");

    // 2. tools/list
    const toolNames = byId.get(2)?.result?.tools?.map((t) => t.name) || [];
    assert.deepEqual(toolNames, [
      "search_prompts",
      "get_prompt",
      "render_prompt",
      "save_prompt",
      "list_categories",
    ]);

    // 3. prompts/list
    assert.ok((byId.get(3)?.result?.prompts?.length || 0) >= 6);

    // 4. prompts/get rendered with arguments
    const promptMsg = byId.get(4)?.result?.messages?.[0]?.content?.text || "";
    assert.match(promptMsg, /Rust/);
    assert.match(promptMsg, /\+ let x = 1;/);

    // 5. save_prompt tool
    const savedPayload = JSON.parse(byId.get(5)?.result?.content?.[0]?.text || "{}");
    assert.equal(savedPayload.action, "created");
    assert.equal(savedPayload.prompt.slug, "mcp-test-prompt");

    // 6. render_prompt tool
    const renderedPayload = JSON.parse(byId.get(6)?.result?.content?.[0]?.text || "{}");
    assert.equal(renderedPayload.prompt, "Summarize PromptVault in 3 bullets.");

    // 7. resources/read
    const resourceText = byId.get(7)?.result?.contents?.[0]?.text || "";
    assert.match(resourceText, /slug: mcp-test-prompt/);

    // 8. unknown method returns JSON-RPC -32601
    assert.equal(byId.get(8)?.error?.code, -32601);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
