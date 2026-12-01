import React, { useMemo, useState } from 'react';
import { Search, Star } from 'lucide-react';
import { CATEGORY_MAP, getToolsForCategory } from '../registry/catalog';
import type { CategoryId } from '../types/tool';

interface CategoryPageProps {
  category: CategoryId;
  favorites: string[];
  onOpenTool: (slug: string) => void;
  onToggleFavorite: (slug: string) => void;
}

export const CategoryPage: React.FC<CategoryPageProps> = ({
  category,
  favorites,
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
              {meta.label}
            </h1>
            <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--accent)] tabular-nums">
              {liveCount} / {allTools.length} active
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{meta.description}</p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={`Filter ${meta.label.toLowerCase()}…`}
            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)]"
          />
        </div>
      </div>

      {liveCount === 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          This suite is scheduled for <strong className="text-[var(--text-primary)]">Stage {meta.stage}</strong>. Below is the exact catalog from <code className="font-mono">tools-by-category.json</code>; tools that overlap with Stage 1 (if any) are already live.
        </div>
      )}

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((tool) => {
          const isFav = favorites.includes(tool.slug);
          return (
            <div
              key={tool.slug}
              className={[
                'lk-interactive flex flex-col justify-between rounded-xl border p-3.5',
                tool.implemented
                  ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 opacity-75',
              ].join(' ')}
            >
              <button
                type="button"
                onClick={() => tool.implemented && onOpenTool(tool.slug)}
                disabled={!tool.implemented}
                className="text-left flex-1 disabled:cursor-default"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {tool.name}
                  </span>
                  {!tool.implemented && (
                    <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      Stage {tool.stage}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-2">
                  {tool.description}
                </p>
              </button>

              <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {tool.slug}
                </span>
                {tool.implemented && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(tool.slug)}
                    aria-label={isFav ? 'Remove favorite' : 'Add favorite'}
                    className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--accent)]"
                  >
                    <Star
                      className="h-3.5 w-3.5"
                      fill={isFav ? 'currentColor' : 'none'}
                    />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
