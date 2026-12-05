import nodemailer from 'nodemailer';
import { pool } from '../db/postgres.js';

// =============================================================
// EMAIL (password-reset codes)
//
// Which email account sends the codes:
//   1. the one the admin saved in Admin → Email (stored in the
//      app_settings table — never in db.json / git)
//   2. otherwise server/.env (Gmail example):
//        SMTP_HOST=smtp.gmail.com  SMTP_PORT=465
//        SMTP_USER=yourbhooklgi@gmail.com  SMTP_PASS=<app password>
//        MAIL_FROM="Bhook_Lgi <yourbhooklgi@gmail.com>"
//   3. neither + not production → printed in the server console.
// =============================================================

const SETTINGS_KEY = 'smtp';

export class MailNotConfiguredError extends Error {}

// Saved by the admin (or null)
export async function getSavedMailSettings() {
  try {
    const result = await pool.query('SELECT value, updated_at FROM app_settings WHERE key = $1', [SETTINGS_KEY]);
    const row = result.rows[0];
    return row ? { ...row.value, updatedAt: row.updated_at } : null;
  } catch {
    return null;
  }
}

function envMailSettings() {
  if (!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)) return null;
  return {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 465,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || process.env.SMTP_USER
  };
}

// The settings actually used: { host, port, user, pass, from, source } | null
export async function getMailSettings() {
  const saved = await getSavedMailSettings();
  if (saved?.host && saved?.user && saved?.pass) {
    const from = saved.fromName ? `"${saved.fromName.replace(/"/g, '')}" <${saved.user}>` : saved.user;
    return { host: saved.host, port: Number(saved.port) || 465, user: saved.user, pass: saved.pass, from, source: 'admin' };
  }
  const env = envMailSettings();
  return env ? { ...env, source: 'env' } : null;
}

export async function isMailConfigured() {
  return Boolean(await getMailSettings());
}

// One transporter per account (rebuilt when the admin changes it)
let cached = { key: '', transporter: null };

function transporterFor(settings) {
  const key = `${settings.host}|${settings.port}|${settings.user}|${settings.pass}`;
  if (cached.key !== key) {
    cached = {
      key,
      transporter: nodemailer.createTransport({
        host: settings.host,
        port: settings.port,
        secure: settings.port === 465,
        auth: { user: settings.user, pass: settings.pass }
      })
    };
  }
  return cached.transporter;
}

// Checks the login with the email provider (used before saving).
export async function verifyMailSettings({ host, port, user, pass }) {
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 15000
  });
  try {
    await transporter.verify();
  } finally {
    transporter.close();
  }
}

export async function saveMailSettings({ host, port, user, pass, fromName }) {
  await pool.query(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [SETTINGS_KEY, JSON.stringify({ host, port, user, pass, fromName })]
  );
  cached = { key: '', transporter: null };
}

export async function clearMailSettings() {
  await pool.query('DELETE FROM app_settings WHERE key = $1', [SETTINGS_KEY]);
  cached = { key: '', transporter: null };
}

export async function sendMail({ to, subject, text, html }) {
  const settings = await getMailSettings();

  if (!settings) {
    if (process.env.NODE_ENV === 'production') {
      throw new MailNotConfiguredError('Email is not set up on the server.');
    }
    console.log('\n📧 [DEV EMAIL — not sent, no email account set up]');
    console.log(`   To: ${to}\n   Subject: ${subject}\n   ${text.replace(/\n/g, '\n   ')}\n`);
    return { dev: true };
  }

  return transporterFor(settings).sendMail({ from: settings.from, to, subject, text, html });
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

export async function sendTestMail(to) {
  return sendMail({
    to,
    subject: 'Bhook_Lgi email is working ✓',
    text: 'This is a test from your Bhook_Lgi admin panel. Password-reset codes will be sent from this account.',
    html: '<div style="font-family:Arial,sans-serif;padding:20px"><h2>Bhook_Lgi 🍜</h2><p>✅ Email is working. Password-reset codes will be sent from this account.</p></div>'
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
