import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { api, resolveMediaUrl } from '../../services/api';
import { DEFAULT_CATEGORY_CIRCLES, withCircleDefaults } from '../../data/categoryCircles';

/*
 * Round food circles under the search bar (scroll sideways).
 * The admin adds / deletes / edits them (Admin → Banners → Food circles).
 * Tapping a circle shows the products of its category.
 * Photo shown:
 *   1. the photo the admin uploaded for that circle
 *   2. else a product photo from that category
 *   3. else the emoji
 */

const isZuxu = (p) =>
  p?.storeId === 'store-zuxu' || String(p?.categoryId || '').toLowerCase() === 'zuxu';

const photoOf = (p) => resolveMediaUrl(p?.imageUrl || p?.images?.[0]) || p?.imageUrl || '';

// Same rule as the server's category filter
function inCategory(product, category) {
  if (category === 'all') return true;
  if (category === 'cooked') return Boolean(product.isCooked);
  if (category === 'uncooked') return !product.isCooked;
  return product.categoryId === category;
}

export default function CategoryTabs({ activeCategory, onSelectCategory }) {
  const [menu, setMenu] = useState([]);
  const [circles, setCircles] = useState(DEFAULT_CATEGORY_CIRCLES);

  useEffect(() => {
    let cancelled = false;
    api.getProducts('all', '')
      .then((res) => {
        if (!cancelled && Array.isArray(res?.data)) {
          setMenu(res.data.filter((p) => !isZuxu(p) && photoOf(p)));
        }
      })
      .catch(() => {
        // Emojis are shown instead
      });
    api.getCategoryCircles()
      .then((res) => {
        if (!cancelled) setCircles(withCircleDefaults(res?.data));
      })
      .catch(() => {
        // Keep the default circles
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const shown = circles.filter((circle) => circle.enabled !== false);

  return (
    <div className="-mx-4 px-4 mb-3 overflow-x-auto no-scrollbar">
      <div className="flex gap-4 min-w-max pt-1 pb-1">
        {shown.map((circle) => {
          const isActive = activeCategory === circle.category;
          const productPhoto = photoOf(menu.find((p) => inCategory(p, circle.category)));
          const photo = (circle.image && (resolveMediaUrl(circle.image) || circle.image)) || productPhoto;

          return (
            <button
              key={circle.id}
              type="button"
              onClick={() => onSelectCategory(circle.category)}
              aria-pressed={isActive}
              className="flex w-[68px] flex-col items-center gap-1.5 active:scale-95 transition-transform"
            >
              <span className="relative">
                <span
                  className={`flex h-[64px] w-[64px] items-center justify-center overflow-hidden rounded-full bg-brand-yellowLight shadow-soft ${
                    isActive ? 'ring-[3px] ring-brand-yellow ring-offset-2 ring-offset-brand-cream' : ''
                  }`}
                >
                  {photo ? (
                    <img src={photo} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-3xl">{circle.icon}</span>
                  )}
                </span>

                {/* Tick on the chosen one */}
                {isActive && (
                  <span className="absolute -top-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-brand-yellow ring-2 ring-white">
                    <Check className="h-3 w-3 stroke-[3.5] text-brand-black" />
                  </span>
                )}
              </span>

              <span className={`text-xs leading-none truncate max-w-full ${isActive ? 'font-black text-brand-black' : 'font-semibold text-gray-600'}`}>
                {circle.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
