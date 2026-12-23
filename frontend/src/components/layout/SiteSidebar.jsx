import React, { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Sun, Moon, X, ArrowUpRight } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';

const PRIMARY_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/scanner', label: 'Safety Scanner' },
  { to: '/pantry', label: 'Ayush Pantry' },
  { to: '/vaidyas', label: 'Vaidya-Locator' },
  { to: '/info-hub', label: 'Info Hub' },
];

const SECONDARY_LINKS = [
  { to: '/ayursaathi', label: 'AyurSaathi & Bookmarks' },
  { to: '/contact', label: 'Contact Support' },
];

/**
 * Minimal, editorial mobile/tablet navigation drawer.
 * Flat surface aligned directly to the active theme with calm typographic
 * hierarchy, hairline rules, and zero decorative clutter.
 */
export default function SiteSidebar({ open, onClose }) {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated, user, doshaLabel } = useAuth();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const isAdmin = isAuthenticated && user?.role === 'admin';

  return (
    <div
      aria-hidden={!open}
      className={`md:hidden fixed inset-0 z-50 transition-opacity duration-300 ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Subtle scrim */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
      />

      {/* Minimal Flat Drawer */}
      <aside
        aria-label="Site Navigation Sidebar"
        className={`absolute top-0 right-0 bottom-0 w-[290px] max-w-[82vw] bg-surface dark:bg-[#141E1A] text-on-surface border-l border-outline dark:border-white/10 flex flex-col justify-between overflow-y-auto no-scrollbar transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Top Section */}
        <div className="flex flex-col">
          {/* Header */}
          <div className="h-16 px-6 flex items-center justify-between border-b border-outline dark:border-white/10">
            <Link
              to="/"
              onClick={onClose}
              className="font-headline text-[19px] font-semibold tracking-tight text-on-surface"
            >
              Seek<span className="text-primary">Ayurveda</span>
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation menu"
              className="w-8 h-8 -mr-1.5 rounded-full flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors"
            >
              <X className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>

          {/* Primary Links */}
          <nav aria-label="Primary Mobile Navigation" className="px-6 py-6 flex flex-col gap-1">
            {PRIMARY_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  `py-2.5 flex items-center justify-between font-headline text-[21px] leading-snug tracking-[-0.01em] transition-colors ${
                    isActive
                      ? 'text-primary font-medium'
                      : 'text-on-surface/85 hover:text-on-surface'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span>{item.label}</span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                      />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          {/* Hairline Divider */}
          <div className="mx-6 h-px bg-outline dark:bg-white/10" />

          {/* Secondary Links */}
          <nav aria-label="Secondary Mobile Navigation" className="px-6 py-5 flex flex-col gap-0.5">
            {SECONDARY_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) =>
                  `py-2 font-label text-[13.5px] transition-colors ${
                    isActive
                      ? 'text-primary font-medium'
                      : 'text-on-surface-muted hover:text-on-surface'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            {isAdmin && (
              <NavLink
                to="/admin"
                onClick={onClose}
                className="py-2 inline-flex items-center gap-1 font-label text-[13.5px] text-primary hover:underline"
              >
                <span>Admin Console</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </NavLink>
            )}
          </nav>
        </div>

        {/* Bottom Footer */}
        <div className="px-6 py-5 border-t border-outline dark:border-white/10 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-on-surface-muted">
              Appearance
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 font-label text-[13px] text-on-surface hover:text-primary transition-colors"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>

          {isAuthenticated ? (
            <Link
              to="/profile"
              onClick={onClose}
              className="flex items-center justify-between py-2.5 border-t border-outline dark:border-white/10 text-on-surface hover:text-primary transition-colors"
            >
              <div className="flex flex-col min-w-0">
                <span className="font-label text-[13.5px] font-medium truncate">
                  {user?.full_name || user?.email}
                </span>
                <span className="font-mono text-[11px] text-on-surface-muted">
                  {doshaLabel || 'View Profile'}
                </span>
              </div>
              <ArrowUpRight className="w-4 h-4 shrink-0 text-on-surface-muted" />
            </Link>
          ) : (
            <Link
              to="/auth"
              onClick={onClose}
              className="w-full min-h-[42px] rounded-full bg-primary text-on-primary hover:opacity-90 font-label text-[13.5px] font-medium inline-flex items-center justify-center transition-opacity"
            >
              Sign in
            </Link>
          )}
        </div>
      </aside>
    </div>
  );
}
