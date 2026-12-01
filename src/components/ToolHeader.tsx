import React from 'react';
import { ArrowLeft, RotateCcw, Star } from 'lucide-react';
import type { ToolMeta } from '../types/tool';

interface ToolHeaderProps {
  tool: ToolMeta;
  categoryLabel: string;
  isFavorite: boolean;
  onBackToCategory: () => void;
  onToggleFavorite: () => void;
  onReset?: () => void;
}

export const ToolHeader: React.FC<ToolHeaderProps> = ({
  tool,
  categoryLabel,
  isFavorite,
  onBackToCategory,
  onToggleFavorite,
  onReset,
}) => {
  return (
    <div className="space-y-3 border-b border-[var(--border-subtle)] pb-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <a
          href={`#/c/${tool.primaryCategory}`}
          onClick={(e) => {
            e.preventDefault();
            onBackToCategory();
          }}
          className="lk-interactive hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to {categoryLabel}
        </a>

        <div className="flex items-center gap-2 ml-auto sm:ml-0">
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="lk-interactive inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={isFavorite}
            title={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
            className={[
              'lk-interactive inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium',
              isFavorite
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
            ].join(' ')}
          >
            <Star className="h-3.5 w-3.5" fill={isFavorite ? 'currentColor' : 'none'} />
            {isFavorite ? 'Saved' : 'Favorite'}
          </button>
        </div>
      </div>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {tool.name}
          </h1>
          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
            /{tool.primaryCategory}/{tool.slug}
          </span>
        </div>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          {tool.description}
        </p>
      </div>
    </div>
  );
};
