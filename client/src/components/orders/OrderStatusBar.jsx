import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Star, X } from 'lucide-react';
import { useOrder } from '../../context/OrderContext';
import { api, resolveMediaUrl } from '../../services/api';
import ReviewModal from '../zuxu/ReviewModal';
import { useBackStep } from '../../utils/backNavigation';

/*
 * Mobile only: pill(s) just above the bottom menu for the customer's
 * live Bhook_Lgi food orders (Zuxu orders are not shown here), with a
 * small animation for each step:
 *   in queue → preparing → ready → out for delivery → delivered
 * Several live orders → a small slideshow, each with its own Track.
 * Delivered → green pill, "Rate food" opens the review for that
 * order's food, × closes it for good (it never comes back).
 * Nothing to show → `fallback` (the cart bar). Takes no space when hidden.
 */

const LIVE = ['placed', 'accepted', 'preparing', 'ready', 'out_for_delivery'];
const SHOW_DELIVERED_FOR_MS = 6 * 60 * 60 * 1000; // 6 hours after delivery
const DISMISS_KEY = 'bhook_closed_status_orders';
const SLIDE_MS = 4000;

function readDismissed() {
  try {
    const list = JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function minutesLeft(order) {
  if (!order.etaAt) return null;
  const mins = Math.round((Date.parse(order.etaAt) - Date.now()) / 60000);
  return Number.isFinite(mins) ? mins : null;
}

// ---------- the little animations ----------

function QueueIcon() {
  return <span className="anim-queue inline-block text-xl leading-none">⏳</span>;
}

function PreparingIcon() {
  return (
    <span className="relative inline-block">
      <span className="anim-preparing inline-block text-xl leading-none">🍳</span>
      <span className="steam-particle absolute -top-2 left-1 h-1.5 w-1.5 rounded-full bg-white/80" />
      <span className="steam-particle absolute -top-2 left-3 h-1.5 w-1.5 rounded-full bg-white/70" style={{ animationDelay: '0.6s' }} />
    </span>
  );
}

function ReadyIcon() {
  return (
    <span className="relative inline-block">
      <span className="anim-ready inline-block text-xl leading-none">🍱</span>
      <span className="anim-twinkle absolute -top-2 -right-2 text-[10px]">✨</span>
      <span className="anim-twinkle-late absolute -bottom-1 -left-2 text-[9px]">✨</span>
    </span>
  );
}

function DeliveryIcon() {
  return (
    <span className="relative inline-flex items-center">
      <span className="absolute -left-2 top-2 flex flex-col gap-1">
        <span className="anim-speed block h-0.5 w-2 rounded-full bg-[#FFB800]" />
        <span className="anim-speed-late block h-0.5 w-3 rounded-full bg-[#FFB800]" />
      </span>
      <span className="anim-delivery inline-block text-xl leading-none">🛵</span>
    </span>
  );
}

// "Half Bhel, Cooked Maggie +1 more"
function itemsText(order) {
  const names = (order.items || []).map((item) => item.productName || item.name).filter(Boolean);
  if (names.length === 0) return 'Your order';
  const shown = names.slice(0, 2).join(', ');
  return names.length > 2 ? `${shown} +${names.length - 2} more` : shown;
}

function stepFor(order) {
  const mins = minutesLeft(order);
  switch (order.status) {
    case 'placed':
      return {
        Icon: QueueIcon,
        title: 'Order in queue',
        sub: `Your ${itemsText(order)} ${(order.items || []).length > 1 ? 'are' : 'is'} in queue`,
        dots: true,
      };
    case 'accepted':
    case 'preparing':
      return {
        Icon: PreparingIcon,
        title: 'Preparing your food',
        sub: mins !== null && mins > 0 ? `About ${mins} min to go` : 'The chef is on it',
      };
    case 'ready':
      return order.deliveryType === 'pickup'
        ? { Icon: ReadyIcon, title: 'Ready for pickup!', sub: 'Come and collect it — tap to call the chef' }
        : { Icon: ReadyIcon, title: 'Your order is ready!', sub: 'Packed and waiting for pickup' };
    case 'out_for_delivery':
      return { Icon: DeliveryIcon, title: 'Out for delivery', sub: `On the way to ${order.hostel || 'you'}` };
    default:
      return null;
  }
}

// "Which item do you want to rate?" (orders with several items)
function PickItemSheet({ order, reviewed, onPick, onClose }) {
  useBackStep(true, onClose);
  const items = (order.items || []).filter((item) => item.productId);

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-8 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Rate your food"
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-black">Rate your food ⭐</h3>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-gray-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-2">
          {items.map((item, index) => {
            const done = reviewed.has(`${order.id}:${item.productId}`);
            const photo = resolveMediaUrl(item.imageUrl) || item.imageUrl;
            return (
              <div key={`${item.productId}-${index}`} className="flex items-center gap-3 rounded-2xl bg-gray-50 p-2.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-yellowLight">
                  {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <span className="text-xl">🍜</span>}
                </span>
                <span className="min-w-0 flex-1 text-sm font-black truncate">{item.productName || item.name}</span>
                {done ? (
                  <span className="text-xs font-bold text-emerald-600">✓ Rated</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onPick(item)}
                    className="flex items-center gap-1 rounded-full bg-brand-yellow px-3 py-1.5 text-xs font-black"
                  >
                    <Star className="h-3.5 w-3.5" /> Rate
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function OrderStatusBar({ onOpenOrder, fallback = null }) {
  const { myOrders = [] } = useOrder() || {};
  const [dismissed, setDismissed] = useState(readDismissed);
  const [reviewed, setReviewed] = useState(() => new Set());
  const [picking, setPicking] = useState(null);      // order (several items)
  const [reviewing, setReviewing] = useState(null);  // { order, item }
  const [slide, setSlide] = useState(0);
  const touchX = useRef(0);

  // Bhook_Lgi food orders only (Zuxu has no live status pill)
  const food = myOrders
    .filter((o) => o.orderType !== 'zuxu')
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const live = food.filter((o) => LIVE.includes(o.status));

  const reviewableItems = (order) => (order.items || []).filter((item) => item.productId);
  const allRated = (order) =>
    reviewableItems(order).every((item) => reviewed.has(`${order.id}:${item.productId}`));

  const delivered = live.length === 0
    ? food.find((o) =>
        o.status === 'delivered' &&
        !dismissed.includes(o.id) &&
        Date.now() - new Date(o.deliveredAt || o.updatedAt || o.createdAt).getTime() < SHOW_DELIVERED_FOR_MS
      )
    : null;

  // What the customer already reviewed (so rated food isn't asked again)
  const loadReviewed = useCallback(async () => {
    try {
      const res = await api.getMyReviews();
      setReviewed(new Set((res.data || []).map((r) => `${r.orderId}:${r.productId}`)));
    } catch {
      // optional
    }
  }, []);

  const deliveredId = delivered?.id;
  useEffect(() => {
    if (deliveredId) loadReviewed();
  }, [deliveredId, loadReviewed]);

  // Several live orders → slideshow
  const count = live.length;
  useEffect(() => {
    if (count < 2) return undefined;
    const timer = setInterval(() => setSlide((s) => (s + 1) % count), SLIDE_MS);
    return () => clearInterval(timer);
  }, [count]);

  const closeForGood = (orderId) => {
    const next = [...dismissed, orderId].slice(-30);
    setDismissed(next);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      // Closed for this visit only
    }
  };

  const reviewPopups = (
    <>
      {picking && (
        <PickItemSheet
          order={picking}
          reviewed={reviewed}
          onClose={() => setPicking(null)}
          onPick={(item) => setReviewing({ order: picking, item })}
        />
      )}
      {reviewing && (
        <ReviewModal
          order={reviewing.order}
          item={reviewing.item}
          onClose={() => setReviewing(null)}
          onSaved={async () => {
            const order = reviewing.order;
            setReviewing(null);
            await loadReviewed();
            // Everything rated → the pill goes away for good
            const left = reviewableItems(order).filter(
              (item) => item.productId !== reviewing.item.productId && !reviewed.has(`${order.id}:${item.productId}`)
            );
            if (left.length === 0) {
              setPicking(null);
              closeForGood(order.id);
            }
          }}
        />
      )}
    </>
  );

  const wrapper = 'fixed left-0 right-0 bottom-[62px] z-40 flex justify-center px-4 sm:hidden pointer-events-none';
  // Keeps the page from hiding behind the pill (only while it shows)
  const spacer = <div className="h-16 sm:hidden" aria-hidden="true" />;

  // ---------- Delivered: green, Rate food, × ----------
  if (delivered && !allRated(delivered)) {
    const openRating = () => {
      const items = reviewableItems(delivered).filter((item) => !reviewed.has(`${delivered.id}:${item.productId}`));
      if (items.length === 1) setReviewing({ order: delivered, item: items[0] });
      else if (items.length > 1) setPicking(delivered);
      else onOpenOrder?.(delivered.id);
    };

    return (
      <>
        {spacer}
        <div className={wrapper}>
          <div className="pointer-events-auto relative w-full max-w-[360px]">
            <div className="flex w-full items-center gap-2.5 rounded-full bg-emerald-600 py-2 pl-2 pr-2 shadow-[0_8px_24px_-6px_rgba(5,150,105,0.6)]">
              <button
                type="button"
                onClick={() => onOpenOrder?.(delivered.id)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white">
                  <span className="anim-delivered inline-block text-xl leading-none">✅</span>
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-sm font-black text-white">Delivered! Enjoy 😋</span>
                  <span className="block text-[11px] font-semibold text-white/85 truncate">How was your food?</span>
                </span>
              </button>
              <button
                type="button"
                onClick={openRating}
                className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-2 text-xs font-black text-emerald-700 active:scale-95"
              >
                <Star className="h-3.5 w-3.5 fill-[#FFB800] text-[#FFB800]" /> Rate food
              </button>
            </div>

            <button
              type="button"
              onClick={() => closeForGood(delivered.id)}
              aria-label="Close"
              className="absolute -top-2 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#121212] text-white shadow-md ring-2 ring-white"
            >
              <X className="h-3.5 w-3.5 stroke-[3]" />
            </button>
          </div>
        </div>
        {reviewPopups}
      </>
    );
  }

  // ---------- Live orders (slideshow when more than one) ----------
  if (count === 0) {
    return (
      <>
        {fallback}
        {reviewPopups}
      </>
    );
  }

  const current = slide % count;

  return (
    <>
      {spacer}
      <div className={wrapper}>
        <div
          className="pointer-events-auto relative w-full max-w-[360px] overflow-hidden rounded-full shadow-[0_8px_24px_-6px_rgba(0,0,0,0.45)]"
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            const diff = touchX.current - e.changedTouches[0].clientX;
            if (diff > 40) setSlide((s) => (s + 1) % count);
            if (diff < -40) setSlide((s) => (s - 1 + count) % count);
          }}
        >
          <div className="flex transition-transform duration-500 ease-out" style={{ transform: `translateX(-${current * 100}%)` }}>
            {live.map((order, i) => {
              const step = stepFor(order);
              if (!step) return null;
              const { Icon } = step;
              return (
                <button
                  key={order.id}
                  type="button"
                  tabIndex={i === current ? 0 : -1}
                  onClick={() => onOpenOrder?.(order.id)}
                  className="flex w-full shrink-0 items-center gap-2.5 bg-[#121212] py-2 pl-2 pr-2 active:opacity-90"
                  aria-label={`${step.title}. Open order tracking`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2A2A2A]">
                    <Icon />
                  </span>
                  <span className="min-w-0 flex-1 text-left leading-tight">
                    <span className="flex items-center text-sm font-black text-white">
                      {step.title}
                      {step.dots && (
                        <span className="ml-0.5 inline-flex">
                          <span className="anim-dot">.</span>
                          <span className="anim-dot">.</span>
                          <span className="anim-dot">.</span>
                        </span>
                      )}
                    </span>
                    <span className="block text-[11px] font-semibold text-white/65 truncate">
                      {count > 1 ? `${order.orderNumber || 'Order'} · ` : ''}{step.sub}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-[#FFB800] pl-3.5 pr-2.5 py-2 text-xs font-black text-[#121212]">
                    Track <ChevronRight className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Which order (dots) */}
          {count > 1 && (
            <div className="pointer-events-none absolute bottom-1 left-1/2 flex -translate-x-1/2 gap-1">
              {live.map((order, i) => (
                <span key={order.id} className={`h-1 rounded-full bg-white transition-all ${i === current ? 'w-3 opacity-90' : 'w-1 opacity-40'}`} />
              ))}
            </div>
          )}
        </div>
      </div>
      {reviewPopups}
    </>
  );
}
