import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, Loader2, AlertCircle, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import PasswordInput from '../../components/auth/PasswordInput';
import StarFieldCanvas from '../../components/three/StarFieldCanvas';
import { validateAuthField } from '../../utils/validation';

export default function AdminLogin() {
  const { user, isAuthenticated, login, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(location.state?.reason || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') {
      navigate(location.state?.from || '/admin', { replace: true });
    }
  }, [isAuthenticated, user, navigate, location.state]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const emailErr = validateAuthField('email', email, { isLogin: true });
    const pwErr = validateAuthField('password', password, { isLogin: true });
    if (emailErr || pwErr) {
      setError(emailErr || pwErr);
      return;
    }

    setBusy(true);
    try {
      const signedUser = await login(email.trim(), password);
      if (signedUser?.role !== 'admin') {
        logout();
        setError('Access denied. This account does not have administrator privileges.');
        return;
      }
      toast.success('Welcome to the SeekAyurveda Admin Console.');
      navigate(location.state?.from || '/admin', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid administrator credentials.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      className="relative min-h-[100dvh] w-full overflow-hidden flex items-center justify-center px-5 py-10"
      style={{ background: 'linear-gradient(180deg, #16382C 0%, #102B22 54%, #081712 100%)' }}
    >
      <StarFieldCanvas variant="dark" />

      <div className="relative z-10 w-full max-w-md flex flex-col gap-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 self-start text-xs font-label text-[#CFE0D8] hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to SeekAyurveda</span>
        </Link>

        <div className="rounded-3xl p-7 sm:p-8 bg-[#FCFBF7] dark:bg-[#16201C] border border-white/20 shadow-[0_24px_64px_-24px_rgba(0,0,0,0.55)] flex flex-col gap-6">
          <div className="flex flex-col items-center text-center gap-2">
            <span className="w-12 h-12 rounded-2xl bg-[#16382E] dark:bg-[#34D399]/15 text-[#FBF6D8] dark:text-[#6EE7B7] flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" strokeWidth={1.8} />
            </span>
            <h1 className="font-headline text-2xl sm:text-3xl font-medium text-on-surface">
              Admin Sign In
            </h1>
            <p className="font-body text-xs sm:text-sm text-on-surface-muted">
              Authorized administrators only. Public registration is disabled.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-risk-tint text-risk text-xs sm:text-sm border border-risk/20 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md font-medium text-on-surface">
                Admin Email
              </span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                placeholder="admin@seekayurveda.local"
                className="input-clinical px-3.5 py-2.5 text-body-md rounded-lg"
              />
            </label>

            <PasswordInput
              id="admin-password-input"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError('');
              }}
              placeholder="Enter admin password"
            />

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[46px] mt-1 rounded-lg bg-[#16382E] hover:bg-[#1E4B3E] dark:bg-[#34D399] dark:hover:bg-[#4ADE80] text-[#FBF6D8] dark:text-[#11221B] font-label text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <span>Sign In to Console</span>
              )}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
