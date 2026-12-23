import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import StarFieldCanvas from '../components/three/StarFieldCanvas';

/**
 * Full-viewport forest-green 404 fallback page for unmatched routes.
 * Matches the SeekAyurveda brand gradient, ambient starfield, and typography.
 */
export default function NotFoundPage() {
  return (
    <main
      className="relative min-h-[100dvh] w-full overflow-hidden flex items-center justify-center px-5 sm:px-8 py-12 text-center select-none"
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

      {/* Soft warm radial glow behind centered message */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(90vw,560px)] h-[320px] rounded-full blur-3xl opacity-20"
        style={{ background: 'radial-gradient(circle, #D9B76E 0%, transparent 70%)' }}
      />

      {/* Centered Content */}
      <div className="relative z-10 max-w-xl w-full flex flex-col items-center gap-5 sm:gap-6">
        <h1 className="font-headline text-[34px] sm:text-5xl md:text-6xl leading-[1.1] tracking-[-0.02em] font-medium text-[#FBF6D8] text-balance">
          404; Page Not Found!
        </h1>

        <span aria-hidden="true" className="w-14 h-px bg-[#6EE7B7]/45" />

        <p className="font-body text-sm sm:text-base leading-relaxed text-[#CFE0D8]/85 max-w-md text-pretty">
          The page you are looking for does not exist or may have been moved.
        </p>

        <Link
          to="/"
          className="mt-1 inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[44px] rounded-full bg-[#FBF6D8] text-[#143B2E] hover:bg-white font-label text-sm sm:text-base font-semibold transition-all duration-200 shadow-[0_10px_28px_-10px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6EE7B7]"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Back to Home</span>
        </Link>
      </div>
    </main>
  );
}
