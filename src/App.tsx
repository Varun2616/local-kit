import { Suspense, useEffect, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { Sidebar } from './components/Sidebar';
import { ToolHeader } from './components/ToolHeader';
import { TopBar } from './components/TopBar';
import { useOnlineStatus, usePreferences } from './hooks/usePreferences';
import { useTheme } from './hooks/useTheme';
import { CategoryPage } from './pages/CategoryPage';
import { HomePage } from './pages/HomePage';
import { CATEGORY_MAP, TOOL_BY_SLUG } from './registry/catalog';
import { renderImplementedTool } from './registry/toolRoutes';
import type { CategoryId } from './types/tool';

type RouteState =
  | { view: 'home' }
  | { view: 'category'; category: CategoryId }
  | { view: 'tool'; slug: string };

function parseHashRoute(): RouteState {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('/t/')) {
    const slug = hash.slice(3).trim();
    if (TOOL_BY_SLUG[slug]) return { view: 'tool', slug };
  }
  if (hash.startsWith('/c/')) {
    const cat = hash.slice(3).trim() as CategoryId;
    if (CATEGORY_MAP[cat]) return { view: 'category', category: cat };
  }
  return { view: 'home' };
}

export function App() {
  const [route, setRoute] = useState<RouteState>(parseHashRoute);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [resetSeed, setResetSeed] = useState(0);

  const { theme, toggleTheme, accent, setAccent } = useTheme();
  const {
    favorites,
    recents,
    toggleFavorite,
    recordRecent,
    sidebarCollapsed,
    setSidebarCollapsed,
  } = usePreferences();
  const { online, swReady } = useOnlineStatus();

  useEffect(() => {
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigateHome = () => {
    window.location.hash = '#/';
  };

  const navigateCategory = (cat: CategoryId) => {
    window.location.hash = `#/c/${cat}`;
  };

  const navigateTool = (slug: string) => {
    const tool = TOOL_BY_SLUG[slug];
    if (!tool) return;
    if (!tool.implemented) {
      navigateCategory(tool.primaryCategory);
      return;
    }
    recordRecent(slug);
    setResetSeed(0);
    window.location.hash = `#/t/${slug}`;
  };

  const activeCategory: CategoryId | 'home' =
    route.view === 'category'
      ? route.category
      : route.view === 'tool'
        ? TOOL_BY_SLUG[route.slug]?.primaryCategory ?? 'home'
        : 'home';

  const breadcrumb =
    route.view === 'home'
      ? ['LocalKit', 'Workbench']
      : route.view === 'category'
        ? ['LocalKit', CATEGORY_MAP[route.category].label]
        : [
            'LocalKit',
            CATEGORY_MAP[TOOL_BY_SLUG[route.slug].primaryCategory].label,
            TOOL_BY_SLUG[route.slug].name,
          ];

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        activeCategory={activeCategory}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectHome={navigateHome}
        onSelectCategory={navigateCategory}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          breadcrumb={breadcrumb}
          theme={theme}
          accent={accent}
          sidebarCollapsed={sidebarCollapsed}
          online={online}
          swReady={swReady}
          onToggleTheme={toggleTheme}
          onChangeAccent={setAccent}
          onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenCommandPalette={() => setPaletteOpen(true)}
        />

        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-5xl">
            {route.view === 'home' && (
              <HomePage
                favorites={favorites}
                recents={recents}
                onOpenTool={navigateTool}
                onOpenCategory={navigateCategory}
                onOpenPalette={() => setPaletteOpen(true)}
              />
            )}

            {route.view === 'category' && (
              <CategoryPage
                category={route.category}
                favorites={favorites}
                onOpenTool={navigateTool}
                onToggleFavorite={toggleFavorite}
              />
            )}

            {route.view === 'tool' && (
              <div className="space-y-5">
                <ToolHeader
                  tool={TOOL_BY_SLUG[route.slug]}
                  isFavorite={favorites.includes(route.slug)}
                  onToggleFavorite={() => toggleFavorite(route.slug)}
                  onReset={() => setResetSeed((s) => s + 1)}
                />
                <Suspense
                  fallback={
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 space-y-3">
                      <div className="h-4 w-44 rounded bg-[var(--bg-muted)] animate-pulse" />
                      <div className="h-28 w-full rounded-lg bg-[var(--bg-muted)]/70 animate-pulse" />
                    </div>
                  }
                >
                  <div key={`${route.slug}-${resetSeed}`}>
                    {renderImplementedTool(route.slug)}
                  </div>
                </Suspense>
              </div>
            )}
          </div>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onSelectTool={navigateTool}
        favorites={favorites}
        recents={recents}
      />
    </div>
  );
}

export default App;
