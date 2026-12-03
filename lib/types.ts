export interface PromptVariable {
  name: string;
  defaultValue?: string;
  occurrences: number;
}

export interface PromptVersion {
  version: number;
  systemPrompt: string;
  content: string;
  note: string;
  createdAt: string;
}

export interface PromptRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  model: string;
  systemPrompt: string;
  content: string;
  favorite: boolean;
  usageCount: number;
  currentVersion: number;
  versions: PromptVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface RenderResult {
  rendered: string;
  missing: string[];
  used: string[];
}

export interface DiffLine {
  type: "same" | "added" | "removed";
  lineOld: number | null;
  lineNew: number | null;
  text: string;
}

export interface SearchFilters {
  query?: string;
  category?: string;
  tag?: string;
  model?: string;
  favoritesOnly?: boolean;
}

export interface VaultStats {
  total: number;
  favorites: number;
  totalVersions: number;
  categories: Record<string, number>;
  tags: Record<string, number>;
  models: Record<string, number>;
}

export interface CreatePromptInput {
  title: string;
  content: string;
  slug?: string;
  description?: string;
  category?: string;
  tags?: string[] | string;
  model?: string;
  systemPrompt?: string;
  favorite?: boolean;
  versionNote?: string;
}

export interface UpdatePromptPatch {
  title?: string;
  slug?: string;
  description?: string;
  category?: string;
  tags?: string[] | string;
  model?: string;
  systemPrompt?: string;
  content?: string;
  favorite?: boolean;
  versionNote?: string;
  incrementUsage?: boolean;
  restoreVersion?: number;
}
