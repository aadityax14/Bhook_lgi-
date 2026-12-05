import nodemailer from 'nodemailer';

// =============================================================
// EMAIL (password-reset codes)
//
// Set these in server/.env (Gmail example):
//   SMTP_HOST=smtp.gmail.com
//   SMTP_PORT=465
//   SMTP_USER=yourbhooklgi@gmail.com
//   SMTP_PASS=<16-letter Gmail "app password">
//   MAIL_FROM="Bhook_Lgi <yourbhooklgi@gmail.com>"
//
// Not set + not production → the email is printed in the server
// console instead, so you can test without an email account.
// =============================================================

let transporter = null;

export function isMailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }
  return transporter;
}

export class MailNotConfiguredError extends Error {}

export async function sendMail({ to, subject, text, html }) {
  if (!isMailConfigured()) {
    if (process.env.NODE_ENV === 'production') {
      throw new MailNotConfiguredError('Email is not set up on the server.');
    }
    console.log('\n📧 [DEV EMAIL — not sent, SMTP not configured]');
    console.log(`   To: ${to}\n   Subject: ${subject}\n   ${text.replace(/\n/g, '\n   ')}\n`);
    return { dev: true };
  }

  return getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html
  });
}

export async function sendPasswordResetCode({ to, name, code, minutes }) {
  const firstName = String(name || '').split(' ')[0] || 'there';

  const text =
    `Hi ${firstName},\n\n` +
    `Your Bhook_Lgi password reset code is: ${code}\n\n` +
    `It works for ${minutes} minutes. If you didn't ask to reset your password, ignore this email — your account is safe.\n\n` +
    `— Bhook_Lgi`;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;border:1px solid #eee;border-radius:16px">
      <h2 style="margin:0 0 8px">Bhook_Lgi 🍜</h2>
      <p>Hi ${escapeHtml(firstName)},</p>
      <p>Your password reset code is:</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:8px;background:#FFF4CC;padding:12px;text-align:center;border-radius:12px">${code}</p>
      <p style="color:#555">It works for ${minutes} minutes. If you didn't ask to reset your password, ignore this email — your account is safe.</p>
    </div>`;

  return sendMail({ to, subject: `Your Bhook_Lgi reset code: ${code}`, text, html });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
