import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Sun, Moon, X, ArrowUpRight } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import BrandLogo from '../ui/BrandLogo';
import StarFieldCanvas from '../three/StarFieldCanvas';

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
 * Reusable hover layer rendering the exact SiteFooter gradient & drifting
 * StarFieldCanvas animation strictly inside the hovered sidebar row.
 */
function FooterHoverBackdrop({ active, isDark }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        active ? 'opacity-100' : 'opacity-0'
      }`}
      style={{
        background: isDark
          ? 'linear-gradient(110deg, #0D1F18 0%, #081712 58%, #040D0A 100%)'
          : 'linear-gradient(110deg, #DCE7E0 0%, #BBD0C2 55%, #96B5A2 100%)',
      }}
    >
      {active && <StarFieldCanvas variant={isDark ? 'dark' : 'light'} />}
    </span>
  );
}

/**
 * Minimal, editorial mobile/tablet navigation drawer with footer-matched
 * starfield hover rows and subtle modular slide animations.
 */
export default function SiteSidebar({ open, onClose }) {
  const { theme, isDark, toggleTheme } = useTheme();
  const { isAuthenticated, user, doshaLabel } = useAuth();
  const [hoveredKey, setHoveredKey] = useState(null);

  useEffect(() => {
    if (!open) {
      setHoveredKey(null);
      return undefined;
    }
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
      className={`md:hidden fixed inset-0 z-[60] transition-opacity duration-300 ${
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
              className="inline-flex items-center gap-2.5"
            >
              <span className="w-8 h-8 rounded-xl bg-surface-subtle p-1 flex items-center justify-center shrink-0">
                <BrandLogo variant="auto" className="w-full h-full" alt="SeekAyurveda logo" />
              </span>
              <span className="font-script font-normal text-[18px] leading-none inline-block translate-y-[0.37em] text-on-surface">
                Seek<span className="text-primary">Ayurveda</span>
              </span>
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

          {/* Primary Links with Modular Footer-Animated Hover */}
          <nav aria-label="Primary Mobile Navigation" className="py-4 flex flex-col">
            {PRIMARY_LINKS.map((item) => {
              const isHovered = hoveredKey === item.to;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onClose}
                  onMouseEnter={() => setHoveredKey(item.to)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onFocus={() => setHoveredKey(item.to)}
                  onBlur={() => setHoveredKey(null)}
                  className={({ isActive }) =>
                    `group relative overflow-hidden px-6 py-3 flex items-center justify-between font-headline text-[21px] leading-snug tracking-[-0.01em] transition-colors duration-300 ${
                      isActive
                        ? 'text-primary font-medium'
                        : 'text-on-surface/85 hover:text-[#12201B] dark:hover:text-[#FBF6D8]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <FooterHoverBackdrop active={isHovered} isDark={isDark} />
                      <span
                        aria-hidden="true"
                        className="absolute left-0 inset-y-1.5 w-[2.5px] rounded-r-full bg-primary origin-center scale-y-0 group-hover:scale-y-100 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] z-10"
                      />
                      <span className="relative z-10 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1.5">
                        {item.label}
                      </span>
                      <span className="relative z-10 flex items-center gap-1.5">
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-primary transition-opacity duration-200 group-hover:opacity-0"
                          />
                        )}
                        <ArrowUpRight className="w-4 h-4 text-[#14533B] dark:text-[#6EE7B7] opacity-0 -translate-x-1.5 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]" />
                      </span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Hairline Divider */}
          <div className="mx-6 h-px bg-outline dark:bg-white/10" />

          {/* Secondary Links with Modular Footer-Animated Hover */}
          <nav aria-label="Secondary Mobile Navigation" className="py-3 flex flex-col">
            {SECONDARY_LINKS.map((item) => {
              const isHovered = hoveredKey === item.to;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onClose}
                  onMouseEnter={() => setHoveredKey(item.to)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onFocus={() => setHoveredKey(item.to)}
                  onBlur={() => setHoveredKey(null)}
                  className={({ isActive }) =>
                    `group relative overflow-hidden px-6 py-2.5 flex items-center justify-between font-label text-[13.5px] transition-colors duration-300 ${
                      isActive
                        ? 'text-primary font-medium'
                        : 'text-on-surface-muted hover:text-[#12201B] dark:hover:text-[#FBF6D8]'
                    }`
                  }
                >
                  <FooterHoverBackdrop active={isHovered} isDark={isDark} />
                  <span
                    aria-hidden="true"
                    className="absolute left-0 inset-y-1.5 w-[2px] rounded-r-full bg-primary origin-center scale-y-0 group-hover:scale-y-100 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] z-10"
                  />
                  <span className="relative z-10 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1.5">
                    {item.label}
                  </span>
                  <ArrowUpRight className="relative z-10 w-3.5 h-3.5 text-[#14533B] dark:text-[#6EE7B7] opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]" />
                </NavLink>
              );
            })}

            {isAdmin && (
              <NavLink
                to="/admin"
                onClick={onClose}
                onMouseEnter={() => setHoveredKey('/admin')}
                onMouseLeave={() => setHoveredKey(null)}
                onFocus={() => setHoveredKey('/admin')}
                onBlur={() => setHoveredKey(null)}
                className="group relative overflow-hidden px-6 py-2.5 flex items-center justify-between font-label text-[13.5px] text-primary hover:text-[#12201B] dark:hover:text-[#FBF6D8] transition-colors duration-300"
              >
                <FooterHoverBackdrop active={hoveredKey === '/admin'} isDark={isDark} />
                <span className="relative z-10 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1.5">
                  Admin Console
                </span>
                <ArrowUpRight className="relative z-10 w-3.5 h-3.5" />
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
