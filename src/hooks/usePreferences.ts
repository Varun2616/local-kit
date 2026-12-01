import { useCallback, useEffect, useState } from 'react';

const FAVORITES_KEY = 'localkit.favorites';
const RECENTS_KEY = 'localkit.recents';
const SIDEBAR_KEY = 'localkit.sidebarCollapsed';
const MAX_RECENTS = 14;

function readArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function usePreferences() {
  const [favorites, setFavorites] = useState<string[]>(() => readArray(FAVORITES_KEY));
  const [recents, setRecents] = useState<string[]>(() => readArray(RECENTS_KEY));
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENTS_KEY, JSON.stringify(recents));
    } catch {
      // ignore
    }
  }, [recents]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, String(sidebarCollapsed));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  const toggleFavorite = useCallback((slug: string) => {
    setFavorites((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [slug, ...prev]
    );
  }, []);

  const recordRecent = useCallback((slug: string) => {
    setRecents((prev) => [slug, ...prev.filter((item) => item !== slug)].slice(0, MAX_RECENTS));
  }, []);

  return {
    favorites,
    recents,
    toggleFavorite,
    recordRecent,
    sidebarCollapsed,
    setSidebarCollapsed,
  };
}

export function useOnlineStatus() {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [swReady, setSwReady] = useState<boolean>(false);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then(() => setSwReady(true))
        .catch(() => setSwReady(false));
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return { online, swReady };
}
