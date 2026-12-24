import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Sun, Moon, Menu } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import SiteSidebar from './SiteSidebar';
import BrandLogo from '../ui/BrandLogo';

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
  const navRef = useRef(null);
  const itemRefs = useRef({});
  const [pillStyle, setPillStyle] = useState({ left: 0, width: 0, opacity: 0 });

  const isHeroRoute = location.pathname === '/';
  const overDarkHero = isHeroRoute && inHeroZone;

  const activeNavKey =
    NAV_ITEMS.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
    )?.to || null;

  const updatePill = useCallback(() => {
    const navEl = navRef.current;
    const activeEl = activeNavKey ? itemRefs.current[activeNavKey] : null;
    if (!navEl || !activeEl) {
      setPillStyle((prev) => (prev.opacity === 0 ? prev : { ...prev, opacity: 0 }));
      return;
    }
    setPillStyle({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      opacity: 1,
    });
  }, [activeNavKey]);

  useLayoutEffect(() => {
    updatePill();
  }, [updatePill, scrolled]);

  useEffect(() => {
    // Re-measure after the navbar shrink/expand transition finishes
    const timer = window.setTimeout(updatePill, 520);
    window.addEventListener('resize', updatePill, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', updatePill);
    };
  }, [updatePill, scrolled]);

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
              ? `w-full max-w-[820px] rounded-full px-3 sm:px-4 lg:px-5 py-2 gap-1.5 sm:gap-2 lg:gap-3 ${
                  overDarkHero ? 'nav-glass-hero' : 'nav-glass'
                }`
              : overDarkHero
                ? 'w-full max-w-full rounded-none px-4 sm:px-6 lg:px-12 xl:px-16 py-3.5 sm:py-4 bg-gradient-to-b from-[#0E221B]/60 to-transparent gap-3 sm:gap-4'
                : 'w-full max-w-full rounded-none px-4 sm:px-6 lg:px-12 xl:px-16 py-3.5 nav-glass gap-3 sm:gap-4'
          }`}
        >
          {/* Brand */}
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-full pr-1"
          >
            <span
              className={`rounded-xl flex items-center justify-center shrink-0 transition-all duration-500 ${
                scrolled ? 'w-7 h-7 p-1' : 'w-8 h-8 p-1'
              } ${
                overDarkHero
                  ? 'bg-white/15 backdrop-blur-sm'
                  : 'bg-surface-subtle'
              }`}
            >
              <BrandLogo
                variant={overDarkHero ? 'light' : 'auto'}
                className="w-full h-full"
                alt="SeekAyurveda logo"
              />
            </span>
            <span
              className={`font-script font-normal leading-none tracking-normal inline-block translate-y-[0.37em] transition-all duration-500 ${
                scrolled ? 'text-[15.5px] sm:text-[17px]' : 'text-[18px] sm:text-[20px]'
              } ${overDarkHero ? 'text-[#FBF6D8]' : 'text-on-surface'}`}
            >
              Seek
              <span className={overDarkHero ? 'text-[#6EE7B7]' : 'text-primary'}>Ayurveda</span>
            </span>
          </Link>

          {/* Desktop Nav Links with Smooth Sliding Active Pill */}
          <nav
            ref={navRef}
            aria-label="Primary Navigation"
            className={`relative hidden md:flex items-center min-w-0 transition-all duration-500 ${
              scrolled ? 'gap-0 lg:gap-0.5' : 'gap-0.5 lg:gap-1.5'
            }`}
          >
            {/* Shared sliding indicator pill */}
            <span
              aria-hidden="true"
              style={{
                transform: `translateX(${pillStyle.left}px)`,
                width: `${pillStyle.width}px`,
                opacity: pillStyle.opacity,
              }}
              className={`absolute left-0 top-0 bottom-0 rounded-full pointer-events-none will-change-transform transition-[transform,width,opacity,background-color,border-color] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                overDarkHero
                  ? 'bg-white/20 backdrop-blur-md border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.38),0_4px_14px_-6px_rgba(0,0,0,0.28)]'
                  : 'bg-[#14533B]/15 backdrop-blur-md border border-[#14533B]/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_4px_12px_-6px_rgba(20,83,59,0.25)] dark:bg-white/15 dark:border-white/25 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_14px_-6px_rgba(0,0,0,0.35)]'
              }`}
            />
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                ref={(el) => {
                  itemRefs.current[item.to] = el;
                }}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative z-10 rounded-full font-label whitespace-nowrap shrink-0 will-change-transform transition-[background-color,color,transform,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] ${
                    scrolled
                      ? 'px-1.5 lg:px-2.5 py-1 text-[11.5px] lg:text-[12.5px]'
                      : 'px-2.5 lg:px-3 py-1.5 text-[12.5px] lg:text-[13px]'
                  } ${
                    isActive
                      ? overDarkHero
                        ? 'text-[#FBF6D8] font-medium'
                        : 'text-[#14533B] dark:text-[#6EE7B7] font-semibold'
                      : overDarkHero
                        ? 'text-[#F1F6F3] hover:text-white hover:bg-white/15'
                        : 'text-[#12201B] hover:text-[#14533B] hover:bg-[#14533B]/10 dark:text-[#F2F4F1] dark:hover:text-[#6EE7B7] dark:hover:bg-white/10'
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
              className={`nav-btn-slide inline-flex items-center justify-center rounded-full outline-none will-change-transform transition-[background-color,color,transform,width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-105 active:scale-95 ${
                scrolled ? 'w-8 h-8' : 'w-9 h-9'
              } ${
                overDarkHero
                  ? 'bg-white/15 backdrop-blur-md text-[#FBF6D8] hover:bg-white/25'
                  : 'bg-surface-card text-[#12201B] hover:bg-[#14533B]/10 hover:text-[#14533B] dark:text-[#F2F4F1] dark:hover:bg-white/15 dark:hover:text-[#6EE7B7]'
              }`}
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <Link
              to={isAuthenticated ? '/profile' : '/auth'}
              className={`nav-btn-slide hidden sm:inline-flex items-center gap-2 rounded-full font-label font-medium whitespace-nowrap will-change-transform transition-[background-color,color,opacity,transform,padding,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.03] active:scale-[0.96] ${
                scrolled ? 'px-3 py-1 text-[12.5px]' : 'px-4 py-1.5 text-[13px]'
              } ${
                overDarkHero
                  ? 'bg-white/15 backdrop-blur-md text-[#FBF6D8] border border-white/25 hover:bg-white/25 shadow-[0_6px_20px_-8px_rgba(0,0,0,0.32)]'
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
                  <span className="max-w-[72px] lg:max-w-[120px] truncate">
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
              className={`nav-btn-slide md:hidden inline-flex items-center justify-center rounded-full outline-none will-change-transform transition-[background-color,color,transform,width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-105 active:scale-95 ${
                scrolled ? 'w-8 h-8' : 'w-9 h-9'
              } ${
                overDarkHero
                  ? 'bg-white/15 backdrop-blur-md text-[#FBF6D8] hover:bg-white/25'
                  : 'bg-surface-card text-[#12201B] hover:bg-[#14533B]/10 hover:text-[#14533B] dark:text-[#F2F4F1] dark:hover:bg-white/15 dark:hover:text-[#6EE7B7]'
              }`}
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Modular Botanical-Themed Slide-Over Sidebar */}
      <SiteSidebar open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}
