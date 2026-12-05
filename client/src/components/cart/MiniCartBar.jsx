import { ChevronRight } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { resolveMediaUrl } from '../../services/api';

/*
 * Mobile only: a small rounded pill just above the bottom menu
 * (Home · Menu · Zuxu · Orders · Cart) showing what is in the cart —
 * including items added on an earlier visit (the cart is saved on the
 * phone). Tap it to open the cart.
 */
export default function MiniCartBar({ onOpenCart }) {
  const { items, itemsCount, subtotal } = useCart();

  if (!items.length) return null;

  // Newest additions first
  const shown = [...items].reverse().slice(0, 3);
  const extra = items.length - shown.length;

  return (
    <>
    {/* Keeps the page from hiding behind the bar (only while it shows) */}
    <div className="h-16 sm:hidden" aria-hidden="true" />
    <div className="fixed left-0 right-0 bottom-[62px] z-40 flex justify-center px-4 sm:hidden pointer-events-none">
      <button
        type="button"
        onClick={onOpenCart}
        className="pointer-events-auto w-full max-w-[360px] flex items-center justify-between gap-2.5 rounded-full bg-[#121212] pl-2 pr-2 py-2 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.45)] active:scale-95 transition"
        aria-label={`Open cart: ${itemsCount} items, ₹${subtotal}`}
      >
        {/* Item photos */}
        <span className="flex -space-x-2.5 shrink-0">
          {shown.map((item) => {
            const src = resolveMediaUrl(item.imageUrl) || item.imageUrl;
            return (
              <span
                key={item.cartItemId}
                className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#121212] bg-white flex items-center justify-center"
              >
                {src ? (
                  <img src={src} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-base">🍜</span>
                )}
              </span>
            );
          })}
          {extra > 0 && (
            <span className="w-10 h-10 rounded-full border-2 border-[#121212] bg-brand-yellow text-[#121212] text-xs font-black flex items-center justify-center">
              +{extra}
            </span>
          )}
        </span>

        <span className="flex-1 text-left text-sm font-black text-white whitespace-nowrap">
          {itemsCount} item{itemsCount === 1 ? '' : 's'} · ₹{subtotal}
        </span>

        <span className="flex items-center gap-0.5 rounded-full bg-brand-yellow text-[#121212] pl-3.5 pr-2.5 py-2 text-xs font-black whitespace-nowrap">
          View Cart <ChevronRight className="w-3.5 h-3.5 stroke-[3]" />
        </span>
      </button>
    </div>
    </>
  );
}
