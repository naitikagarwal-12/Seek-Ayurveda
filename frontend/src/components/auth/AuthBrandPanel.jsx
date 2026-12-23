import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScanLine, Leaf, Stethoscope } from 'lucide-react';
import StarFieldCanvas from '../three/StarFieldCanvas';

const FEATURE_HIGHLIGHTS = [
  {
    icon: ScanLine,
    title: 'Product Safety Scanner',
    desc: 'Scan skincare and herbal product labels for instant safety scores, Schedule E(1) alerts, and ingredient transparency.',
  },
  {
    icon: Leaf,
    title: 'Personalized Ayush Pantry',
    desc: 'Turn your fridge ingredients into Dosha-matched, weather-aware Ayurvedic recipes screened for Viruddha Ahara.',
  },
  {
    icon: Stethoscope,
    title: 'Verified Vaidyas & AyurSaathi',
    desc: 'Locate trusted nearby Ayurvedic practitioners, explore peer-reviewed research, and bookmark AI wellness guidance.',
  },
];

/**
 * Full-height right showcase panel for /auth (desktop only, collapses cleanly < lg).
 * Deep forest-green gradient canvas with ultra-faint botanical contour rings,
 * centered editorial Welcome heading, and 3 modular feature highlight rows.
 */
export default function AuthBrandPanel() {
  const panelRef = useRef(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !panelRef.current) return undefined;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out', clearProps: 'transform,opacity' } });
      tl.from('.auth-panel-head', { y: 14, duration: 0.5, stagger: 0.07 })
        .from('.auth-feature-row', { y: 14, duration: 0.45, stagger: 0.08 }, '-=0.25');
    }, panelRef);

    return () => ctx.revert();
  }, []);

  return (
    <aside
      ref={panelRef}
      aria-label="SeekAyurveda Overview"
      className="hidden lg:flex relative w-full h-full min-h-screen lg:sticky lg:top-0 lg:h-screen overflow-hidden items-center justify-center px-12 xl:px-16 py-14 z-20"
      style={{
        background: 'linear-gradient(180deg, #275C4A 0%, #1E4A3B 54%, #15362B 100%)',
      }}
    >
      {/* Rich, cohesive Dark-Mode obsidian-pine surface contrasting cleanly against #16201C */}
      <div
        aria-hidden="true"
        className="hidden dark:block absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, #10241D 0%, #0B1914 56%, #07110E 100%)',
        }}
      />

      {/* Same ambient starfield animation used in the footer */}
      <StarFieldCanvas variant="dark" />

      {/* Very faint botanical spiral contour arcs & corner floating rings */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 900"
        fill="none"
        className="absolute inset-0 w-full h-full pointer-events-none select-none opacity-[0.11]"
        preserveAspectRatio="xMidYMid slice"
      >
        {/* Top-right soft concentric rings */}
        <circle cx="720" cy="110" r="140" stroke="#D8C28C" strokeWidth="1" />
        <circle cx="720" cy="110" r="220" stroke="#6EE7B7" strokeWidth="0.9" strokeDasharray="4 8" />
        <circle cx="720" cy="110" r="310" stroke="#D8C28C" strokeWidth="0.7" />

        {/* Bottom-left organic contour arcs */}
        <circle cx="60" cy="820" r="165" stroke="#6EE7B7" strokeWidth="1" />
        <circle cx="60" cy="820" r="260" stroke="#D8C28C" strokeWidth="0.8" />
        <path
          d="M-40 620 C120 560, 260 660, 320 840"
          stroke="#6EE7B7"
          strokeWidth="0.9"
          strokeLinecap="round"
        />

        {/* Delicate botanical leaf silhouette top-right */}
        <path
          d="M660 210 C690 165, 745 145, 790 160 C770 205, 718 232, 660 210 Z"
          stroke="#D8C28C"
          strokeWidth="1"
        />
        <path
          d="M615 265 C632 230, 668 216, 698 228 C684 260, 650 276, 615 265 Z"
          stroke="#6EE7B7"
          strokeWidth="0.9"
        />

        {/* Delicate botanical stem bottom-left */}
        <path
          d="M36 910 C64 810, 96 740, 160 680"
          stroke="#D8C28C"
          strokeWidth="1"
          strokeLinecap="round"
        />
        <path
          d="M84 780 C118 764, 146 774, 158 796 C126 806, 98 800, 84 780 Z"
          stroke="#6EE7B7"
          strokeWidth="0.9"
        />
      </svg>

      {/* Soft warm radial glow behind headline (adapts to subtle emerald-gold in dark mode) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/4 left-1/2 -translate-x-1/2 w-[520px] h-[360px] rounded-full blur-3xl opacity-20 dark:opacity-15"
        style={{ background: 'radial-gradient(circle, #D9B76E 0%, transparent 70%)' }}
      />

      {/* Seam hairline */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-px bg-white/10 dark:bg-white/12 pointer-events-none"
      />

      {/* Content Stack */}
      <div className="relative z-10 w-full max-w-[490px] flex flex-col gap-12">
        {/* Centered Welcome Header */}
        <header className="flex flex-col items-center text-center gap-3">
          <div className="auth-panel-head inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#F3F6F3]/12 border border-[#F3F6F3]/20 text-[#FBF6D8] backdrop-blur-sm mb-1">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
              <path
                d="M12 6.5C9.2 9.5 9.2 14.5 12 17.5C14.8 14.5 14.8 9.5 12 6.5Z"
                stroke="#6EE7B7"
                strokeWidth="1.7"
              />
            </svg>
          </div>
          <h2 className="auth-panel-head font-headline text-[28px] xl:text-[32px] leading-[1.15] tracking-[-0.015em] font-medium text-[#FBF6D8] flex flex-col items-center">
            <span>Welcome to</span>
            <span className="font-script font-normal text-[36px] xl:text-[42px] leading-[1.35] text-[#FBF6D8] mt-1">
              Seek<span className="text-[#6EE7B7]">Ayurveda</span>
            </span>
          </h2>
          <p className="auth-panel-head font-body text-[15px] leading-relaxed text-[#CFE0D8] max-w-sm">
            Ancient Ayurvedic wisdom, engineered for modern wellness.
          </p>
        </header>

        {/* 3 Modular Feature Highlight Rows inside a glassy frosted tile */}
        <div className="rounded-2xl p-6 sm:p-7 bg-white/[0.08] dark:bg-[#13241E]/55 backdrop-blur-xl border border-white/15 dark:border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_18px_44px_-22px_rgba(0,0,0,0.48)] dark:shadow-[inset_0_1px_0_rgba(110,231,183,0.12),0_22px_48px_-22px_rgba(0,0,0,0.7)] flex flex-col divide-y divide-white/10">
          {FEATURE_HIGHLIGHTS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className={`auth-feature-row flex items-start gap-5 ${
                  idx === 0 ? 'pb-5' : idx === FEATURE_HIGHLIGHTS.length - 1 ? 'pt-5' : 'py-5'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-[#F3F6F3] dark:bg-[#1B332A] text-[#14533B] dark:text-[#6EE7B7] border border-white/40 dark:border-[#6EE7B7]/25 shadow-[0_10px_24px_-10px_rgba(0,0,0,0.4)] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div className="flex flex-col gap-1 pt-0.5">
                  <h3 className="font-title text-[15.5px] font-semibold text-[#F4F1DE] tracking-[-0.01em]">
                    {item.title}
                  </h3>
                  <p className="font-body text-[13px] leading-[1.6] text-[#C6DCD2] dark:text-[#A6B5AD]">
                    {item.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
