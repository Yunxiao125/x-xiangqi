import React from 'react';
import {
  Search,
  Swords,
  Library,
  Target,
  FileWarning,
  LayoutGrid,
  Box,
  HelpCircle,
  MessageSquare,
  Contrast,
  User,
  Settings,
  CornerUpLeft,
} from 'lucide-react';
import type { AppSettings } from '../types/xiangqi';
import { t } from '../core/i18n';

export type RouteId =
  | 'analyze'
  | 'play'
  | 'records'
  | 'puzzles'
  | 'study'
  | 'jieqi'
  | 'jieqi-play'
  | 'feedback'
  | 'me'
  | 'settings';

interface NavRailProps {
  route: RouteId;
  onNavigate: (r: RouteId) => void;
  settings: AppSettings;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenPopover: (kind: 'view' | 'help' | 'appearance', anchor: DOMRect) => void;
}

export const NavRail: React.FC<NavRailProps> = ({
  route,
  onNavigate,
  settings,
  mobileOpen,
  onCloseMobile,
  onOpenPopover,
}) => {
  const lang = settings.language;
  const go = (r: RouteId) => {
    onNavigate(r);
    onCloseMobile();
  };

  const isJieqi = route === 'jieqi' || route === 'jieqi-play';

  return (
    <>
      {mobileOpen && <div className="nav-drawer-backdrop" onClick={onCloseMobile} />}
      <nav className={`nav-rail ${mobileOpen ? 'open' : ''}`} aria-label="主导航">
        {isJieqi ? (
          <>
            <button className="nav-btn" onClick={() => go('analyze')} title={t(lang, 'navXiangqi')}>
              <CornerUpLeft size={19} />
              <span>{t(lang, 'navXiangqi')}</span>
            </button>
            <button className={`nav-btn ${route === 'jieqi' ? 'active' : ''}`} onClick={() => go('jieqi')} title={t(lang, 'navJieqi')}>
              <LayoutGrid size={19} />
              <span>{t(lang, 'navJieqi')}</span>
            </button>
            <button className={`nav-btn ${route === 'jieqi-play' ? 'active' : ''}`} onClick={() => go('jieqi-play')} title={t(lang, 'navPlay')}>
              <Swords size={19} />
              <span>{t(lang, 'navPlay')}</span>
            </button>
            <button
              className="nav-btn"
              onClick={(e) => onOpenPopover('view', e.currentTarget.getBoundingClientRect())}
              title={t(lang, 'navView')}
            >
              <Box size={19} />
              <span>{t(lang, 'navView')}</span>
            </button>
          </>
        ) : (
          <>
            <button className={`nav-btn ${route === 'analyze' ? 'active' : ''}`} onClick={() => go('analyze')}>
              <Search size={19} />
              <span>{t(lang, 'navAnalyze')}</span>
            </button>
            <button className={`nav-btn ${route === 'play' ? 'active' : ''}`} onClick={() => go('play')}>
              <Swords size={19} />
              <span>{t(lang, 'navPlay')}</span>
            </button>
            <button className={`nav-btn ${route === 'records' ? 'active' : ''}`} onClick={() => go('records')}>
              <Library size={19} />
              <span>{t(lang, 'navLibrary')}</span>
            </button>
            <button className={`nav-btn ${route === 'puzzles' ? 'active' : ''}`} onClick={() => go('puzzles')}>
              <Target size={19} />
              <span>{t(lang, 'navPuzzles')}</span>
            </button>
            <button className={`nav-btn ${route === 'study' ? 'active' : ''}`} onClick={() => go('study')}>
              <FileWarning size={19} />
              <span>{t(lang, 'navMistakes')}</span>
            </button>
            {settings.showJieqiEntry && (
              <button className="nav-btn" onClick={() => go('jieqi')}>
                <LayoutGrid size={19} />
                <span>{t(lang, 'navJieqi')}</span>
              </button>
            )}
            <button
              className="nav-btn"
              onClick={(e) => onOpenPopover('view', e.currentTarget.getBoundingClientRect())}
            >
              <Box size={19} />
              <span>{t(lang, 'navView')}</span>
            </button>
          </>
        )}

        <div className="nav-rail-spacer" />

        <button
          className="nav-btn"
          onClick={(e) => onOpenPopover('help', e.currentTarget.getBoundingClientRect())}
        >
          <HelpCircle size={19} />
          <span>{t(lang, 'navHelp')}</span>
        </button>
        <button className={`nav-btn ${route === 'feedback' ? 'active' : ''}`} onClick={() => go('feedback')}>
          <MessageSquare size={19} />
          <span>{t(lang, 'navFeedback')}</span>
        </button>
        <button
          className="nav-btn"
          onClick={(e) => onOpenPopover('appearance', e.currentTarget.getBoundingClientRect())}
        >
          <Contrast size={19} />
          <span>{t(lang, 'navAppearance')}</span>
        </button>
        <button className={`nav-btn ${route === 'me' ? 'active' : ''}`} onClick={() => go('me')}>
          <User size={19} />
          <span>{t(lang, 'navMe')}</span>
        </button>
        <button className={`nav-btn ${route === 'settings' ? 'active' : ''}`} onClick={() => go('settings')}>
          <Settings size={19} />
          <span>{t(lang, 'navSettings')}</span>
        </button>
      </nav>
    </>
  );
};
