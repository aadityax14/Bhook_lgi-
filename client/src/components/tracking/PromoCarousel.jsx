import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { api, resolveMediaUrl } from '../../services/api';
import {
  DEFAULT_TRACKING_SLIDES,
  PROMO_THEMES,
  isSlideLive,
  normalizeTrackingSlides,
} from '../../data/trackingAd';

const AUTO_MS = 4500;      // next slide every 4.5 s
const RESUME_MS = 6000;    // after a swipe / touch, wait before auto again

/*
 * Promo carousel at the top of the order-tracking page.
 * Slides come from the admin (Admin → Banners → Track Order Promos);
 * expired / hidden slides are skipped. Auto-slides, swipes, pauses
 * while touched or while the page is in the background.
 *
 * onAction(slide): the slide's button was tapped.
 */
export default function PromoCarousel({ onAction }) {
  const [allSlides, setAllSlides] = useState(DEFAULT_TRACKING_SLIDES);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [brokenImages, setBrokenImages] = useState(() => new Set());
  const touchX = useRef(0);
  const resumeTimer = useRef(null);

  useEffect(() => {
    let cancelled = false;
    api.getTrackingAd()
      .then((res) => {
        if (!cancelled) setAllSlides(normalizeTrackingSlides(res?.data));
      })
      .catch(() => {
        // Keep the default slides
      });
    return () => {
      cancelled = true;
      clearTimeout(resumeTimer.current);
    };
  }, []);

  const slides = useMemo(() => allSlides.filter((slide) => isSlideLive(slide)), [allSlides]);
  const count = slides.length;
  const current = count ? index % count : 0;

  // Auto-slide (not while touched, not while the tab is hidden)
  useEffect(() => {
    if (count < 2 || paused) return undefined;
    const timer = setInterval(() => {
      if (document.hidden) return;
      setIndex((i) => (i + 1) % count);
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;

  const pauseThenResume = () => {
    setPaused(true);
    clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => setPaused(false), RESUME_MS);
  };

  const goTo = (next) => {
    setIndex((next + count) % count);
    pauseThenResume();
  };

  return (
    <section
      className="relative overflow-hidden rounded-3xl shadow-card-lift"
      style={{ height: 'clamp(150px, 24vh, 210px)' }}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
        setPaused(true);
        clearTimeout(resumeTimer.current);
      }}
      onTouchEnd={(e) => {
        const diff = touchX.current - e.changedTouches[0].clientX;
        if (diff > 40) goTo(current + 1);
        else if (diff < -40) goTo(current - 1);
        else pauseThenResume();
      }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Offers from Bhook_Lgi"
    >
      {/* Slides track */}
      <div
        className="flex h-full transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${current * 100}%)` }}
      >
        {slides.map((slide, i) => {
          const theme = PROMO_THEMES[slide.theme] || PROMO_THEMES.yellow;
          const src = slide.image ? resolveMediaUrl(slide.image) || slide.image : '';
          const showImage = src && !brokenImages.has(slide.id);
          const isLogo = slide.image === '/zuxu.png';
          const visible = i === current;

          // Whole-banner picture uploaded by the admin: the photo fills
          // the slide; tapping it does what the button would do.
          if (slide.layout === 'full' && showImage) {
            const clickable = slide.action !== 'none';
            return (
              <button
                key={slide.id}
                type="button"
                tabIndex={visible && clickable ? 0 : -1}
                disabled={!clickable}
                onClick={() => onAction?.(slide)}
                aria-hidden={!visible}
                aria-label={slide.title || 'Offer'}
                className={`relative h-full w-full shrink-0 bg-gradient-to-br ${theme.card} ${clickable ? '' : 'cursor-default'}`}
              >
                <img
                  src={src}
                  alt={slide.title || ''}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  onError={() => setBrokenImages((set) => new Set(set).add(slide.id))}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </button>
            );
          }

          return (
            <div
              key={slide.id}
              className={`relative h-full w-full shrink-0 bg-gradient-to-br ${theme.card}`}
              aria-hidden={!visible}
            >
              {/* Soft background shapes */}
              <div className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/25 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-black/5 blur-2xl" />

              <div className="relative flex h-full items-center gap-2 pl-4 pr-2 sm:pl-7 sm:pr-5">
                {/* Text */}
                <div key={visible ? `in-${slide.id}` : slide.id} className={`min-w-0 flex-1 ${visible ? 'animate-promo-in' : ''}`}>
                  {slide.badge && (
                    <span className={`mb-1.5 inline-block rounded-full px-2 py-0.5 text-[8px] font-black tracking-wider sm:text-[10px] ${theme.badge}`}>
                      {slide.badge}
                    </span>
                  )}
                  <h2 className={`text-lg font-black leading-tight sm:text-2xl ${theme.text}`}>
                    {slide.title}
                  </h2>
                  {slide.subtitle && (
                    <p className={`mt-1 text-[11px] font-semibold leading-snug line-clamp-2 sm:text-sm ${theme.sub}`}>
                      {slide.subtitle}
                    </p>
                  )}
                  {slide.action !== 'none' && slide.buttonText && (
                    <button
                      type="button"
                      tabIndex={visible ? 0 : -1}
                      onClick={() => onAction?.(slide)}
                      className={`mt-2.5 inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-[11px] font-black shadow-md transition active:scale-95 hover:scale-105 ${theme.button}`}
                    >
                      {slide.buttonText} <ArrowRight className="h-3.5 w-3.5 stroke-[3]" />
                    </button>
                  )}
                </div>

                {/* Artwork (photo, or emoji if none / it fails to load) */}
                <div className="relative flex h-full w-[40%] shrink-0 items-center justify-center">
                  <div className="absolute h-24 w-24 rounded-full bg-white/35 blur-xl sm:h-32 sm:w-32" />
                  {showImage ? (
                    <img
                      src={src}
                      alt=""
                      loading={i === 0 ? 'eager' : 'lazy'}
                      onError={() => setBrokenImages((set) => new Set(set).add(slide.id))}
                      className={`relative max-h-[72%] w-full rounded-3xl drop-shadow-xl animate-floaty ${
                        isLogo ? 'object-contain' : 'aspect-square object-cover border-4 border-white/70'
                      }`}
                    />
                  ) : (
                    <span className="relative text-[56px] leading-none drop-shadow-xl animate-floaty sm:text-[72px]">
                      {slide.emoji}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Dots */}
      {count > 1 && (
        <div className="absolute bottom-2 left-4 flex gap-1.5 sm:left-7">
          {slides.map((slide, i) => {
            const theme = PROMO_THEMES[slides[current].theme] || PROMO_THEMES.yellow;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Show offer ${i + 1}`}
                aria-current={i === current ? 'true' : undefined}
                className={`h-1.5 rounded-full transition-all ${theme.dot} ${i === current ? 'w-6 opacity-100' : 'w-1.5 opacity-35'}`}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
