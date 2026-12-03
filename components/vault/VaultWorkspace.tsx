"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { PromptRecord, VaultStats } from "@/lib/core.mjs";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_MODELS,
  computeLineDiff,
  estimateTokens,
  exportPromptAsMarkdown,
  exportPromptAsSkill,
  extractVariables,
  renderTemplate,
  searchPrompts,
} from "@/lib/core.mjs";
import { DiffViewer } from "./DiffViewer";
import { McpGuideModal } from "./McpGuideModal";

type ViewMode = "playground" | "edit" | "history";

interface VaultWorkspaceProps {
  initialPrompts: PromptRecord[];
  initialStats: VaultStats;
  initialSelectedSlug?: string;
  initialCreateOpen?: boolean;
}

interface EditorState {
  id: string | null;
  title: string;
  description: string;
  category: string;
  model: string;
  tagsInput: string;
  systemPrompt: string;
  content: string;
  versionNote: string;
}

function emptyEditor(): EditorState {
  return {
    id: null,
    title: "",
    description: "",
    category: "Coding",
    model: "Any",
    tagsInput: "",
    systemPrompt: "",
    content: "",
    versionNote: "Initial version",
  };
}

function editorFromPrompt(p: PromptRecord): EditorState {
  return {
    id: p.id,
    title: p.title,
    description: p.description,
    category: p.category,
    model: p.model,
    tagsInput: p.tags.join(", "),
    systemPrompt: p.systemPrompt,
    content: p.content,
    versionNote: "",
  };
}

function defaultVarsForPrompt(p: PromptRecord | null): Record<string, string> {
  if (!p) return {};
  const map: Record<string, string> = {};
  for (const v of extractVariables(p.systemPrompt, p.content)) {
    map[v.name] = v.defaultValue ?? "";
  }
  return map;
}

export function VaultWorkspace({
  initialPrompts,
  initialStats,
  initialSelectedSlug,
  initialCreateOpen = false,
}: VaultWorkspaceProps) {
  const initialSelected = useMemo(() => {
    if (initialSelectedSlug) {
      const hit = initialPrompts.find(
        (p) =>
          p.slug.toLowerCase() === initialSelectedSlug.toLowerCase() ||
          p.id.toLowerCase() === initialSelectedSlug.toLowerCase(),
      );
      if (hit) return hit;
    }
    return initialPrompts[0] ?? null;
  }, [initialPrompts, initialSelectedSlug]);

  const [prompts, setPrompts] = useState<PromptRecord[]>(initialPrompts);
  const [stats, setStats] = useState<VaultStats>(initialStats);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialCreateOpen ? null : (initialSelected?.id ?? null),
  );

  // Filters
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("");
  const [modelFilter, setModelFilter] = useState<string>("all");
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  // Right-pane state
  const [mode, setMode] = useState<ViewMode>(initialCreateOpen ? "edit" : "playground");
  const [varValues, setVarValues] = useState<Record<string, string>>(() =>
    defaultVarsForPrompt(initialSelected),
  );
  const [includeSystemInCopy, setIncludeSystemInCopy] = useState(true);
  const [editor, setEditor] = useState<EditorState>(() =>
    initialCreateOpen
      ? emptyEditor()
      : initialSelected
        ? editorFromPrompt(initialSelected)
        : emptyEditor(),
  );
  const [compareVersionNum, setCompareVersionNum] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [mcpModalOpen, setMcpModalOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  function showToast(text: string, tone: "ok" | "err" = "ok") {
    setToast({ text, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 2600);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredPrompts = useMemo(
    () =>
      searchPrompts(prompts, {
        query,
        category: categoryFilter === "all" ? "" : categoryFilter,
        tag: tagFilter,
        model: modelFilter === "all" ? "" : modelFilter,
        favoritesOnly,
      }),
    [prompts, query, categoryFilter, tagFilter, modelFilter, favoritesOnly],
  );

  const selectedPrompt = useMemo(
    () => prompts.find((p) => p.id === selectedId) ?? null,
    [prompts, selectedId],
  );

  const extractedVars = useMemo(
    () =>
      selectedPrompt
        ? extractVariables(selectedPrompt.systemPrompt, selectedPrompt.content)
        : [],
    [selectedPrompt],
  );

  const editorDetectedVars = useMemo(
    () => extractVariables(editor.systemPrompt, editor.content),
    [editor.systemPrompt, editor.content],
  );

  const renderedSystem = useMemo(
    () =>
      selectedPrompt
        ? renderTemplate(selectedPrompt.systemPrompt, varValues)
        : { rendered: "", missing: [], used: [] },
    [selectedPrompt, varValues],
  );

  const renderedUser = useMemo(
    () =>
      selectedPrompt
        ? renderTemplate(selectedPrompt.content, varValues)
        : { rendered: "", missing: [], used: [] },
    [selectedPrompt, varValues],
  );

  const missingVars = useMemo(
    () => Array.from(new Set([...renderedSystem.missing, ...renderedUser.missing])),
    [renderedSystem.missing, renderedUser.missing],
  );

  const combinedRendered = useMemo(() => {
    if (!selectedPrompt) return "";
    if (includeSystemInCopy && renderedSystem.rendered.trim()) {
      return `[System]\n${renderedSystem.rendered.trim()}\n\n[User]\n${renderedUser.rendered.trim()}`;
    }
    return renderedUser.rendered.trim();
  }, [selectedPrompt, includeSystemInCopy, renderedSystem.rendered, renderedUser.rendered]);

  const tokenEstimate = useMemo(() => estimateTokens(combinedRendered), [combinedRendered]);

  const sortedCategories = useMemo(() => {
    const set = new Set([...DEFAULT_CATEGORIES, ...Object.keys(stats.categories)]);
    return Array.from(set);
  }, [stats.categories]);

  const topTags = useMemo(
    () =>
      Object.entries(stats.tags)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 16),
    [stats.tags],
  );

  const activeCompareSnapshot = useMemo(() => {
    if (!selectedPrompt) return null;
    if (compareVersionNum !== null) {
      return selectedPrompt.versions.find((v) => v.version === compareVersionNum) ?? null;
    }
    if (selectedPrompt.versions.length >= 2) {
      return selectedPrompt.versions[selectedPrompt.versions.length - 2];
    }
    return selectedPrompt.versions[0] ?? null;
  }, [selectedPrompt, compareVersionNum]);

  const contentDiffLines = useMemo(() => {
    if (!selectedPrompt || !activeCompareSnapshot) return [];
    return computeLineDiff(activeCompareSnapshot.content, selectedPrompt.content);
  }, [selectedPrompt, activeCompareSnapshot]);

  const systemDiffLines = useMemo(() => {
    if (!selectedPrompt || !activeCompareSnapshot) return [];
    return computeLineDiff(activeCompareSnapshot.systemPrompt, selectedPrompt.systemPrompt);
  }, [selectedPrompt, activeCompareSnapshot]);

  async function refreshVault(preferSelectId?: string | null) {
    const res = await fetch("/api/prompts", { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to refresh vault");
    const data = (await res.json()) as { prompts: PromptRecord[]; stats: VaultStats };
    setPrompts(data.prompts);
    setStats(data.stats);
    if (preferSelectId !== undefined) {
      setSelectedId(preferSelectId);
      const next = data.prompts.find((p) => p.id === preferSelectId) ?? null;
      setVarValues(defaultVarsForPrompt(next));
      if (next) setEditor(editorFromPrompt(next));
    }
  }

  function handleSelectPrompt(prompt: PromptRecord) {
    setSelectedId(prompt.id);
    setVarValues(defaultVarsForPrompt(prompt));
    setEditor(editorFromPrompt(prompt));
    setMode("playground");
    setCompareVersionNum(null);
    setConfirmDelete(false);
  }

  function handleStartCreate() {
    setSelectedId(null);
    setEditor(emptyEditor());
    setMode("edit");
    setConfirmDelete(false);
  }

  function handleStartEdit() {
    if (!selectedPrompt) return;
    setEditor(editorFromPrompt(selectedPrompt));
    setMode("edit");
    setConfirmDelete(false);
  }

  async function handleSaveEditor(e: React.FormEvent) {
    e.preventDefault();
    if (!editor.title.trim() || !editor.content.trim()) {
      showToast("Title and Prompt Template are required.", "err");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        title: editor.title.trim(),
        description: editor.description.trim(),
        category: editor.category.trim() || "Coding",
        model: editor.model.trim() || "Any",
        tags: editor.tagsInput
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        systemPrompt: editor.systemPrompt,
        content: editor.content,
        versionNote:
          editor.versionNote.trim() || (editor.id ? "Updated template" : "Initial version"),
      };

      const res = editor.id
        ? await fetch(`/api/prompts/${encodeURIComponent(editor.id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/prompts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");

      const saved = data.prompt as PromptRecord;
      await refreshVault(saved.id);
      setMode("playground");
      showToast(editor.id ? `Saved v${saved.currentVersion}` : `Created "${saved.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save", "err");
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleFavorite(prompt: PromptRecord, e?: React.MouseEvent) {
    e?.stopPropagation();
    try {
      const res = await fetch(`/api/prompts/${encodeURIComponent(prompt.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ favorite: !prompt.favorite }),
      });
      if (!res.ok) throw new Error("Failed to toggle favorite");
      await refreshVault();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Update failed", "err");
    }
  }

  async function handleDuplicate() {
    if (!selectedPrompt) return;
    setBusy(true);
    try {
      const res = await fetch("/api/prompts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `${selectedPrompt.title} (Copy)`,
          description: selectedPrompt.description,
          category: selectedPrompt.category,
          model: selectedPrompt.model,
          tags: selectedPrompt.tags,
          systemPrompt: selectedPrompt.systemPrompt,
          content: selectedPrompt.content,
          versionNote: `Duplicated from ${selectedPrompt.slug} v${selectedPrompt.currentVersion}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Duplicate failed");
      await refreshVault(data.prompt.id);
      setMode("edit");
      showToast(`Duplicated "${selectedPrompt.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Duplicate failed", "err");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!selectedPrompt) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/prompts/${encodeURIComponent(selectedPrompt.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed");
      const remaining = prompts.filter((p) => p.id !== selectedPrompt.id);
      await refreshVault(remaining[0]?.id ?? null);
      setConfirmDelete(false);
      setMode("playground");
      showToast(`Deleted "${selectedPrompt.title}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Delete failed", "err");
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreVersion(versionNum: number) {
    if (!selectedPrompt) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/prompts/${encodeURIComponent(selectedPrompt.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restoreVersion: versionNum }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Restore failed");
      await refreshVault(data.prompt.id);
      setCompareVersionNum(null);
      showToast(`Restored v${versionNum} as v${data.prompt.currentVersion}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Restore failed", "err");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyRendered() {
    if (!selectedPrompt) return;
    try {
      await navigator.clipboard.writeText(combinedRendered);
      showToast(`Copied rendered prompt (~${tokenEstimate} tokens)`);
      await fetch(`/api/prompts/${encodeURIComponent(selectedPrompt.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ incrementUsage: true }),
      });
      await refreshVault();
    } catch {
      showToast("Clipboard permission unavailable", "err");
    }
  }

  async function handleCopyFormat(kind: "markdown" | "skill") {
    if (!selectedPrompt) return;
    const text =
      kind === "skill"
        ? exportPromptAsSkill(selectedPrompt)
        : exportPromptAsMarkdown(selectedPrompt);
    try {
      await navigator.clipboard.writeText(text);
      showToast(kind === "skill" ? "Copied SKILL.md to clipboard" : "Copied .prompt.md");
    } catch {
      showToast("Clipboard permission unavailable", "err");
    }
  }

  async function handleDownloadApi(url: string, fallbackName: string) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objUrl;
      link.download = fallbackName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objUrl);
      showToast(`Downloaded ${fallbackName}`);
    } catch {
      showToast("Export download failed", "err");
    }
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const body = Array.isArray(parsed)
        ? { prompts: parsed, mode: "merge" }
        : { ...parsed, mode: "merge" };
      const res = await fetch("/api/prompts/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      await refreshVault();
      showToast(`Imported ${data.imported} prompt(s) (${data.skipped} skipped)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Invalid JSON file", "err");
    } finally {
      setBusy(false);
      if (importInputRef.current) importInputRef.current.value = "";
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950/95 px-4 py-3">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-100 text-xs font-bold text-zinc-950">
              PV
            </span>
            <span>PromptVault</span>
          </Link>
          <span className="hidden text-xs text-zinc-500 sm:inline">
            {stats.total} prompts · {stats.totalVersions} revisions
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMcpModalOpen(true)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-800 cursor-pointer"
          >
            CLI &amp; MCP
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            disabled={busy}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-600 cursor-pointer"
          >
            Import
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() =>
              handleDownloadApi("/api/prompts/export?format=json", "promptvault-export.json")
            }
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:border-zinc-600 cursor-pointer"
          >
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleStartCreate}
            className="rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white cursor-pointer"
          >
            + New Prompt
          </button>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-2.5 text-xs font-medium shadow-xl ${
            toast.tone === "err"
              ? "border-rose-700 bg-rose-950 text-rose-100"
              : "border-emerald-700 bg-emerald-950 text-emerald-100"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* 3-Pane Workspace */}
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[220px_320px_1fr]">
        {/* Left Sidebar: Categories & Tags */}
        <aside className="border-b border-zinc-800 bg-zinc-950 p-4 lg:border-b-0 lg:border-r">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setCategoryFilter("all");
                setTagFilter("");
                setFavoritesOnly(false);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                categoryFilter === "all" && !favoritesOnly && !tagFilter
                  ? "bg-zinc-800 text-white"
                  : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
              }`}
            >
              <span>All Prompts</span>
              <span className="font-mono text-[11px] text-zinc-500">{stats.total}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFavoritesOnly((v) => !v);
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                favoritesOnly
                  ? "bg-amber-500/15 text-amber-300"
                  : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
              }`}
            >
              <span>★ Favorites</span>
              <span className="font-mono text-[11px] text-zinc-500">{stats.favorites}</span>
            </button>
          </div>

          <div className="mt-6">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Categories
            </p>
            <div className="mt-2 space-y-0.5">
              {sortedCategories.map((cat) => {
                const count = stats.categories[cat] || 0;
                const isActive = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(isActive ? "all" : cat)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs cursor-pointer ${
                      isActive
                        ? "bg-zinc-800 text-white font-medium"
                        : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
                    }`}
                  >
                    <span className="truncate">{cat}</span>
                    <span className="font-mono text-[11px] text-zinc-500">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {topTags.length > 0 && (
            <div className="mt-6">
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Tags
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 px-1">
                {topTags.map(([tag, count]) => {
                  const active = tagFilter === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setTagFilter(active ? "" : tag)}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-mono transition-colors cursor-pointer ${
                        active
                          ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                          : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                      }`}
                    >
                      #{tag} <span className="text-zinc-600">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* Middle Pane: Search & Prompt List */}
        <section className="flex flex-col border-b border-zinc-800 bg-zinc-950/60 lg:border-b-0 lg:border-r">
          <div className="space-y-2 border-b border-zinc-800 p-3">
            <div className="relative">
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search prompts... (Ctrl+K)"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <select
                value={modelFilter}
                onChange={(e) => setModelFilter(e.target.value)}
                aria-label="Filter by target model"
                className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 focus:border-zinc-600 focus:outline-none"
              >
                <option value="all">All Models</option>
                {DEFAULT_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-zinc-500">
                {filteredPrompts.length} shown
              </span>
            </div>
          </div>

          <div className="flex-1 divide-y divide-zinc-900 overflow-y-auto max-h-[420px] lg:max-h-[calc(100vh-145px)]">
            {filteredPrompts.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                No prompts match your filters.
              </div>
            ) : (
              filteredPrompts.map((p) => {
                const isSelected = p.id === selectedId && !(mode === "edit" && !editor.id);
                const vCount = extractVariables(p.systemPrompt, p.content).length;
                return (
                  <div
                    key={p.id}
                    onClick={() => handleSelectPrompt(p)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectPrompt(p);
                      }
                    }}
                    className={`cursor-pointer p-3.5 transition-colors ${
                      isSelected
                        ? "bg-zinc-900 border-l-2 border-l-emerald-400"
                        : "hover:bg-zinc-900/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-medium text-zinc-100 leading-snug">
                        {p.title}
                      </h3>
                      <button
                        type="button"
                        onClick={(e) => handleToggleFavorite(p, e)}
                        aria-label={p.favorite ? "Remove favorite" : "Add favorite"}
                        className={`shrink-0 text-sm cursor-pointer ${
                          p.favorite ? "text-amber-400" : "text-zinc-600 hover:text-zinc-300"
                        }`}
                      >
                        {p.favorite ? "★" : "☆"}
                      </button>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                      {p.description || p.content}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                        {p.category}
                      </span>
                      <span className="rounded border border-zinc-800 px-1.5 py-0.5 font-mono text-zinc-400">
                        {p.model}
                      </span>
                      <span className="font-mono text-zinc-500">v{p.currentVersion}</span>
                      {vCount > 0 && (
                        <span className="font-mono text-emerald-400/90">{vCount} vars</span>
                      )}
                      {p.usageCount > 0 && (
                        <span className="ml-auto font-mono text-zinc-600">
                          {p.usageCount}×
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Right Pane: Playground / Editor / History */}
        <main className="flex flex-col overflow-y-auto p-5 lg:max-h-[calc(100vh-57px)]">
          {mode === "edit" ? (
            <form onSubmit={handleSaveEditor} className="mx-auto w-full max-w-4xl space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div>
                  <h1 className="text-lg font-semibold text-white">
                    {editor.id ? "Edit Prompt Template" : "Create New Prompt"}
                  </h1>
                  <p className="text-xs text-zinc-400">
                    Use{" "}
                    <code className="font-mono text-emerald-300">{"{{variable}}"}</code> or{" "}
                    <code className="font-mono text-emerald-300">
                      {"{{variable:default}}"}
                    </code>{" "}
                    to declare interactive placeholders.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {selectedPrompt && (
                    <button
                      type="button"
                      onClick={() => setMode("playground")}
                      className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-emerald-400 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-300 disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? "Saving..." : editor.id ? "Save New Revision" : "Create Prompt"}
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Title *</label>
                  <input
                    type="text"
                    required
                    value={editor.title}
                    onChange={(e) => setEditor((s) => ({ ...s, title: e.target.value }))}
                    placeholder="e.g. TypeScript Refactor Reviewer"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-300">
                      Category
                    </label>
                    <select
                      value={editor.category}
                      onChange={(e) => setEditor((s) => ({ ...s, category: e.target.value }))}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
                    >
                      {sortedCategories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-300">
                      Target Model
                    </label>
                    <select
                      value={editor.model}
                      onChange={(e) => setEditor((s) => ({ ...s, model: e.target.value }))}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
                    >
                      {DEFAULT_MODELS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Description
                  </label>
                  <input
                    type="text"
                    value={editor.description}
                    onChange={(e) => setEditor((s) => ({ ...s, description: e.target.value }))}
                    placeholder="Short summary of when to use this prompt"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">
                    Tags (comma separated)
                  </label>
                  <input
                    type="text"
                    value={editor.tagsInput}
                    onChange={(e) => setEditor((s) => ({ ...s, tagsInput: e.target.value }))}
                    placeholder="security, code-review, typescript"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  System Prompt (optional)
                </label>
                <textarea
                  rows={3}
                  value={editor.systemPrompt}
                  onChange={(e) => setEditor((s) => ({ ...s, systemPrompt: e.target.value }))}
                  placeholder="Define the assistant's role, constraints, and style..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs leading-relaxed text-zinc-100 focus:border-zinc-600 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-zinc-300">Prompt Template *</label>
                  <span className="text-[11px] font-mono text-zinc-500">
                    ~{estimateTokens(`${editor.systemPrompt}\n${editor.content}`)} tokens ·{" "}
                    {editorDetectedVars.length} variable(s) detected
                  </span>
                </div>
                <textarea
                  rows={12}
                  required
                  value={editor.content}
                  onChange={(e) => setEditor((s) => ({ ...s, content: e.target.value }))}
                  placeholder="Write your reusable prompt template with {{variable:default}} placeholders..."
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs leading-relaxed text-zinc-100 focus:border-zinc-600 focus:outline-none"
                />
                {editorDetectedVars.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {editorDetectedVars.map((v) => (
                      <span
                        key={v.name}
                        className="rounded-md border border-emerald-800/70 bg-emerald-950/40 px-2 py-0.5 font-mono text-[11px] text-emerald-300"
                      >
                        {`{{${v.name}${v.defaultValue ? `:${v.defaultValue}` : ""}}}`}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Revision Note
                </label>
                <input
                  type="text"
                  value={editor.versionNote}
                  onChange={(e) => setEditor((s) => ({ ...s, versionNote: e.target.value }))}
                  placeholder="e.g. Tightened security checklist and added default dialect"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 focus:border-zinc-600 focus:outline-none"
                />
              </div>
            </form>
          ) : !selectedPrompt ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <p className="text-sm text-zinc-400">Select a prompt or create a new template.</p>
              <button
                type="button"
                onClick={handleStartCreate}
                className="mt-4 rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 cursor-pointer"
              >
                + Create First Prompt
              </button>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-4xl space-y-5">
              {/* Detail Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-800 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-semibold text-white">{selectedPrompt.title}</h1>
                    <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                      {selectedPrompt.category}
                    </span>
                    <span className="rounded-md border border-zinc-800 px-2 py-0.5 font-mono text-xs text-zinc-400">
                      v{selectedPrompt.currentVersion}
                    </span>
                    <span className="rounded-md border border-zinc-800 px-2 py-0.5 font-mono text-xs text-zinc-400">
                      {selectedPrompt.model}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-400">{selectedPrompt.description}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-500">
                    <span>slug: {selectedPrompt.slug}</span>
                    {selectedPrompt.tags.map((t) => (
                      <span key={t} className="text-zinc-400">
                        #{t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleFavorite(selectedPrompt)}
                    className="rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-600 cursor-pointer"
                  >
                    {selectedPrompt.favorite ? "★ Starred" : "☆ Star"}
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicate}
                    disabled={busy}
                    className="rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-600 cursor-pointer"
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={busy}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer ${
                      confirmDelete
                        ? "border-rose-600 bg-rose-950 text-rose-200"
                        : "border-zinc-800 text-zinc-400 hover:border-rose-800 hover:text-rose-300"
                    }`}
                  >
                    {confirmDelete ? "Confirm Delete" : "Delete"}
                  </button>
                </div>
              </div>

              {/* Mode Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900/70 p-1">
                  <button
                    type="button"
                    onClick={() => setMode("playground")}
                    className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                      mode === "playground"
                        ? "bg-zinc-100 text-zinc-950"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Playground
                  </button>
                  <button
                    type="button"
                    onClick={handleStartEdit}
                    className="rounded-md px-3 py-1 text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("history")}
                    className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                      mode === "history"
                        ? "bg-zinc-100 text-zinc-950"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    History ({selectedPrompt.versions.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyFormat("markdown")}
                    className="rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-600 cursor-pointer"
                  >
                    Copy .prompt.md
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyFormat("skill")}
                    className="rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-600 cursor-pointer"
                  >
                    Copy SKILL.md
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadApi(
                        `/api/prompts/export?format=skill&id=${encodeURIComponent(selectedPrompt.slug)}`,
                        `${selectedPrompt.slug}-SKILL.md`,
                      )
                    }
                    className="rounded-lg border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-600 cursor-pointer"
                  >
                    Download SKILL.md
                  </button>
                </div>
              </div>

              {mode === "playground" ? (
                <div className="space-y-5">
                  {/* Variable Inputs */}
                  {extractedVars.length > 0 && (
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          Template Variables ({extractedVars.length})
                        </h2>
                        <button
                          type="button"
                          onClick={() => setVarValues(defaultVarsForPrompt(selectedPrompt))}
                          className="text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                        >
                          Reset defaults
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {extractedVars.map((v) => {
                          const isLong =
                            v.name.includes("diff") ||
                            v.name.includes("code") ||
                            v.name.includes("log") ||
                            v.name.includes("query") ||
                            v.name.includes("schema");
                          return (
                            <div key={v.name} className={isLong ? "sm:col-span-2" : ""}>
                              <label className="mb-1 flex items-center justify-between text-xs font-mono text-zinc-300">
                                <span>{`{{${v.name}}}`}</span>
                                {v.defaultValue ? (
                                  <span className="text-[10px] text-zinc-500">
                                    default: {v.defaultValue}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-amber-400">required</span>
                                )}
                              </label>
                              {isLong ? (
                                <textarea
                                  rows={3}
                                  value={varValues[v.name] ?? ""}
                                  onChange={(e) =>
                                    setVarValues((prev) => ({
                                      ...prev,
                                      [v.name]: e.target.value,
                                    }))
                                  }
                                  placeholder={`Enter ${v.name}...`}
                                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 font-mono text-xs text-zinc-100 focus:border-zinc-600 focus:outline-none"
                                />
                              ) : (
                                <input
                                  type="text"
                                  value={varValues[v.name] ?? ""}
                                  onChange={(e) =>
                                    setVarValues((prev) => ({
                                      ...prev,
                                      [v.name]: e.target.value,
                                    }))
                                  }
                                  placeholder={v.defaultValue || `Enter ${v.name}...`}
                                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-zinc-600 focus:outline-none"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Rendered Output */}
                  <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/40">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-900/80 px-4 py-2.5">
                      <div className="flex items-center gap-3 text-xs">
                        <span className="font-semibold text-zinc-200">Rendered Output</span>
                        <span className="font-mono text-zinc-400">
                          ~{tokenEstimate} tokens · {combinedRendered.length} chars
                        </span>
                        {missingVars.length > 0 && (
                          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-300">
                            {missingVars.length} unfilled: {missingVars.join(", ")}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        {selectedPrompt.systemPrompt.trim() && (
                          <label className="flex items-center gap-1.5 text-xs text-zinc-400 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={includeSystemInCopy}
                              onChange={(e) => setIncludeSystemInCopy(e.target.checked)}
                              className="accent-emerald-400"
                            />
                            Include System
                          </label>
                        )}
                        <button
                          type="button"
                          onClick={handleCopyRendered}
                          className="rounded-lg bg-emerald-400 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-emerald-300 cursor-pointer"
                        >
                          Copy Rendered
                        </button>
                      </div>
                    </div>

                    <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap p-4 font-mono text-xs leading-relaxed text-zinc-100">
                      {combinedRendered}
                    </pre>
                  </div>
                </div>
              ) : (
                /* History & Diff Tab */
                <div className="space-y-4">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Revisions (compare against current v{selectedPrompt.currentVersion})
                    </h2>
                    <div className="mt-3 space-y-2">
                      {[...selectedPrompt.versions].reverse().map((v) => {
                        const isCurrent = v.version === selectedPrompt.currentVersion;
                        const isComparing = activeCompareSnapshot?.version === v.version;
                        return (
                          <div
                            key={v.version}
                            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                              isComparing
                                ? "border-emerald-600/70 bg-emerald-950/20"
                                : "border-zinc-800 bg-zinc-950/60"
                            }`}
                          >
                            <div>
                              <span className="font-mono font-semibold text-zinc-100">
                                v{v.version}
                              </span>
                              {isCurrent && (
                                <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300">
                                  current
                                </span>
                              )}
                              <span className="ml-2 text-zinc-300">{v.note}</span>
                              <span className="ml-2 font-mono text-[11px] text-zinc-500">
                                {v.createdAt.slice(0, 19).replace("T", " ")}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setCompareVersionNum(v.version)}
                                className="rounded-md border border-zinc-700 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800 cursor-pointer"
                              >
                                Diff vs Current
                              </button>
                              {!isCurrent && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleRestoreVersion(v.version)}
                                  className="rounded-md border border-amber-700/70 bg-amber-950/40 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-900/40 cursor-pointer"
                                >
                                  Restore
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {activeCompareSnapshot && (
                    <div className="space-y-3">
                      <DiffViewer
                        lines={contentDiffLines}
                        title={`Prompt Template Diff: v${activeCompareSnapshot.version} → v${selectedPrompt.currentVersion}`}
                      />
                      {(activeCompareSnapshot.systemPrompt !== selectedPrompt.systemPrompt) && (
                        <DiffViewer
                          lines={systemDiffLines}
                          title={`System Prompt Diff: v${activeCompareSnapshot.version} → v${selectedPrompt.currentVersion}`}
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <McpGuideModal
        open={mcpModalOpen}
        onClose={() => setMcpModalOpen(false)}
        selectedPrompt={selectedPrompt}
      />
    </div>
  );
}
