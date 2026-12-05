// Food circles on the home screen. The admin can add, delete and
// reorder circles and change each one's photo, name, category and
// whether it shows (Admin → Banners → Food circles).
//
// category = which products the circle shows ('all' = everything).
export const DEFAULT_CATEGORY_CIRCLES = [
  { id: 'all', label: 'All', category: 'all', icon: '🍽️', image: '', enabled: true },
  { id: 'bhel', label: 'Bhel', category: 'bhel', icon: '🥗', image: '', enabled: true },
  { id: 'maggie', label: 'Maggie', category: 'maggie', icon: '🍜', image: '', enabled: true },
  { id: 'snacks', label: 'Snacks', category: 'snacks', icon: '🍿', image: '', enabled: true },
  { id: 'chaat', label: 'Chaat', category: 'chaat', icon: '🥙', image: '', enabled: true },
];

// Categories the admin can point a circle at (plus any category a
// product already uses — see the circles manager).
export const KNOWN_CATEGORIES = [
  { id: 'all', label: 'All products' },
  { id: 'bhel', label: 'Bhel' },
  { id: 'maggie', label: 'Maggie' },
  { id: 'snacks', label: 'Snacks' },
  { id: 'chaat', label: 'Chaat' },
  { id: 'biscuits', label: 'Biscuits' },
  { id: 'momos', label: 'Momos' },
  { id: 'cooked', label: 'All cooked food' },
  { id: 'uncooked', label: 'All packed / uncooked' },
];

const EMOJI = { all: '🍽️', bhel: '🥗', maggie: '🍜', snacks: '🍿', chaat: '🥙', biscuits: '🍪', momos: '🥟', cooked: '🥡', uncooked: '📦' };

export const emojiFor = (category) => EMOJI[category] || '🍽️';

// Saved circles from the server (or null) → the list to show.
export function withCircleDefaults(saved) {
  if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_CATEGORY_CIRCLES;
  return saved
    .filter((c) => c && c.id)
    .map((c) => {
      const category = c.category || c.id;
      return {
        id: c.id,
        label: c.label || category,
        category,
        icon: c.icon || emojiFor(category),
        image: c.image || '',
        enabled: c.enabled !== false,
      };
    });
}
