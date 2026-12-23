import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';

/**
 * Minimal fallen botanical leaves & tiny petals resting along the bottom edge
 * of the footer. Adapts color palette seamlessly to Light Mode (soft sage &
 * raw turmeric) and Dark Mode (deep pine, emerald tint & muted gold).
 */
export default function FallenLeavesFooterAccent({ isDark = true }) {
  const rootRef = useRef(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !rootRef.current) return undefined;

    const ctx = gsap.context(() => {
      gsap.to('.drifting-leaf-1', {
        x: 16,
        y: 6,
        rotation: 12,
        duration: 6.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('.drifting-leaf-2', {
        x: -14,
        y: 5,
        rotation: -10,
        duration: 7.4,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('.drifting-petal', {
        x: 10,
        y: 8,
        rotation: 18,
        duration: 5.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, rootRef);

    return () => ctx.revert();
  }, []);

  const leafA = isDark ? '#275644' : '#7AA38B';
  const leafB = isDark ? '#1D4435' : '#5D8A70';
  const leafC = isDark ? '#326853' : '#8EB29C';
  const stroke = isDark ? '#6EE7B7' : '#14533B';
  const petal = isDark ? '#D8B66D' : '#B87A24';
  const clusterOpacity = isDark ? 0.55 : 0.42;

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-x-0 bottom-0 h-20 overflow-hidden z-10"
    >
      <svg
        viewBox="0 0 1440 80"
        fill="none"
        preserveAspectRatio="xMidYMax slice"
        className="w-full h-full"
      >
        {/* Left resting cluster */}
        <g opacity={clusterOpacity}>
          <path
            d="M36 78 C54 64, 82 62, 102 72 C82 80, 56 82, 36 78 Z"
            fill={leafA}
            stroke={stroke}
            strokeOpacity="0.22"
            strokeWidth="0.7"
          />
          <path d="M40 77 Q70 70 98 72" stroke={stroke} strokeOpacity="0.22" strokeWidth="0.6" />

          <path
            d="M114 79 C126 60, 148 52, 168 58 C156 72, 134 79, 114 79 Z"
            fill={leafB}
            stroke={stroke}
            strokeOpacity="0.18"
            strokeWidth="0.7"
          />
          <path d="M118 77 Q142 66 164 59" stroke={stroke} strokeOpacity="0.18" strokeWidth="0.6" />

          <path
            d="M196 76 C210 66, 228 66, 240 74 C226 80, 210 81, 196 76 Z"
            fill={petal}
            fillOpacity="0.34"
          />
        </g>

        {/* Center sparse delicate fallen leaves */}
        <g opacity={clusterOpacity * 0.85}>
          <path
            d="M520 77 C536 68, 558 69, 572 77 C556 82, 536 82, 520 77 Z"
            fill={leafA}
            stroke={stroke}
            strokeOpacity="0.18"
            strokeWidth="0.6"
          />
          <path
            d="M780 78 C792 67, 810 67, 822 75 C808 81, 792 81, 780 78 Z"
            fill={petal}
            fillOpacity="0.28"
          />
          <path
            d="M936 77 C952 62, 978 58, 996 67 C978 76, 956 80, 936 77 Z"
            fill={leafB}
            stroke={stroke}
            strokeOpacity="0.18"
            strokeWidth="0.6"
          />
        </g>

        {/* Right resting cluster */}
        <g opacity={clusterOpacity}>
          <path
            d="M1210 78 C1228 68, 1252 68, 1268 76 C1250 82, 1228 82, 1210 78 Z"
            fill={petal}
            fillOpacity="0.3"
          />
          <path
            d="M1284 79 C1298 58, 1324 50, 1346 56 C1332 72, 1308 79, 1284 79 Z"
            fill={leafA}
            stroke={stroke}
            strokeOpacity="0.22"
            strokeWidth="0.7"
          />
          <path d="M1288 77 Q1316 65 1342 57" stroke={stroke} strokeOpacity="0.2" strokeWidth="0.6" />

          <path
            d="M1352 78 C1372 64, 1400 62, 1422 73 C1400 81, 1374 82, 1352 78 Z"
            fill={leafB}
            stroke={stroke}
            strokeOpacity="0.2"
            strokeWidth="0.7"
          />
        </g>

        {/* 3 tiny gently drifting leaves / petals */}
        <g className="drifting-leaf-1" opacity="0.45">
          <path
            d="M312 36 C322 28, 336 30, 344 38 C332 42, 320 42, 312 36 Z"
            fill={leafC}
            stroke={stroke}
            strokeOpacity="0.25"
            strokeWidth="0.6"
          />
        </g>

        <g className="drifting-leaf-2" opacity="0.42">
          <path
            d="M1120 30 C1132 23, 1146 26, 1152 34 C1140 38, 1128 37, 1120 30 Z"
            fill={leafA}
            stroke={stroke}
            strokeOpacity="0.22"
            strokeWidth="0.6"
          />
        </g>

        <g className="drifting-petal" opacity="0.4">
          <path
            d="M684 26 C690 21, 698 22, 702 28 C695 31, 688 30, 684 26 Z"
            fill={petal}
          />
        </g>
      </svg>
    </div>
  );
}
