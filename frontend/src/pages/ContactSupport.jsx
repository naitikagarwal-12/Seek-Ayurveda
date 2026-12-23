import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import {
  Send,
  Paperclip,
  X,
  CheckCircle2,
  Loader2,
  Mail,
  Clock,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { contactApi } from '../api/endpoints';
import Badge from '../components/ui/Badge';
import PageHeader from '../components/ui/PageHeader';

const CATEGORIES = [
  'General Support',
  'Bug Report',
  'Vaidya Verification',
  'Feedback',
  'Partnership',
];

const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024; // 3 MB

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Could not read attachment.'));
    reader.readAsDataURL(file);
  });
}

export default function ContactSupport() {
  const { user } = useAuth();
  const toast = useToast();
  const fileRef = useRef(null);
  const confirmRef = useRef(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    category: 'General Support',
    subject: '',
    message: '',
  });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  const [attachmentFile, setAttachmentFile] = useState(null);
  const [attachmentPreview, setAttachmentPreview] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [ticket, setTicket] = useState(null);

  // Pre-fill user details when logged in
  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      fullName: prev.fullName || user.full_name || '',
      email: prev.email || user.email || '',
    }));
  }, [user]);

  useEffect(() => {
    if (!attachmentFile) {
      setAttachmentPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(attachmentFile);
    setAttachmentPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [attachmentFile]);

  // Animate confirmation card on success
  useEffect(() => {
    if (ticket && confirmRef.current) {
      gsap.fromTo(
        confirmRef.current,
        { opacity: 0, y: 18, scale: 0.97 },
        { opacity: 1, y: 0, scale: 1, duration: 0.42, ease: 'power3.out' }
      );
    }
  }, [ticket]);

  const validateField = (name, value) => {
    const val = String(value || '').trim();
    if (name === 'fullName' && val.length < 2) return 'Please enter your full name.';
    if (name === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      return 'Enter a valid email address.';
    }
    if (name === 'subject' && val.length < 4) return 'Subject must be at least 4 characters.';
    if (name === 'message' && val.length < 12) {
      return 'Please share at least 12 characters of detail.';
    }
    return '';
  };

  const validateAll = () => {
    const next = {
      fullName: validateField('fullName', form.fullName),
      email: validateField('email', form.email),
      subject: validateField('subject', form.subject),
      message: validateField('message', form.message),
    };
    setErrors(next);
    setTouched({ fullName: true, email: true, subject: true, message: true });
    return !Object.values(next).some(Boolean);
  };

  const handleChange = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (touched[name]) {
      setErrors((prev) => ({ ...prev, [name]: validateField(name, value) }));
    }
  };

  const handleBlur = (name) => {
    setTouched((prev) => ({ ...prev, [name]: true }));
    setErrors((prev) => ({ ...prev, [name]: validateField(name, form[name]) }));
  };

  const handleAttachment = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.warning('Please attach an image file (PNG, JPG, or WebP).');
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.warning('Attachment must be 3 MB or smaller.');
      return;
    }
    setAttachmentFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateAll()) {
      toast.warning('Please review the highlighted fields before sending.');
      return;
    }

    setSubmitting(true);
    try {
      let attachment = null;
      if (attachmentFile) {
        const content = await fileToBase64(attachmentFile);
        attachment = {
          filename: attachmentFile.name,
          contentType: attachmentFile.type,
          content,
        };
      }

      const res = await contactApi.submit({
        full_name: form.fullName.trim(),
        email: form.email.trim(),
        category: form.category,
        subject: form.subject.trim(),
        message: form.message.trim(),
        attachment,
      });

      const ticketData = res?.data || {
        ticket_id: res?.ticket_id || 'SUBMITTED',
        submitted_at: new Date().toISOString(),
        category: form.category,
        subject: form.subject.trim(),
        email: form.email.trim(),
      };
      setTicket(ticketData);
      toast.success('Support request sent! Check your inbox for confirmation.');
    } catch (err) {
      toast.error(
        err.response?.data?.error?.message ||
          err.message ||
          'Unable to send message right now. Verify SMTP service configuration.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setTicket(null);
    setForm((prev) => ({ ...prev, subject: '', message: '' }));
    setAttachmentFile(null);
    setErrors({});
    setTouched({});
  };

  return (
    <div className="flex flex-col gap-8">
      {/* Unified Editorial Header */}
      <PageHeader
        eyebrow="Contact & Support"
        title="How can we help?"
        description="Reach the SeekAyurveda team for technical support, bug reports, Vaidya directory verification, feedback, or research partnerships."
        actions={
          <Badge tone="safe" mono>
            Response: 24–48 hrs
          </Badge>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Form or Confirmation Card (Span 8) */}
        <section className="lg:col-span-8">
          {ticket ? (
            <div
              ref={confirmRef}
              className="card-flat p-6 sm:p-8 flex flex-col gap-6"
            >
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-lg bg-safe-tint text-safe flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-mono-sm text-safe">MESSAGE RECEIVED</span>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    Thank you for reaching out
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    We sent a confirmation email to{' '}
                    <span className="font-mono text-on-surface">{ticket.email || form.email}</span>{' '}
                    with your ticket reference.
                  </p>
                </div>
              </div>

              <div className="rounded-md bg-surface border border-outline p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-sm text-on-surface-muted">
                    Ticket Reference
                  </span>
                  <span className="font-mono text-title-md text-primary tabular-nums">
                    {ticket.ticket_id}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-label text-label-sm text-on-surface-muted">Category</span>
                  <span className="font-title text-title-md text-on-surface">
                    {ticket.category || form.category}
                  </span>
                </div>
                <div className="sm:col-span-2 flex flex-col gap-0.5 pt-2 border-t border-outline">
                  <span className="font-label text-label-sm text-on-surface-muted">Subject</span>
                  <span className="font-body text-body-sm text-on-surface">
                    {ticket.subject || form.subject}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link to="/" className="btn-primary">
                  <span>Back to Home</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <button type="button" onClick={resetForm} className="btn-secondary">
                  Send Another Message
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="card-flat p-5 sm:p-8 flex flex-col gap-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Full Name</span>
                  <input
                    type="text"
                    required
                    value={form.fullName}
                    onChange={(e) => handleChange('fullName', e.target.value)}
                    onBlur={() => handleBlur('fullName')}
                    placeholder="Enter your full name"
                    className={`input-clinical px-3.5 py-2.5 text-body-sm ${
                      errors.fullName ? 'border-risk' : ''
                    }`}
                  />
                  {errors.fullName && (
                    <span className="font-body text-[12px] text-risk">{errors.fullName}</span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Email</span>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => handleChange('email', e.target.value)}
                    onBlur={() => handleBlur('email')}
                    placeholder="Enter your email address"
                    className={`input-clinical px-3.5 py-2.5 text-body-sm ${
                      errors.email ? 'border-risk' : ''
                    }`}
                  />
                  {errors.email && (
                    <span className="font-body text-[12px] text-risk">{errors.email}</span>
                  )}
                </label>
              </div>

              {/* Category selector */}
              <div className="flex flex-col gap-2">
                <span className="font-label text-label-md text-on-surface">Category</span>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((cat) => {
                    const active = form.category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleChange('category', cat)}
                        className={`px-3.5 py-1.5 rounded-full font-label text-label-sm border transition-all ${
                          active
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface-card text-on-surface-muted border-outline hover:text-on-surface hover:border-primary/60'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Subject</span>
                <input
                  type="text"
                  required
                  value={form.subject}
                  onChange={(e) => handleChange('subject', e.target.value)}
                  onBlur={() => handleBlur('subject')}
                  placeholder="Brief summary of your inquiry"
                  className={`input-clinical px-3.5 py-2.5 text-body-sm ${
                    errors.subject ? 'border-risk' : ''
                  }`}
                />
                {errors.subject && (
                  <span className="font-body text-[12px] text-risk">{errors.subject}</span>
                )}
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface">Message</span>
                  <span className="font-mono text-[11px] text-on-surface-muted tabular-nums">
                    {form.message.length}/2000
                  </span>
                </div>
                <textarea
                  rows={5}
                  maxLength={2000}
                  required
                  value={form.message}
                  onChange={(e) => handleChange('message', e.target.value)}
                  onBlur={() => handleBlur('message')}
                  placeholder="Describe your question, issue steps, or verification details..."
                  className={`input-clinical px-3.5 py-2.5 text-body-sm ${
                    errors.message ? 'border-risk' : ''
                  }`}
                />
                {errors.message && (
                  <span className="font-body text-[12px] text-risk">{errors.message}</span>
                )}
              </label>

              {/* Optional screenshot attachment */}
              <div className="flex flex-col gap-2">
                <span className="font-label text-label-md text-on-surface">
                  Screenshot / Attachment <span className="text-on-surface-muted">(optional)</span>
                </span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    handleAttachment(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                {attachmentPreview ? (
                  <div className="flex items-center gap-3 p-2.5 rounded-md border border-outline bg-surface">
                    <img
                      src={attachmentPreview}
                      alt="Attachment preview"
                      className="w-14 h-14 rounded object-cover border border-outline shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-label text-label-sm text-on-surface truncate">
                        {attachmentFile.name}
                      </p>
                      <p className="font-mono text-[11px] text-on-surface-muted">
                        {(attachmentFile.size / 1024).toFixed(1)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachmentFile(null)}
                      aria-label="Remove attachment"
                      className="p-1.5 rounded border border-outline text-on-surface-muted hover:text-risk"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="btn-secondary self-start text-label-sm"
                  >
                    <Paperclip className="w-4 h-4" />
                    <span>Attach Screenshot (Max 3 MB)</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-outline">
                <span className="font-body text-[12px] text-on-surface-muted">
                  Automated confirmation email sent immediately.
                </span>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary px-6 py-2.5 w-full sm:w-auto shrink-0"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Message</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Sidebar Info (Span 4) */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          <div className="card-flat p-5 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-md bg-surface-subtle text-primary flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-title text-title-md text-on-surface">Response Window</h2>
                <p className="font-body text-body-sm text-on-surface-muted mt-0.5">
                  Most inquiries receive a reply within 24–48 business hours.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-4 border-t border-outline">
              <div className="w-9 h-9 rounded-md bg-surface-subtle text-primary flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-title text-title-md text-on-surface">Vaidya Verification</h2>
                <p className="font-body text-body-sm text-on-surface-muted mt-0.5">
                  Include your NCISM registration number and state board for faster clinic review.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 pt-4 border-t border-outline">
              <div className="w-9 h-9 rounded-md bg-surface-subtle text-primary flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-title text-title-md text-on-surface">Branded Ticket Receipt</h2>
                <p className="font-body text-body-sm text-on-surface-muted mt-0.5">
                  A copy of your inquiry and ticket ID is emailed directly to you via Nodemailer.
                </p>
              </div>
            </div>
          </div>

          <div className="card-flat p-5 flex flex-col gap-2.5">
            <span className="font-mono text-mono-sm text-primary">QUICK LINKS</span>
            <Link to="/scanner" className="font-label text-label-md text-on-surface hover:text-primary">
              Product Safety Scanner →
            </Link>
            <Link to="/pantry" className="font-label text-label-md text-on-surface hover:text-primary">
              Ayush Pantry →
            </Link>
            <Link to="/vaidyas" className="font-label text-label-md text-on-surface hover:text-primary">
              Vaidya-Locator →
            </Link>
            <Link to="/info-hub" className="font-label text-label-md text-on-surface hover:text-primary">
              Information Hub →
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
