import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  createStarterPrompts,
  searchPrompts,
  computeVaultStats,
  slugify,
} from "./core.mjs";

const VAULT_SCHEMA_VERSION = 1;

/**
 * Resolve the vault storage path.
 * Supports overriding via PROMPTVAULT_DATA_PATH (great for CLI, MCP, and tests).
 */
export function getVaultPath(customPath) {
  if (customPath) return path.resolve(customPath);
  if (process.env.PROMPTVAULT_DATA_PATH) {
    return path.resolve(process.env.PROMPTVAULT_DATA_PATH);
  }
  return path.join(process.cwd(), "data", "prompts.json");
}

function normalizeTags(rawTags) {
  const list = Array.isArray(rawTags)
    ? rawTags
    : typeof rawTags === "string"
      ? rawTags.split(",")
      : [];
  const seen = new Set();
  const result = [];
  for (const item of list) {
    const clean = String(item ?? "").trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
  }
  return result.slice(0, 12);
}

function ensureUniqueSlug(desiredSlug, prompts, excludeId = null) {
  const base = slugify(desiredSlug);
  const existing = new Set(
    prompts.filter((p) => p.id !== excludeId).map((p) => p.slug.toLowerCase()),
  );
  if (!existing.has(base)) return base;
  let counter = 2;
  while (existing.has(`${base}-${counter}`)) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

function sanitizePromptRecord(raw, fallbackNow) {
  const title = String(raw?.title ?? "").trim();
  const content = String(raw?.content ?? "").trim();
  if (!title || !content) return null;

  const createdAt =
    typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : fallbackNow;
  const updatedAt =
    typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : createdAt;
  const systemPrompt = String(raw.systemPrompt ?? "");

  const versions =
    Array.isArray(raw.versions) && raw.versions.length > 0
      ? raw.versions.map((v, idx) => ({
          version: Number(v.version) || idx + 1,
          systemPrompt: String(v.systemPrompt ?? ""),
          content: String(v.content ?? content),
          note: String(v.note ?? "Revision").slice(0, 200),
          createdAt: typeof v.createdAt === "string" && v.createdAt ? v.createdAt : updatedAt,
        }))
      : [
          {
            version: 1,
            systemPrompt,
            content,
            note: "Imported version",
            createdAt,
          },
        ];

  const currentVersion =
    Number(raw.currentVersion) || versions[versions.length - 1].version;

  return {
    id:
      typeof raw.id === "string" && raw.id.trim()
        ? raw.id.trim()
        : `pv-${crypto.randomUUID().slice(0, 8)}`,
    slug: slugify(raw.slug || title),
    title: title.slice(0, 140),
    description: String(raw.description ?? "").trim().slice(0, 400),
    category: String(raw.category ?? "Coding").trim().slice(0, 60) || "Coding",
    tags: normalizeTags(raw.tags),
    model: String(raw.model ?? "Any").trim().slice(0, 40) || "Any",
    systemPrompt,
    content,
    favorite: Boolean(raw.favorite),
    usageCount: Math.max(0, Number(raw.usageCount) || 0),
    currentVersion,
    versions,
    createdAt,
    updatedAt,
  };
}

function writeVaultAtomic(filePath, prompts) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const payload = JSON.stringify(
    {
      schemaVersion: VAULT_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
      prompts,
    },
    null,
    2,
  );
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, payload, "utf8");
  fs.renameSync(tmpPath, filePath);
}

/**
 * Load all prompts from disk, seeding starter prompts if the vault file does not yet exist.
 */
export function loadVault(customPath) {
  const filePath = getVaultPath(customPath);
  if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
    const starters = createStarterPrompts();
    writeVaultAtomic(filePath, starters);
    return starters;
  }

  const rawText = fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf8");
  const parsed = JSON.parse(rawText);
  const list = Array.isArray(parsed) ? parsed : parsed?.prompts;
  if (!Array.isArray(list)) {
    throw new Error(`Invalid PromptVault data file format at ${filePath}`);
  }
  const now = new Date().toISOString();
  return list.map((item) => sanitizePromptRecord(item, now)).filter(Boolean);
}

export function listPrompts(filters = {}, customPath) {
  const all = loadVault(customPath);
  const filtered = searchPrompts(all, filters);
  const stats = computeVaultStats(all);
  return { prompts: filtered, stats, totalAll: all.length };
}

export function findPrompt(idOrSlug, customPath) {
  const target = String(idOrSlug ?? "").trim().toLowerCase();
  if (!target) return null;
  const all = loadVault(customPath);
  return (
    all.find(
      (p) => p.id.toLowerCase() === target || p.slug.toLowerCase() === target,
    ) || null
  );
}

export function createPrompt(input, customPath) {
  const title = String(input?.title ?? "").trim();
  const content = String(input?.content ?? "").trim();
  if (!title) throw new Error("Prompt title is required.");
  if (!content) throw new Error("Prompt content is required.");

  const filePath = getVaultPath(customPath);
  const all = loadVault(filePath);
  const now = new Date().toISOString();
  const slug = ensureUniqueSlug(input.slug || title, all);
  const systemPrompt = String(input.systemPrompt ?? "");

  const record = {
    id: `pv-${crypto.randomUUID().slice(0, 8)}`,
    slug,
    title: title.slice(0, 140),
    description: String(input.description ?? "").trim().slice(0, 400),
    category: String(input.category ?? "Coding").trim().slice(0, 60) || "Coding",
    tags: normalizeTags(input.tags),
    model: String(input.model ?? "Any").trim().slice(0, 40) || "Any",
    systemPrompt,
    content,
    favorite: Boolean(input.favorite),
    usageCount: 0,
    currentVersion: 1,
    versions: [
      {
        version: 1,
        systemPrompt,
        content,
        note: String(input.versionNote ?? "Initial version").trim().slice(0, 200) || "Initial version",
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  all.unshift(record);
  writeVaultAtomic(filePath, all);
  return record;
}

export function updatePrompt(idOrSlug, patch, customPath) {
  const filePath = getVaultPath(customPath);
  const all = loadVault(filePath);
  const target = String(idOrSlug ?? "").trim().toLowerCase();
  const idx = all.findIndex(
    (p) => p.id.toLowerCase() === target || p.slug.toLowerCase() === target,
  );
  if (idx === -1) return null;

  const current = all[idx];
  const now = new Date().toISOString();

  // Restore an earlier version if requested
  if (patch.restoreVersion !== undefined) {
    const versionNum = Number(patch.restoreVersion);
    const snap = current.versions.find((v) => v.version === versionNum);
    if (!snap) {
      throw new Error(`Version v${versionNum} not found for prompt "${current.slug}".`);
    }
    const nextVersion =
      Math.max(...current.versions.map((v) => v.version), current.currentVersion) + 1;
    const restored = {
      ...current,
      systemPrompt: snap.systemPrompt,
      content: snap.content,
      currentVersion: nextVersion,
      versions: [
        ...current.versions,
        {
          version: nextVersion,
          systemPrompt: snap.systemPrompt,
          content: snap.content,
          note: `Restored from v${versionNum}`,
          createdAt: now,
        },
      ],
      updatedAt: now,
    };
    all[idx] = restored;
    writeVaultAtomic(filePath, all);
    return restored;
  }

  const nextTitle =
    patch.title !== undefined ? String(patch.title).trim() : current.title;
  const nextContent =
    patch.content !== undefined ? String(patch.content).trim() : current.content;
  if (!nextTitle) throw new Error("Prompt title cannot be empty.");
  if (!nextContent) throw new Error("Prompt content cannot be empty.");

  const nextSystemPrompt =
    patch.systemPrompt !== undefined ? String(patch.systemPrompt) : current.systemPrompt;

  const contentChanged =
    nextContent !== current.content || nextSystemPrompt !== current.systemPrompt;

  let nextVersions = current.versions;
  let nextCurrentVersion = current.currentVersion;
  if (contentChanged) {
    nextCurrentVersion =
      Math.max(...current.versions.map((v) => v.version), current.currentVersion) + 1;
    nextVersions = [
      ...current.versions,
      {
        version: nextCurrentVersion,
        systemPrompt: nextSystemPrompt,
        content: nextContent,
        note:
          String(patch.versionNote ?? "Updated template").trim().slice(0, 200) ||
          "Updated template",
        createdAt: now,
      },
    ];
  }

  const nextSlug =
    patch.slug !== undefined && String(patch.slug).trim()
      ? ensureUniqueSlug(patch.slug, all, current.id)
      : current.slug;

  const updated = {
    ...current,
    slug: nextSlug,
    title: nextTitle.slice(0, 140),
    description:
      patch.description !== undefined
        ? String(patch.description).trim().slice(0, 400)
        : current.description,
    category:
      patch.category !== undefined
        ? String(patch.category).trim().slice(0, 60) || current.category
        : current.category,
    tags: patch.tags !== undefined ? normalizeTags(patch.tags) : current.tags,
    model:
      patch.model !== undefined
        ? String(patch.model).trim().slice(0, 40) || "Any"
        : current.model,
    favorite: patch.favorite !== undefined ? Boolean(patch.favorite) : current.favorite,
    usageCount: patch.incrementUsage
      ? current.usageCount + 1
      : current.usageCount,
    systemPrompt: nextSystemPrompt,
    content: nextContent,
    currentVersion: nextCurrentVersion,
    versions: nextVersions,
    updatedAt: patch.incrementUsage && Object.keys(patch).length === 1 ? current.updatedAt : now,
  };

  all[idx] = updated;
  writeVaultAtomic(filePath, all);
  return updated;
}

export function deletePrompt(idOrSlug, customPath) {
  const filePath = getVaultPath(customPath);
  const all = loadVault(filePath);
  const target = String(idOrSlug ?? "").trim().toLowerCase();
  const idx = all.findIndex(
    (p) => p.id.toLowerCase() === target || p.slug.toLowerCase() === target,
  );
  if (idx === -1) return null;
  const [removed] = all.splice(idx, 1);
  writeVaultAtomic(filePath, all);
  return removed;
}

export function importPrompts(payload, mode = "merge", customPath) {
  const rawList = Array.isArray(payload) ? payload : payload?.prompts;
  if (!Array.isArray(rawList)) {
    throw new Error("Import payload must be an array or an object with a `prompts` array.");
  }

  const filePath = getVaultPath(customPath);
  const existing = mode === "replace" ? [] : loadVault(filePath);
  const now = new Date().toISOString();
  const working = [...existing];
  let imported = 0;
  let skipped = 0;

  for (const raw of rawList) {
    const clean = sanitizePromptRecord(raw, now);
    if (!clean) {
      skipped += 1;
      continue;
    }
    const existingIdx = working.findIndex(
      (p) => p.id === clean.id || p.slug === clean.slug,
    );
    if (existingIdx !== -1 && mode === "merge") {
      // Avoid overwriting id collision silently — create a fresh id + unique slug
      clean.id = `pv-${crypto.randomUUID().slice(0, 8)}`;
      clean.slug = ensureUniqueSlug(clean.slug, working);
    } else {
      clean.slug = ensureUniqueSlug(clean.slug, working, clean.id);
    }
    working.push(clean);
    imported += 1;
  }

  writeVaultAtomic(filePath, working);
  return { imported, skipped, total: working.length };
}
