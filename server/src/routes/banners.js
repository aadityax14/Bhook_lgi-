import express from 'express';
import { store } from '../db/store.js';
import { requireRole } from '../middleware/auth.js';
import { saveImage, isUploadedImageUrl, UploadError } from '../services/uploads.js';

// =============================================================
// HOMEPAGE HERO BANNERS
// Saved on the server so every customer sees what the admin set.
// =============================================================

const router = express.Router();
const adminOnly = requireRole('ADMIN');

const MAX_SLIDES = 8;
const BANNER_IMAGE_BYTES = 2 * 1024 * 1024; // wide banners can be bigger

const TEXT_LIMITS = {
  id: 40,
  title: 60,
  subtitle: 160,
  badge: 40,
  buttonText: 30,
  emoji: 8,
  background: 120
};

// Only safe links: an in-app path or an https:// website.
// (Blocks "javascript:" and other dangerous links.)
function cleanLink(value) {
  const link = String(value || '').trim();
  if (!link) return '';
  if (/^\/[A-Za-z0-9/_-]*$/.test(link)) return link;
  try {
    const url = new URL(link);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function cleanImage(value) {
  const image = String(value || '').trim();
  if (!image) return '';
  if (image === '/zuxu.png' || isUploadedImageUrl(image)) return image;
  return null;
}

// GET /api/banners  (public) → slides or null (= use app defaults)
router.get('/', (req, res) => {
  res.json({ success: true, data: store.getBanners() });
});

// POST /api/banners/upload  { image: dataUrl } → { url }
router.post('/upload', adminOnly, (req, res) => {
  try {
    const url = saveImage(req.body?.image, { maxBytes: BANNER_IMAGE_BYTES });
    res.status(201).json({ success: true, data: { url } });
  } catch (error) {
    if (error instanceof UploadError) {
      return res.status(400).json({ success: false, error: error.message });
    }
    console.error('BANNER UPLOAD ERROR:', error);
    res.status(500).json({ success: false, error: 'Could not upload the banner image.' });
  }
});

// PUT /api/banners  { slides: [...] }  (admin)
router.put('/', adminOnly, (req, res) => {
  const slides = req.body?.slides;

  if (!Array.isArray(slides) || slides.length === 0 || slides.length > MAX_SLIDES) {
    return res.status(400).json({ success: false, error: `Send between 1 and ${MAX_SLIDES} banners.` });
  }

  const cleaned = [];

  for (const [index, slide] of slides.entries()) {
    if (!slide || typeof slide !== 'object') {
      return res.status(400).json({ success: false, error: `Banner ${index + 1} is invalid.` });
    }

    const out = {};

    for (const [field, max] of Object.entries(TEXT_LIMITS)) {
      out[field] = String(slide[field] ?? '').trim().slice(0, max);
    }

    if (!out.id) out.id = `slide-${index + 1}`;

    const link = cleanLink(slide.link);
    if (link === null) {
      return res.status(400).json({
        success: false,
        error: `Banner ${index + 1}: the link must start with / or https://`
      });
    }

    const image = cleanImage(slide.image);
    if (image === null) {
      return res.status(400).json({
        success: false,
        error: `Banner ${index + 1}: please upload the image again.`
      });
    }

    out.link = link;
    out.image = image;
    out.actionType = slide.actionType === 'external' ? 'external' : 'internal';
    out.enabled = slide.enabled !== false;

    cleaned.push(out);
  }

  res.json({ success: true, data: store.setBanners(cleaned) });
});

// =============================================================
// PROMO CAROUSEL ABOVE ORDER TRACKING
// A list of slides set by the admin (Admin → Banners). Each slide:
// theme, photo, badge, title, text, button + what it opens, an
// optional last day (expired slides are hidden), shown / hidden.
// (Older saves were a single ad object; the app still reads them.)
// =============================================================

const MAX_PROMO_SLIDES = 8;
const PROMO_TEXT_LIMITS = { badge: 40, title: 60, subtitle: 160, buttonText: 30, emoji: 8 };
const PROMO_THEMES = ['yellow', 'dark', 'pink', 'cream'];
const PROMO_ACTIONS = ['menu', 'zuxu', 'work', 'link', 'none'];

// GET /api/banners/tracking-ad  (public) → { slides } or null (= app default)
router.get('/tracking-ad', (req, res) => {
  res.json({ success: true, data: store.getTrackingAd() });
});

// PUT /api/banners/tracking-ad  { slides: [...] }  (admin, in display order)
router.put('/tracking-ad', adminOnly, (req, res) => {
  const slides = req.body?.slides;

  if (!Array.isArray(slides) || slides.length === 0 || slides.length > MAX_PROMO_SLIDES) {
    return res.status(400).json({ success: false, error: `Keep between 1 and ${MAX_PROMO_SLIDES} slides.` });
  }

  const cleaned = [];

  for (const [index, slide] of slides.entries()) {
    if (!slide || typeof slide !== 'object') {
      return res.status(400).json({ success: false, error: `Slide ${index + 1} is invalid.` });
    }

    const out = {
      id: String(slide.id || `slide-${index + 1}`).replace(/[^a-z0-9-]/gi, '').slice(0, 40) || `slide-${index + 1}`,
      theme: PROMO_THEMES.includes(slide.theme) ? slide.theme : 'yellow',
      // 'full' = one uploaded picture fills the whole slide
      layout: slide.layout === 'full' ? 'full' : 'split',
      action: PROMO_ACTIONS.includes(slide.action) ? slide.action : 'none',
      enabled: slide.enabled !== false
    };

    for (const [field, max] of Object.entries(PROMO_TEXT_LIMITS)) {
      out[field] = String(slide[field] ?? '').trim().slice(0, max);
    }

    if (!out.title) {
      return res.status(400).json({ success: false, error: `Slide ${index + 1}: enter a title.` });
    }

    const image = cleanImage(slide.image);
    if (image === null) {
      return res.status(400).json({ success: false, error: `Slide ${index + 1}: please upload the photo again.` });
    }
    out.image = image;

    // Website link only for the "link" button
    out.link = '';
    if (out.action === 'link') {
      const link = cleanLink(slide.link);
      if (!link || !link.startsWith('https://')) {
        return res.status(400).json({ success: false, error: `Slide ${index + 1}: the link must start with https://` });
      }
      out.link = link;
    }

    // Optional last day the slide is shown (YYYY-MM-DD)
    const endsAt = String(slide.endsAt || '').trim();
    if (endsAt && !/^\d{4}-\d{2}-\d{2}$/.test(endsAt)) {
      return res.status(400).json({ success: false, error: `Slide ${index + 1}: invalid end date.` });
    }
    out.endsAt = endsAt;

    cleaned.push(out);
  }

  res.json({
    success: true,
    data: store.setTrackingAd({ slides: cleaned, updatedAt: new Date().toISOString() })
  });
});

// DELETE /api/banners/tracking-ad  (admin) → back to the app default
router.delete('/tracking-ad', adminOnly, (req, res) => {
  store.setTrackingAd(null);
  res.json({ success: true, data: null });
});

// =============================================================
// HOME-SCREEN FOOD CIRCLES (All · Bhel · Maggie · Snacks · Chaat …)
// The admin adds / deletes / reorders circles and picks each one's
// photo, name, which category it shows and whether it is visible.
// No photo = the app uses a product photo from that category.
// =============================================================

const MAX_CIRCLES = 12;
const SLUG = /^[a-z0-9-]{1,40}$/;

// GET /api/banners/category-circles  (public) → circles or null
router.get('/category-circles', (req, res) => {
  res.json({ success: true, data: store.getCategoryCircles() });
});

// PUT /api/banners/category-circles
//   { circles: [{ id, label, category, image, enabled }] }  (admin, in display order)
router.put('/category-circles', adminOnly, (req, res) => {
  const circles = req.body?.circles;

  if (!Array.isArray(circles) || circles.length === 0 || circles.length > MAX_CIRCLES) {
    return res.status(400).json({ success: false, error: `Keep between 1 and ${MAX_CIRCLES} circles.` });
  }

  const cleaned = [];
  for (const [index, circle] of circles.entries()) {
    const id = String(circle?.id || '').toLowerCase();
    const category = String(circle?.category || '').toLowerCase();
    const label = String(circle?.label ?? '').trim().slice(0, 20);

    if (!SLUG.test(id) || cleaned.some((c) => c.id === id)) {
      return res.status(400).json({ success: false, error: `Circle ${index + 1} is invalid. Refresh and try again.` });
    }
    if (!SLUG.test(category)) {
      return res.status(400).json({ success: false, error: `Circle ${index + 1}: choose which products it shows.` });
    }
    if (!label) {
      return res.status(400).json({ success: false, error: `Circle ${index + 1}: enter a name.` });
    }

    const image = cleanImage(circle.image);
    if (image === null) {
      return res.status(400).json({ success: false, error: `${label}: please upload the photo again.` });
    }

    cleaned.push({
      id,
      label,
      category,
      image,
      icon: String(circle.icon || '').slice(0, 8),
      enabled: circle.enabled !== false
    });
  }

  res.json({ success: true, data: store.setCategoryCircles(cleaned) });
});

// DELETE /api/banners/category-circles  (admin) → back to automatic photos
router.delete('/category-circles', adminOnly, (req, res) => {
  store.setCategoryCircles(null);
  res.json({ success: true, data: null });
});

// DELETE /api/banners  (admin) → back to app defaults
router.delete('/', adminOnly, (req, res) => {
  store.setBanners(null);
  res.json({ success: true, data: null });
});

export default router;
