import type { UiFont, UiFontColor, UiTheme } from '../types/xiangqi';

export interface ThemeOption {
  id: UiTheme;
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
  group: 'ink' | 'classic';
}

export interface FontOption {
  id: UiFont;
  label: string;
  icon: string;
}

export interface FontColorOption {
  id: UiFontColor;
  label: string;
  color: string;
}

export const UI_THEMES: ThemeOption[] = [
  { id: 'bombarda', label: '爆破圣银', shortLabel: '圣银', color: '#cfdbe6', bg: '#12161a', group: 'ink' },
  { id: 'patronus', label: '守护神 · 冰蓝', shortLabel: '冰蓝', color: '#60d0f2', bg: '#050b12', group: 'ink' },
  { id: 'obsidian', label: '暗夜墨黑 · 羊皮纸金', shortLabel: '黑金', color: '#d6caa2', bg: '#070b10', group: 'ink' },
  { id: 'light', label: '经典浅色', shortLabel: '浅色', color: '#ffffff', bg: '#ffffff', group: 'classic' },
  { id: 'dark', label: '经典深色', shortLabel: '深色', color: '#2b3240', bg: '#14171c', group: 'classic' },
];

export const UI_FONTS: FontOption[] = [
  { id: 'brush', label: '狂舞毛笔', icon: '🖌' },
  { id: 'magic', label: '魔法宋', icon: '✒' },
  { id: 'xiaowei', label: '小魏体', icon: '✎' },
  { id: 'song', label: '宋体', icon: '宋' },
  { id: 'system', label: '系统默认', icon: 'Aa' },
];

export const UI_FCOLORS: FontColorOption[] = [
  { id: 'auto', label: '跟随主题', color: 'linear-gradient(135deg,#cfdbe6 33%,#60d0f2 33% 66%,#d6caa2 66%)' },
  { id: 'gold', label: '暗夜墨黑金晕', color: '#d6caa2' },
  { id: 'ice', label: '守护神暗黑冰蓝', color: '#60d0f2' },
  { id: 'silver', label: '爆破圣银星尘', color: '#cfdbe6' },
];

export function isInkTheme(theme: UiTheme): boolean {
  return theme === 'bombarda' || theme === 'patronus' || theme === 'obsidian';
}

export function getThemeOption(id: UiTheme): ThemeOption {
  return UI_THEMES.find((t) => t.id === id) || UI_THEMES[0];
}

export function getFontOption(id: UiFont): FontOption {
  return UI_FONTS.find((f) => f.id === id) || UI_FONTS[0];
}

export function getFontColorOption(id: UiFontColor): FontColorOption {
  return UI_FCOLORS.find((c) => c.id === id) || UI_FCOLORS[0];
}

export function applyInkTheme(theme: UiTheme, font: UiFont, fcolor: UiFontColor): void {
  const root = document.documentElement;
  const info = getThemeOption(theme);
  root.setAttribute('data-theme', theme);
  if (font === 'system') {
    root.removeAttribute('data-font');
    root.setAttribute('data-font', 'system');
  } else {
    root.setAttribute('data-font', font);
  }
  if (fcolor === 'auto') {
    root.removeAttribute('data-fcolor');
  } else {
    root.setAttribute('data-fcolor', fcolor);
  }
  root.style.backgroundColor = info.bg;
  root.style.colorScheme = theme === 'light' ? 'light' : 'dark';

  try {
    localStorage.setItem('site_theme', theme);
    localStorage.setItem('site_font', font);
    localStorage.setItem('site_fcolor', fcolor);
    const ng = JSON.parse(localStorage.getItem('nangao_ui_v1') || '{}');
    ng.theme = theme;
    ng.font = font;
    ng.fcolor = fcolor;
    localStorage.setItem('nangao_ui_v1', JSON.stringify(ng));
  } catch {
    // ignore storage errors
  }
}

export interface InkThemeAPI {
  THEMES: Record<string, { label: string; color: string; bg: string }>;
  FONTS: Record<string, { label: string; icon: string }>;
  FCOLORS: Record<string, { label: string; color: string }>;
  THEME_ORDER: UiTheme[];
  FONT_ORDER: UiFont[];
  FCOLOR_ORDER: UiFontColor[];
  getTheme: () => UiTheme;
  getFont: () => UiFont;
  getFcolor: () => UiFontColor;
  setTheme: (theme: UiTheme) => void;
  setFont: (font: UiFont) => void;
  setFcolor: (fcolor: UiFontColor) => void;
  cycleTheme: () => void;
  cycleFont: () => void;
  cycleFcolor: () => void;
}

declare global {
  interface Window {
    InkTheme?: InkThemeAPI;
  }
}

const THEME_ORDER: UiTheme[] = ['bombarda', 'patronus', 'obsidian', 'light', 'dark'];
const FONT_ORDER: UiFont[] = ['brush', 'magic', 'xiaowei', 'song', 'system'];
const FCOLOR_ORDER: UiFontColor[] = ['auto', 'gold', 'ice', 'silver'];

export function registerInkThemeBridge(
  stateRef: { current: { theme: UiTheme; font: UiFont; fcolor: UiFontColor } },
  onChange: (patch: { uiTheme?: UiTheme; uiFont?: UiFont; uiFontColor?: UiFontColor; appearance?: 'light' | 'dark' }) => void,
): void {
  const api: InkThemeAPI = {
    THEMES: Object.fromEntries(UI_THEMES.map((t) => [t.id, { label: t.label, color: t.color, bg: t.bg }])),
    FONTS: Object.fromEntries(UI_FONTS.map((f) => [f.id, { label: f.label, icon: f.icon }])),
    FCOLORS: Object.fromEntries(UI_FCOLORS.map((c) => [c.id, { label: c.label, color: c.color }])),
    THEME_ORDER,
    FONT_ORDER,
    FCOLOR_ORDER,
    getTheme: () => stateRef.current.theme,
    getFont: () => stateRef.current.font,
    getFcolor: () => stateRef.current.fcolor,
    setTheme: (theme) => {
      if (!THEME_ORDER.includes(theme)) return;
      onChange({ uiTheme: theme, appearance: theme === 'light' ? 'light' : 'dark' });
    },
    setFont: (font) => {
      if (!FONT_ORDER.includes(font)) return;
      onChange({ uiFont: font });
    },
    setFcolor: (fcolor) => {
      if (!FCOLOR_ORDER.includes(fcolor)) return;
      onChange({ uiFontColor: fcolor });
    },
    cycleTheme: () => {
      const idx = THEME_ORDER.indexOf(stateRef.current.theme);
      api.setTheme(THEME_ORDER[(idx + 1) % THEME_ORDER.length]);
    },
    cycleFont: () => {
      const idx = FONT_ORDER.indexOf(stateRef.current.font);
      api.setFont(FONT_ORDER[(idx + 1) % FONT_ORDER.length]);
    },
    cycleFcolor: () => {
      const idx = FCOLOR_ORDER.indexOf(stateRef.current.fcolor);
      api.setFcolor(FCOLOR_ORDER[(idx + 1) % FCOLOR_ORDER.length]);
    },
  };
  window.InkTheme = api;
}
