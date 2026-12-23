import React, { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Home,
  ScanLine,
  UtensilsCrossed,
  MapPin,
  BookOpen,
  MessageSquare,
  Headset,
  Sun,
  Moon,
  X,
  ArrowUpRight,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';

const SIDEBAR_MODULES = [
  { to: '/', label: 'Home', end: true, icon: Home },
  { to: '/scanner', label: 'Safety Scanner', icon: ScanLine },
  { to: '/pantry', label: 'Ayush Pantry', icon: UtensilsCrossed },
  { to: '/vaidyas', label: 'Vaidya-Locator', icon: MapPin },
  { to: '/info-hub', label: 'Info Hub', icon: BookOpen },
  { to: '/ayursaathi', label: 'AyurSaathi & Bookmarks', icon: MessageSquare },
  { to: '/contact', label: 'Contact Support', icon: Headset },
];

/**
 * Modular botanical-themed slide-over sidebar drawer for mobile & tablet.
 * Matches SeekAyurveda's deep forest-green Light palette and obsidian-pine
 * Dark palette with subtle SVG contour accents and frosted inner modules.
 */
export default function SiteSidebar({ open, onClose }) {
  const { theme, setTheme } = useTheme();
  const { isAuthenticated, user, doshaLabel } = useAuth();

  // Close cleanly on Escape key
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const avatarInitial = user?.full_name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'U';
  const avatarUrl = user?.metadata?.avatar_url;
  const isAdmin = isAuthenticated && user?.role === 'admin';

  return (
    <div
      aria-hidden={!open}
      className={`md:hidden fixed inset-0 z-50 transition-opacity duration-300 ${
        open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Dimmed Backdrop Scrim */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[#06120E]/55 backdrop-blur-sm"
      />

      {/* Modular Forest-Green Sidebar Panel */}
      <aside
        aria-label="Site Navigation Sidebar"
        className={`absolute top-0 right-0 bottom-0 w-[308px] max-w-[86vw] rounded-l-3xl overflow-hidden flex flex-col border-l border-white/12 shadow-[-20px_0_60px_-24px_rgba(0,0,0,0.65)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
        style={{
          background: 'linear-gradient(180deg, #1E4A3B 0%, #15362B 56%, #0C211A 100%)',
        }}
      >
        {/* Obsidian-Pine intensification in Dark Mode */}
        <div
          aria-hidden="true"
          className="hidden dark:block absolute inset-0 pointer-events-none"
          style={{
            background: 'linear-gradient(180deg, #10241D 0%, #0B1914 58%, #060F0C 100%)',
          }}
        />

        {/* Delicate low-opacity botanical contour rings */}
        <svg
          aria-hidden="true"
          viewBox="0 0 300 600"
          fill="none"
          className="absolute inset-0 w-full h-full pointer-events-none select-none opacity-[0.08]"
          preserveAspectRatio="xMidYMid slice"
        >
          <circle cx="270" cy="70" r="105" stroke="#D9B76E" strokeWidth="1" />
          <circle cx="270" cy="70" r="160" stroke="#6EE7B7" strokeWidth="0.8" strokeDasharray="4 8" />
          <circle cx="20" cy="540" r="120" stroke="#6EE7B7" strokeWidth="1" />
        </svg>

        {/* Scrollable Content */}
        <div className="relative z-10 flex-1 flex flex-col justify-between overflow-y-auto no-scrollbar p-5 gap-5">
          {/* Top Block: Brand Header + Profile Module + Nav Module */}
          <div className="flex flex-col gap-4">
            {/* Brand Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-white/10">
              <Link to="/" onClick={onClose} className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-white/12 text-[#FBF6D8] flex items-center justify-center shrink-0">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.9" />
                    <path
                      d="M12 6.5C9.2 9.5 9.2 14.5 12 17.5C14.8 14.5 14.8 9.5 12 6.5Z"
                      stroke="#6EE7B7"
                      strokeWidth="1.7"
                    />
                  </svg>
                </span>
                <div className="leading-tight">
                  <span className="font-headline text-[18px] font-semibold text-[#FBF6D8] block">
                    Seek<span className="text-[#6EE7B7]">Ayurveda</span>
                  </span>
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#B7CEC3]">
                    Wellness Menu
                  </span>
                </div>
              </Link>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/18 text-[#FBF6D8] flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Frosted User / Prakriti Module */}
            <Link
              to={isAuthenticated ? '/profile' : '/dosha-quiz'}
              onClick={onClose}
              className="rounded-2xl p-3.5 bg-white/[0.08] border border-white/12 flex items-center justify-between gap-3 transition-colors hover:bg-white/[0.12]"
            >
              <div className="flex items-center gap-3 min-w-0">
                {isAuthenticated ? (
                  avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={user?.full_name || 'Account'}
                      className="w-10 h-10 rounded-xl object-cover border border-white/20 shrink-0"
                    />
                  ) : (
                    <span className="w-10 h-10 rounded-xl bg-[#FBF6D8] text-[#143B2E] font-mono text-sm font-semibold flex items-center justify-center shrink-0">
                      {avatarInitial}
                    </span>
                  )
                ) : (
                  <span className="w-10 h-10 rounded-xl bg-[#6EE7B7]/15 border border-[#6EE7B7]/30 text-[#6EE7B7] flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </span>
                )}
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-[13.5px] font-semibold text-[#FBF6D8] truncate">
                    {isAuthenticated ? user?.full_name || 'My Account' : 'Explore Prakriti'}
                  </span>
                  <span className="font-mono text-[10.5px] text-[#C8DBD2] truncate">
                    {isAuthenticated ? doshaLabel || 'Dosha Unassessed' : 'Take 10-step Dosha quiz'}
                  </span>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-[#6EE7B7] shrink-0" />
            </Link>

            {/* Primary Navigation Module */}
            <nav aria-label="Mobile Navigation" className="flex flex-col gap-1">
              <span className="px-2 pb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#B7CEC3]/80">
                Modules
              </span>
              {SIDEBAR_MODULES.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 px-2.5 py-2.5 rounded-xl font-label text-[13.5px] transition-all ${
                        isActive
                          ? 'bg-white/15 text-[#FBF6D8] font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                          : 'text-[#DCE8E2]/85 hover:bg-white/[0.08] hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            isActive
                              ? 'bg-[#FBF6D8] text-[#143B2E]'
                              : 'bg-white/[0.07] text-[#6EE7B7] group-hover:bg-white/[0.14]'
                          }`}
                        >
                          <Icon className="w-4 h-4" strokeWidth={1.85} />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}

              {isAdmin && (
                <NavLink
                  to="/admin"
                  onClick={onClose}
                  className="flex items-center gap-3 px-2.5 py-2.5 mt-1 rounded-xl font-label text-[13.5px] text-[#FBF6D8] bg-[#D9B76E]/15 border border-[#D9B76E]/30 hover:bg-[#D9B76E]/22 transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#D9B76E]/20 text-[#FBF6D8] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <span>Admin Console</span>
                </NavLink>
              )}
            </nav>
          </div>

          {/* Bottom Module: Segmented Theme Switcher + Primary Account CTA */}
          <div className="flex flex-col gap-3 pt-4 border-t border-white/10">
            <div className="flex items-center justify-between gap-2 p-1 rounded-full bg-black/20 border border-white/10">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-full font-label text-xs transition-all ${
                  theme !== 'dark'
                    ? 'bg-[#FBF6D8] text-[#143B2E] font-semibold'
                    : 'text-[#C8DBD2] hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-full font-label text-xs transition-all ${
                  theme === 'dark'
                    ? 'bg-[#6EE7B7]/20 text-[#FBF6D8] border border-[#6EE7B7]/30 font-semibold'
                    : 'text-[#C8DBD2] hover:text-white'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
            </div>

            <Link
              to={isAuthenticated ? '/profile' : '/auth'}
              onClick={onClose}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-[#FBF6D8] hover:bg-white text-[#143B2E] font-label text-sm font-semibold transition-colors shadow-[0_8px_22px_-10px_rgba(0,0,0,0.45)]"
            >
              <span>{isAuthenticated ? 'Health Dashboard' : 'Sign In / Create Account'}</span>
            </Link>
          </div>
        </div>
      </aside>
    </div>
  );
}
