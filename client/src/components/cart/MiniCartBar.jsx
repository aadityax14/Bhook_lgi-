import { ChevronRight } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { resolveMediaUrl } from '../../services/api';

/*
 * Mobile only: a small rounded pill just above the bottom menu
 * (Home · Menu · Zuxu · Orders · Cart) showing what is in the cart —
 * including items added on an earlier visit (the cart is saved on the
 * phone). Tap it to open the cart.
 */
// bottom: how far from the bottom of the screen it sits (default: just
// above the bottom menu; the product page puts it above "Add to cart").
export default function MiniCartBar({ onOpenCart, bottom = '62px' }) {
  const { items, itemsCount, subtotal } = useCart();

  if (!items.length) return null;

  // Newest additions first. At most 2 photos + a "+N" bubble, so the
  // bar never grows wider than a small phone screen.
  const shown = [...items].reverse().slice(0, 2);
  const extra = items.length - shown.length;

  return (
    <>
    {/* Keeps the page from hiding behind the bar (only while it shows) */}
    <div className="h-16 sm:hidden" aria-hidden="true" />
    <div className="fixed left-0 right-0 z-40 flex justify-center px-4 sm:hidden pointer-events-none" style={{ bottom }}>
      <button
        type="button"
        onClick={onOpenCart}
        className="pointer-events-auto w-full max-w-[360px] min-w-0 overflow-hidden flex items-center justify-between gap-2 rounded-full bg-[#121212] pl-2 pr-2 py-2 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.45)] active:scale-95 transition"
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
              +{extra > 99 ? 99 : extra}
            </span>
          )}
        </span>

        {/* Can shrink and shorten itself ("…") on narrow phones */}
        <span className="min-w-0 flex-1 truncate text-left text-sm font-black text-white">
          {itemsCount} item{itemsCount === 1 ? '' : 's'} · ₹{subtotal}
        </span>

        <span className="shrink-0 flex items-center gap-0.5 rounded-full bg-brand-yellow text-[#121212] pl-3 pr-2 py-2 text-xs font-black whitespace-nowrap">
          View Cart <ChevronRight className="w-3.5 h-3.5 stroke-[3]" />
        </span>
      </button>
    </div>
    </>
  );
}
