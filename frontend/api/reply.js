import {
  escapeHtml,
  renderTemplate,
  formatDisplayTimestamp,
  getAppPublicUrl,
  getBannerSrc,
  getTransporter,
} from './_mail.js';

/**
 * Vercel Serverless Function: POST /api/reply
 * Sends a branded, responsive admin reply email matching the exact UI/UX of
 * userConfirmation.html and supportNotification.html (no banner attachments).
 *
 * If ADMIN_REPLY_SECRET is set in environment variables, requests must supply
 * a matching `x-admin-reply-secret` header.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({
      success: false,
      data: null,
      error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST to send an admin reply.' },
      meta: { timestamp: new Date().toISOString(), source_tier: 'mail_service' },
    });
  }

  const expectedSecret = (process.env.ADMIN_REPLY_SECRET || '').trim();
  if (expectedSecret) {
    const provided = String(req.headers['x-admin-reply-secret'] || '').trim();
    if (provided !== expectedSecret) {
      return res.status(401).json({
        success: false,
        data: null,
        error: { code: 'UNAUTHORIZED', message: 'Invalid admin reply secret.' },
        meta: { timestamp: new Date().toISOString(), source_tier: 'mail_service' },
      });
    }
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const ticketId = String(body.ticket_id || '').trim() || 'SUPPORT';
    const toEmail = String(body.to_email || '').trim();
    const fullName = String(body.full_name || 'there').trim();
    const subject = String(body.subject || 'Your inquiry').trim();
    const replyMessage = String(body.reply_message || '').trim();
    const originalMessage = String(body.original_message || '').trim();
    const repliedBy = String(body.replied_by || 'SeekAyurveda Team').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
      return res.status(400).json({
        success: false,
        data: null,
        error: { code: 'INVALID_EMAIL', message: 'A valid recipient email address is required.' },
        meta: { timestamp: new Date().toISOString(), source_tier: 'mail_service' },
      });
    }
    if (replyMessage.length < 4) {
      return res.status(400).json({
        success: false,
        data: null,
        error: { code: 'INVALID_REPLY', message: 'Please provide a reply message (4+ chars).' },
        meta: { timestamp: new Date().toISOString(), source_tier: 'mail_service' },
      });
    }

    const appPublicUrl = getAppPublicUrl();
    const bannerSrc = getBannerSrc(appPublicUrl);
    const now = new Date();
    const timestamp = now.toISOString();
    const displayTimestamp = formatDisplayTimestamp(now);

    const originalSection = originalMessage
      ? `<tr>
          <td style="padding-bottom:22px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="bg-subtle" style="background-color:#F5F8F6;border:1px solid #DCE5DE;border-radius:10px;">
              <tr>
                <td class="summary-pad border-divider" style="padding:12px 18px;border-bottom:1px solid #DCE5DE;">
                  <div class="text-muted" style="font-family:'SFMono-Regular',Consolas,'Courier New',monospace;font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:0.9px;color:#4D6158;margin-bottom:4px;">Your Original Message</div>
                  <div class="text-heading" style="font-size:14px;line-height:20px;font-weight:600;color:#12201B;word-break:break-word;overflow-wrap:anywhere;">${escapeHtml(subject)}</div>
                </td>
              </tr>
              <tr>
                <td class="summary-pad text-body" style="padding:14px 18px;font-size:13.5px;line-height:21px;color:#395047;white-space:pre-line;word-break:break-word;overflow-wrap:anywhere;">${escapeHtml(originalMessage)}</td>
              </tr>
              <tr>
                <td class="summary-pad border-divider text-muted" style="padding:9px 18px;border-top:1px solid #DCE5DE;font-family:'SFMono-Regular',Consolas,'Courier New',monospace;font-size:11px;color:#4D6158;">
                  Reference: ${escapeHtml(ticketId)}
                </td>
              </tr>
            </table>
          </td>
        </tr>`
      : '';

    const html = renderTemplate('adminReply.html', {
      TICKET_ID: escapeHtml(ticketId),
      FULL_NAME: escapeHtml(fullName),
      SUBJECT: escapeHtml(subject),
      REPLY_MESSAGE: escapeHtml(replyMessage),
      REPLIED_BY: escapeHtml(repliedBy),
      TIMESTAMP: escapeHtml(displayTimestamp),
      ORIGINAL_SECTION: originalSection,
      APP_PUBLIC_URL: escapeHtml(appPublicUrl),
      BANNER_SRC: bannerSrc,
    });

    const text = [
      'Greetings from SeekAyurveda,',
      '',
      `Dear ${fullName}, thank you for contacting SeekAyurveda Customer Support. Our team has carefully reviewed your inquiry and shared a response below.`,
      '',
      '--- Support Response ---',
      replyMessage,
      `— ${repliedBy} (${displayTimestamp})`,
      originalMessage
        ? `\n--- Your Original Message (${ticketId}) ---\nSubject: ${subject}\n${originalMessage}`
        : '',
      '',
      'If you have any follow-up questions, simply reply directly to this email.',
      `Return to SeekAyurveda: ${appPublicUrl}`,
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    const transporter = getTransporter();
    await transporter.sendMail({
      from: `"SeekAyurveda Support" <${process.env.SMTP_USER}>`,
      to: toEmail,
      replyTo: process.env.SUPPORT_RECEIVER_EMAIL || process.env.SMTP_USER,
      subject: `Re: [${ticketId}] ${subject}`,
      text,
      html,
    });

    return res.status(200).json({
      success: true,
      data: {
        ticket_id: ticketId,
        to_email: toEmail,
        subject,
        sent_at: timestamp,
      },
      error: null,
      meta: { timestamp, source_tier: 'mail_service' },
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      data: null,
      error: {
        code: 'REPLY_SEND_FAILED',
        message: err?.message || 'Failed to send reply email.',
      },
      meta: { timestamp: new Date().toISOString(), source_tier: 'mail_service' },
    });
  }
}
