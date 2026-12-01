import React from 'react';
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
import { ALL_TOOLS, CATEGORIES, getCategoryCounts } from '../registry/catalog';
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

  const content = (
    <div className="flex h-full flex-col bg-[var(--bg-rail)] border-r border-[var(--border-subtle)]">
      <div className="flex h-12 items-center justify-between border-b border-[var(--border-subtle)] px-3.5">
        <button
          type="button"
          onClick={() => {
            onSelectHome();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-hidden="true">
            <rect width="24" height="24" rx="6" fill="var(--text-primary)" />
            <rect x="4.5" y="4.5" width="6.5" height="6.5" rx="1.5" fill="var(--bg-surface)" />
            <rect x="13" y="4.5" width="6.5" height="6.5" rx="1.5" fill="var(--accent)" />
            <rect x="4.5" y="13" width="6.5" height="6.5" rx="1.5" fill="var(--bg-surface)" fillOpacity="0.45" />
            <rect x="13" y="13" width="6.5" height="6.5" rx="1.5" fill="var(--bg-surface)" />
          </svg>
          {!collapsed && (
            <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              LocalKit
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-1" aria-label="Categories">
        <button
          type="button"
          onClick={() => {
            onSelectHome();
            onCloseMobile();
          }}
          title="Home"
          className={[
            'lk-interactive flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium',
            activeCategory === 'home'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]',
          ].join(' ')}
        >
          <Home className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="flex-1 text-left">Workbench</span>}
        </button>

        {!collapsed && (
          <div className="px-2.5 pt-3 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
            Active Suites
          </div>
        )}

        {CATEGORIES.filter((c) => c.stage === 1).map((cat) => {
          const Icon = CATEGORY_ICONS[cat.id];
          const isActive = activeCategory === cat.id;
          const info = counts[cat.id];
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                onSelectCategory(cat.id);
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
                  <span className="font-mono text-[11px] tabular-nums opacity-75">
                    {info.total}
                  </span>
                </>
              )}
            </button>
          );
        })}

        {!collapsed && (
          <div className="px-2.5 pt-3 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
            Upcoming Stages
          </div>
        )}

        {CATEGORIES.filter((c) => c.stage > 1).map((cat) => {
          const Icon = CATEGORY_ICONS[cat.id];
          const isActive = activeCategory === cat.id;
          const info = counts[cat.id];
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                onSelectCategory(cat.id);
                onCloseMobile();
              }}
              title={`${cat.label} (Stage ${cat.stage})`}
              className={[
                'lk-interactive flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs',
                isActive
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]',
              ].join(' ')}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 truncate text-left">{cat.label}</span>
                  <span className="font-mono text-[10px] tabular-nums">
                    {info.implemented > 0 ? `${info.implemented}/${info.total}` : `S${cat.stage}`}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </nav>

      {!collapsed && (
        <div className="border-t border-[var(--border-subtle)] px-3.5 py-2.5 text-[11px] text-[var(--text-muted)]">
          <p className="font-medium text-[var(--text-secondary)]">{liveCount} live · {ALL_TOOLS.length} catalogued</p>
          <p className="mt-0.5">100% local browser execution</p>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        className={[
          'hidden lg:block shrink-0 h-full transition-[width] duration-150',
          collapsed ? 'w-16' : 'w-60',
        ].join(' ')}
      >
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={onCloseMobile} />
          <aside className="relative z-10 h-full w-64">{content}</aside>
        </div>
      )}
    </>
  );
};
