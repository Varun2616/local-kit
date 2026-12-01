import React from 'react';
import { RotateCcw, Star } from 'lucide-react';
import type { ToolMeta } from '../types/tool';

interface ToolHeaderProps {
  tool: ToolMeta;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onReset?: () => void;
}

export const ToolHeader: React.FC<ToolHeaderProps> = ({
  tool,
  isFavorite,
  onToggleFavorite,
  onReset,
}) => {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            {tool.name}
          </h1>
          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
            /{tool.primaryCategory}/{tool.slug}
          </span>
        </div>
        <p className="mt-1 text-sm text-[var(--text-secondary)] max-w-2xl">
          {tool.description}
        </p>
      </div>

      <div className="flex items-center gap-2">
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="lk-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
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
            'lk-interactive inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium',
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
  );
};
