/**
 * PromptVault Core Engine (zero external dependencies).
 * Shared across Next.js App Router, CLI, and stdio MCP server.
 */

export const DEFAULT_CATEGORIES = [
  "Coding",
  "Review",
  "Agent System",
  "SQL & Data",
  "Writing",
  "Analysis",
];

export const DEFAULT_MODELS = [
  "Any",
  "Claude",
  "GPT",
  "Gemini",
  "Qwen",
  "DeepSeek",
];

const VARIABLE_PATTERN = /\{\{\s*([a-zA-Z0-9_.-]+)(?:\s*:\s*([^}]*?))?\s*\}\}/g;

/**
 * Create a clean URL/CLI/MCP-safe slug from any title.
 */
export function slugify(input) {
  const normalized = String(input ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "untitled-prompt";
}

/**
 * Extract unique {{variable}} and {{variable:default}} placeholders in order of appearance.
 */
export function extractVariables(...texts) {
  const seen = new Map();
  for (const text of texts) {
    if (!text) continue;
    const source = String(text);
    VARIABLE_PATTERN.lastIndex = 0;
    let match;
    while ((match = VARIABLE_PATTERN.exec(source)) !== null) {
      const name = match[1];
      const rawDefault = match[2] !== undefined ? match[2].trim() : undefined;
      if (!seen.has(name)) {
        seen.set(name, {
          name,
          defaultValue: rawDefault && rawDefault.length > 0 ? rawDefault : undefined,
          occurrences: 1,
        });
      } else {
        const existing = seen.get(name);
        existing.occurrences += 1;
        if (!existing.defaultValue && rawDefault && rawDefault.length > 0) {
          existing.defaultValue = rawDefault;
        }
      }
    }
  }
  return Array.from(seen.values());
}

/**
 * Render a prompt template by substituting {{variable}} and {{variable:default}}.
 * Returns rendered text along with missing variable names (no value & no default).
 */
export function renderTemplate(template, values = {}) {
  const source = String(template ?? "");
  const missing = new Set();
  const used = new Set();

  const rendered = source.replace(VARIABLE_PATTERN, (fullMatch, name, rawDefault) => {
    const provided = values[name];
    if (provided !== undefined && provided !== null && String(provided).length > 0) {
      used.add(name);
      return String(provided);
    }
    const fallback = rawDefault !== undefined ? rawDefault.trim() : "";
    if (fallback.length > 0) {
      used.add(name);
      return fallback;
    }
    missing.add(name);
    return fullMatch;
  });

  return {
    rendered,
    missing: Array.from(missing),
    used: Array.from(used),
  };
}

/**
 * Bilingual (Latin + CJK + code) token count heuristic.
 */
export function estimateTokens(text) {
  const s = String(text ?? "");
  if (!s.trim()) return 0;
  const cjkMatches = s.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjkLength = s.length - cjkCount;
  return Math.max(1, Math.ceil(cjkCount * 0.75 + nonCjkLength / 4));
}

/**
 * Compute an LCS-based line-by-line diff between two strings.
 */
export function computeLineDiff(oldText, newText) {
  const a = String(oldText ?? "").replace(/\r\n/g, "\n").split("\n");
  const b = String(newText ?? "").replace(/\r\n/g, "\n").split("\n");
  const m = a.length;
  const n = b.length;

  // Build DP table for LCS lengths
  const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const diff = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      diff.push({ type: "same", lineOld: i + 1, lineNew: j + 1, text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      diff.push({ type: "removed", lineOld: i + 1, lineNew: null, text: a[i] });
      i += 1;
    } else {
      diff.push({ type: "added", lineOld: null, lineNew: j + 1, text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    diff.push({ type: "removed", lineOld: i + 1, lineNew: null, text: a[i] });
    i += 1;
  }
  while (j < n) {
    diff.push({ type: "added", lineOld: null, lineNew: j + 1, text: b[j] });
    j += 1;
  }

  return diff;
}

/**
 * Filter and rank prompts by full-text relevance, category, tag, model, and favorite flag.
 */
export function searchPrompts(prompts, filters = {}) {
  const {
    query = "",
    category = "",
    tag = "",
    model = "",
    favoritesOnly = false,
  } = filters;

  const q = String(query ?? "").trim().toLowerCase();
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const catFilter = String(category ?? "").trim().toLowerCase();
  const tagFilter = String(tag ?? "").trim().toLowerCase();
  const modelFilter = String(model ?? "").trim().toLowerCase();

  const scored = [];

  for (const prompt of prompts) {
    if (favoritesOnly && !prompt.favorite) continue;
    if (catFilter && catFilter !== "all" && prompt.category.toLowerCase() !== catFilter) {
      continue;
    }
    if (tagFilter && !prompt.tags.some((t) => t.toLowerCase() === tagFilter)) {
      continue;
    }
    if (modelFilter && modelFilter !== "all" && prompt.model.toLowerCase() !== modelFilter) {
      continue;
    }

    let score = 0;
    if (terms.length > 0) {
      const title = prompt.title.toLowerCase();
      const slug = prompt.slug.toLowerCase();
      const desc = prompt.description.toLowerCase();
      const cat = prompt.category.toLowerCase();
      const tagsText = prompt.tags.join(" ").toLowerCase();
      const body = `${prompt.systemPrompt}\n${prompt.content}`.toLowerCase();

      let matchedAll = true;
      for (const term of terms) {
        let termScore = 0;
        if (title.includes(term)) termScore += 10;
        if (slug.includes(term)) termScore += 8;
        if (tagsText.includes(term)) termScore += 6;
        if (desc.includes(term)) termScore += 4;
        if (cat.includes(term)) termScore += 3;
        if (body.includes(term)) termScore += 2;
        if (termScore === 0) {
          matchedAll = false;
          break;
        }
        score += termScore;
      }
      if (!matchedAll) continue;
    }

    scored.push({ prompt, score });
  }

  scored.sort((a, b) => {
    if (terms.length > 0 && b.score !== a.score) return b.score - a.score;
    if (a.prompt.favorite !== b.prompt.favorite) return a.prompt.favorite ? -1 : 1;
    return b.prompt.updatedAt.localeCompare(a.prompt.updatedAt);
  });

  return scored.map((entry) => entry.prompt);
}

/**
 * Compute aggregate stats for the sidebar and dashboard.
 */
export function computeVaultStats(prompts) {
  const categories = {};
  const tags = {};
  const models = {};
  let favorites = 0;
  let totalVersions = 0;

  for (const p of prompts) {
    categories[p.category] = (categories[p.category] || 0) + 1;
    models[p.model] = (models[p.model] || 0) + 1;
    for (const t of p.tags) {
      tags[t] = (tags[t] || 0) + 1;
    }
    if (p.favorite) favorites += 1;
    totalVersions += Array.isArray(p.versions) ? p.versions.length : 1;
  }

  return {
    total: prompts.length,
    favorites,
    totalVersions,
    categories,
    tags,
    models,
  };
}

function yamlEscape(str) {
  const s = String(str ?? "").replace(/\r?\n/g, " ").trim();
  if (/[:#[\]{}&*!|>'"%@`]/.test(s) || s.length === 0) {
    return JSON.stringify(s);
  }
  return s;
}

/**
 * Export a single prompt to Markdown with YAML frontmatter (.prompt.md).
 */
export function exportPromptAsMarkdown(prompt) {
  const vars = extractVariables(prompt.systemPrompt, prompt.content);
  const lines = [
    "---",
    `id: ${yamlEscape(prompt.id)}`,
    `slug: ${yamlEscape(prompt.slug)}`,
    `title: ${yamlEscape(prompt.title)}`,
    `description: ${yamlEscape(prompt.description)}`,
    `category: ${yamlEscape(prompt.category)}`,
    `model: ${yamlEscape(prompt.model)}`,
    `version: ${prompt.currentVersion}`,
    `tags: [${prompt.tags.map(yamlEscape).join(", ")}]`,
  ];
  if (vars.length > 0) {
    lines.push("variables:");
    for (const v of vars) {
      const def = v.defaultValue ? ` (default: ${v.defaultValue})` : "";
      lines.push(`  - ${v.name}${def}`);
    }
  }
  lines.push("---", "", `# ${prompt.title}`, "");
  if (prompt.description) {
    lines.push(prompt.description, "");
  }
  if (prompt.systemPrompt && prompt.systemPrompt.trim()) {
    lines.push("## System Prompt", "", prompt.systemPrompt.trim(), "");
  }
  lines.push("## Prompt Template", "", prompt.content.trim(), "");
  return lines.join("\n");
}

/**
 * Export a single prompt as an Agent Skill (SKILL.md) compatible with modern coding agents.
 */
export function exportPromptAsSkill(prompt) {
  const vars = extractVariables(prompt.systemPrompt, prompt.content);
  const lines = [
    "---",
    `name: ${prompt.slug}`,
    `description: ${yamlEscape(prompt.description || prompt.title)}`,
    "---",
    "",
    `# ${prompt.title}`,
    "",
    "## Role & Instructions",
    "",
    prompt.systemPrompt?.trim() || "Follow the structured workflow below carefully.",
    "",
  ];
  if (vars.length > 0) {
    lines.push("## Expected Inputs", "");
    for (const v of vars) {
      lines.push(
        `- \`${v.name}\`${v.defaultValue ? ` (default: \`${v.defaultValue}\`)` : " (required)"}`,
      );
    }
    lines.push("");
  }
  lines.push("## Prompt Workflow", "", prompt.content.trim(), "");
  return lines.join("\n");
}

/**
 * Curated starter prompts (generic AI & software engineering workflows).
 */
export function createStarterPrompts() {
  const now = "2026-12-03T00:00:00.000Z";
  const make = ({
    id,
    slug,
    title,
    description,
    category,
    tags,
    model,
    systemPrompt,
    content,
    favorite = false,
  }) => ({
    id,
    slug,
    title,
    description,
    category,
    tags,
    model,
    systemPrompt,
    content,
    favorite,
    usageCount: 0,
    currentVersion: 1,
    versions: [
      {
        version: 1,
        systemPrompt,
        content,
        note: "Initial curated template",
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  });

  return [
    make({
      id: "pv-pr-security-review",
      slug: "pr-security-review",
      title: "PR Code & Security Review",
      description:
        "Audit a pull request diff for correctness, edge cases, OWASP security flaws, and maintainability.",
      category: "Review",
      tags: ["code-review", "security", "owasp"],
      model: "Claude",
      favorite: true,
      systemPrompt:
        "You are a staff security-focused engineer conducting a strict, constructive pull request review. Prioritize concrete bugs, injection/auth flaws, race conditions, and silent failures over style nitpicks.",
      content: `Review the following {{language:TypeScript}} diff for {{service_name:the application}}.

## Review Checklist
1. **Correctness & Edge Cases**: null/undefined handling, boundary values, async race conditions.
2. **Security**: input validation, auth/permission checks, secret exposure, injection risks.
3. **Performance & Reliability**: N+1 queries, unbounded loops, missing error boundaries.

## Output Format
Group findings by severity (\`Critical\`, \`Warning\`, \`Suggestion\`) with exact file/line references and a minimal patch for each issue.

## Diff
\`\`\`diff
{{diff}}
\`\`\``,
    }),
    make({
      id: "pv-root-cause-debugger",
      slug: "root-cause-debugger",
      title: "Systematic Root Cause Debugger",
      description:
        "Triage production or build failures with ranked hypotheses and minimal verification commands.",
      category: "Coding",
      tags: ["debugging", "troubleshooting", "incident"],
      model: "Any",
      favorite: true,
      systemPrompt:
        "You are a pragmatic debugging specialist. Never guess blindly—separate verified facts from hypotheses, rank root causes by probability, and propose the smallest read-only check to confirm each hypothesis.",
      content: `Diagnose this {{stack:Next.js / Node.js}} failure.

### Observed Error / Stack Trace
\`\`\`
{{error_log}}
\`\`\`

### Recent Changes & Environment
{{context:No recent dependency changes reported}}

### Deliverable
1. Top 3 ranked root-cause hypotheses with reasoning.
2. Exact diagnostic command or assertion to confirm or rule out each hypothesis.
3. Minimal, safe fix + regression test plan once confirmed.`,
    }),
    make({
      id: "pv-mcp-tool-spec",
      slug: "mcp-tool-spec",
      title: "MCP Tool & Agent Skill Designer",
      description:
        "Design clean JSON Schema tool definitions, error contracts, and usage guardrails for MCP servers or Agent Skills.",
      category: "Agent System",
      tags: ["mcp", "agent-skills", "json-schema"],
      model: "Claude",
      favorite: true,
      systemPrompt:
        "You are an AI tooling architect specializing in Model Context Protocol (MCP) servers and Agent Skills. Design minimal, composable, strongly-typed interfaces with bounded outputs and clear failure modes.",
      content: `Design an MCP tool specification for \`{{tool_name}}\`.

- **Goal**: {{goal}}
- **Safety Constraints**: {{constraints:Read-only by default, bounded output under 8KB, no secret leakage}}
- **Target Runtime**: {{runtime:Node.js ESM over stdio}}

Produce:
1. Tool \`name\`, concise \`description\`, and strict JSON Schema \`inputSchema\`.
2. Structured output shape (success + typed error cases).
3. Three concrete invocation examples (happy path, invalid input, empty result).`,
    }),
    make({
      id: "pv-sql-optimizer",
      slug: "sql-query-optimizer",
      title: "SQL Query & Index Optimizer",
      description:
        "Rewrite slow analytical or transactional SQL queries and propose covering indexes with trade-off notes.",
      category: "SQL & Data",
      tags: ["sql", "database", "performance"],
      model: "DeepSeek",
      systemPrompt:
        "You are a database performance engineer. Preserve exact query semantics (including NULL handling and duplicate row behavior) while eliminating full scans, redundant subqueries, and non-sargable predicates.",
      content: `Optimize the following {{dialect:PostgreSQL}} query.

### Table Schema & Approximate Row Counts
\`\`\`sql
{{schema}}
\`\`\`

### Current Query
\`\`\`sql
{{query}}
\`\`\`

### Requirements
1. Identify bottlenecks in execution order and predicate pushdown.
2. Provide an optimized SQL rewrite with guaranteed semantic equivalence.
3. Recommend exact \`CREATE INDEX\` statements and explain write-amplification trade-offs.`,
    }),
    make({
      id: "pv-rfc-design-doc",
      slug: "rfc-design-doc",
      title: "Engineering RFC & Architecture Doc",
      description:
        "Draft a concise technical RFC with non-goals, API contracts, failure modes, and rollout plan.",
      category: "Writing",
      tags: ["rfc", "architecture", "documentation"],
      model: "GPT",
      systemPrompt:
        "You write crisp, decision-oriented engineering RFCs. Avoid fluff; surface trade-offs, invariants, failure modes, and rollback paths explicitly.",
      content: `Draft an engineering RFC for **{{feature_name}}**.

- **Problem Statement**: {{problem_statement}}
- **Expected Scale**: {{scale:10k requests/minute}}
- **Key Constraints**: {{constraints:Zero-downtime rollout, backward-compatible API}}

Include sections: Context & Goals, Non-Goals, Proposed Architecture, Data & API Contracts, Alternatives Considered, Security & Failure Modes, and Rollout / Rollback Plan.`,
    }),
    make({
      id: "pv-edge-case-tests",
      slug: "edge-case-tests",
      title: "Edge-Case Unit Test Generator",
      description:
        "Generate focused unit tests covering happy paths, boundary conditions, and malformed inputs.",
      category: "Coding",
      tags: ["testing", "tdd", "quality"],
      model: "Qwen",
      systemPrompt:
        "You write deterministic, readable unit tests with zero flaky timers or network dependencies. Test behavior and invariants rather than private implementation details.",
      content: `Write comprehensive unit tests using \`{{framework:node:test}}\` for the code below.

### Source Code
\`\`\`{{language:typescript}}
{{code}}
\`\`\`

Cover:
1. Standard happy-path behavior.
2. Boundary inputs (empty values, unicode/CJK, duplicates, max limits).
3. Error paths and invalid input rejection.`,
    }),
  ];
}
