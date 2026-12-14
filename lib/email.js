export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
}

export async function sendTransactionalEmail({ to, cc, bcc, subject, html, text, idempotencyKey }) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    const error = new Error('Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM.');
    error.status = 503;
    throw error;
  }

  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [to],
        ...(cc?.length ? { cc } : {}),
        ...(bcc?.length ? { bcc } : {}),
        subject,
        html,
        text,
      }),
    });
  } catch {
    const error = new Error('Could not reach the email provider. Try again later.');
    error.status = 502;
    throw error;
  }

  let result = null;
  try {
    result = await response.json();
  } catch {}

  if (!response.ok) {
    const providerMessage = [result?.message, result?.error]
      .find((message) => typeof message === 'string' && message.trim());
    const detail = providerMessage ? ` ${providerMessage.trim().slice(0, 400)}` : '';
    const error = new Error(`The email provider rejected the message (HTTP ${response.status}).${detail}`);
    error.status = response.status >= 400 && response.status < 500 ? 502 : 503;
    throw error;
  }
  if (typeof result?.id !== 'string' || !result.id) {
    const error = new Error('The email provider did not return a message ID.');
    error.status = 502;
    throw error;
  }
  return result.id;
}
