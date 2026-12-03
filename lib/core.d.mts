import type {
  DiffLine,
  PromptRecord,
  PromptVariable,
  RenderResult,
  SearchFilters,
  VaultStats,
} from "./types";

export type {
  DiffLine,
  PromptRecord,
  PromptVariable,
  PromptVersion,
  RenderResult,
  SearchFilters,
  VaultStats,
} from "./types";

export const DEFAULT_CATEGORIES: string[];
export const DEFAULT_MODELS: string[];

export function slugify(input: string): string;
export function extractVariables(
  ...texts: Array<string | undefined | null>
): PromptVariable[];
export function renderTemplate(
  template: string,
  values?: Record<string, string | undefined>,
): RenderResult;
export function estimateTokens(text: string): number;
export function computeLineDiff(oldText: string, newText: string): DiffLine[];
export function searchPrompts(
  prompts: PromptRecord[],
  filters?: SearchFilters,
): PromptRecord[];
export function computeVaultStats(prompts: PromptRecord[]): VaultStats;
export function exportPromptAsMarkdown(prompt: PromptRecord): string;
export function exportPromptAsSkill(prompt: PromptRecord): string;
export function createStarterPrompts(): PromptRecord[];
