import React, { useMemo } from 'react';
import { Eye, EyeOff } from 'lucide-react';

function getPasswordStrength(value) {
  if (!value) return { score: 0, label: '', color: 'bg-outline' };
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-risk' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-caution' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-moderate' };
  return { score: 4, label: 'Strong', color: 'bg-safe' };
}

export default function PasswordInput({
  id = 'auth-password-input',
  label = 'Password',
  value,
  onChange,
  onBlur,
  error = '',
  placeholder = 'Enter password',
  autoComplete = 'current-password',
  minLength = 1,
  showStrength = false,
  headerAction = null,
}) {
  const [visible, setVisible] = React.useState(false);
  const strength = useMemo(() => (showStrength ? getPasswordStrength(value) : null), [showStrength, value]);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="font-label text-label-md font-medium text-on-surface">
          {label}
        </label>
        {headerAction}
      </div>

      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          required
          minLength={minLength}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`input-clinical pl-3.5 pr-10 py-2.5 text-body-md rounded-lg ${
            error ? 'border-risk focus:border-risk focus:shadow-[0_0_0_1px_var(--color-risk)]' : ''
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      {error && (
        <span id={`${id}-error`} className="font-body text-[12px] text-risk">
          {error}
        </span>
      )}

      {showStrength && value.length > 0 && strength && (
        <div className="flex items-center gap-2 pt-0.5" aria-live="polite">
          <div className="flex-1 grid grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((seg) => (
              <span
                key={seg}
                className={`h-1 rounded-full transition-colors duration-200 ${
                  seg <= strength.score ? strength.color : 'bg-outline'
                }`}
              />
            ))}
          </div>
          <span className="font-mono text-[11px] text-on-surface-muted w-12 text-right">
            {strength.label}
          </span>
        </div>
      )}
    </div>
  );
}
