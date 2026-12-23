import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useTheme } from '../../context/ThemeContext';

gsap.registerPlugin(ScrollTrigger);

/**
 * Global subtle floral climber border frame peeking delicately from the
 * viewport corners/edges. Never displays large obstructing vines and uses
 * pointer-events-none so no form, modal, or button is ever blocked.
 *
 * Adapts palette between Light Mode (soft sage/olive/muted gold) and
 * Dark Mode (luminous muted emerald/warm brass) with subtle GSAP breeze
 * sway and scroll-linked vertical parallax.
 */
export default function FloralBorderFrame() {
  const { isDark } = useTheme();
  const rootRef = useRef(null);

  const stemColor = isDark ? '#4EA378' : '#3C6450';
  const leafColor = isDark ? '#34D399' : '#6F8F77';
  const budColor = isDark ? '#D99B43' : '#B87A24';
  const stemOpacity = isDark ? 0.28 : 0.26;
  const leafOpacity = isDark ? 0.2 : 0.22;
  const budOpacity = isDark ? 0.34 : 0.3;

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !rootRef.current) return undefined;

    const ctx = gsap.context(() => {
      // Gentle ambient breeze sway on corner sprigs
      gsap.to('.floral-sway-left', {
        rotation: 1.8,
        transformOrigin: 'top left',
        duration: 5.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('.floral-sway-right', {
        rotation: -1.8,
        transformOrigin: 'top right',
        duration: 6.2,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('.floral-sway-bl', {
        rotation: -1.6,
        transformOrigin: 'bottom left',
        duration: 5.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('.floral-sway-br', {
        rotation: 1.6,
        transformOrigin: 'bottom right',
        duration: 6.4,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // Subtle scroll-linked parallax drift along edges
      gsap.to('.floral-parallax-top', {
        y: -14,
        ease: 'none',
        scrollTrigger: {
          trigger: document.body,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1,
        },
      });
      gsap.to('.floral-parallax-bottom', {
        y: 12,
        ease: 'none',
        scrollTrigger: {
          trigger: document.body,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 1,
        },
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-10 overflow-hidden select-none"
    >
      {/* Top-Left delicate corner climber */}
      <svg
        viewBox="0 0 180 220"
        fill="none"
        className="floral-parallax-top floral-sway-left absolute top-0 left-0 w-24 sm:w-32 md:w-36 lg:w-44 h-auto"
      >
        <path
          d="M-6 24 C28 28, 52 54, 46 96 C42 132, 22 152, 8 192"
          stroke={stemColor}
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeOpacity={stemOpacity}
        />
        <path
          d="M16 32 C42 12, 74 14, 108 6"
          stroke={stemColor}
          strokeWidth="1"
          strokeLinecap="round"
          strokeOpacity={stemOpacity * 0.85}
        />
        {/* Delicate leaves */}
        <path
          d="M32 42 C46 34, 58 36, 62 46 C49 52, 39 50, 32 42 Z"
          fill={leafColor}
          fillOpacity={leafOpacity}
        />
        <path
          d="M44 82 C60 76, 70 82, 70 92 C58 95, 48 92, 44 82 Z"
          fill={leafColor}
          fillOpacity={leafOpacity}
        />
        <path
          d="M34 114 C20 104, 10 108, 8 118 C18 124, 28 122, 34 114 Z"
          fill={leafColor}
          fillOpacity={leafOpacity}
        />
        <path
          d="M66 18 C72 6, 86 4, 92 12 C84 20, 74 22, 66 18 Z"
          fill={leafColor}
          fillOpacity={leafOpacity * 0.9}
        />
        {/* Tiny buds */}
        <circle cx="110" cy="6" r="2.6" fill={budColor} fillOpacity={budOpacity} />
        <circle cx="48" cy="100" r="2.2" fill={budColor} fillOpacity={budOpacity} />
        <circle cx="8" cy="194" r="2.4" fill={budColor} fillOpacity={budOpacity} />
      </svg>

      {/* Top-Right delicate corner climber */}
      <svg
        viewBox="0 0 180 220"
        fill="none"
        className="floral-parallax-top floral-sway-right absolute top-0 right-0 w-24 sm:w-32 md:w-36 lg:w-44 h-auto -scale-x-100"
      >
        <path
          d="M-6 26 C30 34, 50 62, 44 102 C40 134, 20 154, 10 188"
          stroke={stemColor}
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeOpacity={stemOpacity}
        />
        <path
          d="M20 34 C46 14, 78 16, 114 8"
          stroke={stemColor}
          strokeWidth="1"
          strokeLinecap="round"
          strokeOpacity={stemOpacity * 0.85}
        />
        <path
          d="M34 46 C48 38, 60 40, 62 50 C50 56, 40 54, 34 46 Z"
          fill={leafColor}
          fillOpacity={leafOpacity}
        />
        <path
          d="M42 90 C56 84, 68 90, 66 100 C54 103, 46 98, 42 90 Z"
          fill={leafColor}
          fillOpacity={leafOpacity}
        />
        <path
          d="M32 126 C18 116, 8 122, 6 132 C18 136, 26 134, 32 126 Z"
          fill={leafColor}
          fillOpacity={leafOpacity}
        />
        <circle cx="116" cy="8" r="2.6" fill={budColor} fillOpacity={budOpacity} />
        <circle cx="46" cy="108" r="2.1" fill={budColor} fillOpacity={budOpacity} />
        <circle cx="10" cy="190" r="2.3" fill={budColor} fillOpacity={budOpacity} />
      </svg>

      {/* Bottom-Left tiny botanical accent */}
      <svg
        viewBox="0 0 160 180"
        fill="none"
        className="floral-parallax-bottom floral-sway-bl absolute bottom-0 left-0 w-20 sm:w-28 md:w-32 lg:w-40 h-auto hidden sm:block"
      >
        <path
          d="M-4 150 C26 146, 46 124, 40 88 C36 62, 18 46, 8 24"
          stroke={stemColor}
          strokeWidth="1.15"
          strokeLinecap="round"
          strokeOpacity={stemOpacity * 0.9}
        />
        <path
          d="M22 142 C48 160, 74 164, 102 170"
          stroke={stemColor}
          strokeWidth="0.95"
          strokeLinecap="round"
          strokeOpacity={stemOpacity * 0.75}
        />
        <path
          d="M38 118 C52 124, 62 118, 62 108 C50 104, 42 108, 38 118 Z"
          fill={leafColor}
          fillOpacity={leafOpacity}
        />
        <path
          d="M32 74 C20 82, 10 78, 8 68 C18 62, 26 64, 32 74 Z"
          fill={leafColor}
          fillOpacity={leafOpacity}
        />
        <circle cx="104" cy="170" r="2.4" fill={budColor} fillOpacity={budOpacity} />
        <circle cx="8" cy="22" r="2.2" fill={budColor} fillOpacity={budOpacity} />
      </svg>

      {/* Bottom-Right tiny botanical accent */}
      <svg
        viewBox="0 0 160 180"
        fill="none"
        className="floral-parallax-bottom floral-sway-br absolute bottom-0 right-0 w-20 sm:w-28 md:w-32 lg:w-40 h-auto -scale-x-100 hidden sm:block"
      >
        <path
          d="M-4 148 C24 142, 42 120, 38 86 C34 62, 18 48, 10 28"
          stroke={stemColor}
          strokeWidth="1.15"
          strokeLinecap="round"
          strokeOpacity={stemOpacity * 0.9}
        />
        <path
          d="M24 138 C50 156, 76 162, 98 168"
          stroke={stemColor}
          strokeWidth="0.95"
          strokeLinecap="round"
          strokeOpacity={stemOpacity * 0.75}
        />
        <path
          d="M36 112 C50 118, 60 112, 60 102 C48 98, 40 102, 36 112 Z"
          fill={leafColor}
          fillOpacity={leafOpacity}
        />
        <circle cx="100" cy="168" r="2.4" fill={budColor} fillOpacity={budOpacity} />
        <circle cx="10" cy="26" r="2.1" fill={budColor} fillOpacity={budOpacity} />
      </svg>

      {/* Hairline subtle corner framing hairlines */}
      <div
        className="hidden lg:block fixed top-0 left-0 right-0 h-px pointer-events-none"
        style={{ background: `linear-gradient(90deg, ${stemColor}33 0%, transparent 18%, transparent 82%, ${stemColor}33 100%)` }}
      />
    </div>
  );
}
