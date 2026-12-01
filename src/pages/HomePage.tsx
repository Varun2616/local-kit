import React from 'react';
import {
  ArrowRight,
  Briefcase,
  Clock,
  Code2,
  Database,
  FileText,
  Film,
  FolderArchive,
  Image as ImageIcon,
  Palette,
  Search,
  Share2,
  Shield,
  Star,
  Type,
  Wrench,
} from 'lucide-react';
import {
  ALL_TOOLS,
  CATEGORIES,
  getCategoryCounts,
  TOOL_BY_SLUG,
} from '../registry/catalog';
import type { CategoryId } from '../types/tool';

const CATEGORY_ICONS: Record<CategoryId, React.ComponentType<{ className?: string }>> = {
  pdf: FileText,
  files: FolderArchive,
  images: ImageIcon,
  design: Palette,
  developer: Code2,
  data: Database,
  text: Type,
  security: Shield,
  utilities: Wrench,
  business: Briefcase,
  social: Share2,
  media: Film,
};

interface HomePageProps {
  favorites: string[];
  recents: string[];
  onOpenTool: (slug: string) => void;
  onOpenCategory: (cat: CategoryId) => void;
  onOpenPalette: () => void;
}

const POPULAR_SLUGS = [
  'docx-to-pdf',
  'pdf-merge',
  'pdf-compress',
  'pdf-studio',
  'image-converter',
  'json-formatter',
  'qr-generator',
  'video-compress',
];

export const HomePage: React.FC<HomePageProps> = ({
  favorites,
  recents,
  onOpenTool,
  onOpenCategory,
  onOpenPalette,
}) => {
  const counts = getCategoryCounts();
  const liveCount = ALL_TOOLS.filter((t) => t.implemented).length;

  const favTools = favorites.map((s) => TOOL_BY_SLUG[s]).filter(Boolean);
  const recentTools = recents
    .filter((s) => !favorites.includes(s))
    .map((s) => TOOL_BY_SLUG[s])
    .filter(Boolean)
    .slice(0, 6);

  return (
    <div className="space-y-8">
      <section className="space-y-4 border-b border-[var(--border-subtle)] pb-6">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            LocalKit Workbench
          </h1>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {liveCount} private tools across {CATEGORIES.length} suites running strictly in local browser memory — zero uploads, works completely offline.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPalette}
          className="lk-interactive lk-card flex w-full max-w-xl items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-left hover:border-[var(--accent)]"
        >
          <span className="flex items-center gap-2.5 text-sm text-[var(--text-muted)]">
            <Search className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            <span>Jump to any tool (e.g. Docx to PDF, Merge PDF, QR)…</span>
          </span>
          <kbd className="hidden sm:inline-block shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
            Ctrl K
          </kbd>
        </button>
      </section>

      {(favTools.length > 0 || recentTools.length > 0) && (
        <section className="grid gap-4 md:grid-cols-2">
          {favTools.length > 0 && (
            <div className="lk-card rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Star className="h-3.5 w-3.5 text-[var(--accent)]" fill="currentColor" />
                Favorites
              </div>
              <div className="flex flex-wrap gap-1.5">
                {favTools.map((t) => (
                  <button
                    key={t.slug}
                    type="button"
                    onClick={() => onOpenTool(t.slug)}
                    className="lk-interactive rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {recentTools.length > 0 && (
            <div className="lk-card rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                Recently Used
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentTools.map((t) => (
                  <button
                    key={t.slug}
                    type="button"
                    onClick={() => onOpenTool(t.slug)}
                    className="lk-interactive rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">All Suites</h2>
          <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
            {CATEGORIES.length} suites · {liveCount} tools
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.id];
            const info = counts[cat.id];
            return (
              <a
                key={cat.id}
                href={`#/c/${cat.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenCategory(cat.id);
                }}
                className="lk-interactive lk-card group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--accent)]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[var(--text-primary)]">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                        <Icon className="h-4 w-4" />
                      </span>
                      {cat.label}
                    </span>
                    <span className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
                      {info.total}
                    </span>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)] line-clamp-2">
                    {cat.description}
                  </p>
                </div>
                <span className="mt-3.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)]">
                  Open suite
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </a>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-[var(--text-primary)]">Common Workflows</h2>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {POPULAR_SLUGS.map((slug) => {
            const tool = TOOL_BY_SLUG[slug];
            if (!tool) return null;
            return (
              <a
                key={slug}
                href={`#/t/${slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onOpenTool(slug);
                }}
                className="lk-interactive lk-card flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left hover:border-[var(--accent)]"
              >
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {tool.name}
                </span>
                <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)] line-clamp-2">
                  {tool.description}
                </p>
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
};
