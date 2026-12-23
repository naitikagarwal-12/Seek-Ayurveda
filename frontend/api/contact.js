import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_CATEGORIES = new Set([
  'General Support',
  'Bug Report',
  'Vaidya Verification',
  'Feedback',
  'Partnership',
]);

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderTemplate(templateName, vars) {
  const filePath = path.join(__dirname, 'templates', templateName);
  let html = fs.readFileSync(filePath, 'utf8');
  for (const [key, val] of Object.entries(vars)) {
    html = html.replaceAll(`{{${key}}}`, val);
  }
  return html;
}

function generateTicketId() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SA-${datePart}-${randPart}`;
}

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    throw new Error('SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured.');
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

/**
 * Vercel Serverless Function: POST /api/contact
 * Sends two branded HTML emails via Nodemailer:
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
    const appPublicUrl = (process.env.APP_PUBLIC_URL || 'https://seekayurveda.app').replace(
      /\/+$/,
      ''
    );
    const ticketId = generateTicketId();
    const timestamp = new Date().toISOString();

    const transporter = getTransporter();

    // Prepare optional user attachment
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

    // Inline CID botanical banner so it renders cleanly in Gmail/Outlook
    const bannerPath = path.join(__dirname, 'assets', 'email-banner.jpg');
    const hasLocalBanner = fs.existsSync(bannerPath);
    const userAttachments = hasLocalBanner
      ? [
          {
            filename: 'seekayurveda-banner.jpg',
            path: bannerPath,
            cid: 'seekayurveda-banner@seekayurveda',
          },
        ]
      : [];
    const bannerSrc = hasLocalBanner
      ? 'cid:seekayurveda-banner@seekayurveda'
      : `${appPublicUrl}/email-banner.jpg`;

    const templateVars = {
      TICKET_ID: escapeHtml(ticketId),
      CATEGORY: escapeHtml(category),
      FULL_NAME: escapeHtml(fullName),
      EMAIL: escapeHtml(email),
      SUBJECT: escapeHtml(subject),
      SUBJECT_ENCODED: encodeURIComponent(subject),
      MESSAGE: escapeHtml(message),
      TIMESTAMP: escapeHtml(timestamp),
      ATTACHMENT_NOTE: escapeHtml(attachmentNote),
      APP_PUBLIC_URL: escapeHtml(appPublicUrl),
      BANNER_SRC: bannerSrc,
    };

    const supportHtml = renderTemplate('supportNotification.html', templateVars);
    const confirmationHtml = renderTemplate('userConfirmation.html', templateVars);

    await Promise.all([
      transporter.sendMail({
        from: `"seekAyurveda Support" <${process.env.SMTP_USER}>`,
        to: receiver,
        replyTo: email,
        subject: `[${ticketId}] [${category}] ${subject}`,
        html: supportHtml,
        attachments: supportAttachments,
      }),
      transporter.sendMail({
        from: `"seekAyurveda" <${process.env.SMTP_USER}>`,
        to: email,
        subject: `We received your message [${ticketId}] — seekAyurveda`,
        html: confirmationHtml,
        attachments: userAttachments,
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
