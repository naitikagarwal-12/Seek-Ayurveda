import React, { useEffect, useRef, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useTheme } from '../../context/ThemeContext';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

/**
 * Responsive, seamlessly framed Google OAuth Sign-In button using
 * @react-oauth/google. Measures its container width via ResizeObserver so the
 * Google iframe aligns flush without awkward side padding or double borders.
 */
export default function GoogleSignInButton({
  onCredential,
  onError,
  disabled = false,
  label = 'signin_with',
}) {
  const { isDark } = useTheme();
  const wrapperRef = useRef(null);
  const [btnWidth, setBtnWidth] = useState(340);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;

    const update = () => {
      const measured = Math.floor(el.clientWidth);
      if (measured > 0) {
        // Google Identity Services supports button widths between 200 and 400px
        setBtnWidth(Math.max(220, Math.min(400, measured)));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!GOOGLE_CLIENT_ID) {
    return (
      <div className="w-full rounded-lg border border-dashed border-outline bg-surface px-4 py-2.5 flex items-center justify-center text-center">
        <span className="font-mono text-[11.5px] text-on-surface-muted">
          Set <code className="text-primary">VITE_GOOGLE_CLIENT_ID</code> to enable Google Sign-In
        </span>
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className={`w-full flex items-center justify-center min-h-[44px] transition-opacity ${
        disabled ? 'opacity-50 pointer-events-none' : ''
      }`}
    >
      <GoogleLogin
        key={`${isDark ? 'dark' : 'light'}-${label}-${btnWidth}`}
        onSuccess={(response) => {
          if (response?.credential) {
            onCredential?.(response.credential);
          } else {
            onError?.('Google did not return a credential token.');
          }
        }}
        onError={() => onError?.('Google Sign-In was cancelled or failed.')}
        theme={isDark ? 'filled_black' : 'outline'}
        size="large"
        shape="rectangular"
        text={label}
        width={String(btnWidth)}
        useOneTap={false}
      />
    </div>
  );
}
