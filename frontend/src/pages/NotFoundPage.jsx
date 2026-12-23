import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ArrowLeft, ScanLine, UtensilsCrossed, MapPin, BookOpen, Headset } from 'lucide-react';
import StarFieldCanvas from '../components/three/StarFieldCanvas';

const QUICK_ROUTES = [
  { to: '/scanner', label: 'Scanner', icon: ScanLine },
  { to: '/pantry', label: 'Pantry', icon: UtensilsCrossed },
  { to: '/vaidyas', label: 'Vaidyas', icon: MapPin },
  { to: '/info-hub', label: 'Info Hub', icon: BookOpen },
  { to: '/contact', label: 'Support', icon: Headset },
];

/**
 * Modular, aesthetic full-viewport forest-green 404 fallback page.
 * Preserves the exact brand gradient + StarFieldCanvas backdrop while adding
 * a serene animated Ayurvedic lotus-compass emblem and quick navigation strip.
 */
export default function NotFoundPage() {
  const rootRef = useRef(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !rootRef.current) return undefined;

    const ctx = gsap.context(() => {
      gsap.from('.nf-enter', {
        y: 16,
        duration: 0.55,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform',
      });

      gsap.to('.nf-float', {
        y: -8,
        duration: 3.4,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      gsap.to('.nf-ring-slow', {
        rotation: 360,
        transformOrigin: '50% 50%',
        duration: 42,
        repeat: -1,
        ease: 'none',
      });

      gsap.to('.nf-ring-reverse', {
        rotation: -360,
        transformOrigin: '50% 50%',
        duration: 58,
        repeat: -1,
        ease: 'none',
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  return (
    <main
      ref={rootRef}
      className="relative min-h-[100dvh] w-full overflow-hidden flex items-center justify-center px-4 sm:px-6 lg:px-8 py-4 sm:py-6 md:py-8"
      style={{
        background: 'linear-gradient(180deg, #16382C 0%, #102B22 52%, #081712 100%)',
      }}
    >
      {/* Deeper gradient intensification in Dark Mode */}
      <div
        aria-hidden="true"
        className="hidden dark:block absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, #0D1F18 0%, #081712 58%, #040D0A 100%)',
        }}
      />

      {/* Ambient drifting stars */}
      <StarFieldCanvas variant="dark" />

      {/* Soft warm radial glow behind the modular card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(92vw,720px)] h-[420px] rounded-full blur-3xl opacity-20"
        style={{ background: 'radial-gradient(circle, #D9B76E 0%, transparent 70%)' }}
      />

      {/* Modular Frosted-Glass Container */}
      <section className="relative z-10 w-full max-w-[820px] rounded-3xl bg-white/[0.05] backdrop-blur-xl border border-white/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_28px_72px_-28px_rgba(0,0,0,0.58)] overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-5 sm:gap-6 md:gap-8 p-5 sm:p-7 md:p-9">
          {/* Left: Stylized Botanical Lotus-Compass Model */}
          <div className="nf-enter md:col-span-5 flex items-center justify-center">
            <div className="relative w-32 h-32 sm:w-44 sm:h-44 md:w-52 md:h-52 flex items-center justify-center">
              {/* Soft halo */}
              <div
                aria-hidden="true"
                className="absolute inset-6 rounded-full blur-2xl opacity-30"
                style={{ background: 'radial-gradient(circle, #6EE7B7 0%, #D9B76E 55%, transparent 75%)' }}
              />

              <svg
                viewBox="0 0 260 260"
                fill="none"
                role="img"
                aria-label="Serene botanical lotus compass emblem"
                className="relative w-full h-full overflow-visible"
              >
                {/* Outer rotating celestial ring */}
                <g className="nf-ring-slow">
                  <circle
                    cx="130"
                    cy="130"
                    r="112"
                    stroke="#D9B76E"
                    strokeOpacity="0.34"
                    strokeWidth="1"
                    strokeDasharray="3 9"
                  />
                  <circle cx="130" cy="18" r="3" fill="#D9B76E" fillOpacity="0.75" />
                  <circle cx="130" cy="242" r="2.5" fill="#6EE7B7" fillOpacity="0.65" />
                </g>

                {/* Inner counter-rotating orbit */}
                <g className="nf-ring-reverse">
                  <circle
                    cx="130"
                    cy="130"
                    r="86"
                    stroke="#6EE7B7"
                    strokeOpacity="0.28"
                    strokeWidth="1"
                  />
                  <circle cx="216" cy="130" r="2.5" fill="#FBF6D8" fillOpacity="0.7" />
                  <circle cx="44" cy="130" r="2" fill="#D9B76E" fillOpacity="0.6" />
                </g>

                {/* Floating Ayurvedic Lotus & Meditating Vessel Silhouette */}
                <g className="nf-float">
                  {/* Soft base disc */}
                  <ellipse cx="130" cy="176" rx="48" ry="8" fill="#081712" fillOpacity="0.45" />

                  {/* Back outer petals */}
                  <path
                    d="M130 162 C98 156, 76 132, 74 102 C100 106, 120 128, 130 162 Z"
                    fill="#34D399"
                    fillOpacity="0.16"
                    stroke="#6EE7B7"
                    strokeOpacity="0.55"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M130 162 C162 156, 184 132, 186 102 C160 106, 140 128, 130 162 Z"
                    fill="#34D399"
                    fillOpacity="0.16"
                    stroke="#6EE7B7"
                    strokeOpacity="0.55"
                    strokeWidth="1.2"
                  />

                  {/* Mid petals */}
                  <path
                    d="M130 162 C106 146, 94 118, 100 88 C118 100, 126 128, 130 162 Z"
                    fill="#D9B76E"
                    fillOpacity="0.18"
                    stroke="#D9B76E"
                    strokeOpacity="0.72"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M130 162 C154 146, 166 118, 160 88 C142 100, 134 128, 130 162 Z"
                    fill="#D9B76E"
                    fillOpacity="0.18"
                    stroke="#D9B76E"
                    strokeOpacity="0.72"
                    strokeWidth="1.2"
                  />

                  {/* Center luminous bud / guiding leaf */}
                  <path
                    d="M130 68 C108 98, 108 134, 130 162 C152 134, 152 98, 130 68 Z"
                    fill="#FBF6D8"
                    fillOpacity="0.18"
                    stroke="#FBF6D8"
                    strokeWidth="1.5"
                  />
                  <path
                    d="M130 82 V154"
                    stroke="#6EE7B7"
                    strokeOpacity="0.7"
                    strokeWidth="1"
                    strokeLinecap="round"
                  />

                  {/* Glowing center seed */}
                  <circle cx="130" cy="118" r="5" fill="#FBF6D8" fillOpacity="0.9" />
                  <circle cx="130" cy="118" r="10" stroke="#D9B76E" strokeOpacity="0.45" strokeWidth="1" />

                  {/* Brass pedestal curve */}
                  <path
                    d="M96 168 C112 178, 148 178, 164 168"
                    stroke="#D9B76E"
                    strokeOpacity="0.75"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </g>
              </svg>
            </div>
          </div>

          {/* Right: Editorial Stacked Message & Primary Actions */}
          <div className="md:col-span-7 flex flex-col items-center md:items-start text-center md:text-left gap-3.5 sm:gap-4">
            <span className="nf-enter inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/8 border border-white/15 font-mono text-[10px] uppercase tracking-[0.2em] text-[#6EE7B7]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#6EE7B7]" aria-hidden="true" />
              Route Not Found
            </span>

            <h1 className="nf-enter font-headline leading-[1.04] tracking-[-0.025em] font-medium text-[#FBF6D8] flex flex-col items-center md:items-start">
              <span className="text-[48px] sm:text-[64px] lg:text-[78px]">404</span>
              <span className="text-[24px] sm:text-[32px] lg:text-[36px] text-[#EAF3EE] mt-0.5">
                Page Not Found
              </span>
            </h1>

            <p className="nf-enter font-body text-[13px] sm:text-[14.5px] leading-[1.55] text-[#C8DBD2]/90 max-w-md text-pretty">
              This route has drifted off the SeekAyurveda path. Head back home or jump directly into
              one of our wellness tools below.
            </p>

            <div className="nf-enter flex flex-wrap items-center justify-center md:justify-start gap-2.5 sm:gap-3 pt-0.5 w-full sm:w-auto">
              <Link
                to="/"
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[42px] rounded-full bg-[#FBF6D8] text-[#143B2E] hover:bg-white font-label text-xs sm:text-sm font-semibold transition-all duration-200 shadow-[0_10px_28px_-10px_rgba(0,0,0,0.45)] whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Back to Home</span>
              </Link>

              <Link
                to="/scanner"
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 min-h-[42px] rounded-full bg-white/10 hover:bg-white/18 text-[#FBF6D8] border border-white/20 font-label text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
              >
                <ScanLine className="w-4 h-4 shrink-0" />
                <span>Open Scanner</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Modular Quick Navigation Strip */}
        <footer className="border-t border-white/10 bg-black/15 px-5 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <Link
            to="/"
            className="font-script font-normal text-[16px] leading-none pt-1.5 text-[#FBF6D8]"
          >
            Seek<span className="text-[#6EE7B7]">Ayurveda</span>
          </Link>

          <nav aria-label="Quick routes" className="flex flex-wrap items-center gap-2 sm:gap-3">
            {QUICK_ROUTES.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-[12px] font-label text-[#CFE0D8] hover:text-white transition-colors"
                >
                  <Icon className="w-3 h-3 text-[#6EE7B7]" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </footer>
      </section>
    </main>
  );
}
