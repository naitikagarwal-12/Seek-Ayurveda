import {
  escapeHtml,
  renderTemplate,
  generateTicketId,
  formatDisplayTimestamp,
  getAppPublicUrl,
  getBannerSrc,
  getTransporter,
} from './_mail.js';

const ALLOWED_CATEGORIES = new Set([
  'General Support',
  'Bug Report',
  'Vaidya Verification',
  'Feedback',
  'Partnership',
]);

/**
 * Vercel Serverless Function: POST /api/contact
 * Sends two unified, responsive HTML emails via Nodemailer (zero banner attachments):
 *   1. Support team notification
 *   2. User auto-reply confirmation
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({
      success: false,
      data: null,
      error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST for contact submissions.' },
      meta: { timestamp: new Date().toISOString(), source_tier: 'mail_service' },
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const fullName = String(body.full_name || '').trim();
    const email = String(body.email || '').trim();
    const category = ALLOWED_CATEGORIES.has(body.category) ? body.category : 'General Support';
    const subject = String(body.subject || '').trim();
    const message = String(body.message || '').trim();
    const attachment = body.attachment || null;

    if (fullName.length < 2) {
      return res.status(400).json({
        success: false,
        data: null,
        error: { code: 'INVALID_NAME', message: 'Full name is required.' },
        meta: { timestamp: new Date().toISOString(), source_tier: 'mail_service' },
      });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        data: null,
        error: { code: 'INVALID_EMAIL', message: 'A valid email address is required.' },
        meta: { timestamp: new Date().toISOString(), source_tier: 'mail_service' },
      });
    }
    if (subject.length < 4 || message.length < 12) {
      return res.status(400).json({
        success: false,
        data: null,
        error: {
          code: 'INVALID_MESSAGE',
          message: 'Please provide a subject (4+ chars) and message (12+ chars).',
        },
        meta: { timestamp: new Date().toISOString(), source_tier: 'mail_service' },
      });
    }

    const receiver = process.env.SUPPORT_RECEIVER_EMAIL || process.env.SMTP_USER;
    const appPublicUrl = getAppPublicUrl();
    const bannerSrc = getBannerSrc(appPublicUrl);
    const ticketId = generateTicketId();
    const now = new Date();
    const timestamp = now.toISOString();
    const displayTimestamp = formatDisplayTimestamp(now);

    const transporter = getTransporter();

    // Only attach a file when the user explicitly uploaded one on the form
    const supportAttachments = [];
    let attachmentNote = 'None';
    if (attachment && attachment.content && attachment.filename) {
      const buf = Buffer.from(attachment.content, 'base64');
      if (buf.length <= 3 * 1024 * 1024) {
        supportAttachments.push({
          filename: String(attachment.filename).replace(/[^\w.\-]/g, '_'),
          content: buf,
          contentType: attachment.contentType || 'application/octet-stream',
        });
        attachmentNote = `${attachment.filename} (${(buf.length / 1024).toFixed(1)} KB)`;
      }
    }

    const templateVars = {
      TICKET_ID: escapeHtml(ticketId),
      CATEGORY: escapeHtml(category),
      FULL_NAME: escapeHtml(fullName),
      EMAIL: escapeHtml(email),
      SUBJECT: escapeHtml(subject),
      SUBJECT_ENCODED: encodeURIComponent(subject),
      MESSAGE: escapeHtml(message),
      TIMESTAMP: escapeHtml(displayTimestamp),
      ATTACHMENT_NOTE: escapeHtml(attachmentNote),
      APP_PUBLIC_URL: escapeHtml(appPublicUrl),
      BANNER_SRC: bannerSrc,
    };

    const supportHtml = renderTemplate('supportNotification.html', templateVars);
    const confirmationHtml = renderTemplate('userConfirmation.html', templateVars);

    const supportText = [
      `SeekAyurveda Support — ${ticketId}`,
      `Category: ${category}`,
      `Subject: ${subject}`,
      `From: ${fullName} <${email}>`,
      `Received: ${displayTimestamp}`,
      `Attachment: ${attachmentNote}`,
      '',
      message,
    ].join('\n');

    const confirmationText = [
      `Namaste ${fullName},`,
      '',
      `We received your ${category} message (Reference: ${ticketId}). Our team will respond within 24-48 business hours.`,
      '',
      `Subject: ${subject}`,
      `Received: ${displayTimestamp}`,
      '',
      message,
      '',
      `Return to SeekAyurveda: ${appPublicUrl}`,
    ].join('\n');

    await Promise.all([
      transporter.sendMail({
        from: `"SeekAyurveda Support" <${process.env.SMTP_USER}>`,
        to: receiver,
        replyTo: email,
        subject: `[${ticketId}] [${category}] ${subject}`,
        text: supportText,
        html: supportHtml,
        attachments: supportAttachments,
      }),
      transporter.sendMail({
        from: `"SeekAyurveda" <${process.env.SMTP_USER}>`,
        to: email,
        subject: `We received your message [${ticketId}] — SeekAyurveda`,
        text: confirmationText,
        html: confirmationHtml,
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        ticket_id: ticketId,
        category,
        subject,
        email,
        submitted_at: timestamp,
      },
      error: null,
      meta: { timestamp, source_tier: 'mail_service' },
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      data: null,
      error: {
        code: 'MAIL_SEND_FAILED',
        message: err?.message || 'Failed to send support emails.',
      },
      meta: { timestamp: new Date().toISOString(), source_tier: 'mail_service' },
    });
  }
}
