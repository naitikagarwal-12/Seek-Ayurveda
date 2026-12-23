import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Sun, Moon, Menu, X } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/scanner', label: 'Scanner' },
  { to: '/pantry', label: 'Pantry' },
  { to: '/vaidyas', label: 'Vaidyas' },
  { to: '/info-hub', label: 'Info Hub' },
  { to: '/contact', label: 'Contact' },
];

/**
 * Dynamic scroll-shrinking navbar:
 *   - At top (scrollY <= 40): full-width edge-to-edge bar (transparent over the
 *     full-bleed Home hero, subtle translucent chrome on inner pages).
 *   - On scroll down (scrollY > 40): smoothly morphs into a centered compact
 *     floating glassmorphic pill (`rounded-full`, `max-w-3xl`, hairline border).
 */
export default function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const { isAuthenticated, doshaLabel, user } = useAuth();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [inHeroZone, setInHeroZone] = useState(location.pathname === '/');
  const [mobileOpen, setMobileOpen] = useState(false);

  const isHeroRoute = location.pathname === '/';
  const overDarkHero = isHeroRoute && inHeroZone;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
      if (isHeroRoute) {
        const heroEl = document.querySelector('.hero-section');
        if (heroEl) {
          setInHeroZone(heroEl.getBoundingClientRect().bottom > 84);
        } else {
          setInHeroZone(window.scrollY < Math.max(window.innerHeight * 0.78, 480));
        }
      } else {
        setInHeroZone(false);
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [isHeroRoute]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const avatarInitial = user?.full_name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'U';
  const avatarUrl = user?.metadata?.avatar_url;

  return (
    <>
      <header
        className={`fixed left-0 right-0 z-40 flex justify-center pointer-events-none transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          scrolled ? 'top-4 px-4' : 'top-0 px-0'
        }`}
      >
        <div
          className={`pointer-events-auto border-none outline-none ring-0 flex items-center justify-between transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            scrolled
              ? `w-full max-w-[780px] rounded-full px-3 sm:px-4 lg:px-5 py-2 gap-1.5 sm:gap-2 lg:gap-3 ${
                  overDarkHero ? 'nav-glass-hero' : 'nav-glass'
                }`
              : overDarkHero
                ? 'w-full max-w-full rounded-none px-4 sm:px-6 lg:px-12 xl:px-16 py-3.5 sm:py-4 bg-gradient-to-b from-[#0E221B]/48 to-transparent gap-3 sm:gap-4'
                : 'w-full max-w-full rounded-none px-4 sm:px-6 lg:px-12 xl:px-16 py-3.5 nav-glass gap-3 sm:gap-4'
          }`}
        >
          {/* Brand */}
          <Link
            to="/"
            className="flex items-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full pr-1"
          >
            <span
              className={`rounded-lg flex items-center justify-center shrink-0 transition-all duration-500 ${
                scrolled ? 'w-7 h-7' : 'w-8 h-8'
              } ${
                overDarkHero
                  ? 'bg-[#F4F1DE]/12 text-[#FBF6D8] backdrop-blur-sm'
                  : 'bg-primary text-on-primary'
              }`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
                <path
                  d="M12 6.5C9.2 9.5 9.2 14.5 12 17.5C14.8 14.5 14.8 9.5 12 6.5Z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                />
              </svg>
            </span>
            <span
              className={`font-headline font-semibold tracking-tight transition-all duration-500 ${
                scrolled ? 'text-[16px]' : 'text-[18px]'
              } ${overDarkHero ? 'text-[#FBF6D8]' : 'text-on-surface'}`}
            >
              Seek
              <span className={overDarkHero ? 'text-[#6EE7B7]' : 'text-primary'}>Ayurveda</span>
            </span>
          </Link>

          {/* Desktop Nav Links */}
          <nav
            aria-label="Primary Navigation"
            className={`hidden md:flex items-center transition-all duration-500 ${
              scrolled ? 'gap-0 lg:gap-0.5' : 'gap-0.5 lg:gap-1.5'
            }`}
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-full font-label whitespace-nowrap transition-all duration-200 ${
                    scrolled
                      ? 'px-2 lg:px-2.5 py-1 text-[12px] lg:text-[12.5px]'
                      : 'px-2.5 lg:px-3 py-1.5 text-[12.5px] lg:text-[13px]'
                  } ${
                    isActive
                      ? overDarkHero
                        ? 'bg-white/15 text-[#FBF6D8] font-medium'
                        : 'bg-surface-subtle text-primary font-semibold'
                      : overDarkHero
                        ? 'text-[#E3ECE8]/85 hover:text-white hover:bg-white/10'
                        : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className={`inline-flex items-center justify-center rounded-full outline-none transition-all duration-200 ${
                scrolled ? 'w-8 h-8' : 'w-9 h-9'
              } ${
                overDarkHero
                  ? 'bg-white/10 text-[#FBF6D8] hover:bg-white/18'
                  : 'bg-surface-card/70 text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle'
              }`}
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <Link
              to={isAuthenticated ? '/profile' : '/auth'}
              className={`hidden sm:inline-flex items-center gap-2 rounded-full font-label font-medium whitespace-nowrap transition-all duration-200 ${
                scrolled ? 'px-3 py-1 text-[12.5px]' : 'px-4 py-1.5 text-[13px]'
              } ${
                overDarkHero
                  ? 'bg-[#FBF6D8] text-[#143B2E] hover:bg-white'
                  : 'bg-primary text-on-primary hover:opacity-90'
              }`}
            >
              {isAuthenticated ? (
                <>
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={user?.full_name || 'Account'}
                      className="w-4 h-4 rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-4 h-4 rounded-full bg-current/20 flex items-center justify-center text-[10px] font-mono">
                      {avatarInitial}
                    </span>
                  )}
                  <span className="max-w-[92px] lg:max-w-[130px] truncate">
                    {doshaLabel || user?.full_name?.split(' ')[0] || 'Profile'}
                  </span>
                </>
              ) : (
                <span>Login</span>
              )}
            </Link>

            {/* Mobile Hamburger Pill */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className={`md:hidden inline-flex items-center justify-center rounded-full outline-none transition-colors ${
                scrolled ? 'w-8 h-8' : 'w-9 h-9'
              } ${
                overDarkHero
                  ? 'bg-white/10 text-[#FBF6D8]'
                  : 'bg-surface-card/70 text-on-surface'
              }`}
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      <div
        aria-hidden={!mobileOpen}
        className={`md:hidden fixed inset-0 z-50 transition-opacity duration-300 ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          onClick={() => setMobileOpen(false)}
          className="absolute inset-0 bg-black/45 backdrop-blur-sm"
        />
        <aside
          className={`absolute top-0 right-0 bottom-0 w-72 max-w-[82vw] bg-surface-card border-l border-outline p-5 flex flex-col justify-between transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            mobileOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between border-b border-outline pb-3.5">
              <span className="font-headline text-title-lg font-semibold text-on-surface">
                Seek<span className="text-primary">Ayurveda</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="w-8 h-8 rounded-full border border-outline flex items-center justify-center text-on-surface-muted hover:text-on-surface"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `px-3.5 py-2.5 rounded-lg font-label text-label-lg transition-colors ${
                      isActive
                        ? 'bg-surface-subtle text-primary font-semibold'
                        : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              <NavLink
                to="/ayursaathi"
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `px-3.5 py-2.5 rounded-lg font-label text-label-lg transition-colors ${
                    isActive
                      ? 'bg-surface-subtle text-primary font-semibold'
                      : 'text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle'
                  }`
                }
              >
                Bookmarks &amp; AyurSaathi
              </NavLink>
            </nav>
          </div>

          <div className="flex flex-col gap-2.5 pt-4 border-t border-outline">
            <Link
              to={isAuthenticated ? '/profile' : '/auth'}
              onClick={() => setMobileOpen(false)}
              className="btn-primary w-full rounded-full py-2.5"
            >
              {isAuthenticated ? doshaLabel || user?.full_name || 'Account Profile' : 'Sign In / Create Account'}
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
