import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ArrowLeft, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import AuthBrandPanel from '../components/auth/AuthBrandPanel';
import AuthForm from '../components/auth/AuthForm';
import {
  ForgotPasswordModal,
  PrivacyModal,
  TermsModal,
} from '../components/auth/LegalAndResetModals';

/**
 * Clean 50/50 split Login / Auth page (`/auth`, `/login`, `/signup`).
 *   - Left half: warm-ivory minimal auth form (`#FCFBF7` / `#0F1A17`) with a
 *     delicate botanical sprig peeking subtly from the top-right split seam.
 *   - Right half (desktop): deep forest-green modular feature showcase panel.
 */
export default function AuthPage({ initialMode = 'login' }) {
  const { isAuthenticated, login, register, googleLogin, doshaLabel } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [globalError, setGlobalError] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [modal, setModal] = useState(null);

  const formWrapRef = useRef(null);
  const isLogin = mode === 'login';

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(doshaLabel ? '/' : '/dosha-quiz', { replace: true });
    }
  }, [isAuthenticated, doshaLabel, navigate]);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !formWrapRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        formWrapRef.current,
        { opacity: 0.35, y: 12 },
        { opacity: 1, y: 0, duration: 0.32, ease: 'power2.out', clearProps: 'transform' }
      );
    });
    return () => ctx.revert();
  }, [mode]);

  const validateField = (field, value) => {
    const val = String(value || '').trim();
    if (field === 'fullName' && !isLogin && val.length < 2) {
      return 'Please enter your full name.';
    }
    if (field === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      return 'Enter a valid email address.';
    }
    if (field === 'password') {
      if (!value) return 'Password is required.';
      if (!isLogin && value.length < 8) return 'Password must be at least 8 characters.';
    }
    return '';
  };

  const handleFieldChange = (field, setter) => (val) => {
    setter(val);
    if (globalError) setGlobalError('');
    if (touched[field]) {
      setErrors((prev) => ({ ...prev, [field]: validateField(field, val) }));
    }
  };

  const handleBlurField = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const value = field === 'fullName' ? fullName : field === 'email' ? email : password;
    setErrors((prev) => ({ ...prev, [field]: validateField(field, value) }));
  };

  const switchMode = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setGlobalError('');
    setErrors({});
    setTouched({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGlobalError('');

    const nextErrors = {
      fullName: isLogin ? '' : validateField('fullName', fullName),
      email: validateField('email', email),
      password: validateField('password', password),
    };
    setErrors(nextErrors);
    setTouched({ fullName: true, email: true, password: true });
    if (Object.values(nextErrors).some(Boolean)) return;

    const cleanEmail = email.trim();
    setBusy(true);
    try {
      if (isLogin) {
        const signedUser = await login(cleanEmail, password);
        toast.success('Welcome back to SeekAyurveda.');
        navigate(signedUser?.dosha_profile?.primary ? '/' : '/dosha-quiz', { replace: true });
      } else {
        await register({
          full_name: fullName.trim(),
          email: cleanEmail,
          password,
        });
        toast.success('Account created! Let us assess your Prakriti.');
        navigate('/dosha-quiz', { replace: true });
      }
    } catch (err) {
      const msg =
        err.message || (isLogin ? 'Invalid email or password.' : 'Unable to create account.');
      setGlobalError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleCredential = async (credential) => {
    setGlobalError('');
    setGoogleBusy(true);
    try {
      const signedUser = await googleLogin(credential);
      toast.success('Signed in with Google.');
      navigate(signedUser?.dosha_profile?.primary ? '/' : '/dosha-quiz', { replace: true });
    } catch (err) {
      const msg = err.message || 'Google authentication failed.';
      setGlobalError(msg);
      toast.error(msg);
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] grid grid-cols-1 lg:grid-cols-2 bg-surface text-on-surface overflow-x-clip">
      {/* LEFT HALF: Minimal Botanical Mist Auth Form */}
      <main className="relative flex flex-col justify-between min-h-[100dvh] px-5 sm:px-12 lg:px-14 xl:px-20 py-6 sm:py-8 bg-surface">
        {/* Delicate botanical SVG motif peeking softly from top-right edge along split seam */}
        <svg
          aria-hidden="true"
          viewBox="0 0 130 170"
          fill="none"
          className="hidden lg:block absolute top-0 right-0 w-28 xl:w-32 h-auto pointer-events-none select-none z-0 opacity-65 dark:opacity-35"
        >
          <path
            d="M132 18 C96 24, 72 52, 74 96 C75 120, 90 138, 108 152"
            stroke="#5D7B6B"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M104 34 C84 22, 62 24, 52 38 C68 48, 90 48, 104 34 Z"
            fill="#8CA595"
            fillOpacity="0.28"
            stroke="#5D7B6B"
            strokeWidth="0.9"
          />
          <path
            d="M78 72 C58 64, 42 74, 38 90 C54 96, 70 88, 78 72 Z"
            fill="#C9A255"
            fillOpacity="0.22"
            stroke="#B38938"
            strokeWidth="0.9"
          />
          <path
            d="M82 108 C64 112, 54 126, 56 140 C72 138, 82 126, 82 108 Z"
            fill="#8CA595"
            fillOpacity="0.26"
            stroke="#5D7B6B"
            strokeWidth="0.9"
          />
          <circle cx="50" cy="39" r="2.2" fill="#B88E3B" fillOpacity="0.55" />
          <circle cx="109" cy="153" r="2" fill="#B88E3B" fillOpacity="0.5" />
        </svg>

        {/* Minimal Top Navigation */}
        <header className="relative z-10 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-muted hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>

          {/* Mobile brand mark (desktop shows Welcome panel) */}
          <Link to="/" className="lg:hidden flex items-center gap-2">
            <span className="font-headline text-[18px] font-semibold text-on-surface">
              Seek<span className="text-primary">Ayurveda</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            className="w-8 h-8 rounded-full border border-outline bg-surface-card flex items-center justify-center text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle hover:border-primary/40 transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </header>

        {/* Vertically Centered Auth Form */}
        <div
          ref={formWrapRef}
          className="relative z-10 w-full max-w-md mx-auto py-10 flex flex-col gap-7"
        >
          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-[30px] sm:text-[36px] leading-tight font-semibold tracking-tight text-on-surface">
              {isLogin ? 'Sign in' : 'Create account'}
            </h1>
            <p className="font-body text-[14.5px] text-on-surface-muted">
              {isLogin ? "Don't have an account yet? " : 'Already have an account? '}
              <button
                type="button"
                onClick={() => switchMode(isLogin ? 'signup' : 'login')}
                className="font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
              >
                {isLogin ? 'Sign up here' : 'Sign in here'}
              </button>
            </p>
          </div>

          <AuthForm
            mode={mode}
            fullName={fullName}
            setFullName={handleFieldChange('fullName', setFullName)}
            email={email}
            setEmail={handleFieldChange('email', setEmail)}
            password={password}
            setPassword={handleFieldChange('password', setPassword)}
            errors={errors}
            onBlurField={handleBlurField}
            globalError={globalError}
            busy={busy}
            googleBusy={googleBusy}
            onSubmit={handleSubmit}
            onGoogleCredential={handleGoogleCredential}
            onGoogleError={(msg) => toast.error(msg)}
            onOpenModal={setModal}
          />
        </div>

        {/* Quiet Bottom Line */}
        <div className="relative z-10 flex items-center justify-between text-[12px] font-mono text-on-surface-muted">
          <span>SeekAyurveda</span>
          <Link to="/contact" className="hover:text-primary transition-colors">
            Support
          </Link>
        </div>
      </main>

      {/* RIGHT HALF: Modular Feature Showcase Panel (Desktop Only) */}
      <AuthBrandPanel />

      {/* Functional Modals */}
      {modal === 'forgot' && (
        <ForgotPasswordModal initialEmail={email} onClose={() => setModal(null)} />
      )}
      {modal === 'terms' && <TermsModal onClose={() => setModal(null)} />}
      {modal === 'privacy' && <PrivacyModal onClose={() => setModal(null)} />}
    </div>
  );
}
