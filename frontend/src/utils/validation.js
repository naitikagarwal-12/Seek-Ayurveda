/**
 * Centralized authentication & form validation rules.
 * Keeps regex patterns consistent across AuthPage and PasswordInput.
 */

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// 8–128 chars, ≥1 lowercase, ≥1 uppercase, ≥1 digit, ≥1 special char, no whitespace
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S{8,128}$/;

export const PASSWORD_RULES = [
  { id: 'length', label: '8+ characters', test: (v) => v.length >= 8 && v.length <= 128 },
  { id: 'upper', label: 'Uppercase letter', test: (v) => /[A-Z]/.test(v) },
  { id: 'lower', label: 'Lowercase letter', test: (v) => /[a-z]/.test(v) },
  { id: 'number', label: 'Number (0–9)', test: (v) => /\d/.test(v) },
  { id: 'special', label: 'Special character', test: (v) => /[^A-Za-z0-9\s]/.test(v) },
  { id: 'spaces', label: 'No spaces', test: (v) => v.length > 0 && /^\S+$/.test(v) },
];

export function evaluatePassword(value = '') {
  const results = PASSWORD_RULES.map((rule) => ({
    ...rule,
    passed: rule.test(value),
  }));

  if (!value) {
    return { results, score: 0, label: '', color: 'bg-outline', isValid: false, firstError: '' };
  }

  const passedCore = results.filter((r) => r.id !== 'spaces' && r.passed).length;
  const noSpaces = results.find((r) => r.id === 'spaces')?.passed ?? true;
  const isValid = PASSWORD_REGEX.test(value);

  let score = 1;
  let label = 'Weak';
  let color = 'bg-risk';

  if (passedCore >= 5 && noSpaces) {
    score = 4;
    label = 'Strong';
    color = 'bg-safe';
  } else if (passedCore >= 4) {
    score = 3;
    label = 'Good';
    color = 'bg-moderate';
  } else if (passedCore >= 3) {
    score = 2;
    label = 'Fair';
    color = 'bg-caution';
  }

  const failed = results.find((r) => !r.passed);
  const firstError = isValid
    ? ''
    : failed
      ? `Password must include: ${failed.label.toLowerCase()}.`
      : 'Password does not meet security requirements.';

  return { results, score, label, color, isValid, firstError };
}

export function validateAuthField(field, value, { isLogin = true } = {}) {
  const str = String(value ?? '');
  const trimmed = str.trim();

  if (field === 'fullName' && !isLogin) {
    if (trimmed.length < 2) return 'Please enter your full name.';
    if (trimmed.length > 100) return 'Full name must be 100 characters or fewer.';
  }

  if (field === 'email') {
    if (!EMAIL_REGEX.test(trimmed)) return 'Enter a valid email address.';
  }

  if (field === 'password') {
    if (!str) return 'Password is required.';
    if (!isLogin) {
      return evaluatePassword(str).firstError;
    }
    if (str.length > 128) return 'Password must be 128 characters or fewer.';
  }

  return '';
}
