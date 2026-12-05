import React, { useState, useEffect } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { FiRadio, FiClock, FiMenu, FiGlobe, FiSun, FiMoon } from 'react-icons/fi';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

export default function Navbar({ onMenuClick }) {
  const location = useLocation();
  const { language, toggleLanguage, t } = useLanguage();
  const { user } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [timeStr, setTimeStr] = useState(new Date().toLocaleTimeString());

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeStr(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const routeTitles = {
    '/dashboard': t('dashboardTitle'),
    '/map': t('mapTitle'),
    '/analytics': t('analyticsTitle'),
    '/alerts': t('alertsTitle'),
    '/profile': t('profileTitle'),
    '/admin': t('adminTitle'),
  };

  const currentTitle = routeTitles[location.pathname] || 'OceanFusion AI Platform';

  return (
    <header className="h-16 bg-white/75 dark:bg-slate-900/75 backdrop-blur-md border-b border-white/60 dark:border-white/10 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-30 shadow-[0_4px_20px_rgba(15,23,42,0.05)] flex-shrink-0 transition-colors duration-200">
      {/* Mobile Menu Button & Title */}
      <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 pr-2">
        {onMenuClick && (
          <button
            onClick={onMenuClick}
            className="lg:hidden p-2 -ml-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-white/60 dark:hover:bg-white/10 hover:text-ocean-primary transition-all active:scale-95 flex-shrink-0"
            aria-label="Open menu"
          >
            <FiMenu className="w-5 h-5" />
          </button>
        )}
        <div className="flex items-center min-w-0">
          <h2 className="text-base sm:text-lg font-bold font-heading text-slate-900 dark:text-slate-100 leading-tight truncate">
            {currentTitle}
          </h2>
        </div>
      </div>

      {/* Status Bar & Controls */}
      <div className="flex items-center gap-2 sm:gap-3 text-xs font-semibold flex-shrink-0">
        {/* Dark / Light Mode Toggle Button */}
        <button
          onClick={toggleTheme}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/65 dark:bg-white/10 backdrop-blur-md border border-slate-200/80 dark:border-white/15 hover:border-sky-400/60 text-slate-800 dark:text-slate-100 hover:text-ocean-primary transition-all duration-200 active:scale-95 shadow-sm group"
          title={isDark ? (language === 'ta' ? 'வெளிச்சப் பயன்முறை (Light Mode)' : 'Switch to Light Theme') : (language === 'ta' ? 'இருள் பயன்முறை (Dark Mode)' : 'Switch to Dark Theme')}
          aria-label="Toggle Theme"
        >
          {isDark ? (
            <>
              <FiSun className="w-4 h-4 text-amber-400 group-hover:rotate-45 transition-transform" />
              <span className="hidden sm:inline font-bold">{language === 'ta' ? 'பகல்' : 'Light'}</span>
            </>
          ) : (
            <>
              <FiMoon className="w-4 h-4 text-sky-600 group-hover:-rotate-12 transition-transform" />
              <span className="hidden sm:inline font-bold">{language === 'ta' ? 'இரவு' : 'Dark'}</span>
            </>
          )}
        </button>

        {/* Language Switcher Toggle Button */}
        <button
          onClick={() => toggleLanguage()}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/65 dark:bg-white/10 backdrop-blur-md border border-slate-200/80 dark:border-white/15 hover:border-sky-400/60 text-sky-700 dark:text-sky-300 transition-all duration-200 active:scale-95 shadow-sm"
          title="Switch Language / மொழியை மாற்று"
        >
          <FiGlobe className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          <span className="font-bold">{language === 'en' ? 'தமிழ்' : 'English'}</span>
        </button>

        {/* Live Telemetry Indicator */}
        <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/15 dark:bg-emerald-500/15 backdrop-blur-md border border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
          <FiRadio className="w-4 h-4 text-emerald-600 dark:text-emerald-400 animate-pulse" />
          <span>{t('liveTelemetryFeeds')}</span>
        </div>

        {/* Clock */}
        <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/65 dark:bg-white/10 backdrop-blur-md border border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-slate-200 font-mono">
          <FiClock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          <span>{timeStr}</span>
        </div>
      </div>
    </header>
  );
}
