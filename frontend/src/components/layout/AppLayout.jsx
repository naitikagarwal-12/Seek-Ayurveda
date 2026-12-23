import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { Headset } from 'lucide-react';
import Navbar from './Navbar';
import SiteFooter from './SiteFooter';
import AyurSaathiDock from './AyurSaathiDock';
import FloralBorderFrame from './FloralBorderFrame';

export default function AppLayout({ children }) {
  const location = useLocation();
  const mainRef = useRef(null);
  const isFullBleedHome = location.pathname === '/';
  const [scrolledHome, setScrolledHome] = useState(false);

  useEffect(() => {
    if (!isFullBleedHome) {
      setScrolledHome(true);
      return undefined;
    }
    const onScroll = () => setScrolledHome(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isFullBleedHome]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Skip ancestor transform on full-bleed Home so ScrollTrigger `pin: true`
    // never inherits a transformed containing block.
    if (prefersReduced || !mainRef.current || isFullBleedHome) return undefined;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        mainRef.current,
        { opacity: 0.85, y: 8 },
        { opacity: 1, y: 0, duration: 0.26, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    });
    return () => ctx.revert();
  }, [location.pathname, isFullBleedHome]);

  const hideHelpPill = location.pathname === '/contact';

  return (
    <div className="min-h-screen flex flex-col relative bg-surface text-on-surface overflow-x-clip">
      {/* Global delicate outer-corner floral climber accent */}
      <FloralBorderFrame />

      <div className="min-h-screen flex flex-col relative">
        <Navbar />

        <main
          ref={mainRef}
          className={
            isFullBleedHome
              ? 'flex-1 w-full relative z-20'
              : 'flex-1 max-w-[1140px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-24 sm:pt-28 pb-16 sm:pb-24 relative z-20'
          }
        >
          {children}
        </main>

        <div className="relative z-20">
          <SiteFooter />
        </div>
      </div>

      {/* Circular Glassmorphic Customer Support Button (bottom-left, matched height to AyurSaathi) */}
      {!hideHelpPill && (
        <Link
          to="/contact"
          aria-label="Customer Support"
          title="Customer Support"
          className={`fixed bottom-4 left-4 sm:bottom-5 sm:left-5 z-40 w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full fab-glass-green inline-flex items-center justify-center transition-all duration-300 hover:-translate-y-0.5 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
            isFullBleedHome && !scrolledHome
              ? 'opacity-0 pointer-events-none sm:opacity-100 sm:pointer-events-auto'
              : 'opacity-100 pointer-events-auto'
          }`}
        >
          <Headset className="w-5 h-5" strokeWidth={1.9} />
        </Link>
      )}

      <AyurSaathiDock />
    </div>
  );
}
