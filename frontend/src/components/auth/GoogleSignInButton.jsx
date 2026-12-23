import React, { useEffect, useRef, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';
import { useTheme } from '../../context/ThemeContext';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

/**
 * Responsive Google OAuth Sign-In button using @react-oauth/google.
 * Measures container width once before mounting so GIS does not re-initialize
 * on every ResizeObserver tick.
 */
export default function GoogleSignInButton({
  onCredential,
  onError,
  disabled = false,
  label = 'signin_with',
}) {
  const { isDark } = useTheme();
  const wrapperRef = useRef(null);
  const [btnWidth, setBtnWidth] = useState(null);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const measured = Math.floor(el.clientWidth || 320);
    setBtnWidth(Math.max(220, Math.min(400, measured)));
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
      {btnWidth !== null && (
        <GoogleLogin
          key={`${isDark ? 'dark' : 'light'}-${label}`}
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
      )}
    </div>
  );
}