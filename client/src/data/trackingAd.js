// Promo carousel at the top of the order-tracking page.
// The admin edits the slides (Admin → Banners → Track Order Promos);
// these are the defaults. No made-up discounts here — real offers
// are added by the admin.
//
// theme:  yellow | dark | pink | cream
// action: menu | zuxu | work | link | none   (what the button opens)
// endsAt: 'YYYY-MM-DD' last day shown ('' = always)

export const PROMO_THEMES = {
  yellow: { label: 'Bhook_Lgi yellow', card: 'from-[#FFB800] via-[#FFC633] to-[#FFDA6B]', text: 'text-[#171717]', sub: 'text-[#171717]/75', badge: 'bg-[#171717] text-[#FFB800]', button: 'bg-[#171717] text-[#FFB800]', dot: 'bg-[#171717]' },
  dark: { label: 'Dark', card: 'from-[#171717] via-[#222222] to-[#2E2E2E]', text: 'text-white', sub: 'text-white/70', badge: 'bg-[#FFB800] text-[#171717]', button: 'bg-[#FFB800] text-[#171717]', dot: 'bg-[#FFB800]' },
  pink: { label: 'Zuxu pink', card: 'from-[#FCE1EA] via-[#F9C9D7] to-[#F5AFC4]', text: 'text-[#171717]', sub: 'text-[#171717]/70', badge: 'bg-white/80 text-pink-700', button: 'bg-[#171717] text-white', dot: 'bg-[#171717]' },
  cream: { label: 'Cream', card: 'from-[#FFF8E7] via-[#FFF1CC] to-[#FFE6A3]', text: 'text-[#171717]', sub: 'text-[#171717]/70', badge: 'bg-[#FFB800] text-[#171717]', button: 'bg-[#FFB800] text-[#171717]', dot: 'bg-[#171717]' },
};

export const PROMO_ACTIONS = [
  { id: 'menu', label: 'Open the Bhook_Lgi menu' },
  { id: 'zuxu', label: 'Open the Zuxu shop' },
  { id: 'work', label: 'Open "Work with Bhook_Lgi"' },
  { id: 'link', label: 'Open a website (https://)' },
  { id: 'none', label: 'No button' },
];

export const DEFAULT_TRACKING_SLIDES = [
  {
    id: 'snacks',
    theme: 'yellow',
    badge: '🔥 LATE-NIGHT CRAVINGS',
    title: 'Still hungry?',
    subtitle: 'Fresh bhel, hot Maggie & snacks — straight to your room.',
    buttonText: 'Order More',
    action: 'menu',
    link: '',
    image: '',
    emoji: '🍜',
    endsAt: '',
    enabled: true,
  },
  {
    id: 'zuxu',
    theme: 'pink',
    badge: '🎁 HANDMADE WITH LOVE',
    title: 'Make Someone Smile ❤️',
    subtitle: 'Handmade gifts, crochet, rings and cute accessories.',
    buttonText: 'Explore Zuxu',
    action: 'zuxu',
    link: '',
    image: '/zuxu.png',
    emoji: '🎀',
    endsAt: '',
    enabled: true,
  },
  {
    id: 'work',
    theme: 'dark',
    badge: '💼 FOR STUDENTS',
    title: 'Earn with Bhook_Lgi',
    subtitle: 'Join as a chef or delivery partner in your own hostel.',
    buttonText: 'Join Now',
    action: 'work',
    link: '',
    image: '',
    emoji: '🛵',
    endsAt: '',
    enabled: true,
  },
];

const THEME_EMOJI = { yellow: '🍜', dark: '⚡', pink: '🎀', cream: '🎉' };

function normalizeSlide(slide, index) {
  const theme = PROMO_THEMES[slide?.theme] ? slide.theme : 'yellow';
  return {
    id: slide?.id || `slide-${index + 1}`,
    theme,
    // 'split' = text + picture side by side; 'full' = picture fills the slide
    layout: slide?.layout === 'full' ? 'full' : 'split',
    badge: slide?.badge || '',
    title: slide?.title || '',
    subtitle: slide?.subtitle || '',
    // The button draws its own arrow
    buttonText: String(slide?.buttonText || '').replace(/\s*(→|->|>)+\s*$/, ''),
    action: PROMO_ACTIONS.some((a) => a.id === slide?.action) ? slide.action : 'none',
    link: slide?.link || '',
    image: slide?.image || '',
    emoji: slide?.emoji || THEME_EMOJI[theme],
    endsAt: slide?.endsAt || '',
    enabled: slide?.enabled !== false,
  };
}

// Server data (or null) → list of slides.
export function normalizeTrackingSlides(saved) {
  if (Array.isArray(saved?.slides) && saved.slides.length > 0) {
    return saved.slides.map(normalizeSlide);
  }

  // Older single Zuxu ad saved by the admin → it replaces the Zuxu slide
  if (saved && typeof saved === 'object' && saved.title) {
    return DEFAULT_TRACKING_SLIDES.map((slide) =>
      slide.id === 'zuxu'
        ? normalizeSlide({
            ...slide,
            badge: saved.badge || slide.badge,
            title: saved.title,
            subtitle: saved.subtitle || slide.subtitle,
            buttonText: saved.buttonText || slide.buttonText,
            image: (Array.isArray(saved.images) && saved.images[0]) || slide.image,
            enabled: saved.enabled !== false,
          }, 1)
        : slide
    );
  }

  return DEFAULT_TRACKING_SLIDES;
}

// Shown to customers right now? (visible and not past its last day)
export function isSlideLive(slide, today = new Date()) {
  if (slide.enabled === false || !slide.title) return false;
  if (!slide.endsAt) return true;
  const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return ymd <= slide.endsAt;
}
