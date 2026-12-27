import React, { useState } from 'react';
import { Palette, X } from 'lucide-react';
import type { AppSettings } from '../types/xiangqi';
import {
  getThemeOption,
  UI_FCOLORS,
  UI_FONTS,
  UI_THEMES,
} from '../core/inkTheme';

interface ThemeSwitcherProps {
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({ settings, onUpdate }) => {
  const [open, setOpen] = useState(false);

  const inkThemes = UI_THEMES.filter((t) => t.group === 'ink');
  const classicThemes = UI_THEMES.filter((t) => t.group === 'classic');
  const quickDots = [...inkThemes, classicThemes[0]]; // 圣银 / 冰蓝 / 黑金 / 浅色
  const activeMeta = getThemeOption(settings.uiTheme);

  const pickTheme = (id: AppSettings['uiTheme']) => {
    onUpdate({
      uiTheme: id,
      appearance: id === 'light' ? 'light' : 'dark',
    });
  };

  return (
    <>
      <div className="theme-switcher-fab" role="group" aria-label="主题切换">
        {quickDots.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`ts-dot ${settings.uiTheme === t.id ? 'active' : ''}`}
            data-set-theme={t.id}
            title={`切换主题：${t.label}`}
            aria-label={`切换主题：${t.label}`}
            aria-pressed={settings.uiTheme === t.id}
            onClick={() => pickTheme(t.id)}
          >
            <i style={{ background: t.color }} />
          </button>
        ))}
        <button
          type="button"
          className="ts-trigger"
          title="打开主题 / 字体 / 发光字色设置"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <Palette size={14} />
          <span>{activeMeta.shortLabel}</span>
        </button>
      </div>

      {open && (
        <>
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 180 }}
            onClick={() => setOpen(false)}
          />
          <div className="ts-popover" role="dialog" aria-label="主题模版切换面板">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--h2-color, var(--text))', textShadow: 'var(--h2-shadow, none)' }}>
                主题模版（Ink Studio）
              </span>
              <button type="button" className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => setOpen(false)} aria-label="关闭">
                <X size={14} />
              </button>
            </div>

            <div className="ts-section-title">暗夜魔法主题（3 种）</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {inkThemes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`ts-chip ${settings.uiTheme === t.id ? 'active' : ''}`}
                  data-set-theme={t.id}
                  style={{ justifyContent: 'flex-start', padding: '7px 10px' }}
                  onClick={() => pickTheme(t.id)}
                >
                  <span className="ts-chip-dot" style={{ background: t.color }} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <div className="ts-section-title">经典模式（2 种）</div>
            <div className="ts-grid-2">
              {classicThemes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`ts-chip ${settings.uiTheme === t.id ? 'active' : ''}`}
                  data-set-theme={t.id}
                  onClick={() => pickTheme(t.id)}
                >
                  <span className="ts-chip-dot" style={{ background: t.color }} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            <div className="ts-section-title">显示字体（5 种）</div>
            <div className="ts-grid-2">
              {UI_FONTS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`ts-chip ${settings.uiFont === f.id ? 'active' : ''}`}
                  data-set-font={f.id}
                  onClick={() => onUpdate({ uiFont: f.id })}
                >
                  <span>{f.icon}</span>
                  <span>{f.label}</span>
                </button>
              ))}
            </div>

            <div className="ts-section-title">标题发光字色（独立叠加）</div>
            <div className="ts-grid-2">
              {UI_FCOLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`ts-chip ${settings.uiFontColor === c.id ? 'active' : ''}`}
                  data-set-fcolor={c.id}
                  style={{ justifyContent: 'flex-start' }}
                  onClick={() => onUpdate({ uiFontColor: c.id })}
                >
                  <span className="ts-chip-dot" style={{ background: c.color }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {c.id === 'auto' ? '跟随主题' : c.id === 'gold' ? '墨黑金晕' : c.id === 'ice' ? '暗黑冰蓝' : '圣银星尘'}
                  </span>
                </button>
              ))}
            </div>

            <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
              已接入 <code>theme-template</code> 模版 · 自动记忆偏好
            </div>
          </div>
        </>
      )}
    </>
  );
};
