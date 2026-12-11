import express from 'express';
import { store } from '../db/store.js';
import { requireRole } from '../middleware/auth.js';
import { getKitchenHostels } from '../services/fees.js';
import { pool } from '../db/postgres.js';
import {
  clearMailSettings,
  getMailSettings,
  getSavedMailSettings,
  saveMailSettings,
  sendTestMail,
  verifyMailSettings
} from '../services/mailer.js';

// =============================================================
// DELIVERY & PACKING CHARGES
// GET is public (the cart needs it); only the admin can change.
// =============================================================

const router = express.Router();

const LIMITS = {
  sameHostelDeliveryFee: ['Same-hostel delivery charge', 500],
  otherHostelDeliveryFee: ['Other-hostel delivery charge', 500],
  packagingFee: ['Packing charge', 500],
  freeDeliveryFrom: ['Free delivery amount', 10000]
};

// GET /api/settings
// → { sameHostelDeliveryFee, otherHostelDeliveryFee, packagingFee,
//     freeDeliveryFrom, kitchenHostels: ['GH4', ...] }
// kitchenHostels = hostels with a chef on duty today (no names).
router.get('/', async (req, res) => {
  res.json({
    success: true,
    data: { ...store.getSettings(), kitchenHostels: await getKitchenHostels() }
  });
});

// PUT /api/settings  (admin)
router.put('/', requireRole('ADMIN'), (req, res) => {
  const updates = {};

  for (const [field, [label, max]] of Object.entries(LIMITS)) {
    if (req.body?.[field] === undefined || req.body[field] === '') continue;

    const value = Number(req.body[field]);

    if (!Number.isFinite(value) || value < 0 || value > max) {
      return res.status(400).json({
        success: false,
        error: `${label} must be between ₹0 and ₹${max}.`
      });
    }

    updates[field] = Math.round(value * 100) / 100;
  }

  // Kitchen open / closed switch (Bhook_Lgi food only)
  if (req.body?.kitchenOpen !== undefined) {
    if (typeof req.body.kitchenOpen !== 'boolean') {
      return res.status(400).json({ success: false, error: 'kitchenOpen must be true or false.' });
    }
    updates.kitchenOpen = req.body.kitchenOpen;
  }

  // Indian winter look on / off
  if (req.body?.winterTheme !== undefined) {
    if (typeof req.body.winterTheme !== 'boolean') {
      return res.status(400).json({ success: false, error: 'winterTheme must be true or false.' });
    }
    updates.winterTheme = req.body.winterTheme;
  }

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ success: false, error: 'Nothing to update.' });
  }

  res.json({ success: true, data: store.updateSettings(updates) });
});

// =============================================================
// EMAIL ACCOUNT FOR PASSWORD-RESET CODES (admin only)
// The password is stored in the database and never sent back.
// =============================================================

const adminOnly = requireRole('ADMIN');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// GET /api/settings/email → what is set up (no password)
router.get('/email', adminOnly, async (req, res) => {
  try {
    const saved = await getSavedMailSettings();
    const active = await getMailSettings();
    res.json({
      success: true,
      data: {
        configured: Boolean(active),
        source: active?.source || null, // 'admin' | 'env' | null
        user: saved?.user || (active?.source === 'env' ? active.user : ''),
        fromName: saved?.fromName || '',
        host: saved?.host || 'smtp.gmail.com',
        port: Number(saved?.port) || 465,
        hasPassword: Boolean(saved?.pass),
        updatedAt: saved?.updatedAt || null
      }
    });
  } catch (error) {
    console.error('EMAIL SETTINGS ERROR:', error);
    res.status(500).json({ success: false, error: 'Could not load email settings.' });
  }
});

// PUT /api/settings/email  { user, password, fromName, host?, port? }
// Checks the login with the email provider before saving.
router.put('/email', adminOnly, async (req, res) => {
  try {
    const body = req.body || {};
    const user = String(body.user || '').trim().toLowerCase();
    const fromName = String(body.fromName || '').trim().slice(0, 60);
    const host = String(body.host || 'smtp.gmail.com').trim().toLowerCase();
    const port = Number(body.port) || 465;
    // Gmail shows app passwords as "abcd efgh ijkl mnop"
    let pass = String(body.password || '').replace(/\s+/g, '');

    if (!EMAIL_RE.test(user)) {
      return res.status(400).json({ success: false, error: 'Enter a valid email address.' });
    }
    if (!/^[a-z0-9.-]+$/.test(host) || ![465, 587].includes(port)) {
      return res.status(400).json({ success: false, error: 'Mail server must be a host name with port 465 or 587.' });
    }

    // Password left empty → keep the saved one (same email only)
    if (!pass) {
      const saved = await getSavedMailSettings();
      if (saved?.pass && saved.user === user) pass = saved.pass;
    }
    if (!pass) {
      return res.status(400).json({ success: false, error: 'Enter the app password.' });
    }

    try {
      await verifyMailSettings({ host, port, user, pass });
    } catch (mailError) {
      console.warn('EMAIL LOGIN CHECK FAILED:', mailError.message);
      return res.status(400).json({
        success: false,
        error: host.includes('gmail')
          ? 'Gmail did not accept this email + app password. Use a 16-letter App Password (Google Account → Security → 2-Step Verification → App passwords), not your normal Gmail password.'
          : 'The mail server did not accept this email and password.'
      });
    }

    await saveMailSettings({ host, port, user, pass, fromName });
    res.json({ success: true, message: 'Email saved ✓ Reset codes will be sent from this account.' });
  } catch (error) {
    console.error('SAVE EMAIL SETTINGS ERROR:', error);
    res.status(500).json({ success: false, error: 'Could not save email settings.' });
  }
});

// POST /api/settings/email/test  { to? } → sends a test email
// (to the admin's own email when no address is given)
router.post('/email/test', adminOnly, async (req, res) => {
  try {
    let to = String(req.body?.to || '').trim();
    if (!to) {
      const result = await pool.query('SELECT email FROM users WHERE id = $1', [req.user.userId]);
      to = result.rows[0]?.email || '';
    }
    if (!EMAIL_RE.test(to)) {
      return res.status(400).json({ success: false, error: 'Enter the email address to send the test to.' });
    }
    if (!(await getMailSettings())) {
      return res.status(400).json({ success: false, error: 'Save an email account first.' });
    }

    await sendTestMail(to);
    res.json({ success: true, message: `Test email sent to ${to} ✓ Check the inbox (and spam).` });
  } catch (error) {
    console.error('TEST EMAIL ERROR:', error);
    res.status(502).json({ success: false, error: 'Could not send the test email. Check the email and app password.' });
  }
});

// DELETE /api/settings/email → remove the admin's email account
router.delete('/email', adminOnly, async (req, res) => {
  try {
    await clearMailSettings();
    res.json({ success: true, message: 'Email account removed.' });
  } catch (error) {
    console.error('CLEAR EMAIL SETTINGS ERROR:', error);
    res.status(500).json({ success: false, error: 'Could not remove the email account.' });
  }
});

export default router;
