import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

/**
 * Interactive GPU-accelerated hover tilt + subtle botanical radial glow card
 * powered by `gsap.quickTo` on desktop (>= 1024px). Respects reduced motion
 * and stays completely flat on mobile/touch viewports.
 */
export default function TiltCard({ children, className = '' }) {
  const ref = useRef(null);
  const glowRef = useRef(null);
  const quickRef = useRef(null);

  useEffect(() => {
    const el = ref.current;
    const glow = glowRef.current;
    if (!el || !glow) return undefined;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
    if (prefersReduced || !isDesktop) return undefined;

    gsap.set(el, { transformPerspective: 920, transformOrigin: 'center center' });
    quickRef.current = {
      rx: gsap.quickTo(el, 'rotationX', { duration: 0.35, ease: 'power3.out' }),
      ry: gsap.quickTo(el, 'rotationY', { duration: 0.35, ease: 'power3.out' }),
      gx: gsap.quickTo(glow, 'x', { duration: 0.3, ease: 'power3.out' }),
      gy: gsap.quickTo(glow, 'y', { duration: 0.3, ease: 'power3.out' }),
      go: gsap.quickTo(glow, 'opacity', { duration: 0.25, ease: 'power2.out' }),
    };

    return () => {
      quickRef.current = null;
      gsap.killTweensOf([el, glow]);
    };
  }, []);

  const handleMove = (e) => {
    const q = quickRef.current;
    const el = ref.current;
    if (!q || !el) return;

    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    q.rx(((y - rect.height / 2) / rect.height) * -5);
    q.ry(((x - rect.width / 2) / rect.width) * 5);
    q.gx(x - 150);
    q.gy(y - 150);
    q.go(1);
  };

  const handleLeave = () => {
    const q = quickRef.current;
    if (!q) return;
    q.rx(0);
    q.ry(0);
    q.go(0);
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`relative overflow-hidden will-change-transform transition-colors duration-200 ${className}`}
    >
      <div
        ref={glowRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 w-[300px] h-[300px] rounded-full opacity-0"
        style={{
          background:
            'radial-gradient(circle, rgba(52, 211, 153, 0.14) 0%, rgba(198, 125, 26, 0.05) 45%, transparent 72%)',
        }}
      />
      <div className="relative z-10 h-full flex flex-col justify-between gap-5">{children}</div>
    </div>
  );
}
