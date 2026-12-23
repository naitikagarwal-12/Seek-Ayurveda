import React, { useMemo } from 'react';
import { Eye, EyeOff, Check, Circle } from 'lucide-react';
import { evaluatePassword } from '../../utils/validation';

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
  const evaluation = useMemo(
    () => (showStrength ? evaluatePassword(value) : null),
    [showStrength, value]
  );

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
          maxLength={128}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : showStrength ? `${id}-rules` : undefined}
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

      {showStrength && value.length > 0 && evaluation && (
        <div className="flex flex-col gap-2 pt-1" aria-live="polite">
          <div className="flex items-center gap-2">
            <div className="flex-1 grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((seg) => (
                <span
                  key={seg}
                  className={`h-1 rounded-full transition-colors duration-200 ${
                    seg <= evaluation.score ? evaluation.color : 'bg-outline'
                  }`}
                />
              ))}
            </div>
            <span className="font-mono text-[11px] text-on-surface-muted w-12 text-right">
              {evaluation.label}
            </span>
          </div>

          <ul
            id={`${id}-rules`}
            className="grid grid-cols-2 gap-x-3 gap-y-1 pt-0.5 text-[11.5px] font-body"
          >
            {evaluation.results.map((rule) => (
              <li
                key={rule.id}
                className={`inline-flex items-center gap-1.5 transition-colors ${
                  rule.passed ? 'text-safe' : 'text-on-surface-muted'
                }`}
              >
                {rule.passed ? (
                  <Check className="w-3 h-3 shrink-0" strokeWidth={2.5} />
                ) : (
                  <Circle className="w-2.5 h-2.5 shrink-0 opacity-60" />
                )}
                <span>{rule.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
