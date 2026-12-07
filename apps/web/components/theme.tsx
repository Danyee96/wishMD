'use client';

import { Moon, Sun } from 'lucide-react';
import { systemQuery, themeKey } from '@/lib/theme';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

type ThemePreference = 'system' | 'light' | 'dark';
type Theme = Exclude<ThemePreference, 'system'>;

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(themeKey);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {}
  return 'system';
}

const ThemeContext = createContext<{
  preference: ThemePreference;
  theme: Theme | null;
  setPreference: (preference: ThemePreference) => void;
}>({ preference: 'system', theme: null, setPreference: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>('system');
  const [theme, setTheme] = useState<Theme | null>(null);
  const currentPreference = useRef<ThemePreference>('system');

  useEffect(() => {
    const media = matchMedia(systemQuery);
    function sync(saved: ThemePreference) {
      currentPreference.current = saved;
      const next = saved === 'system' ? (media.matches ? 'dark' : 'light') : saved;
      document.documentElement.dataset.theme = next;
      setPreference(saved);
      setTheme(next);
    }
    const onSystemChange = () => sync(currentPreference.current);
    function onStorage(event: StorageEvent) {
      if (event.key === themeKey || event.key === null) sync(readPreference());
    }
    sync(readPreference());
    media.addEventListener('change', onSystemChange);
    window.addEventListener('storage', onStorage);
    return () => {
      media.removeEventListener('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  function changePreference(next: ThemePreference) {
    currentPreference.current = next;
    const resolved = next === 'system' ? (matchMedia(systemQuery).matches ? 'dark' : 'light') : next;
    try { localStorage.setItem(themeKey, next); } catch {}
    document.documentElement.dataset.theme = resolved;
    setPreference(next);
    setTheme(resolved);
  }

  return <ThemeContext.Provider value={{ preference, theme, setPreference: changePreference }}>{children}</ThemeContext.Provider>;
}

export function ThemeToggle({ menu = false }: { menu?: boolean }) {
  const { theme, setPreference } = useContext(ThemeContext);
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'dark' ? 'Switch to dark theme' : 'Switch to light theme';
  const Icon = next === 'dark' ? Moon : Sun;

  return (
    <button
      type="button"
      role={menu ? 'menuitem' : undefined}
      className={menu
        ? 'flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-[15px] text-ink-2 hover:bg-surface-hover'
        : 'btn btn-ghost size-9 shrink-0 !p-0'}
      aria-label={label}
      title={label}
      disabled={theme === null}
      onClick={() => setPreference(next)}
    >
      <Icon size={menu ? 16 : 18} aria-hidden />
      {menu && label}
    </button>
  );
}

export function ThemePreferenceField() {
  const { preference, theme, setPreference } = useContext(ThemeContext);

  return (
    <select
      className="field max-w-xs"
      aria-label="Color theme"
      value={preference}
      disabled={theme === null}
      onChange={(event) => {
        const value = event.target.value;
        if (value === 'light' || value === 'dark' || value === 'system') setPreference(value);
      }}
    >
      <option value="system">Use device setting</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  );
}
