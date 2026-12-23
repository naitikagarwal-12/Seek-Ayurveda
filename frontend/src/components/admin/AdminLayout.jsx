import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import {
  LayoutDashboard,
  Stethoscope,
  FlaskConical,
  Users,
  BookOpenCheck,
  Menu,
  X,
  Sun,
  Moon,
  LogOut,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/vaidyas', label: 'Vaidya Queue', icon: Stethoscope },
  { to: '/admin/ingredients', label: 'Ingredient KB', icon: FlaskConical },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/info-hub', label: 'Info Hub & Health', icon: BookOpenCheck },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mainRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !mainRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        mainRef.current,
        { opacity: 0.72, y: 10 },
        { opacity: 1, y: 0, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    });
    return () => ctx.revert();
  }, [location.pathname]);

  const handleLogout = () => {
    logout();
    toast.info('Signed out of Admin Panel.');
    navigate('/admin/login', { replace: true });
  };

  const initials = (user?.full_name?.[0] || user?.email?.[0] || 'A').toUpperCase();

  return (
    <div className="min-h-[100dvh] flex bg-surface text-on-surface overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-[#16382E] dark:bg-[#0D1F18] text-[#F4F1DE] border-r border-white/10 transition-all duration-300 sticky top-0 h-screen ${
          collapsed ? 'w-[74px]' : 'w-[248px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
          {!collapsed && (
            <Link to="/admin" className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-white/10 text-[#FBF6D8] flex items-center justify-center shrink-0">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
                  <path d="M12 6.5C9.2 9.5 9.2 14.5 12 17.5C14.8 14.5 14.8 9.5 12 6.5Z" stroke="#6EE7B7" strokeWidth="1.75" />
                </svg>
              </span>
              <div className="min-w-0 leading-tight">
                <span className="font-script font-normal text-[17px] leading-none pt-1.5 block truncate">
                  Seek<span className="text-[#6EE7B7]">Ayurveda</span>
                </span>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#B7CEC3]">
                  Admin Console
                </span>
              </div>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-[#B7CEC3] hover:text-white hover:bg-white/10 transition-colors mx-auto lg:mx-0"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 px-2.5 py-4 flex flex-col gap-1 overflow-y-auto" aria-label="Admin Navigation">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl font-label text-sm transition-colors ${
                    collapsed ? 'justify-center' : ''
                  } ${
                    isActive
                      ? 'bg-white/15 text-[#FBF6D8] font-semibold'
                      : 'text-[#C8DBD2]/85 hover:bg-white/8 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 flex flex-col gap-1.5">
          <Link
            to="/"
            title={collapsed ? 'Back to Site' : undefined}
            className={`flex items-center gap-3 px-3 py-2 rounded-xl font-label text-xs text-[#B7CEC3] hover:text-white hover:bg-white/8 transition-colors ${
              collapsed ? 'justify-center' : ''
            }`}
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            {!collapsed && <span>View Public Site</span>}
          </Link>
        </div>
      </aside>

      {/* Mobile Drawer */}
      <div
        aria-hidden={!mobileOpen}
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-300 ${
          mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
        <aside
          className={`absolute top-0 left-0 bottom-0 w-72 max-w-[82vw] bg-[#16382E] dark:bg-[#0D1F18] text-[#F4F1DE] p-4 flex flex-col justify-between transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <span className="font-script font-normal text-[18px] leading-none pt-1.5">
                Seek<span className="text-[#6EE7B7]">Ayurveda</span>
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="p-1.5 rounded-lg text-[#B7CEC3] hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex flex-col gap-1">
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2.5 rounded-xl font-label text-sm transition-colors ${
                        isActive ? 'bg-white/15 text-[#FBF6D8] font-semibold' : 'text-[#C8DBD2] hover:bg-white/8'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
          <Link to="/" className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-[#B7CEC3] hover:bg-white/10">
            <ExternalLink className="w-4 h-4" />
            <span>View Public Site</span>
          </Link>
        </aside>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 sticky top-0 z-30 glass-chrome border-b border-outline px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 rounded-lg border border-outline bg-surface-card text-on-surface"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex flex-col leading-tight min-w-0">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-primary">
                Operations Console
              </span>
              <span className="font-title text-sm sm:text-base font-semibold text-on-surface truncate">
                {ADMIN_NAV.find((n) => (n.end ? location.pathname === n.to : location.pathname.startsWith(n.to)))?.label || 'Dashboard'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="w-9 h-9 rounded-full border border-outline bg-surface-card text-on-surface-muted hover:text-on-surface flex items-center justify-center transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-2 pr-3 py-1 rounded-full border border-outline bg-surface-card">
              <span className="w-6 h-6 rounded-full bg-primary text-on-primary text-xs font-mono flex items-center justify-center">
                {initials}
              </span>
              <span className="font-label text-xs font-medium text-on-surface max-w-[140px] truncate">
                {user?.full_name || user?.email}
              </span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-outline bg-surface-card text-on-surface-muted hover:text-risk hover:border-risk/40 font-label text-xs transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main ref={mainRef} className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
