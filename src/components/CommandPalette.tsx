import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Clock, Search, Star, X } from 'lucide-react';
import { ALL_TOOLS, CATEGORY_MAP, TOOL_BY_SLUG } from '../registry/catalog';
import type { ToolMeta } from '../types/tool';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onSelectTool: (slug: string) => void;
  favorites: string[];
  recents: string[];
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onSelectTool,
  favorites,
  recents,
}) => {
  const liveCount = ALL_TOOLS.filter((tool) => tool.implemented).length;
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const results = useMemo<ToolMeta[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const seen = new Set<string>();
      const ordered: ToolMeta[] = [];
      for (const s of [...favorites, ...recents]) {
        const t = TOOL_BY_SLUG[s];
        if (t && !seen.has(t.slug)) {
          seen.add(t.slug);
          ordered.push(t);
        }
      }
      for (const t of ALL_TOOLS) {
        if (t.implemented && !seen.has(t.slug)) {
          seen.add(t.slug);
          ordered.push(t);
        }
        if (ordered.length >= 24) break;
      }
      return ordered;
    }

    const terms = q.split(/\s+/).filter(Boolean);
    const scored: { tool: ToolMeta; score: number }[] = [];

    for (const tool of ALL_TOOLS) {
      const haystack = `${tool.name} ${tool.slug} ${tool.description} ${tool.categories.join(' ')}`.toLowerCase();
      if (!terms.every((term) => haystack.includes(term))) continue;

      let score = tool.implemented ? 100 : 0;
      if (tool.slug === q || tool.name.toLowerCase() === q) score += 200;
      else if (tool.slug.startsWith(q) || tool.name.toLowerCase().startsWith(q)) score += 90;
      else if (tool.name.toLowerCase().includes(q)) score += 45;
      if (favorites.includes(tool.slug)) score += 20;

      scored.push({ tool, score });
    }

    scored.sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name));
    return scored.slice(0, 30).map((s) => s.tool);
  }, [query, favorites, recents]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(i + 1, Math.max(0, results.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      onSelectTool(results[selectedIndex].slug);
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search tools"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="lk-modal-enter w-full max-w-xl overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)]"
        style={{ boxShadow: 'var(--shadow-overlay)' }}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${liveCount} live tools or ${ALL_TOOLS.length} catalog utilities (e.g. merge, redact, zip, hash)…`}
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="hidden sm:inline-block rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
              No tools match “{query}”. Try keywords like <span className="font-mono">pdf</span>,{' '}
              <span className="font-mono">zip</span>, <span className="font-mono">hash</span>, or{' '}
              <span className="font-mono">encrypt</span>.
            </div>
          ) : (
            results.map((tool, idx) => {
              const active = idx === selectedIndex;
              const isFav = favorites.includes(tool.slug);
              const isRec = recents.includes(tool.slug);
              const cat = CATEGORY_MAP[tool.primaryCategory];
              return (
                <button
                  key={tool.slug}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    onSelectTool(tool.slug);
                    onClose();
                  }}
                  className={[
                    'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm',
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]/60',
                  ].join(' ')}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {tool.name}
                      </span>
                      {isFav && <Star className="h-3 w-3 shrink-0 text-[var(--accent)]" fill="currentColor" />}
                      {!isFav && isRec && <Clock className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />}
                      {!tool.implemented && (
                        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                          Stage {tool.stage}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-[var(--text-muted)]">{tool.description}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                      {cat.label}
                    </span>
                    {active && <ArrowRight className="h-3.5 w-3.5 text-[var(--accent)]" />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-[11px] text-[var(--text-muted)]">
          <span>Use ↑ ↓ to navigate, Enter to open</span>
          <span className="font-mono tabular-nums">{ALL_TOOLS.length} catalog tools</span>
        </div>
      </div>
    </div>
  );
};
