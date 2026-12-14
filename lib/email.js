import nodemailer from 'nodemailer';

function getSmtpConfig() {
  const port = Number(process.env.SMTP_PORT?.trim());
  return {
    host: process.env.SMTP_HOST?.trim(),
    port,
    user: process.env.SMTP_USER?.trim(),
    pass: process.env.SMTP_PASS?.trim(),
    from: process.env.EMAIL_FROM?.trim(),
  };
}

export function isEmailConfigured() {
  const { host, port, user, pass, from } = getSmtpConfig();
  return Boolean(host && [465, 587].includes(port) && user && pass && from);
}

export async function sendTransactionalEmail({ to, cc, bcc, subject, html, text }) {
  const { host, port, user, pass, from } = getSmtpConfig();
  if (!host || ![465, 587].includes(port) || !user || !pass || !from) {
    const error = new Error('SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and EMAIL_FROM.');
    error.status = 503;
    throw error;
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: { user, pass },
  });

  try {
    const result = await transporter.sendMail({
      from,
      to,
      ...(cc?.length ? { cc } : {}),
      ...(bcc?.length ? { bcc } : {}),
      subject,
      html,
      text,
    });
    if (!result.messageId) {
      const error = new Error('SMTP accepted the message but did not return a message ID.');
      error.status = 502;
      throw error;
    }
    return result.messageId;
  } catch (sendError) {
    if (sendError.status) throw sendError;
    const detail = typeof sendError.response === 'string' && sendError.response.trim()
      ? sendError.response.trim()
      : sendError.message || 'Unknown SMTP error.';
    const code = typeof sendError.code === 'string' ? ` (${sendError.code})` : '';
    const error = new Error(`Google SMTP delivery failed${code}: ${detail.slice(0, 400)}`);
    error.status = 502;
    throw error;
  } finally {
    transporter.close();
  }
}
