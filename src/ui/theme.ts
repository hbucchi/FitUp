export type ThemeId = 'forest' | 'light' | 'dark' | 'sage' | 'navy';

export interface ThemeOption {
  id: ThemeId;
  label: string;
  swatch: string;
  accent: string;
  metaColor: string;
}

export const THEMES: ThemeOption[] = [
  { id: 'forest', label: 'Dark green', swatch: '#1e352b', accent: '#d8bc8e', metaColor: '#1e352b' },
  { id: 'sage', label: 'Light green', swatch: '#eef4ef', accent: '#2d5a43', metaColor: '#eef4ef' },
  { id: 'navy', label: 'Navy blue', swatch: '#18263b', accent: '#d9be90', metaColor: '#18263b' },
  { id: 'light', label: 'Light', swatch: '#ffffff', accent: '#111111', metaColor: '#ffffff' },
  { id: 'dark', label: 'Dark', swatch: '#111113', accent: '#f5f5f7', metaColor: '#111113' },
];

const KEY = 'micenae:theme';
export const DEFAULT_THEME: ThemeId = 'forest';

export function getTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(KEY) as ThemeId | null;
    if (saved && THEMES.some((t) => t.id === saved)) return saved;
  } catch { /* private mode / SSR */ }
  return DEFAULT_THEME;
}

export function applyTheme(id: ThemeId) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = id;
  const opt = THEMES.find((t) => t.id === id) ?? THEMES[0];
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = opt.metaColor;
}

export function setTheme(id: ThemeId) {
  try { localStorage.setItem(KEY, id); } catch { /* ignore */ }
  applyTheme(id);
}

export function initTheme() {
  applyTheme(getTheme());
}
