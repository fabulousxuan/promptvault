import type {
  CreatePromptInput,
  PromptRecord,
  SearchFilters,
  UpdatePromptPatch,
  VaultStats,
} from "./types";

export type { CreatePromptInput, UpdatePromptPatch } from "./types";

export function getVaultPath(customPath?: string): string;
export function loadVault(customPath?: string): PromptRecord[];
export function listPrompts(
  filters?: SearchFilters,
  customPath?: string,
): { prompts: PromptRecord[]; stats: VaultStats; totalAll: number };
export function findPrompt(idOrSlug: string, customPath?: string): PromptRecord | null;
export function createPrompt(input: CreatePromptInput, customPath?: string): PromptRecord;
export function updatePrompt(
  idOrSlug: string,
  patch: UpdatePromptPatch,
  customPath?: string,
): PromptRecord | null;
export function deletePrompt(idOrSlug: string, customPath?: string): PromptRecord | null;
export function importPrompts(
  payload: PromptRecord[] | { prompts?: PromptRecord[] },
  mode?: "merge" | "replace",
  customPath?: string,
): { imported: number; skipped: number; total: number };
