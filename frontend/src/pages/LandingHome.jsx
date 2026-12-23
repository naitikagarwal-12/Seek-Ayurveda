import React, { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ScanLine,
  ArrowUpRight,
  Sparkles,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import HeroAuraCanvas from '../components/three/HeroAuraCanvas';
import CorePillarsSwiper from '../components/home/CorePillarsSwiper';
import { useAuth } from '../context/AuthContext';

gsap.registerPlugin(ScrollTrigger);

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Capture & Extract',
    desc: 'Upload product label or fridge photos for fast Vision OCR with automatic sharpness feedback.',
  },
  {
    num: '02',
    title: 'Verify Against Sources',
    desc: 'Matches ingredients against MongoDB first, falling back to PubChem and Open Beauty Facts.',
  },
  {
    num: '03',
    title: 'Personalize With Care',
    desc: 'Computes deterministic 0–100 safety scores tailored to your Prakriti, allergies, and season.',
  },
];

export default function LandingHome() {
  const { doshaLabel } = useAuth();
  const rootRef = useRef(null);
  const progressBarRef = useRef(null);
  const heroImgRef = useRef(null);

  // GPU-accelerated GSAP + ScrollTrigger choreography wrapped cleanly in matchMedia + context
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const mm = gsap.matchMedia();

    // 1. Reduced-motion safeguard: instant crisp visibility, zero forced motion
    mm.add('(prefers-reduced-motion: reduce)', () => {
      if (progressBarRef.current) {
        gsap.set(progressBarRef.current, { opacity: 0 });
      }
      gsap.set(
        '.hero-title, .hero-subtitle, .hero-actions, .workflow-step, .mission-left, .mission-right, .cta-band',
        { clearProps: 'all', opacity: 1, y: 0, x: 0, scale: 1 }
      );
    });

    // 2. Full motion choreography (desktop + mobile tuned separately)
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        // Top reading progress bar scrubbed smoothly to full-page scroll
        if (progressBarRef.current) {
          gsap.fromTo(
            progressBarRef.current,
            { scaleX: 0 },
            {
              scaleX: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: root,
                start: 'top top',
                end: 'bottom bottom',
                scrub: 0.3,
              },
            }
          );
        }

        // Hero on-load Apple "hello"-style cursive writing reveal (clears clipPath when complete)
        const heroTl = gsap.timeline({ defaults: { ease: 'power2.inOut', clearProps: 'transform,clipPath' } });
        heroTl
          .fromTo(
            '.hero-title',
            { clipPath: 'inset(-18% 100% -18% -4%)', y: 8 },
            { clipPath: 'inset(-18% -6% -18% -4%)', y: 0, duration: 1.55, ease: 'power2.inOut' }
          )
          .from('.hero-subtitle', { y: 14, duration: 0.55, ease: 'power3.out' }, '-=0.55')
          .from('.hero-actions', { y: 12, duration: 0.45, ease: 'power3.out' }, '-=0.35');

        // Hero scrubbed depth parallax (keeps text visible while drifting gently)
        gsap.to('.hero-bg-layer', {
          yPercent: 14,
          scale: 1.06,
          ease: 'none',
          scrollTrigger: {
            trigger: '.hero-section',
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });

        gsap.to('.hero-foreground', {
          y: -28,
          ease: 'none',
          scrollTrigger: {
            trigger: '.hero-section',
            start: '20% top',
            end: 'bottom top',
            scrub: true,
          },
        });

        // How It Works — sequential step lift (always visible)
        gsap.from('.workflow-step', {
          y: 22,
          duration: 0.52,
          stagger: 0.1,
          ease: 'power3.out',
          immediateRender: false,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: '.workflow-grid',
            start: 'top 90%',
            once: true,
          },
        });

        // Connecting SVG timeline draw (horizontal on desktop, vertical on mobile)
        const hLine = root.querySelector('.timeline-line-horizontal');
        if (hLine && typeof hLine.getTotalLength === 'function') {
          const len = hLine.getTotalLength();
          gsap.fromTo(
            hLine,
            { strokeDasharray: len, strokeDashoffset: len },
            {
              strokeDashoffset: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: '.workflow-grid',
                start: 'top 80%',
                end: 'bottom 58%',
                scrub: 0.5,
              },
            }
          );
        }

        const vLine = root.querySelector('.timeline-line-vertical');
        if (vLine && typeof vLine.getTotalLength === 'function') {
          const len = vLine.getTotalLength();
          gsap.fromTo(
            vLine,
            { strokeDasharray: len, strokeDashoffset: len },
            {
              strokeDashoffset: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: '.workflow-grid',
                start: 'top 82%',
                end: 'bottom 60%',
                scrub: 0.5,
              },
            }
          );
        }

        // Sequential highlight nodes on the workflow steps
        gsap.utils.toArray('.workflow-dot').forEach((dot) => {
          gsap.fromTo(
            dot,
            { scale: 0.6, opacity: 0.35 },
            {
              scale: 1,
              opacity: 1,
              duration: 0.4,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: dot,
                start: 'top 82%',
                toggleActions: 'play none none reverse',
              },
            }
          );
        });

        // Editorial Mission Split Reveal — smooth lift (never clipped/hidden)
        gsap.from('.mission-left', {
          y: 24,
          duration: 0.65,
          ease: 'power3.out',
          immediateRender: false,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: '.mission-band',
            start: 'top 90%',
            once: true,
          },
        });

        // Final CTA Lead-In — smooth scale-in before footer (always visible)
        gsap.from('.cta-band', {
          scale: 0.97,
          y: 16,
          duration: 0.6,
          ease: 'power3.out',
          immediateRender: false,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: '.cta-band',
            start: 'top 92%',
            once: true,
          },
        });
      }, root);

      return () => ctx.revert();
    });

    // Desktop-only horizontal drift & scrubbed parallax on Mission right card
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.from('.mission-right', {
          x: 20,
          duration: 0.65,
          ease: 'power3.out',
          immediateRender: false,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: '.mission-band',
            start: 'top 90%',
            once: true,
          },
        });

        gsap.fromTo(
          '.mission-parallax',
          { y: -20 },
          {
            y: 20,
            ease: 'none',
            scrollTrigger: {
              trigger: '.mission-band',
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.8,
            },
          }
        );
      }, root);

      return () => ctx.revert();
    });

    // Mobile-only gentle vertical reveal for Mission right card (zero horizontal overflow)
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.from('.mission-right', {
          y: 18,
          duration: 0.55,
          ease: 'power3.out',
          immediateRender: false,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: '.mission-band',
            start: 'top 90%',
            once: true,
          },
        });
      }, root);

      return () => ctx.revert();
    });

    // Sort & refresh ScrollTriggers after pin spacers, fonts, and hero image settle
    const refresh = () => {
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    };
    if (document.fonts?.ready) {
      document.fonts.ready.then(refresh);
    }
    const imgEl = heroImgRef.current;
    if (imgEl && !imgEl.complete) {
      imgEl.addEventListener('load', refresh, { once: true });
    }
    const settleTimer = window.setTimeout(refresh, 420);

    return () => {
      window.clearTimeout(settleTimer);
      imgEl?.removeEventListener('load', refresh);
      mm.revert();
    };
  }, []);

  return (
    <div ref={rootRef} className="w-full flex flex-col relative overflow-x-clip">
      {/* 1. Top Theme-Aware Reading Progress Indicator */}
      <div
        ref={progressBarRef}
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[3px] z-50 origin-left scale-x-0 pointer-events-none bg-[#16382E] dark:bg-[#74C69D] transition-colors duration-300"
      />

      {/* 2. NEAR-FULL-VIEWPORT ATMOSPHERIC HERO */}
      <section className="hero-section relative min-h-[84svh] sm:min-h-[85vh] lg:min-h-[88vh] w-full flex flex-col sm:flex-row sm:items-center justify-center overflow-hidden bg-[#102A21]">
        {/* Scrubbed depth parallax background wrapper */}
        <div className="hero-bg-layer absolute inset-0 w-full h-full will-change-transform">
          <img
            ref={heroImgRef}
            src="/hero-botanical.jpg"
            alt="Misty Ayurvedic forest sanctuary with herbal powders, golden oil jar, and fresh tulsi leaves"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.03]"
          />
          <HeroAuraCanvas />
        </div>

        {/* Lighter misty radial deep-green scrim aligned with footer fadeness */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[12] pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(20, 62, 47, 0.28) 0%, rgba(14, 44, 34, 0.52) 72%, rgba(11, 34, 26, 0.72) 100%)',
          }}
        />

        {/* Soft multi-stop bottom dissolve seamlessly fading Hero into exact page surface */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-24 sm:h-36 lg:h-44 z-[13] pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--color-surface) 24%, transparent) 38%, color-mix(in srgb, var(--color-surface) 72%, transparent) 74%, var(--color-surface) 100%)',
          }}
        />

        {/* Centered Editorial Hierarchy with CTAs cleanly above the bottom fade zone */}
        <div className="hero-foreground relative z-20 flex-1 sm:flex-initial w-full max-w-4xl mx-auto px-4 sm:px-8 lg:px-12 pt-24 pb-12 sm:pt-32 sm:pb-16 lg:pb-20 text-center flex flex-col items-center justify-between sm:justify-center gap-6 lg:gap-8 will-change-transform">
          <div className="flex-1 sm:flex-initial flex flex-col items-center justify-center gap-3.5 sm:gap-5 px-1">
            <h1 className="hero-title font-script font-normal text-[34px] min-[390px]:text-[40px] sm:text-[52px] lg:text-[66px] leading-[1.35] tracking-normal text-[#FBF6D8] px-2 pt-2 drop-shadow-[0_4px_24px_rgba(0,0,0,0.3)]">
              SeekAyurveda
            </h1>

            <span
              aria-hidden="true"
              className="w-10 h-px bg-[#6EE7B7]/65 sm:hidden"
            />

            <p className="hero-subtitle font-headline font-normal italic text-[16px] min-[390px]:text-[17px] sm:text-[20px] lg:text-[22px] leading-[1.55] tracking-[0.005em] text-[#EAF3EE]/95 max-w-[310px] sm:max-w-2xl text-pretty">
              Audit Ayurvedic formulations for purity, align daily meals with your Prakriti and
              season, and connect with verified Vaidyas—grounded in clinical evidence.
            </p>
          </div>

          <div className="hero-actions flex flex-row items-center justify-between sm:justify-center gap-2 sm:gap-4 w-full sm:w-auto pt-4 sm:pt-2">
            <Link
              to="/dosha-quiz"
              className="inline-flex items-center justify-center gap-1 min-[400px]:gap-1.5 sm:gap-2 px-2.5 min-[400px]:px-3.5 py-2.5 sm:px-7 sm:py-3.5 rounded-lg sm:rounded-full bg-[#FBF6D8] text-[#143B2E] hover:bg-white font-label text-[11.5px] min-[390px]:text-[12.5px] min-[420px]:text-sm sm:text-base leading-tight font-semibold whitespace-nowrap transition-all duration-200 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.4)] min-h-[44px]"
            >
              <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>{doshaLabel ? `My Prakriti: ${doshaLabel}` : 'Explore Our Prakriti'}</span>
            </Link>

            <Link
              to="/scanner"
              className="inline-flex items-center justify-center gap-1 min-[400px]:gap-1.5 sm:gap-2 px-2.5 min-[400px]:px-3.5 py-2.5 sm:px-7 sm:py-3.5 rounded-lg sm:rounded-full bg-white/15 hover:bg-white/25 text-[#FBF6D8] border border-white/30 backdrop-blur-md font-label text-[11.5px] min-[390px]:text-[12.5px] min-[420px]:text-sm sm:text-base leading-tight font-medium whitespace-nowrap transition-all duration-200 shrink-0 min-h-[44px]"
            >
              <ScanLine className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Scan a Product</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 3. CORE PILLARS — GSAP ScrollTrigger Horizontal Swiper (Desktop) + Touch Carousel (Mobile) */}
      <CorePillarsSwiper />

      {/* 4. HOW IT WORKS (Scroll-Linked SVG Timeline Draw) */}
      <section className="relative z-20 bg-surface border-y border-outline">
        <div className="bg-surface-subtle/60">
        <div className="max-w-[1140px] w-full mx-auto px-5 sm:px-8 py-12 sm:py-20 flex flex-col gap-8 sm:gap-12">
          <div className="flex flex-col gap-2 max-w-lg">
            <span className="font-mono text-mono-sm uppercase tracking-[0.18em] text-primary">
              How It Works
            </span>
            <h2 className="font-headline text-headline-lg-mobile sm:text-headline-md text-on-surface">
              DB first, API fallback, transparent reasoning
            </h2>
          </div>

          <div className="workflow-grid relative grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10 pl-7 md:pl-0">
            {/* Desktop horizontal SVG connecting line */}
            <svg
              aria-hidden="true"
              className="hidden md:block absolute top-[5px] left-0 right-0 w-full h-[4px] pointer-events-none"
              preserveAspectRatio="none"
              viewBox="0 0 1000 4"
            >
              <line x1="0" y1="2" x2="1000" y2="2" stroke="currentColor" className="text-outline" strokeWidth="1.5" />
              <line
                className="timeline-line-horizontal text-primary"
                x1="0"
                y1="2"
                x2="1000"
                y2="2"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>

            {/* Mobile vertical SVG connecting line */}
            <svg
              aria-hidden="true"
              className="md:hidden absolute top-0 bottom-0 left-[5px] w-[4px] h-full pointer-events-none"
              preserveAspectRatio="none"
              viewBox="0 0 4 400"
            >
              <line x1="2" y1="0" x2="2" y2="400" stroke="currentColor" className="text-outline" strokeWidth="1.5" />
              <line
                className="timeline-line-vertical text-primary"
                x1="2"
                y1="0"
                x2="2"
                y2="400"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>

            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.num}
                className="workflow-step relative flex flex-col gap-2 sm:gap-3 p-4 rounded-2xl bg-surface-card/75 border border-outline/80 md:p-0 md:pt-8 md:rounded-none md:bg-transparent md:border-0"
              >
                <span
                  aria-hidden="true"
                  className="workflow-dot absolute -left-[27px] md:left-0 top-5 md:top-[1px] w-3 h-3 rounded-full bg-primary ring-4 ring-surface-subtle"
                />
                <span className="font-mono text-mono-sm text-secondary">{step.num}</span>
                <h3 className="font-title text-[17px] sm:text-title-lg text-on-surface">{step.title}</h3>
                <p className="font-body text-body-sm text-on-surface-muted leading-relaxed">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
        </div>
      </section>

      {/* 5. EDITORIAL MISSION / AYURVEDA-MEETS-SCIENCE SPLIT REVEAL */}
      <section className="mission-band relative z-20 bg-surface max-w-[1140px] w-full mx-auto px-5 sm:px-8 pt-12 sm:pt-24 pb-6 sm:pb-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-center">
          <div className="mission-left lg:col-span-6 flex flex-col gap-3.5 sm:gap-4">
            <span className="font-mono text-mono-sm uppercase tracking-[0.18em] text-primary">
              Ayurveda Meets Evidence
            </span>
            <h2 className="font-headline text-[26px] sm:text-headline-lg text-on-surface text-balance leading-[1.15]">
              Classical rigor paired with modern ingredient transparency.
            </h2>
            <p className="font-body text-[14.5px] sm:text-body-md text-on-surface-muted leading-relaxed max-w-lg">
              Every formulation score is calculated deterministically in Python against curated
              Schedule E(1), EU CosIng, and IMPPAT datasets—never guessed by an unchecked prompt.
            </p>
          </div>

          <div className="mission-right lg:col-span-6">
            <div className="mission-parallax rounded-2xl border border-outline bg-surface-card p-5 sm:p-8 flex flex-col gap-4 sm:gap-5 will-change-transform">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-lg bg-safe-tint text-safe flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-on-surface">
                    Source-Tagged Verification
                  </span>
                  <span className="font-mono text-[11px] text-on-surface-muted uppercase tracking-wider">
                    db_verified &bull; api_fallback &bull; ai_estimated
                  </span>
                </div>
              </div>
              <p className="font-body text-body-sm text-on-surface-muted leading-relaxed">
                Whether reading a product label, checking a research paper from Europe PMC, or
                matching seasonal foods, SeekAyurveda shows exactly where each insight originates.
              </p>
              <Link
                to="/info-hub"
                className="inline-flex items-center gap-1.5 font-label text-label-md font-medium text-primary hover:underline self-start"
              >
                <span>Explore Information Hub</span>
                <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. FINAL CTA & FOOTER LEAD-IN */}
      <section className="relative z-20 bg-surface max-w-[1140px] w-full mx-auto px-5 sm:px-8 py-10 sm:py-20">
        <div className="cta-band rounded-2xl border border-outline bg-surface-card p-5 sm:p-10 md:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6">
          <div className="flex flex-col gap-2 max-w-xl">
            <span className="font-mono text-mono-sm uppercase tracking-[0.18em] text-primary">
              Classical Wisdom &bull; Clinical Discipline
            </span>
            <h2 className="font-headline text-headline-md sm:text-headline-lg text-on-surface text-balance">
              Questions, feedback, or Vaidya verification?
            </h2>
            <p className="font-body text-body-sm text-on-surface-muted leading-relaxed">
              SeekAyurveda provides educational ingredient auditing and classical reference—never a
              medical diagnosis. Reach our team anytime for support or clinic onboarding.
            </p>
          </div>

          <Link
            to="/contact"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-primary text-on-primary hover:opacity-90 font-label text-label-md font-medium whitespace-nowrap transition-opacity shrink-0"
          >
            <Mail className="w-4 h-4" />
            <span>Contact Support</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
