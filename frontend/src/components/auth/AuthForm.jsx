import React from 'react';
import { Loader2, AlertCircle } from 'lucide-react';
import PasswordInput from './PasswordInput';
import GoogleSignInButton from './GoogleSignInButton';

/**
 * Clean, minimal auth form for /auth (essential fields, validation,
 * solid forest-green CTA, Google OAuth, and Terms/Privacy links).
 */
export default function AuthForm({
  mode,
  fullName,
  setFullName,
  email,
  setEmail,
  password,
  setPassword,
  errors,
  onBlurField,
  globalError,
  busy,
  googleBusy,
  onSubmit,
  onGoogleCredential,
  onGoogleError,
  onOpenModal,
}) {
  const isLogin = mode === 'login';

  return (
    <div className="flex flex-col gap-5">
      {globalError && (
        <div
          role="alert"
          className="px-3.5 py-2.5 rounded-lg bg-risk-tint text-risk font-body text-body-sm border border-risk/20 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span className="leading-snug">{globalError}</span>
        </div>
      )}

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {!isLogin && (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="auth-fullname-input"
              className="font-label text-label-md font-medium text-on-surface"
            >
              Full Name
            </label>
            <input
              id="auth-fullname-input"
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              onBlur={() => onBlurField('fullName')}
              placeholder="Enter full name"
              aria-invalid={Boolean(errors.fullName)}
              className={`input-clinical px-3.5 py-2.5 text-body-md rounded-lg ${
                errors.fullName
                  ? 'border-risk focus:border-risk focus:shadow-[0_0_0_1px_var(--color-risk)]'
                  : ''
              }`}
            />
            {errors.fullName && (
              <span className="font-body text-[12px] text-risk">{errors.fullName}</span>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="auth-email-input"
            className="font-label text-label-md font-medium text-on-surface"
          >
            Email address
          </label>
          <input
            id="auth-email-input"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={() => onBlurField('email')}
            placeholder="Enter email address"
            aria-invalid={Boolean(errors.email)}
            className={`input-clinical px-3.5 py-2.5 text-body-md rounded-lg ${
              errors.email
                ? 'border-risk focus:border-risk focus:shadow-[0_0_0_1px_var(--color-risk)]'
                : ''
            }`}
          />
          {errors.email && (
            <span className="font-body text-[12px] text-risk">{errors.email}</span>
          )}
        </div>

        <PasswordInput
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onBlur={() => onBlurField('password')}
          error={errors.password}
          placeholder={isLogin ? 'Enter password' : 'Minimum 8 characters'}
          autoComplete={isLogin ? 'current-password' : 'new-password'}
          minLength={isLogin ? 1 : 8}
          showStrength={!isLogin}
          headerAction={
            isLogin ? (
              <button
                type="button"
                onClick={() => onOpenModal('forgot')}
                className="font-label text-label-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
              >
                Forgot password?
              </button>
            ) : null
          }
        />

        <button
          type="submit"
          disabled={busy || googleBusy}
          className="w-full h-[46px] mt-1 rounded-lg bg-[#14533B] hover:bg-[#1B664A] dark:bg-[#34D399] dark:hover:bg-[#4ADE80] text-white dark:text-[#11221B] font-label text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_-8px_rgba(20,83,59,0.5)] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0"
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{isLogin ? 'Signing in...' : 'Creating account...'}</span>
            </>
          ) : (
            <span>{isLogin ? 'Sign in' : 'Create account'}</span>
          )}
        </button>
      </form>

      <div className="flex items-center gap-3 py-0.5">
        <span className="flex-1 h-px bg-outline" />
        <span className="font-body text-[12px] text-on-surface-muted whitespace-nowrap">
          Or continue with
        </span>
        <span className="flex-1 h-px bg-outline" />
      </div>

      <GoogleSignInButton
        disabled={googleBusy || busy}
        onCredential={onGoogleCredential}
        onError={onGoogleError}
        label={isLogin ? 'signin_with' : 'signup_with'}
      />

      <p className="font-body text-[12px] leading-relaxed text-center text-on-surface-muted pt-1">
        By signing in or creating an account, you agree to our{' '}
        <button
          type="button"
          onClick={() => onOpenModal('terms')}
          className="font-medium text-primary hover:underline"
        >
          Terms &amp; Conditions
        </button>{' '}
        and{' '}
        <button
          type="button"
          onClick={() => onOpenModal('privacy')}
          className="font-medium text-primary hover:underline"
        >
          Privacy Policy
        </button>
        .
      </p>
    </div>
  );
}
