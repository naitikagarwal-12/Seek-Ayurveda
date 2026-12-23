import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X, Mail, Loader2, CheckCircle2, ShieldCheck, FileText } from 'lucide-react';
import { authApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';

function ModalShell({ title, subtitle, icon: Icon, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto card-flat bg-surface-card p-5 sm:p-6 flex flex-col gap-4"
      >
        <header className="flex items-start justify-between gap-3 border-b border-outline pb-3.5">
          <div className="flex items-start gap-3">
            {Icon && (
              <span className="w-9 h-9 rounded-md bg-surface-subtle text-primary flex items-center justify-center shrink-0">
                <Icon className="w-4 h-4" />
              </span>
            )}
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">{title}</h2>
              {subtitle && (
                <p className="font-body text-body-sm text-on-surface-muted">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded border border-outline text-on-surface-muted hover:text-on-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

export function ForgotPasswordModal({ onClose, initialEmail = '' }) {
  const toast = useToast();
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [endpointMissing, setEndpointMissing] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      toast.warning('Please enter a valid email address.');
      return;
    }
    setBusy(true);
    setEndpointMissing(false);
    try {
      await authApi.forgotPassword(clean);
      setSent(true);
      toast.success('If an account exists for this email, a reset link has been sent.');
    } catch (err) {
      if (err.status === 404 || err.status === 405 || err.status === 501) {
        setEndpointMissing(true);
      } else {
        toast.error(err.message || 'Unable to process password reset request.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title="Reset Password"
      subtitle="Enter your registered email address to request recovery."
      icon={Mail}
      onClose={onClose}
    >
      {sent ? (
        <div className="flex flex-col gap-4 py-2">
          <div className="p-4 rounded-md bg-safe-tint text-safe flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="font-body text-body-sm">
              We processed your password reset request for{' '}
              <span className="font-mono font-medium">{email}</span>. Check your inbox and spam
              folder for instructions.
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn-primary self-end px-5">
            Back to Sign In
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-on-surface">Email Address</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter email address"
              className="input-clinical px-3.5 py-2.5 text-body-sm"
            />
          </label>

          {endpointMissing && (
            <div className="p-3.5 rounded-md bg-moderate-tint text-moderate font-body text-body-sm flex flex-col gap-2">
              <p>
                Automated email reset is not yet enabled on the backend server. Please contact
                Support and our team will help restore your account.
              </p>
              <Link
                to="/contact"
                onClick={onClose}
                className="font-label text-label-sm underline self-start"
              >
                Open Support Form →
              </Link>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary px-5">
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <span>Send Reset Link</span>
              )}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}

export function TermsModal({ onClose }) {
  return (
    <ModalShell
      title="Terms & Conditions"
      subtitle="Effective 2026 • seekAyurveda Digital Purity Lens"
      icon={FileText}
      onClose={onClose}
    >
      <div className="space-y-3 font-body text-body-sm text-on-surface-muted leading-relaxed">
        <p>
          <strong className="text-on-surface">Educational Purpose Only:</strong> seekAyurveda
          provides ingredient auditing, classical Ayurvedic references, Prakriti self-assessments,
          and published research summaries for educational and informational use. It does not
          provide medical diagnoses, prescriptions, or regulatory certifications.
        </p>
        <p>
          <strong className="text-on-surface">Account Responsibility:</strong> You agree to keep
          your login credentials confidential and submit accurate details when registering an
          Ayurvedic practice on Vaidya-Locator.
        </p>
        <p>
          <strong className="text-on-surface">Practitioner Verification:</strong> Self-registered
          clinics remain marked unverified until reviewed by administrators against public NCISM /
          Ayush records.
        </p>
        <p>
          <strong className="text-on-surface">Third-Party Sources:</strong> External data sourced
          from Europe PMC, OpenAlex, PIB Ayush, PubChem, Open Beauty Facts, and Open-Meteo remains
          attributed to its respective publisher.
        </p>
      </div>
      <div className="flex justify-end pt-2 border-t border-outline">
        <button type="button" onClick={onClose} className="btn-primary px-5">
          I Understand
        </button>
      </div>
    </ModalShell>
  );
}

export function PrivacyModal({ onClose }) {
  return (
    <ModalShell
      title="Privacy Policy"
      subtitle="How seekAyurveda handles your profile & scans"
      icon={ShieldCheck}
      onClose={onClose}
    >
      <div className="space-y-3 font-body text-body-sm text-on-surface-muted leading-relaxed">
        <p>
          <strong className="text-on-surface">Data We Store:</strong> When you create an account
          (via email or Google Sign-In), we store your name, verified email, optional avatar URL,
          Prakriti/Dosha scores, health preferences, and saved scans or bookmarks in MongoDB Atlas.
        </p>
        <p>
          <strong className="text-on-surface">Google OAuth:</strong> When using Google Sign-In,
          only your verified Google ID token is transmitted to our backend to authenticate your
          account. Passwords are never stored for OAuth accounts.
        </p>
        <p>
          <strong className="text-on-surface">Label &amp; Fridge Photos:</strong> Uploaded images
          are processed solely to extract ingredient chips via Vision OCR and stored only when
          associated with your scan history.
        </p>
        <p>
          <strong className="text-on-surface">Support Inquiries:</strong> Messages submitted via
          the Contact page are delivered directly to our support team via SMTP/Nodemailer and
          used exclusively to reply to your ticket.
        </p>
      </div>
      <div className="flex justify-end pt-2 border-t border-outline">
        <button type="button" onClick={onClose} className="btn-primary px-5">
          Close
        </button>
      </div>
    </ModalShell>
  );
}
