import React from 'react';
import { ArrowRight, Clock, FileText, FolderArchive, Search, Star } from 'lucide-react';
import {
  ALL_TOOLS,
  CATEGORIES,
  getCategoryCounts,
  TOOL_BY_SLUG,
} from '../registry/catalog';
import type { CategoryId } from '../types/tool';

interface HomePageProps {
  favorites: string[];
  recents: string[];
  onOpenTool: (slug: string) => void;
  onOpenCategory: (cat: CategoryId) => void;
  onOpenPalette: () => void;
}

const FEATURED_SLUGS = [
  'pdf-studio',
  'pdf-merge',
  'pdf-split',
  'pdf-compress',
  'pdf-sign',
  'pdf-redact',
  'zip-browser',
  'file-hash',
  'encrypt-file',
  'hex-viewer',
  'batch-rename',
  'duplicate-files',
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
      <section className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            LocalKit Workbench
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Offline-first browser utilities. Every document, archive, and binary check runs directly in local memory with zero network uploads.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPalette}
          className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
        >
          <Search className="h-3.5 w-3.5" />
          Jump to any tool (Ctrl+K)
        </button>
      </section>

      {(favTools.length > 0 || recentTools.length > 0) && (
        <section className="grid gap-4 md:grid-cols-2">
          {favTools.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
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
                    className="lk-interactive rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {recentTools.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2.5">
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

      <section className="grid gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => onOpenCategory('pdf')}
          className="lk-interactive group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-left hover:border-[var(--accent)]"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <FileText className="h-4 w-4 text-[var(--accent)]" />
                PDF Suite
              </span>
              <span className="font-mono text-xs font-medium text-[var(--accent)] tabular-nums">
                {counts.pdf.implemented} / {counts.pdf.total} live
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              Viewer, studio, merge, split, page organizer, booklet/N-up imposition, signatures, redaction, encryption, DOCX/PPTX/Markdown/HTML/Images conversions.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)]">
            Browse {counts.pdf.total} PDF tools
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenCategory('files')}
          className="lk-interactive group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-left hover:border-[var(--accent)]"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <FolderArchive className="h-4 w-4 text-[var(--accent)]" />
                Files & Archives
              </span>
              <span className="font-mono text-xs font-medium text-[var(--accent)] tabular-nums">
                {counts.files.implemented} / {counts.files.total} live
              </span>
            </div>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              ZIP browser & builder, MD5/SHA-256/CRC32 hashing, AES-256-GCM encryption, magic-byte detector, hex viewer, batch rename, duplicate finder, and contact sheets.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)]">
            Browse 17 Files tools
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </button>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Quick Launch</h2>
          <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
            {liveCount} of {ALL_TOOLS.length} catalog tools active (Stage 1)
          </span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURED_SLUGS.map((slug) => {
            const tool = TOOL_BY_SLUG[slug];
            if (!tool) return null;
            return (
              <button
                key={slug}
                type="button"
                onClick={() => onOpenTool(slug)}
                className="lk-interactive rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left hover:border-[var(--accent)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {tool.name}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    /{tool.primaryCategory}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-2">
                  {tool.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <h2 className="mb-3 text-xs font-semibold text-[var(--text-primary)]">
          Full 12-Category Build Roadmap
        </h2>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-4 text-xs">
          {CATEGORIES.map((c) => {
            const info = counts[c.id];
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onOpenCategory(c.id)}
                className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-left hover:border-[var(--border-strong)]"
              >
                <span className="font-medium text-[var(--text-primary)]">{c.label}</span>
                <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  {info.implemented}/{info.total}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
