import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
  Lock,
  MapPinOff,
  Minus,
  Plus,
  ShoppingBag,
  Star,
  Truck,
} from 'lucide-react';

import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { api, resolveMediaUrl } from '../../services/api';
import { isAvailableInHostel, availableHostelsOf } from '../../utils/availability';
import { computeFees } from '../../utils/fees';
import ProductReviews from '../zuxu/ProductReviews';
import { Lightbox } from '../zuxu/ZuxuShared';
import MiniCartBar from '../cart/MiniCartBar';

const MAX_QTY = 20;

// The whole Bhook_Lgi menu for "More from Bhook_Lgi" at the bottom of
// the page. Kept for a minute so opening product after product doesn't
// reload it each time.
let menuCache = { at: 0, list: [] };

const isZuxu = (product) =>
  product?.storeId === 'store-zuxu' ||
  String(product?.categoryId || '').toLowerCase() === 'zuxu';

async function loadMenu() {
  if (Date.now() - menuCache.at < 60000 && menuCache.list.length) return menuCache.list;
  const res = await api.getProducts('all', '');
  const list = (Array.isArray(res?.data) ? res.data : []).filter((p) => !isZuxu(p));
  menuCache = { at: Date.now(), list };
  return list;
}

/*
 * Full-screen product page for Bhook_Lgi items (like food apps):
 * photo gallery, details, size, spice, extras, quantity, Add to cart,
 * delivery info and customer reviews with photos.
 */
// onSelectProduct(p): open another product (from "More from Bhook_Lgi")
export default function ProductDetailsPage({ product, onClose, onOpenCart, onSelectProduct }) {
  const { addToCart, items, feeSettings } = useCart();
  const { user } = useAuth();

  // Other items to scroll through below this one
  const [moreProducts, setMoreProducts] = useState([]);

  useEffect(() => {
    let cancelled = false;
    loadMenu()
      .then((list) => {
        if (!cancelled) setMoreProducts(list.filter((p) => p.id !== product?.id));
      })
      .catch(() => {
        // Optional section
      });
    return () => {
      cancelled = true;
    };
  }, [product?.id]);

  const variants = Array.isArray(product?.variants) ? product.variants : [];
  const addons = Array.isArray(product?.addons) ? product.addons : [];

  const images = useMemo(() => {
    const all = [...(Array.isArray(product?.images) ? product.images : []), product?.imageUrl];
    return [...new Set(all.filter((src) => typeof src === 'string' && src.trim()))];
  }, [product]);

  const [activeImage, setActiveImage] = useState(0);
  // Width ÷ height of the photo on show (frame follows it)
  // Long descriptions show 2 lines with a More button
  const [showFullDescription, setShowFullDescription] = useState(false);
  const [lightboxAt, setLightboxAt] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(variants[0] || null);
  const [spiceLevel, setSpiceLevel] = useState('spicy');
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const [rating, setRating] = useState(null);
  const reviewsRef = useRef(null);
  const touchX = useRef(0);

  if (!product) return null;

  // ---- Availability ----
  const inStock = product.isAvailable !== false;
  const inMyHostel = isAvailableInHostel(product, user?.hostel);
  const kitchenClosed = feeSettings?.kitchenOpen === false;
  const canAdd = inStock && inMyHostel;

  // ---- Live price ----
  const basePrice = Number(selectedVariant?.price ?? product.price ?? 0);
  const addonsTotal = selectedAddons.reduce((sum, a) => sum + Number(a.price || 0), 0);
  const unitPrice = basePrice + addonsTotal;
  const totalPrice = unitPrice * quantity;

  // Delivery to the customer's hostel (same rule as checkout)
  const { deliveryFee, sameHostel } = computeFees({
    settings: feeSettings,
    subtotal: Math.max(totalPrice, 1),
    hostel: user?.hostel,
    deliveryType: 'room_delivery',
    orderType: 'food',
  });

  const inCart = items
    .filter((item) => item.productId === product.id)
    .reduce((sum, item) => sum + item.quantity, 0);

  const toggleAddon = (addon) => {
    setSelectedAddons((prev) =>
      prev.some((a) => (a.id || a.name) === (addon.id || addon.name))
        ? prev.filter((a) => (a.id || a.name) !== (addon.id || addon.name))
        : [...prev, addon]
    );
  };

  const go = (delta) => {
    if (images.length < 2) return;
    setActiveImage((i) => (i + delta + images.length) % images.length);
  };

  const handleAdd = () => {
    if (!canAdd) return;
    addToCart(product, {
      variant: selectedVariant,
      spiceLevel: product.allowsSpiceCustomization ? spiceLevel : null,
      addons: selectedAddons,
      quantity,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-[90] bg-brand-cream overflow-y-auto" role="dialog" aria-modal="true" aria-label={product.name}>
      {/* ================= TOP BAR ================= */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-gray-100">
        <div className="max-w-3xl mx-auto px-3 py-2 flex items-center justify-between gap-3">
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-bold hover:bg-gray-100"
          >
            <ArrowLeft className="w-5 h-5" /> Back
          </button>
          <p className="font-black text-sm truncate">{product.name}</p>
          <button
            onClick={() => {
              onClose();
              onOpenCart?.();
            }}
            className="relative w-10 h-10 rounded-xl bg-brand-yellow flex items-center justify-center"
            aria-label="Open cart"
          >
            <ShoppingBag className="w-5 h-5" />
            {items.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-brand-black text-brand-yellow text-[10px] font-black flex items-center justify-center px-1">
                {items.reduce((s, i) => s + i.quantity, 0)}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto pb-28">
        {/* ================= PHOTO (short strip, ~28% of the screen) ================= */}
        <div className="sm:px-4 sm:pt-3">
          <div
            className="relative w-full bg-gray-100 sm:rounded-3xl overflow-hidden"
            style={{ height: 'clamp(170px, 28vh, 260px)' }}
            onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => {
              const diff = touchX.current - e.changedTouches[0].clientX;
              if (diff > 50) go(1);
              if (diff < -50) go(-1);
            }}
          >
            {images.length > 0 ? (
              <button
                type="button"
                className="block w-full h-full"
                onClick={() => setLightboxAt(activeImage)}
                aria-label="View photo full screen"
              >
                <img
                  src={resolveMediaUrl(images[activeImage])}
                  alt={product.name}
                  className={`w-full h-full object-cover ${canAdd ? '' : 'grayscale-[40%]'}`}
                />
              </button>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-6xl">🍜</div>
            )}

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => go(-1)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 shadow flex items-center justify-center"
                  aria-label="Previous photo"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 shadow flex items-center justify-center"
                  aria-label="Next photo"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                {/* Dots (tap to jump to a photo) */}
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
                  {images.map((src, i) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setActiveImage(i)}
                      aria-label={`Photo ${i + 1}`}
                      className={`h-1.5 rounded-full transition-all ${i === activeImage ? 'w-5 bg-white' : 'w-1.5 bg-white/60'}`}
                    />
                  ))}
                </div>
              </>
            )}

            {/* Status badge */}
            <div className="absolute top-2 left-2">
              {!inStock ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-black/90 px-2.5 py-0.5 text-[11px] font-black text-brand-chili">
                  <Ban className="w-3 h-3" /> Out of stock
                </span>
              ) : !inMyHostel ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-black text-gray-700">
                  <MapPinOff className="w-3 h-3" /> Not in {user?.hostel || 'your hostel'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-black text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Available
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="px-3 sm:px-4 space-y-3 mt-3">
          {/* ================= EVERYTHING TO ORDER, IN ONE CARD ================= */}
          <section className="bg-white rounded-3xl border border-gray-100 shadow-soft p-4 space-y-3.5">
            {/* Name + price */}
            <div>
              <div className="flex items-start justify-between gap-3">
                <h1 className="text-xl sm:text-2xl font-black text-brand-black leading-tight">{product.name}</h1>
                <p className="shrink-0 text-xl sm:text-2xl font-black text-brand-black leading-tight">₹{basePrice}</p>
              </div>

              {/* Small chips: rating · cooked · category */}
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {rating?.count > 0 && (
                  <button
                    type="button"
                    onClick={() => reviewsRef.current?.scrollIntoView({ behavior: 'smooth' })}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[11px] font-black text-white"
                  >
                    <Star className="w-3 h-3 fill-white" /> {rating.average}
                    <span className="font-semibold text-white/85">· {rating.count}</span>
                  </button>
                )}
                {product.isCooked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-yellow px-2 py-0.5 text-[10px] font-black">
                    <Flame className="w-3 h-3" /> Cooked fresh
                  </span>
                )}
                <span className="text-[10px] font-black uppercase tracking-wider text-brand-yellowHover">
                  {product.categoryId || 'Snack'}
                </span>
              </div>

              {product.description && (
                <p className="mt-1.5 text-[13px] leading-snug text-gray-600 whitespace-pre-line">
                  <span className={showFullDescription ? '' : 'line-clamp-2'}>{product.description}</span>
                  {product.description.length > 90 && (
                    <button
                      type="button"
                      onClick={() => setShowFullDescription((v) => !v)}
                      className="text-xs font-black text-brand-black underline decoration-dotted"
                    >
                      {showFullDescription ? 'Less' : 'More'}
                    </button>
                  )}
                </p>
              )}

              {/* One-line notices */}
              {(!inStock || (inStock && !inMyHostel) || (kitchenClosed && canAdd) || canAdd) && (
                <div className="mt-2 space-y-1">
                  {!inStock && (
                    <p className="text-[11px] font-bold text-gray-600">Out of stock right now — check back soon.</p>
                  )}
                  {inStock && !inMyHostel && (
                    <p className="text-[11px] font-bold text-gray-600">Only available in {availableHostelsOf(product).join(', ')}.</p>
                  )}
                  {kitchenClosed && canAdd && (
                    <p className="flex items-center gap-1.5 text-[11px] font-bold text-red-600">
                      <Lock className="w-3 h-3 shrink-0" /> Kitchen closed — add it now, order when it opens.
                    </p>
                  )}
                  {canAdd && (
                    <p className="flex items-center gap-1.5 text-[11px] font-bold text-gray-600">
                      <Truck className="w-3 h-3 shrink-0 text-brand-yellowHover" />
                      {deliveryFee === 0
                        ? `Free delivery to ${user?.hostel || 'your hostel'}`
                        : `Delivery ₹${deliveryFee} to ${user?.hostel || 'your hostel'}`}
                      {sameHostel && ' · chef in your hostel today 🎉'}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Size / portion (small pills) */}
            {variants.length > 1 && (
              <div>
                <h2 className="text-[11px] font-black uppercase tracking-wider text-gray-500 mb-1.5">Size</h2>
                <div className="flex flex-wrap gap-2">
                  {variants.map((variant) => {
                    const on = (selectedVariant?.id || selectedVariant?.name) === (variant.id || variant.name);
                    return (
                      <button
                        key={variant.id || variant.name}
                        type="button"
                        onClick={() => setSelectedVariant(variant)}
                        aria-pressed={on}
                        className={`rounded-full border-2 px-3.5 py-1.5 text-xs font-black transition ${
                          on ? 'border-brand-yellow bg-brand-yellow text-brand-black' : 'border-gray-200 text-gray-700 hover:border-gray-300'
                        }`}
                      >
                        {variant.name} · ₹{variant.price}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Spice (side by side) */}
            {product.allowsSpiceCustomization && (
              <div>
                <h2 className="text-[11px] font-black uppercase tracking-wider text-gray-500 mb-1.5">Spice preference</h2>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['spicy', '🌶️', 'Spicy', 'border-red-500 bg-red-50 text-red-700'],
                    ['non-spicy', '🙂', 'Non-spicy', 'border-emerald-500 bg-emerald-50 text-emerald-700'],
                  ].map(([value, emoji, label, activeClass]) => {
                    const on = spiceLevel === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setSpiceLevel(value)}
                        aria-pressed={on}
                        className={`relative flex items-center justify-center gap-2 rounded-2xl border-2 py-2.5 text-sm font-black transition ${
                          on ? activeClass : 'border-gray-200 text-gray-600 hover:border-gray-300'
                        }`}
                      >
                        <span className="text-lg leading-none">{emoji}</span>
                        {label}
                        {on && <Check className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Extras (slim rows) */}
            {addons.length > 0 && (
              <div>
                <h2 className="text-[11px] font-black uppercase tracking-wider text-gray-500 mb-1.5">Add extras (optional)</h2>
                <div className="space-y-1.5">
                  {addons.map((addon) => {
                    const on = selectedAddons.some((a) => (a.id || a.name) === (addon.id || addon.name));
                    return (
                      <button
                        key={addon.id || addon.name}
                        type="button"
                        onClick={() => toggleAddon(addon)}
                        aria-pressed={on}
                        className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                          on ? 'border-brand-yellow bg-brand-yellowLight/60' : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span className={`w-5 h-5 rounded-md flex items-center justify-center ${on ? 'bg-brand-yellow' : 'border border-gray-300'}`}>
                            {on && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </span>
                          <span className="text-sm font-bold">{addon.name}</span>
                        </span>
                        <span className="text-sm font-extrabold">+₹{addon.price}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* ================= MORE FROM BHOOK_LGI =================
              Keep scrolling to see the rest of the menu (small photos). */}
          {moreProducts.length > 0 && (
            <section className="pt-2">
              <h2 className="text-lg font-black text-brand-black mb-3">More from Bhook_Lgi 🍜</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {moreProducts.map((item) => {
                  const available = item.isAvailable !== false && isAvailableInHostel(item, user?.hostel);
                  const photo = resolveMediaUrl(item.imageUrl || item.images?.[0]) || item.imageUrl;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectProduct?.(item)}
                      className={`text-left bg-white rounded-2xl border border-gray-100 shadow-soft overflow-hidden active:scale-[0.98] transition ${
                        available ? '' : 'opacity-60'
                      }`}
                    >
                      <div className="aspect-square bg-gray-100">
                        {photo ? (
                          <img src={photo} alt={item.name} loading="lazy" className={`w-full h-full object-cover ${available ? '' : 'grayscale'}`} />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-3xl">🍜</div>
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="text-sm font-extrabold text-brand-black leading-tight line-clamp-2">{item.name}</p>
                        <p className="mt-1 text-sm font-black">
                          ₹{item.price}
                          {!available && (
                            <span className="ml-1.5 text-[10px] font-bold text-gray-500">
                              {item.isAvailable === false ? 'Out of stock' : 'Not in your hostel'}
                            </span>
                          )}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* ================= ALL REVIEWS (very bottom) =================
              The rating button at the top scrolls here. */}
          <section ref={reviewsRef} className="bg-white rounded-3xl border border-gray-100 shadow-soft overflow-hidden scroll-mt-20">
            <ProductReviews productId={product.id} onSummary={setRating} />
          </section>

        </div>
      </div>

      {/* ================= WHAT'S IN THE CART (phones) =================
          Same bar as on the menu, sitting just above "Add to cart". */}
      <MiniCartBar
        bottom="calc(76px + env(safe-area-inset-bottom, 0px))"
        onOpenCart={() => {
          onClose();
          onOpenCart?.();
        }}
      />

      {/* ================= STICKY ADD TO CART ================= */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-gray-100 shadow-[0_-6px_20px_rgba(0,0,0,0.06)]">
        <div
          className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3"
          style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
        >
          {canAdd && (
            <div className="flex items-center bg-gray-50 border border-gray-200 rounded-2xl p-1">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                className="w-9 h-9 rounded-xl flex items-center justify-center disabled:opacity-30"
                aria-label="Decrease quantity"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-7 text-center font-black">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(MAX_QTY, q + 1))}
                disabled={quantity >= MAX_QTY}
                className="w-9 h-9 rounded-xl flex items-center justify-center disabled:opacity-30"
                aria-label="Increase quantity"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          )}

          {!canAdd ? (
            <button
              type="button"
              disabled
              className="flex-1 py-3.5 rounded-2xl bg-gray-200 text-gray-500 font-black text-sm cursor-not-allowed"
            >
              {inStock ? `Not available in ${user?.hostel || 'your hostel'}` : 'Out of stock'}
            </button>
          ) : added ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCart?.();
              }}
              className="flex-1 py-3.5 px-4 rounded-2xl bg-emerald-600 text-white font-black text-sm flex items-center justify-between"
            >
              <span className="flex items-center gap-2"><Check className="w-4 h-4" /> Added · {inCart} in cart</span>
              <span className="underline">View cart</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAdd}
              className="flex-1 py-3.5 px-4 rounded-2xl bg-brand-yellow hover:bg-brand-yellowHover text-brand-black font-black text-sm shadow-yellow-glow flex items-center justify-between active:scale-[0.99]"
            >
              <span>Add to cart{inCart > 0 ? ` (${inCart} in cart)` : ''}</span>
              <span className="bg-brand-black text-brand-yellow px-2.5 py-1 rounded-xl text-xs font-black">₹{totalPrice}</span>
            </button>
          )}
        </div>
      </div>

      {lightboxAt !== null && (
        <Lightbox images={images} startIndex={lightboxAt} onClose={() => setLightboxAt(null)} />
      )}
    </div>
  );
}
