export type CategoryId =
  | 'pdf'
  | 'images'
  | 'files'
  | 'data'
  | 'developer'
  | 'text'
  | 'design'
  | 'utilities'
  | 'business'
  | 'social'
  | 'security'
  | 'media';

export type StageNumber = 1 | 2 | 3 | 4;

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  description: string;
  stage: StageNumber;
}

export interface ToolMeta {
  slug: string;
  name: string;
  description: string;
  categories: CategoryId[];
  primaryCategory: CategoryId;
  stage: StageNumber;
  implemented: boolean;
  keywords: string[];
}

export type ThemeMode = 'light' | 'dark';
export type AccentId = 'cobalt' | 'emerald' | 'amber' | 'crimson' | 'indigo';
