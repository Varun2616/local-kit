import React, { useEffect } from 'react';
import {
  Briefcase,
  Code2,
  Database,
  FileText,
  Film,
  FolderArchive,
  Home,
  Image as ImageIcon,
  Palette,
  Share2,
  Shield,
  Type,
  Wrench,
  X,
} from 'lucide-react';
import { ALL_TOOLS, CATEGORY_MAP, getCategoryCounts } from '../registry/catalog';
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

const SUITE_GROUPS: { label: string; ids: CategoryId[] }[] = [
  { label: 'Documents & Text', ids: ['pdf', 'files', 'text'] },
  { label: 'Visual & Media', ids: ['images', 'design', 'media'] },
  { label: 'Engineering & Data', ids: ['developer', 'data', 'security'] },
  { label: 'Daily & Business', ids: ['utilities', 'business', 'social'] },
];

interface SidebarProps {
  activeCategory: CategoryId | 'home';
  collapsed: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectHome: () => void;
  onSelectCategory: (cat: CategoryId) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeCategory,
  collapsed,
  mobileOpen,
  onCloseMobile,
  onSelectHome,
  onSelectCategory,
}) => {
  const counts = getCategoryCounts();
  const liveCount = ALL_TOOLS.filter((tool) => tool.implemented).length;

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const content = (
    <div className="flex h-full flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-rail)]">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-3.5">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            onSelectHome();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left rounded-lg px-1 py-1 hover:opacity-90"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-hidden="true">
            <rect width="24" height="24" rx="6" fill="var(--text-primary)" />
            <rect x="4.5" y="4.5" width="6.5" height="6.5" rx="1.5" fill="var(--bg-surface)" />
            <rect x="13" y="4.5" width="6.5" height="6.5" rx="1.5" fill="var(--accent)" />
            <rect x="4.5" y="13" width="6.5" height="6.5" rx="1.5" fill="var(--bg-surface)" fillOpacity="0.45" />
            <rect x="13" y="13" width="6.5" height="6.5" rx="1.5" fill="var(--bg-surface)" />
          </svg>
          {!collapsed && (
            <div className="leading-tight">
              <span className="block text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                LocalKit
              </span>
              <span className="block text-[10px] text-[var(--text-muted)]">
                Offline Workbench
              </span>
            </div>
          )}
        </a>

        <button
          type="button"
          onClick={onCloseMobile}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1" aria-label="Tool suites">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            onSelectHome();
            onCloseMobile();
          }}
          title="All Suites Home"
          className={[
            'lk-interactive flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium',
            activeCategory === 'home'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border-subtle)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
          ].join(' ')}
        >
          <Home className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="flex-1 text-left">All Suites</span>}
        </a>

        {SUITE_GROUPS.map((group) => (
          <div key={group.label} className="pt-3 space-y-0.5">
            {!collapsed && (
              <div className="px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                {group.label}
              </div>
            )}
            {group.ids.map((catId) => {
              const cat = CATEGORY_MAP[catId];
              const Icon = CATEGORY_ICONS[catId];
              const isActive = activeCategory === catId;
              const info = counts[catId];
              return (
                <a
                  key={catId}
                  href={`#/c/${catId}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectCategory(catId);
                    onCloseMobile();
                  }}
                  title={cat.label}
                  className={[
                    'lk-interactive flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium',
                    isActive
                      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
                  ].join(' ')}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && (
                    <>
                      <span className="flex-1 truncate text-left">{cat.label}</span>
                      <span className="font-mono text-[11px] tabular-nums opacity-70">
                        {info.total}
                      </span>
                    </>
                  )}
                </a>
              );
            })}
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div className="border-t border-[var(--border-subtle)] px-3.5 py-3 text-[11px] text-[var(--text-muted)]">
          <p className="font-medium text-[var(--text-secondary)] tabular-nums">
            {liveCount} tools ready offline
          </p>
          <p className="mt-0.5">Processed strictly in local memory</p>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        className={[
          'hidden lg:block shrink-0 h-full transition-[width] duration-150',
          collapsed ? 'w-16' : 'w-64',
        ].join(' ')}
      >
        {content}
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Suite navigation"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-[100dvh] w-[min(18rem,82vw)] shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
};
