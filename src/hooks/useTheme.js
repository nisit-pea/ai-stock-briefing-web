import { useCallback, useEffect, useState } from 'react';
import { THEME_STORAGE_KEY, useThemeContext } from '../context/ThemeContext';

function getFallbackIsDark() {
  if (typeof window === 'undefined') return false;
  try {
    const saved =
      window.localStorage.getItem(THEME_STORAGE_KEY) ||
      window.localStorage.getItem('theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
  } catch {
    return false;
  }
}

export function useTheme() {
  const ctx = useThemeContext();
  const [fallbackDark, setFallbackDark] = useState(getFallbackIsDark);

  useEffect(() => {
    if (ctx) return;
    document.documentElement.classList.toggle('dark', fallbackDark);
  }, [ctx, fallbackDark]);

  const fallbackSetTheme = useCallback((nextTheme) => {
    const nextIsDark = nextTheme === 'dark';
    setFallbackDark(nextIsDark);
    document.documentElement.classList.toggle('dark', nextIsDark);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextIsDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const fallbackToggle = useCallback(() => {
    setFallbackDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  if (ctx) {
    return ctx;
  }

  return {
    theme: fallbackDark ? 'dark' : 'light',
    isDark: fallbackDark,
    setTheme: fallbackSetTheme,
    toggleTheme: fallbackToggle,
  };
}
