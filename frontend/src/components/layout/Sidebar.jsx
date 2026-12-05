import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  FiGrid,
  FiMap,
  FiCpu,
  FiBarChart2,
  FiAlertTriangle,
  FiActivity,
  FiX,
  FiSettings,
  FiLogOut,
  FiUser
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

const handleGlowMouseMove = (e) => {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
};

const Sidebar = React.memo(function Sidebar({ onClose }) {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const defaultFallback = user?.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user?.name || 'User')}&backgroundColor=0284c7`;

  const [avatar, setAvatar] = React.useState(() => {
    return localStorage.getItem(`oceanfusion_avatar_${user?.id}`) || user?.avatar || defaultFallback;
  });

  React.useEffect(() => {
    const updated = localStorage.getItem(`oceanfusion_avatar_${user?.id}`) || user?.avatar;
    if (updated) setAvatar(updated);

    const handleStorage = () => {
      const stored = localStorage.getItem(`oceanfusion_avatar_${user?.id}`) || user?.avatar;
      if (stored) setAvatar(stored);
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [user?.id, user?.avatar]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { path: '/dashboard', label: t('dashboard'), icon: FiGrid },
    { path: '/map', label: t('oceanMap'), icon: FiMap },
    { path: '/analytics', label: t('analytics'), icon: FiBarChart2 },
    { path: '/alerts', label: t('alerts'), icon: FiAlertTriangle },
  ];

  const userAvatar = avatar || user?.avatar || defaultFallback;

  return (
    <aside className="w-64 bg-ocean-sidebar bg-gradient-to-b from-[#023E8A] via-[#023478] to-[#01275C] dark:from-[#050914] dark:via-[#070E1E] dark:to-[#050914] border-r border-white/15 flex flex-col h-full text-white flex-shrink-0 shadow-sidebar-shadow">
      {/* Brand Logo Header */}
      <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-ocean-secondary/90 border border-white/25 flex items-center justify-center text-white shadow-[0_0_20px_rgba(56,189,248,0.35)] font-bold flex-shrink-0">
            <FiActivity className="w-6 h-6 text-white animate-pulse" />
          </div>
          <div className="min-w-0">
            <h1 className="font-heading font-extrabold text-base tracking-tight text-white leading-tight truncate">
              OceanFusion<span className="text-ocean-accent">.AI</span>
            </h1>
            <p className="text-[10px] text-sky-200 uppercase tracking-widest font-semibold mt-0.5 truncate">
              Ocean State Estimation
            </p>
          </div>
        </div>
        
        {/* Mobile Close Button */}
        {onClose && (
          <button
            type="button"
            onClick={() => onClose()}
            aria-label="Close menu"
            className="lg:hidden relative z-20 p-2 rounded-lg text-sky-200 hover:text-white hover:bg-white/15 active:scale-95 transition-all flex-shrink-0"
          >
            <FiX className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
        <span className="text-[10px] uppercase font-bold tracking-wider text-sky-300 px-3 block mb-2">
          Navigation Menu
        </span>

        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => onClose?.()}
              onMouseMove={handleGlowMouseMove}
              className={({ isActive }) =>
                `sidebar-glow-item group flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm ${
                  isActive
                    ? 'bg-gradient-to-r from-ocean-primary/95 to-ocean-secondary/95 text-white font-bold shadow-[0_4px_20px_rgba(14,165,233,0.42)] border border-sky-300/40'
                    : 'text-sky-100/90 hover:text-white'
                }`
              }
            >
              <Icon className="relative z-10 w-5 h-5 flex-shrink-0 transition-all duration-300 group-hover:scale-110 group-hover:text-sky-300 group-hover:drop-shadow-[0_0_8px_rgba(56,189,248,0.8)]" />
              <span className="relative z-10">{item.label}</span>
            </NavLink>
          );
        })}

        {/* Profile Link */}
        <NavLink
          to="/profile"
          onClick={onClose}
          onMouseMove={handleGlowMouseMove}
          className={({ isActive }) =>
            `sidebar-glow-item group flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm ${
              isActive
                ? 'bg-gradient-to-r from-ocean-primary/95 to-ocean-secondary/95 text-white font-bold shadow-[0_4px_20px_rgba(14,165,233,0.42)] border border-sky-300/40'
                : 'text-sky-100/90 hover:text-white'
            }`
          }
        >
          <FiUser className="relative z-10 w-5 h-5 flex-shrink-0 transition-all duration-300 group-hover:scale-110 group-hover:text-sky-300 group-hover:drop-shadow-[0_0_8px_rgba(56,189,248,0.8)]" />
          <span className="relative z-10">{t('profile')}</span>
        </NavLink>

        {/* Admin Section */}
        {user?.role === 'admin' && (
          <>
            <span className="text-[10px] uppercase font-bold tracking-wider text-rose-300 px-3 block mt-6 mb-2">
              System Admin
            </span>
            <NavLink
              to="/admin"
              onClick={onClose}
              onMouseMove={handleGlowMouseMove}
              className={({ isActive }) =>
                `sidebar-glow-item sidebar-glow-item-rose group flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-medium text-sm ${
                  isActive
                    ? 'bg-gradient-to-r from-rose-600/95 to-rose-500/95 text-white font-bold shadow-[0_4px_20px_rgba(225,29,72,0.42)] border border-rose-300/40'
                    : 'text-rose-200/90 hover:text-white'
                }`
              }
            >
              <FiSettings className="relative z-10 w-5 h-5 flex-shrink-0 transition-all duration-300 group-hover:scale-110 group-hover:text-rose-300 group-hover:drop-shadow-[0_0_8px_rgba(251,113,133,0.8)]" />
              <span className="relative z-10">{t('adminPanel')}</span>
            </NavLink>
          </>
        )}
      </nav>

      {/* User Profile & Status */}
      <div className="p-4 border-t border-white/10">
        <div
          onClick={() => {
            navigate('/profile');
            if (onClose) onClose();
          }}
          onMouseMove={handleGlowMouseMove}
          className="sidebar-glow-item flex items-center justify-between mb-3 px-2.5 cursor-pointer group p-2 rounded-xl"
        >
          <div className="relative z-10 flex items-center gap-3 min-w-0">
            <img
              src={avatar}
              alt="Avatar"
              className="w-9 h-9 rounded-full object-cover border border-white/25 group-hover:border-sky-300 group-hover:shadow-[0_0_12px_rgba(56,189,248,0.55)] transition-all duration-300"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white truncate group-hover:text-sky-300 transition-colors duration-300">{user?.name}</p>
              <p className="text-[10px] text-sky-200 uppercase tracking-widest truncate">{user?.role}</p>
            </div>
          </div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleLogout();
            }}
            className="relative z-10 p-2 rounded-lg text-rose-300 hover:bg-rose-500/25 hover:text-rose-200 hover:shadow-[0_0_14px_rgba(244,63,94,0.45)] transition-all duration-300 active:scale-90 ml-1"
            title={t('signOut')}
          >
            <FiLogOut className="w-4 h-4" />
          </button>
        </div>

        <div className="px-3 py-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-xs text-sky-100 space-y-1 flex-shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-ocean-success animate-ping flex-shrink-0" />
            <span className="font-semibold text-white">{t('systemOperational')}</span>
          </div>
        </div>
      </div>
    </aside>
  );
});

export default Sidebar;
