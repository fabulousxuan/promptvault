"use client";

import type { DiffLine } from "@/lib/core.mjs";

interface DiffViewerProps {
  lines: DiffLine[];
  title?: string;
}

export function DiffViewer({ lines, title }: DiffViewerProps) {
  const addedCount = lines.filter((l) => l.type === "added").length;
  const removedCount = lines.filter((l) => l.type === "removed").length;

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
      <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/70 px-3.5 py-2 text-xs">
        <span className="font-medium text-zinc-300">{title || "Line Diff"}</span>
        <div className="flex items-center gap-3 font-mono">
          <span className="text-emerald-400">+{addedCount}</span>
          <span className="text-rose-400">-{removedCount}</span>
        </div>
      </div>

      {addedCount === 0 && removedCount === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-zinc-500">
          No differences between these revisions.
        </div>
      ) : (
        <div className="max-h-96 overflow-auto font-mono text-xs leading-5">
          {lines.map((line, index) => {
            const rowClass =
              line.type === "added"
                ? "bg-emerald-950/50 text-emerald-200"
                : line.type === "removed"
                  ? "bg-rose-950/50 text-rose-200"
                  : "text-zinc-400";
            const marker =
              line.type === "added" ? "+" : line.type === "removed" ? "-" : " ";
            return (
              <div key={`${index}-${line.type}`} className={`flex px-2 py-0.5 ${rowClass}`}>
                <span className="w-8 shrink-0 select-none text-right text-zinc-600 pr-2">
                  {line.lineOld ?? ""}
                </span>
                <span className="w-8 shrink-0 select-none text-right text-zinc-600 pr-2">
                  {line.lineNew ?? ""}
                </span>
                <span className="w-4 shrink-0 select-none text-center font-bold">{marker}</span>
                <span className="whitespace-pre-wrap break-all">{line.text || " "}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
