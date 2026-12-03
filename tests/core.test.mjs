import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  slugify,
  extractVariables,
  renderTemplate,
  estimateTokens,
  computeLineDiff,
  searchPrompts,
  exportPromptAsMarkdown,
  exportPromptAsSkill,
} from "../lib/core.mjs";
import {
  loadVault,
  createPrompt,
  findPrompt,
  updatePrompt,
  deletePrompt,
  importPrompts,
} from "../lib/store.mjs";

function makeTempVaultPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "promptvault-test-"));
  return { dir, filePath: path.join(dir, "prompts.json") };
}

test("slugify normalizes ASCII and CJK titles cleanly", () => {
  assert.equal(slugify("PR Code & Security Review!"), "pr-code-security-review");
  assert.equal(slugify("  SQL 优化器 2.0  "), "sql-优化器-2-0");
  assert.equal(slugify("   "), "untitled-prompt");
});

test("extractVariables preserves order, counts occurrences, and captures defaults", () => {
  const vars = extractVariables(
    "You are auditing {{language:TypeScript}}.",
    "Review {{diff}} for {{language}} in {{service_name:api}}.",
  );
  assert.deepEqual(vars, [
    { name: "language", defaultValue: "TypeScript", occurrences: 2 },
    { name: "diff", defaultValue: undefined, occurrences: 1 },
    { name: "service_name", defaultValue: "api", occurrences: 1 },
  ]);
});

test("renderTemplate substitutes provided values, falls back to defaults, and tracks missing", () => {
  const res = renderTemplate(
    "Lang={{language:Go}}, Target={{service}}, Patch={{diff}}",
    { service: "billing" },
  );
  assert.equal(res.rendered, "Lang=Go, Target=billing, Patch={{diff}}");
  assert.deepEqual(res.missing, ["diff"]);
  assert.deepEqual(res.used, ["language", "service"]);
});

test("estimateTokens handles empty, ASCII, and CJK strings", () => {
  assert.equal(estimateTokens(""), 0);
  assert.ok(estimateTokens("Hello world from PromptVault") >= 5);
  assert.ok(estimateTokens("请帮我分析这段代码的安全漏洞并给出修复补丁") >= 10);
});

test("computeLineDiff detects unchanged, removed, and added lines", () => {
  const diff = computeLineDiff("a\nb\nc", "a\nb2\nc\nd");
  assert.deepEqual(
    diff.map((d) => [d.type, d.text]),
    [
      ["same", "a"],
      ["removed", "b"],
      ["added", "b2"],
      ["same", "c"],
      ["added", "d"],
    ],
  );
});

test("vault store supports seeding, CRUD, versioning, restore, search, and import", () => {
  const { dir, filePath } = makeTempVaultPath();
  try {
    const seeded = loadVault(filePath);
    assert.ok(seeded.length >= 6);
    assert.ok(fs.existsSync(filePath));

    const created = createPrompt(
      {
        title: "API Contract Auditor",
        description: "Audit OpenAPI specs for breaking changes",
        category: "Review",
        model: "Claude",
        tags: ["openapi", "api", "Review"],
        systemPrompt: "Be thorough.",
        content: "Check {{spec}} against {{baseline:v1}}.",
      },
      filePath,
    );
    assert.equal(created.slug, "api-contract-auditor");
    assert.equal(created.currentVersion, 1);
    assert.deepEqual(created.tags, ["openapi", "api", "review"]);

    // Duplicate title creates unique slug
    const second = createPrompt(
      { title: "API Contract Auditor", content: "Second version {{x}}" },
      filePath,
    );
    assert.equal(second.slug, "api-contract-auditor-2");

    // Update content snapshots v2
    const updated = updatePrompt(
      created.slug,
      {
        content: "Check {{spec}} strictly against {{baseline:v2}} and list breaking diffs.",
        versionNote: "Added breaking diffs requirement",
      },
      filePath,
    );
    assert.equal(updated.currentVersion, 2);
    assert.equal(updated.versions.length, 2);

    // Restore v1 creates v3 matching v1 content
    const restored = updatePrompt(created.id, { restoreVersion: 1 }, filePath);
    assert.equal(restored.currentVersion, 3);
    assert.equal(restored.content, "Check {{spec}} against {{baseline:v1}}.");

    // Search and export checks
    const matches = searchPrompts(loadVault(filePath), {
      query: "openapi",
      category: "Review",
    });
    assert.equal(matches.length, 1);
    assert.equal(matches[0].id, created.id);

    const md = exportPromptAsMarkdown(restored);
    assert.match(md, /slug: api-contract-auditor/);
    assert.match(md, /## Prompt Template/);

    const skill = exportPromptAsSkill(restored);
    assert.match(skill, /name: api-contract-auditor/);
    assert.match(skill, /## Expected Inputs/);

    // Import merge
    const summary = importPrompts(
      [{ title: "Imported Prompt", content: "Hello {{name}}" }],
      "merge",
      filePath,
    );
    assert.equal(summary.imported, 1);
    assert.ok(findPrompt("imported-prompt", filePath));

    // Delete
    const deleted = deletePrompt(second.id, filePath);
    assert.equal(deleted.id, second.id);
    assert.equal(findPrompt(second.id, filePath), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
