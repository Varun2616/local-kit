import React, { useMemo, useState } from 'react';
import { ArrowLeft, Search, Star } from 'lucide-react';
import { ALL_TOOLS, CATEGORY_MAP, getToolsForCategory } from '../registry/catalog';
import type { CategoryId } from '../types/tool';

interface CategoryPageProps {
  category: CategoryId;
  favorites: string[];
  onOpenHome: () => void;
  onOpenTool: (slug: string) => void;
  onToggleFavorite: (slug: string) => void;
}

export const CategoryPage: React.FC<CategoryPageProps> = ({
  category,
  favorites,
  onOpenHome,
  onOpenTool,
  onToggleFavorite,
}) => {
  const [filter, setFilter] = useState('');
  const meta = CATEGORY_MAP[category];
  const allTools = useMemo(() => getToolsForCategory(category), [category]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return allTools;
    return allTools.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [allTools, filter]);

  const liveCount = allTools.filter((t) => t.implemented).length;

  return (
    <div className="space-y-6">
      <div className="space-y-3 border-b border-[var(--border-subtle)] pb-5">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            onOpenHome();
          }}
          className="lk-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Suites
        </a>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                {meta.label}
              </h1>
              <span className="rounded-md bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-xs font-medium text-[var(--accent)] tabular-nums">
                {liveCount} tools
              </span>
            </div>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{meta.description}</p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`Filter ${meta.label.toLowerCase()}…`}
              aria-label={`Filter ${meta.label}`}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="lk-card rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-8 text-center">
          <p className="text-sm font-medium text-[var(--text-primary)]">No matching tools in {meta.label}</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Try clearing the filter or press Ctrl+K to search across all {ALL_TOOLS.length} tools.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tool) => {
            const isFav = favorites.includes(tool.slug);
            return (
              <div
                key={tool.slug}
                className="lk-interactive lk-card group relative flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]"
              >
                <a
                  href={`#/t/${tool.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenTool(tool.slug);
                  }}
                  className="flex-1 p-4 pr-11 text-left"
                >
                  <div className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                    {tool.name}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)] line-clamp-2">
                    {tool.description}
                  </p>
                </a>

                <button
                  type="button"
                  onClick={() => onToggleFavorite(tool.slug)}
                  aria-label={isFav ? `Remove ${tool.name} from favorites` : `Save ${tool.name} to favorites`}
                  aria-pressed={isFav}
                  className={[
                    'absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors',
                    isFav
                      ? 'text-[var(--accent)] hover:bg-[var(--accent-soft)]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]',
                  ].join(' ')}
                >
                  <Star className="h-3.5 w-3.5" fill={isFav ? 'currentColor' : 'none'} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
