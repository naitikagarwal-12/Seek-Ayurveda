import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import StarFieldCanvas from '../three/StarFieldCanvas';
import FallenLeavesFooterAccent from './FallenLeavesFooterAccent';
import { PrivacyModal, TermsModal } from '../auth/LegalAndResetModals';

const PLATFORM_LINKS = [
  { to: '/scanner', label: 'Product Safety Scanner' },
  { to: '/pantry', label: 'Ayush Pantry' },
  { to: '/vaidyas', label: 'Vaidya-Locator' },
  { to: '/info-hub', label: 'Information Hub' },
];

const ACCOUNT_LINKS = [
  { to: '/dosha-quiz', label: 'Prakriti Assessment' },
  { to: '/profile', label: 'Health Profile' },
  { to: '/ayursaathi', label: 'AyurSaathi & Bookmarks' },
  { to: '/auth', label: 'Sign In / Register' },
];

/**
 * Adaptive 4-column editorial footer with seamless top fade matching BOTH
 * themes:
 *   - Light Mode: soft botanical mist fade (#F3F6F3 → #DDE8E1 → #C8DBD0)
 *     with emerald/turmeric drifting particles and sage fallen leaves.
 *   - Dark Mode: obsidian forest fade (#16201C → #0E241C → #081611)
 *     with golden/emerald drifting stars and pine fallen leaves.
 */
export default function SiteFooter() {
  const { isDark } = useTheme();
  const [legalModal, setLegalModal] = useState(null);
  const year = new Date().getFullYear();

  return (
    <footer className="relative overflow-hidden text-on-surface dark:text-[#E3ECE8]">
      {/* Seamless theme-aware vertical fade from active page surface */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isDark
            ? 'linear-gradient(180deg, #16201C 0%, #0D1F18 28%, #081712 68%, #040D0A 100%)'
            : 'linear-gradient(180deg, #F3F6F3 0%, #DCE7E0 26%, #BBD0C2 66%, #96B5A2 100%)',
        }}
      />

      {/* Ambient drifting star/pollen particles tuned per theme */}
      <StarFieldCanvas variant={isDark ? 'dark' : 'light'} />

      {/* Minimal fallen botanical leaves along the bottom edge */}
      <FallenLeavesFooterAccent isDark={isDark} />

      <div className="relative z-20 max-w-[1180px] mx-auto px-5 sm:px-8 pt-16 sm:pt-20 lg:pt-24 pb-24 xl:pb-20 flex flex-col gap-10 sm:gap-12">
        {/* 4-Column Architectural Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8">
          {/* Brand Summary */}
          <div className="sm:col-span-2 lg:col-span-4 flex flex-col gap-4 pr-0 lg:pr-6">
            <Link to="/" className="inline-flex items-center gap-2.5 self-start">
              <span
                className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                  isDark
                    ? 'bg-white/10 border-white/20 text-[#FBF6D8]'
                    : 'bg-[#14533B] border-[#14533B] text-white'
                }`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.9" />
                  <path
                    d="M12 6.5C9.2 9.5 9.2 14.5 12 17.5C14.8 14.5 14.8 9.5 12 6.5Z"
                    stroke={isDark ? '#6EE7B7' : '#D8F3DC'}
                    strokeWidth="1.75"
                  />
                </svg>
              </span>
              <span
                className={`font-headline text-[22px] font-semibold tracking-tight ${
                  isDark ? 'text-[#FBF6D8]' : 'text-[#12201B]'
                }`}
              >
                Seek<span className={isDark ? 'text-[#6EE7B7]' : 'text-[#14533B]'}>Ayurveda</span>
              </span>
            </Link>

            <p
              className={`font-body text-[13.5px] leading-[1.65] max-w-xs ${
                isDark ? 'text-[#BFD2C9]' : 'text-[#395047]'
              }`}
            >
              Ancient Ayurvedic wisdom, engineered for modern wellness. Deterministic label
              auditing, seasonal nutrition, and verified practitioner discovery.
            </p>

            <Link
              to="/contact"
              className={`inline-flex items-center gap-1.5 self-start px-3.5 py-1.5 rounded-full border font-label text-[12.5px] transition-colors mt-1 ${
                isDark
                  ? 'bg-white/10 hover:bg-white/15 border-white/15 text-[#F4F1DE]'
                  : 'bg-white/75 hover:bg-white border-[#14533B]/20 text-[#14533B]'
              }`}
            >
              <span>Contact Support</span>
              <ArrowUpRight className={`w-3.5 h-3.5 ${isDark ? 'text-[#6EE7B7]' : 'text-[#14533B]'}`} />
            </Link>
          </div>

          {/* Platform */}
          <div className="lg:col-span-3 flex flex-col gap-3.5">
            <h3
              className={`font-mono text-[11px] uppercase tracking-[0.18em] ${
                isDark ? 'text-[#6EE7B7]/85' : 'text-[#14533B]'
              }`}
            >
              Platform
            </h3>
            <ul className="flex flex-col gap-2.5">
              {PLATFORM_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className={`font-body text-[13.5px] transition-colors ${
                      isDark
                        ? 'text-[#D8E5DF]/85 hover:text-[#FBF6D8]'
                        : 'text-[#2C423A] hover:text-[#14533B]'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Personalize */}
          <div className="lg:col-span-3 flex flex-col gap-3.5">
            <h3
              className={`font-mono text-[11px] uppercase tracking-[0.18em] ${
                isDark ? 'text-[#6EE7B7]/85' : 'text-[#14533B]'
              }`}
            >
              Personalize
            </h3>
            <ul className="flex flex-col gap-2.5">
              {ACCOUNT_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className={`font-body text-[13.5px] transition-colors ${
                      isDark
                        ? 'text-[#D8E5DF]/85 hover:text-[#FBF6D8]'
                        : 'text-[#2C423A] hover:text-[#14533B]'
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal & Help */}
          <div className="lg:col-span-2 flex flex-col gap-3.5">
            <h3
              className={`font-mono text-[11px] uppercase tracking-[0.18em] ${
                isDark ? 'text-[#6EE7B7]/85' : 'text-[#14533B]'
              }`}
            >
              Legal &amp; Help
            </h3>
            <ul className="flex flex-col gap-2.5">
              <li>
                <Link
                  to="/contact"
                  className={`font-body text-[13.5px] transition-colors ${
                    isDark
                      ? 'text-[#D8E5DF]/85 hover:text-[#FBF6D8]'
                      : 'text-[#2C423A] hover:text-[#14533B]'
                  }`}
                >
                  Help Center
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setLegalModal('terms')}
                  className={`font-body text-[13.5px] transition-colors text-left ${
                    isDark
                      ? 'text-[#D8E5DF]/85 hover:text-[#FBF6D8]'
                      : 'text-[#2C423A] hover:text-[#14533B]'
                  }`}
                >
                  Terms &amp; Conditions
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setLegalModal('privacy')}
                  className={`font-body text-[13.5px] transition-colors text-left ${
                    isDark
                      ? 'text-[#D8E5DF]/85 hover:text-[#FBF6D8]'
                      : 'text-[#2C423A] hover:text-[#14533B]'
                  }`}
                >
                  Privacy Policy
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal & Disclaimer Bar */}
        <div
          className={`border-t pt-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-2.5 text-[11.5px] font-mono ${
            isDark
              ? 'border-white/12 text-[#9FB8AD]'
              : 'border-[#14533B]/15 text-[#435B52]'
          }`}
        >
          <span>&copy; {year} SeekAyurveda. All rights reserved.</span>
          <span>Educational reference only — consult a registered Vaidya for medical decisions.</span>
        </div>
      </div>

      {legalModal === 'terms' && <TermsModal onClose={() => setLegalModal(null)} />}
      {legalModal === 'privacy' && <PrivacyModal onClose={() => setLegalModal(null)} />}
    </footer>
  );
}
