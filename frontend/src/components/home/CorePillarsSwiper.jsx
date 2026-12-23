import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ScanLine,
  UtensilsCrossed,
  MapPin,
  BookOpen,
  MessageSquare,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

const CORE_PILLARS = [
  {
    to: '/scanner',
    icon: ScanLine,
    label: '01 / Safety Scanner',
    tag: 'OCR Audit',
    title: 'Product Safety Scanner',
    desc: 'Audit skincare and herbal labels for Schedule E(1) alerts, preservatives, and deterministic 0–100 safety scores.',
    spanClass: 'md:col-span-7',
    minHeightClass: 'min-h-[250px] lg:min-h-[270px]',
  },
  {
    to: '/pantry',
    icon: UtensilsCrossed,
    label: '02 / Ayush Pantry',
    tag: 'Ritucharya',
    title: 'Ayush Pantry',
    desc: 'Turn fridge ingredients into Dosha-matched, weather-aware recipes screened for Viruddha Ahara.',
    spanClass: 'md:col-span-5',
    minHeightClass: 'min-h-[250px] lg:min-h-[270px]',
  },
  {
    to: '/vaidyas',
    icon: MapPin,
    label: '03 / Vaidya-Locator',
    tag: 'NCISM',
    title: 'Vaidya-Locator',
    desc: 'Locate verified NCISM-registered Ayurvedic clinics, Panchakarma centers, and teleconsult doctors.',
    spanClass: 'md:col-span-5 lg:col-span-4',
    minHeightClass: 'min-h-[250px] lg:min-h-[265px]',
  },
  {
    to: '/info-hub',
    icon: BookOpen,
    label: '04 / Info Hub',
    tag: 'Evidence',
    title: 'Information Hub',
    desc: 'Explore evidence-badged research summaries from Europe PMC, OpenAlex, and Ministry of Ayush policy.',
    spanClass: 'md:col-span-7 lg:col-span-8',
    minHeightClass: 'min-h-[250px] lg:min-h-[265px]',
  },
  {
    to: '/ayursaathi',
    icon: MessageSquare,
    label: '05 / AyurSaathi',
    tag: 'Context AI',
    title: 'AyurSaathi Assistant',
    desc: 'Classical text guidance synced with your Dosha profile, allergies, and persistent Q&A bookmarks.',
    spanClass: 'md:col-span-12',
    horizontal: true,
    minHeightClass: 'min-h-[160px]',
  },
];

/**
 * Modular Core Pillars Section:
 *   - Tablet & Desktop (>= 768px): Jumbled-width asymmetrical bento grid occupying
 *     strictly the available container width (zero horizontal overflow or pinning).
 *   - Mobile (< 768px): Smooth one-card-at-a-time horizontal snap carousel with
 *     Prev/Next buttons, clickable pagination dots, and live counter.
 */
export default function CorePillarsSwiper() {
  const sectionRef = useRef(null);
  const mobileScrollRef = useRef(null);
  const [mobileIndex, setMobileIndex] = useState(0);

  // Subtle transform-only staggered entrance on tablet/desktop (never hides text)
  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return undefined;

    const mm = gsap.matchMedia();
    mm.add('(min-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.from('.pillar-bento-card', {
          y: 22,
          duration: 0.55,
          stagger: 0.08,
          ease: 'power3.out',
          immediateRender: false,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: section,
            start: 'top 86%',
            once: true,
          },
        });
      }, section);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  // Keep mobile dot/counter synced to exactly one visible card per viewport
  useEffect(() => {
    const scroller = mobileScrollRef.current;
    if (!scroller) return undefined;

    const syncIndex = () => {
      const width = scroller.clientWidth;
      if (!width) return;
      const idx = Math.max(
        0,
        Math.min(CORE_PILLARS.length - 1, Math.round(scroller.scrollLeft / width))
      );
      setMobileIndex(idx);
    };

    const onResize = () => {
      const width = scroller.clientWidth;
      if (!width) return;
      setMobileIndex((prev) => {
        scroller.scrollTo({ left: prev * width, behavior: 'auto' });
        return prev;
      });
    };

    scroller.addEventListener('scroll', syncIndex, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      scroller.removeEventListener('scroll', syncIndex);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const scrollMobileTo = (index) => {
    const scroller = mobileScrollRef.current;
    if (!scroller) return;
    const clamped = Math.max(0, Math.min(CORE_PILLARS.length - 1, index));
    setMobileIndex(clamped);
    scroller.scrollTo({ left: clamped * scroller.clientWidth, behavior: 'smooth' });
  };

  return (
    <section
      ref={sectionRef}
      aria-labelledby="core-pillars-heading"
      className="relative z-20 isolate w-full bg-surface py-14 sm:py-16 lg:py-20 flex flex-col justify-center"
    >
      {/* Header row (Prev/Next shown on mobile carousel only) */}
      <div className="max-w-[1140px] w-full mx-auto px-5 sm:px-8 flex flex-col sm:flex-row sm:items-end justify-between gap-5 mb-8 sm:mb-10">
        <div className="flex flex-col gap-2 max-w-xl">
          <div className="inline-flex items-center gap-2 self-start">
            <span className="w-4 h-px bg-primary/70" aria-hidden="true" />
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-primary">
              Core Pillars
            </span>
          </div>
          <h2
            id="core-pillars-heading"
            className="font-headline text-headline-lg-mobile sm:text-headline-lg text-on-surface text-balance leading-[1.1]"
          >
            Five integrated tools for everyday Ayurvedic clarity
          </h2>
        </div>

        {/* Mobile Carousel Controls */}
        <div className="flex md:hidden items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollMobileTo(mobileIndex - 1)}
            disabled={mobileIndex === 0}
            aria-label="Previous module"
            className="w-10 h-10 rounded-full border border-outline bg-surface-card text-on-surface hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => scrollMobileTo(mobileIndex + 1)}
            disabled={mobileIndex === CORE_PILLARS.length - 1}
            aria-label="Next module"
            className="w-10 h-10 rounded-full border border-outline bg-surface-card text-on-surface hover:border-primary hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* TABLET & DESKTOP: Jumbled-Width Modular Bento Grid (strictly fits screen width) */}
      <div className="hidden md:block max-w-[1140px] w-full mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-12 gap-5 items-stretch">
          {CORE_PILLARS.map((pillar) => {
            const Icon = pillar.icon;

            if (pillar.horizontal) {
              return (
                <Link
                  key={pillar.to}
                  to={pillar.to}
                  className={`pillar-bento-card group relative overflow-hidden ${pillar.spanClass} ${pillar.minHeightClass} rounded-3xl p-7 lg:p-8 bg-[#FCFBF7] dark:bg-[#13221E] border border-outline dark:border-white/10 flex flex-row items-center justify-between gap-6 lg:gap-8 transition-all duration-500 delay-75 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#96B5A2] dark:hover:border-[#34D399]/35 hover:-translate-y-1 shadow-[0_8px_28px_-18px_rgba(16,42,33,0.14)]`}
                >
                  {/* Outward radial fill expanding from the circular arrow button */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-0 [clip-path:circle(0%_at_calc(100%_-_52px)_50%)] group-hover:[clip-path:circle(155%_at_calc(100%_-_52px)_50%)] transition-[clip-path] duration-700 delay-75 ease-[cubic-bezier(0.22,1,0.36,1)] bg-[linear-gradient(155deg,#DCE7E0_0%,#BBD0C2_48%,#96B5A2_100%)] dark:bg-[linear-gradient(155deg,#1E4B3E_0%,#14362C_55%,#0D241C_100%)]"
                  />

                  <div className="relative z-10 flex items-center gap-5 lg:gap-6 min-w-0">
                    <span className="w-14 h-14 rounded-2xl bg-surface-subtle dark:bg-white/5 border border-outline dark:border-white/10 text-primary flex items-center justify-center shrink-0 transition-colors duration-500 delay-100 group-hover:bg-white/65 group-hover:border-[#14533B]/20 group-hover:text-[#14533B] dark:group-hover:bg-white/10 dark:group-hover:border-white/20 dark:group-hover:text-[#6EE7B7]">
                      <Icon className="w-6 h-6" strokeWidth={1.75} />
                    </span>

                    <div className="flex flex-col gap-1.5 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-on-surface-muted transition-colors duration-500 delay-100 group-hover:text-[#14533B] dark:group-hover:text-[#6EE7B7]">
                          {pillar.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-surface-subtle dark:bg-white/5 border border-outline/80 dark:border-white/10 font-mono text-[10px] uppercase tracking-wider text-primary transition-colors duration-500 delay-100 group-hover:bg-white/65 group-hover:border-[#14533B]/20 group-hover:text-[#14533B] dark:group-hover:bg-white/10 dark:group-hover:border-white/15 dark:group-hover:text-[#ECFDF5]">
                          {pillar.tag}
                        </span>
                      </div>
                      <h3 className="font-headline text-[26px] lg:text-[28px] leading-snug font-medium text-on-surface transition-colors duration-500 delay-100 group-hover:text-[#12201B] dark:group-hover:text-[#FCFBF7]">
                        {pillar.title}
                      </h3>
                      <p className="font-body text-[14px] leading-[1.6] text-on-surface-muted max-w-2xl transition-colors duration-500 delay-100 group-hover:text-[#233930] dark:group-hover:text-[#D3E3DC]">
                        {pillar.desc}
                      </p>
                    </div>
                  </div>

                  {/* Neutral/uncolored high-contrast circular arrow button */}
                  <span className="relative z-20 w-12 h-12 rounded-full shrink-0 border border-outline dark:border-white/15 bg-[#FFFFFF] dark:bg-[#1C2F29] text-[#14533B] dark:text-[#D1FAE5] flex items-center justify-center shadow-[0_4px_12px_-6px_rgba(0,0,0,0.2)]">
                    <ArrowUpRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </Link>
              );
            }

            return (
              <Link
                key={pillar.to}
                to={pillar.to}
                className={`pillar-bento-card group relative overflow-hidden ${pillar.spanClass} ${pillar.minHeightClass} rounded-3xl p-7 bg-[#FCFBF7] dark:bg-[#13221E] border border-outline dark:border-white/10 flex flex-col justify-between gap-7 transition-all duration-500 delay-75 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#96B5A2] dark:hover:border-[#34D399]/35 hover:-translate-y-1 shadow-[0_8px_28px_-18px_rgba(16,42,33,0.14)]`}
              >
                {/* Outward radial fill expanding from the circular arrow button */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-0 [clip-path:circle(0%_at_calc(100%_-_50px)_50px)] group-hover:[clip-path:circle(155%_at_calc(100%_-_50px)_50px)] transition-[clip-path] duration-700 delay-75 ease-[cubic-bezier(0.22,1,0.36,1)] bg-[linear-gradient(155deg,#DCE7E0_0%,#BBD0C2_48%,#96B5A2_100%)] dark:bg-[linear-gradient(155deg,#1E4B3E_0%,#14362C_55%,#0D241C_100%)]"
                />

                {/* Top row: Icon tile + capability pill + UNCOLORED circular arrow button */}
                <div className="relative z-10 flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-12 h-12 rounded-2xl bg-surface-subtle dark:bg-white/5 border border-outline dark:border-white/10 text-primary flex items-center justify-center shrink-0 transition-colors duration-500 delay-100 group-hover:bg-white/65 group-hover:border-[#14533B]/20 group-hover:text-[#14533B] dark:group-hover:bg-white/10 dark:group-hover:border-white/20 dark:group-hover:text-[#6EE7B7]">
                      <Icon className="w-5 h-5" strokeWidth={1.8} />
                    </span>
                    <span className="hidden xl:inline-flex px-2.5 py-0.5 rounded-full bg-surface-subtle dark:bg-white/5 border border-outline/80 dark:border-white/10 font-mono text-[10px] uppercase tracking-wider text-primary whitespace-nowrap transition-colors duration-500 delay-100 group-hover:bg-white/65 group-hover:border-[#14533B]/20 group-hover:text-[#14533B] dark:group-hover:bg-white/10 dark:group-hover:border-white/15 dark:group-hover:text-[#ECFDF5]">
                      {pillar.tag}
                    </span>
                  </div>

                  {/* Explicitly stays neutral/uncolored even when card fills on hover */}
                  <span className="relative z-20 w-11 h-11 rounded-full shrink-0 border border-outline dark:border-white/15 bg-[#FFFFFF] dark:bg-[#1C2F29] text-[#14533B] dark:text-[#D1FAE5] flex items-center justify-center shadow-[0_4px_12px_-6px_rgba(0,0,0,0.2)]">
                    <ArrowUpRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>

                {/* Copy with subtle modular divider */}
                <div className="relative z-10 flex flex-col gap-2 pt-5 border-t border-outline/70 dark:border-white/10 transition-colors duration-500 delay-100 group-hover:border-[#14533B]/20 dark:group-hover:border-white/15">
                  <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-on-surface-muted transition-colors duration-500 delay-100 group-hover:text-[#14533B] dark:group-hover:text-[#6EE7B7]">
                    {pillar.label}
                  </span>
                  <h3 className="font-headline text-[24px] lg:text-[26px] leading-snug font-medium text-on-surface transition-colors duration-500 delay-100 group-hover:text-[#12201B] dark:group-hover:text-[#FCFBF7]">
                    {pillar.title}
                  </h3>
                  <p className="font-body text-[14px] leading-[1.6] text-on-surface-muted text-pretty transition-colors duration-500 delay-100 group-hover:text-[#233930] dark:group-hover:text-[#D3E3DC]">
                    {pillar.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* MOBILE: One Card at a Time Horizontal Snap Carousel */}
      <div className="md:hidden w-full flex flex-col gap-5">
        <div
          ref={mobileScrollRef}
          role="region"
          aria-roledescription="carousel"
          aria-label="Core Modules"
          className="flex flex-nowrap w-full overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar"
        >
          {CORE_PILLARS.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.to}
                role="group"
                aria-roledescription="slide"
                aria-label={`${idx + 1} of ${CORE_PILLARS.length}: ${pillar.title}`}
                className="w-full shrink-0 snap-center snap-always px-5 sm:px-8 py-1.5 flex justify-center"
              >
                <Link
                  to={pillar.to}
                  className="group relative overflow-hidden w-full max-w-[460px] min-h-[260px] rounded-3xl p-6 sm:p-7 bg-[#FCFBF7] dark:bg-[#13221E] border border-outline dark:border-white/10 flex flex-col justify-between gap-7 transition-all duration-500 delay-75 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[#96B5A2] dark:hover:border-[#34D399]/35 hover:-translate-y-1 shadow-[0_8px_24px_-16px_rgba(16,42,33,0.16)]"
                >
                  {/* Outward radial fill expanding from the circular arrow button */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-0 [clip-path:circle(0%_at_calc(100%_-_46px)_46px)] group-hover:[clip-path:circle(155%_at_calc(100%_-_46px)_46px)] transition-[clip-path] duration-700 delay-75 ease-[cubic-bezier(0.22,1,0.36,1)] bg-[linear-gradient(155deg,#DCE7E0_0%,#BBD0C2_48%,#96B5A2_100%)] dark:bg-[linear-gradient(155deg,#1E4B3E_0%,#14362C_55%,#0D241C_100%)]"
                  />

                  <div className="relative z-10 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-12 h-12 rounded-2xl bg-surface-subtle dark:bg-white/5 border border-outline dark:border-white/10 text-primary flex items-center justify-center shrink-0 transition-colors duration-500 delay-100 group-hover:bg-white/65 group-hover:border-[#14533B]/20 group-hover:text-[#14533B] dark:group-hover:bg-white/10 dark:group-hover:border-white/20 dark:group-hover:text-[#6EE7B7]">
                        <Icon className="w-5 h-5" strokeWidth={1.8} />
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-surface-subtle dark:bg-white/5 border border-outline/80 dark:border-white/10 font-mono text-[10px] uppercase tracking-wider text-primary whitespace-nowrap transition-colors duration-500 delay-100 group-hover:bg-white/65 group-hover:border-[#14533B]/20 group-hover:text-[#14533B] dark:group-hover:bg-white/10 dark:group-hover:border-white/15 dark:group-hover:text-[#ECFDF5]">
                        {pillar.tag}
                      </span>
                    </div>

                    <span className="relative z-20 w-11 h-11 rounded-full shrink-0 border border-outline dark:border-white/15 bg-[#FFFFFF] dark:bg-[#1C2F29] text-[#14533B] dark:text-[#D1FAE5] flex items-center justify-center shadow-[0_4px_12px_-6px_rgba(0,0,0,0.2)]">
                      <ArrowUpRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>

                  <div className="relative z-10 flex flex-col gap-2 pt-4 border-t border-outline/70 dark:border-white/10 transition-colors duration-500 delay-100 group-hover:border-[#14533B]/20 dark:group-hover:border-white/15">
                    <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-on-surface-muted transition-colors duration-500 delay-100 group-hover:text-[#14533B] dark:group-hover:text-[#6EE7B7]">
                      {pillar.label}
                    </span>
                    <h3 className="font-headline text-[24px] leading-snug font-medium text-on-surface transition-colors duration-500 delay-100 group-hover:text-[#12201B] dark:group-hover:text-[#FCFBF7]">
                      {pillar.title}
                    </h3>
                    <p className="font-body text-[14px] leading-[1.6] text-on-surface-muted transition-colors duration-500 delay-100 group-hover:text-[#233930] dark:group-hover:text-[#D3E3DC]">
                      {pillar.desc}
                    </p>
                  </div>
                </Link>
              </div>
            );
          })}
        </div>

        {/* Minimal Mobile Pagination Dots & Counter */}
        <div className="flex items-center justify-center gap-3 px-5">
          <div className="flex items-center gap-2" role="tablist" aria-label="Select module card">
            {CORE_PILLARS.map((pillar, idx) => {
              const active = idx === mobileIndex;
              return (
                <button
                  key={pillar.to}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Show ${pillar.title}`}
                  onClick={() => scrollMobileTo(idx)}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    active ? 'w-6 bg-primary' : 'w-1.5 bg-outline hover:bg-primary/50'
                  }`}
                />
              );
            })}
          </div>
          <span className="font-mono text-[11px] text-on-surface-muted tabular-nums">
            {String(mobileIndex + 1).padStart(2, '0')} / {String(CORE_PILLARS.length).padStart(2, '0')}
          </span>
        </div>
      </div>
    </section>
  );
}
