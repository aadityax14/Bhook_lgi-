
import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clock, Phone, MapPin, ArrowLeft, Star } from 'lucide-react';
import { useOrder } from '../../context/OrderContext';
import { api } from '../../services/api';
import PromoCarousel from './PromoCarousel';
import ReviewModal from '../zuxu/ReviewModal';
import { PhotoStrip, formatDate } from '../zuxu/ZuxuShared';

// Zuxu handmade orders follow their own steps.
const ZUXU_STAGES = [
  {
    key: 'placed',
    title: 'Order Placed',
    desc: 'Sent to Zuxu',
    icon: '📝'
  },
  {
    key: 'accepted',
    title: 'Accepted',
    desc: 'Zuxu is making your order with love',
    icon: '🎀'
  },
  {
    key: 'ready_to_dispatch',
    title: 'Ready to Dispatch',
    desc: 'Packed and ready to be sent out',
    icon: '📦'
  },
  {
    key: 'out_for_delivery',
    title: 'Out for Delivery',
    desc: 'On the way to you',
    icon: '🛵'
  },
  {
    key: 'delivered',
    title: 'Delivered',
    desc: 'Hope you love it!',
    icon: '🎁'
  }
];

// Extras are saved as { name, price } (older orders: plain names).
const addonNames = (addons) =>
  (addons || []).map((a) => (typeof a === 'string' ? a : a?.name)).filter(Boolean);

const STAGES = [
  {
    key: 'placed',
    title: 'Order Placed',
    desc: 'Sent to hostel kitchen',
    icon: '📝'
  },
  {
    key: 'accepted',
    title: 'Order Accepted',
    desc: 'Confirmed by kitchen manager',
    icon: '🔥'
  },
  {
    key: 'preparing',
    title: 'Preparing Food',
    desc: 'Cooking spicy Bhel & Maggie',
    icon: '🍜'
  },
  {
    key: 'ready',
    title: 'Food Ready',
    desc: 'Freshly packed in kitchen',
    icon: '🍱'
  },
  {
    key: 'out_for_delivery',
    title: 'Out for Delivery',
    desc: 'Delivery partner on the way',
    icon: '🛵'
  },
  {
    key: 'delivered',
    title: 'Delivered',
    desc: 'Enjoy your cravings!',
    icon: '🎉'
  }
];

// Estimated time for a food order. It starts only when the kitchen
// accepts, using the time the admin set on the products.
function foodEtaText(order) {
  if (order.status === 'cancelled') return 'Cancelled';
  if (order.status === 'placed') return 'After the kitchen accepts';
  if (!order.etaAt) return 'Kitchen accepted ✓';

  const at = new Date(order.etaAt);
  const clock = at.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  const minsLeft = Math.round((at.getTime() - Date.now()) / 60000);

  if (minsLeft <= 0) return `Any minute now (by ${clock})`;
  return `~${minsLeft} min · by ${clock}`;
}

export default function OrderTrackingView({
  onBackToMenu,
  onOpenAllOrders,
  onExploreZuxu,
  onWorkWithUs
}) {
  const { activeOrder, fetchOrders } = useOrder();

  // Customer cancels (only before the order is accepted; the server
  // checks again in case it was accepted a moment ago).
  const [cancelling, setCancelling] = useState(false);

  const handleCancelOrder = async () => {
    if (!activeOrder) return;
    if (!window.confirm(`Cancel order ${activeOrder.orderNumber || ''}?`)) return;
    try {
      setCancelling(true);
      await api.cancelMyOrder(activeOrder.id);
      await fetchOrders();
    } catch (err) {
      window.alert(err.message || 'Could not cancel the order.');
      await fetchOrders();
    } finally {
      setCancelling(false);
    }
  };

  // Promo carousel button → open what the admin chose for that slide
  const handlePromoAction = (slide) => {
    if (slide.action === 'menu') onBackToMenu?.();
    else if (slide.action === 'zuxu') onExploreZuxu?.();
    else if (slide.action === 'work') onWorkWithUs?.();
    else if (slide.action === 'link' && slide.link?.startsWith('https://')) {
      window.open(slide.link, '_blank', 'noopener,noreferrer');
    }
  };

  // Refresh order status
  useEffect(() => {
    fetchOrders();

    const interval = setInterval(fetchOrders, 2500);

    return () => clearInterval(interval);
  }, [fetchOrders]);

  // Zuxu reviews (after delivery)
  const [reviewed, setReviewed] = useState(new Set());
  const [reviewItem, setReviewItem] = useState(null);

  const isZuxuOrder = activeOrder?.orderType === 'zuxu';
  // Any delivered order (food or Zuxu) can be rated & reviewed.
  const canReview = activeOrder?.status === 'delivered';

  const loadMyReviews = useCallback(async () => {
    try {
      const res = await api.getMyReviews();
      setReviewed(new Set((res.data || []).map((r) => `${r.orderId}:${r.productId}`)));
    } catch {
      // Reviews are optional
    }
  }, []);

  useEffect(() => {
    if (canReview) loadMyReviews();
  }, [canReview, loadMyReviews]);

  if (!activeOrder) {
    return (
      <div className="text-center py-16 px-4">

        <div className="w-16 h-16 bg-brand-yellowLight rounded-full flex items-center justify-center mx-auto mb-3 text-2xl">
          📦
        </div>

        <h3 className="text-base font-black text-brand-black mb-1">
          No Active Order
        </h3>

        <p className="text-xs text-gray-500 mb-4">
          You haven't placed any order yet.
        </p>

        <button
          onClick={onBackToMenu}
          className="px-5 py-2.5 bg-brand-yellow text-brand-black font-extrabold text-xs rounded-2xl shadow-yellow-glow"
        >
          Order Food Now
        </button>

      </div>
    );
  }

  // Pickup: no delivery step; the last step is "Collected"
  const isPickupOrder = activeOrder.deliveryType === 'pickup';
  const stages = isZuxuOrder
    ? ZUXU_STAGES
    : isPickupOrder
    ? STAGES.filter((s) => s.key !== 'out_for_delivery').map((s) =>
        s.key === 'ready'
          ? { ...s, title: 'Ready for Pickup', desc: 'Packed — come and collect it' }
          : s.key === 'delivered'
          ? { ...s, title: 'Collected', desc: 'Enjoy your cravings!' }
          : s
      )
    : STAGES;

  // Chef to call (pickup orders: to ask where to collect)
  const chefName = activeOrder.cookedByName || activeOrder.assignedChefName || '';
  const chefPhone = activeOrder.cookedByPhone || activeOrder.assignedChefPhone || '';

  const currentStageIndex = stages.findIndex(
    stage => stage.key === activeOrder.status
  );

  const activeStage = stages[currentStageIndex] || stages[0];

  const isDelivered = activeOrder.status === 'delivered';
  const isCancelled = activeOrder.status === 'cancelled';

  return (
    <div className="max-w-2xl mx-auto space-y-5 pb-16">

      {/* TOP NAVIGATION */}
      <div className="flex items-center justify-between">

        <button
          onClick={onBackToMenu}
          className="flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-brand-black"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Menu
        </button>

        <button
          onClick={onOpenAllOrders}
          className="text-xs font-extrabold text-brand-black bg-white px-3 py-1.5 rounded-xl border border-gray-200"
        >
          View All Orders
        </button>

      </div>

      {/* PROMO CAROUSEL — offers set by the admin (Admin → Banners) */}
      <PromoCarousel onAction={handlePromoAction} />

      {/* LIVE ORDER STATUS */}
      <div className="bg-brand-black text-white rounded-3xl p-6 shadow-xl relative overflow-hidden min-h-[220px]">

        <div className="absolute top-0 right-0 w-48 h-48 bg-brand-yellow/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">

          <div className="flex items-center justify-between text-xs font-bold text-gray-400 mb-4">

            <span>ORDER {activeOrder.orderNumber}</span>

            <span className="flex items-center gap-1 text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              Live Tracking
            </span>

          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-brand-yellow flex items-center gap-2">

            <span>{activeStage.icon}</span>

            {isCancelled
              ? 'Order Cancelled'
              : activeStage.title}

          </h2>

          <p className="mt-2 text-xs sm:text-sm text-gray-300 font-medium">

            {isCancelled
              ? 'This order was cancelled by the kitchen or customer.'
              : isDelivered
              ? isZuxuOrder
                ? 'Your Zuxu order has been delivered! Rate it below 💛'
                : 'Your Bhook_Lgi food has been delivered! Enjoy — and rate it below 😋'
              : activeStage.desc}

          </p>

          {/* DELIVERY DETAILS */}
          <div className="mt-5 pt-4 border-t border-gray-800 flex flex-wrap justify-between gap-4 text-xs">

            <div className="flex items-center gap-2">

              <div className="p-2 rounded-xl bg-gray-800 text-brand-yellow">
                <MapPin className="w-4 h-4" />
              </div>

              <div>

                <div className="text-[10px] text-gray-400 font-bold uppercase">
                  Destination
                </div>

                <div className="font-extrabold text-white">
                  {activeOrder.hostel}, Room {activeOrder.roomNumber}
                </div>

              </div>
            </div>

            <div className="flex items-center gap-2">

              <div className="p-2 rounded-xl bg-gray-800 text-brand-yellow">
                <Clock className="w-4 h-4" />
              </div>

              <div>

                <div className="text-[10px] text-gray-400 font-bold uppercase">
                  {isZuxuOrder ? 'Est. Delivery' : 'Est. Arrival'}
                </div>

                <div className="font-extrabold text-white">
                  {isDelivered
                    ? 'Delivered 🎉'
                    : isZuxuOrder
                    ? activeOrder.estimatedDeliveryDate
                      ? `By ${formatDate(activeOrder.estimatedDeliveryDate)}`
                      : 'In a few days'
                    : foodEtaText(activeOrder)}
                </div>

              </div>
            </div>

          </div>

        </div>
      </div>

      {/* ORDER PROGRESS TIMELINE */}
      <div className="bg-white rounded-3xl p-6 shadow-soft border border-gray-100">

        <h3 className="text-xs font-black uppercase tracking-wider text-gray-400 mb-5">
          Order Progress Timeline
        </h3>

        <div className="relative pl-3 space-y-6">

          <div className="absolute left-[23px] top-3 bottom-3 w-0.5 bg-gray-200" />

          {stages.map((stage, idx) => {

            const isCompleted = currentStageIndex > idx;
            const isCurrent = currentStageIndex === idx;

            return (
              <div
                key={stage.key}
                className="relative flex items-start gap-4"
              >

                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 z-10 transition-all ${
                    isCompleted
                      ? 'bg-brand-yellow text-brand-black font-black text-xs ring-4 ring-brand-yellowLight'
                      : isCurrent
                      ? 'bg-brand-yellow text-brand-black ring-4 ring-brand-yellow/40 animate-pulse-glow shadow-yellow-glow'
                      : 'bg-gray-100 border border-gray-300 text-gray-300'
                  }`}
                >

                  {isCompleted ? (
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  ) : isCurrent ? (
                    <span className="w-2.5 h-2.5 rounded-full bg-brand-black" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-300" />
                  )}

                </div>

                <div
                  className={`flex-1 transition-all ${
                    isCurrent
                      ? 'p-3 rounded-2xl bg-brand-yellowLight/70 border border-brand-yellow/40 -mt-2 shadow-xs'
                      : 'pt-0.5'
                  }`}
                >

                  <div className="flex items-center justify-between">

                    <span
                      className={`text-sm ${
                        isCurrent
                          ? 'font-black text-brand-black flex items-center gap-1.5'
                          : isCompleted
                          ? 'font-extrabold text-brand-black'
                          : 'font-semibold text-gray-400'
                      }`}
                    >
                      <span>{stage.title}</span>

                      {isCurrent && (
                        <span>{stage.icon}</span>
                      )}

                    </span>

                    {isCurrent && (
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-brand-yellow text-brand-black">
                        Current
                      </span>
                    )}

                  </div>

                  <p
                    className={`text-xs mt-0.5 ${
                      isCurrent
                        ? 'text-brand-black/80 font-medium'
                        : 'text-gray-400'
                    }`}
                  >
                    {stage.desc}
                  </p>

                </div>

              </div>
            );
          })}

        </div>
      </div>

      {/* ORDER ITEM DETAILS */}
      <div className="bg-white rounded-3xl p-6 shadow-soft border border-gray-100 space-y-4">

        <h3 className="text-xs font-black uppercase tracking-wider text-gray-400">
          Items in this Order
        </h3>

        <div className="divide-y divide-gray-100 space-y-2">

          {activeOrder.items?.map((item, i) => {
            const extras = addonNames(item.addons);
            const alreadyReviewed = reviewed.has(`${activeOrder.id}:${item.productId}`);

            return (
              <div key={i} className="pt-2 space-y-2">
                <div className="flex items-center justify-between text-xs">

                  <div>

                    <div className="font-extrabold text-brand-black">
                      {item.quantity}x {item.productName || item.name}
                    </div>

                    <div className="text-[11px] text-gray-500">

                      {item.variant && (
                        <span>{item.variant} • </span>
                      )}

                      {item.spiceLevel && (
                        <span>
                          {item.spiceLevel === 'spicy'
                            ? '🌶️ Spicy'
                            : '🙂 Non-Spicy'}
                        </span>
                      )}

                      {extras.length > 0 && (
                        <span> • +{extras.join(', ')}</span>
                      )}

                    </div>

                    {item.customization?.description && (
                      <p className="mt-1 text-[11px] text-gray-600">“{item.customization.description}”</p>
                    )}

                    {item.customization?.customerNote && (
                      <p className="mt-1 text-[11px] text-gray-600">Note: {item.customization.customerNote}</p>
                    )}

                  </div>

                  <div className="font-black text-brand-black">
                    ₹{item.itemTotal || item.priceAtOrder * item.quantity}
                  </div>

                </div>

                {/* Reference photos of a custom order */}
                {item.images?.length > 0 && <PhotoStrip images={item.images} size="w-12 h-12" />}

                {/* Rate & review (Zuxu, after delivery, catalogue products) */}
                {canReview && item.productId && (
                  alreadyReviewed ? (
                    <p className="text-[11px] font-bold text-emerald-600">✓ You reviewed this — thank you!</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReviewItem(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-pink-50 border border-pink-100 px-3 py-1.5 text-[11px] font-black text-pink-700 hover:bg-pink-100"
                    >
                      <Star className="w-3.5 h-3.5" /> Rate & add photos
                    </button>
                  )
                )}
              </div>
            );
          })}

        </div>

        {/* TOTAL SUMMARY */}
        <div className="pt-3 border-t border-gray-100 space-y-1.5 text-xs">

          <div className="flex justify-between text-gray-500">
            <span>Subtotal</span>

            <span className="font-bold text-gray-800">
              ₹{activeOrder.subtotal}
            </span>
          </div>

          <div className="flex justify-between text-gray-500">
            <span>Delivery & Packaging</span>

            <span className="font-bold text-gray-800">
              ₹{(activeOrder.deliveryFee || 0) + (activeOrder.packagingFee || 0)}
            </span>
          </div>

          <div className="pt-2 border-t border-gray-100 flex justify-between text-sm font-black text-brand-black">

            <span>Total Amount Paid/COD</span>

            <span className="text-base text-brand-black">
              ₹{activeOrder.total}
            </span>

          </div>

        </div>

        {/* DELIVERY NOTE */}
        {activeOrder.deliveryNotes && (
          <div className="p-3 rounded-2xl bg-gray-50 border border-gray-100 text-xs text-gray-600">
            <span className="font-bold text-gray-800">Note: </span>
            "{activeOrder.deliveryNotes}"
          </div>
        )}

        {/* PICKUP: call the chef to ask where to collect */}
        {isPickupOrder && !['delivered', 'cancelled'].includes(activeOrder.status) && (
          <div className="pt-2">
            {chefPhone ? (
              <>
                <a
                  href={`tel:${chefPhone}`}
                  className="w-full py-3.5 bg-purple-600 hover:bg-purple-700 text-white font-black text-sm rounded-2xl flex items-center justify-center gap-2 transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span>
                    Call chef {chefName ? chefName.split(' ')[0] : ''} · {chefPhone}
                  </span>
                </a>
                <p className="mt-1.5 text-center text-[11px] text-gray-500">
                  🏃 Pickup order — call to ask where to collect it
                </p>
              </>
            ) : (
              <p className="rounded-2xl bg-purple-50 border border-purple-100 px-4 py-3 text-center text-xs font-bold text-purple-700">
                🏃 Pickup order — the chef's number shows here once your order is accepted
              </p>
            )}
          </div>
        )}

        {/* CALL THE DELIVERY PARTNER — only while it's on the way, with
            the number they gave when they joined (no demo numbers). */}
        {activeOrder.status === 'out_for_delivery' && activeOrder.deliveryPartnerPhone && (
          <div className="pt-2">
            <a
              href={`tel:${activeOrder.deliveryPartnerPhone}`}
              className="w-full py-3.5 bg-green-600 hover:bg-green-700 text-white font-black text-sm rounded-2xl flex items-center justify-center gap-2 transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span>
                Call {activeOrder.deliveryPartnerName ? activeOrder.deliveryPartnerName.split(' ')[0] : 'delivery partner'}
                {' '}· {activeOrder.deliveryPartnerPhone}
              </span>
            </a>
            <p className="mt-1.5 text-center text-[11px] text-gray-500">Your delivery partner is on the way 🛵</p>
          </div>
        )}

      </div>

      {/* CANCEL (very bottom) — only while the order is still waiting
          to be accepted; the server checks again. */}
      {activeOrder.status === 'placed' && (
        <button
          type="button"
          disabled={cancelling}
          onClick={handleCancelOrder}
          className="w-full rounded-2xl border border-red-200 bg-white py-3 text-sm font-black text-red-600 hover:bg-red-50 disabled:opacity-50"
        >
          {cancelling ? 'Cancelling…' : 'Cancel order'}
        </button>
      )}

      {reviewItem && (
        <ReviewModal
          order={activeOrder}
          item={reviewItem}
          onClose={() => setReviewItem(null)}
          onSaved={async () => {
            setReviewItem(null);
            await loadMyReviews();
          }}
        />
      )}

    </div>
  );
}
