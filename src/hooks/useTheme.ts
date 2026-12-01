import { useEffect, useState } from 'react';
import type { AccentId, ThemeMode } from '../types/tool';

const THEME_KEY = 'localkit.theme';
const ACCENT_KEY = 'localkit.accent.v2';

function getInitialTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function getInitialAccent(): AccentId {
  try {
    const stored = localStorage.getItem(ACCENT_KEY);
    if (
      stored === 'cobalt' ||
      stored === 'emerald' ||
      stored === 'amber' ||
      stored === 'crimson' ||
      stored === 'indigo'
    ) {
      return stored;
    }
  } catch {
    // ignore
  }
  return 'emerald';
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [accent, setAccent] = useState<AccentId>(getInitialAccent);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.accent = accent;
    try {
      localStorage.setItem(THEME_KEY, theme);
      localStorage.setItem(ACCENT_KEY, accent);
    } catch {
      // ignore
    }
  }, [theme, accent]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return { theme, setTheme, toggleTheme, accent, setAccent };
}
