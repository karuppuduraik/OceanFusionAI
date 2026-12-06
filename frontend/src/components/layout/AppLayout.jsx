import React, { useState, useEffect, useCallback } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Navbar from './Navbar';

export default function AppLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const isMapPage = location.pathname === '/map';

  const closeMobileMenu = useCallback(() => {
    setIsMobileMenuOpen(false);
  }, []);

  // Ensure mobile drawer closes automatically on any route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  // Allow closing drawer with Escape key
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileMenuOpen]);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-ocean-bg text-ocean-text">
      {/* Desktop Sidebar (hidden on mobile) */}
      <div className="hidden lg:flex flex-shrink-0 h-full">
        <Sidebar />
      </div>

      {/* Mobile Offcanvas Backdrop (pure CSS transition so Suspense never stalls exit) */}
      <div
        onClick={closeMobileMenu}
        aria-hidden={!isMobileMenuOpen}
        className={`fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[9998] lg:hidden transition-opacity duration-200 ${isMobileMenuOpen
            ? 'opacity-100 pointer-events-auto cursor-pointer'
            : 'opacity-0 pointer-events-none'
          }`}
      />

      {/* Mobile Offcanvas Sidebar Drawer */}
      <div
        aria-hidden={!isMobileMenuOpen}
        className={`fixed inset-y-0 left-0 z-[9999] w-64 max-w-[82vw] lg:hidden shadow-2xl h-full flex flex-col transform transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${isMobileMenuOpen
            ? 'translate-x-0 pointer-events-auto'
            : '-translate-x-full pointer-events-none'
          }`}
      >
        <Sidebar onClose={closeMobileMenu} />
      </div>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative bg-[radial-gradient(ellipse_at_top_right,_rgba(14,165,233,0.09),_transparent_52%),radial-gradient(ellipse_at_bottom_left,_rgba(56,189,248,0.08),_transparent_48%)]">
        <Navbar onMenuClick={() => setIsMobileMenuOpen((prev) => !prev)} />
        <main
          className={`flex-1 w-full relative ${isMapPage
              ? 'p-0 overflow-hidden flex flex-col h-[calc(100dvh-4rem)] bg-slate-950'
              : 'p-4 lg:p-6 overflow-y-auto'
            }`}
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
