
import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Zap,
  ArrowUpRight,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../../services/api';

const DEFAULT_SLIDES = [
  {
    id: 'bhook',
    title: 'Bhook_Lgi',
    subtitle: 'Your hostel cravings, delivered fresh!',
    badge: 'HOSTEL EXPRESS DELIVERY',
    buttonText: 'Explore Snacks',
    background: 'from-[#FFB800] via-[#FFC928] to-[#F59E0B]',
    emoji: '🍜',
    image: '',
    link: '',
    enabled: true,
  },
  {
    id: 'zuxu',
    title: 'Zuxu',
    subtitle: 'Handmade gifts, made with love.',
    badge: 'UNIQUE HANDMADE GIFTS',
    buttonText: 'Explore Zuxu',
    background: 'from-[#F8B4C8] via-[#F7D2DC] to-[#E9A3BB]',
    emoji: '🎀',
    image: '/zuxu.png',
    link: '',
    enabled: true,
  },
  {
    id: 'advertisement',
    title: 'Your Ad Here',
    subtitle: 'Promote your brand to the campus community.',
    badge: 'CAMPUS ADVERTISEMENT',
    buttonText: 'Advertise With Us',
    background: 'from-[#171717] via-[#292929] to-[#404040]',
    emoji: '📢',
    image: '',
    link: '',
    enabled: true,
  },
];

export default function HeroBanner({ onExploreZuxu }) {
  const [slides, setSlides] = useState(DEFAULT_SLIDES);
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef(0);

  const visibleSlides = slides.filter(
    (slide) => slide.enabled !== false
  );

  // Load the banners the admin published (same for every customer).
  useEffect(() => {
    let cancelled = false;

    api.getBanners()
      .then((res) => {
        if (!cancelled && Array.isArray(res.data) && res.data.length > 0) {
          setSlides(res.data);
        }
      })
      .catch((error) => {
        console.warn('Could not load homepage banners:', error.message);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Automatically change slide every four seconds.
  useEffect(() => {
    if (visibleSlides.length < 2) return undefined;

    const timer = setInterval(() => {
      setActiveIndex((current) => (current + 1) % visibleSlides.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [visibleSlides.length]);

  // Keep active slide index valid.
  useEffect(() => {
    if (activeIndex >= visibleSlides.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, visibleSlides.length]);

  const goTo = (index) => {
    if (!visibleSlides.length) return;

    setActiveIndex(
      (index + visibleSlides.length) % visibleSlides.length
    );
  };

  // Mobile swipe support.
  const handleTouchStart = (event) => {
    touchStartX.current = event.touches[0].clientX;
  };

  const handleTouchEnd = (event) => {
    const difference =
      touchStartX.current - event.changedTouches[0].clientX;

    if (difference > 50) {
      goTo(activeIndex + 1);
    }

    if (difference < -50) {
      goTo(activeIndex - 1);
    }
  };

  if (!visibleSlides.length) return null;

  const slide = visibleSlides[activeIndex] || visibleSlides[0];

  // A photo the admin uploaded is shown as a full-width banner.
  const isPhotoBanner = String(slide.image || '').startsWith('/api/uploads/');
  const lightText = isPhotoBanner || slide.id === 'advertisement';

  // Handle slide button clicks.
  const handleSlideClick = () => {
    const slideId = String(slide.id || '').toLowerCase().trim();
    const title = String(slide.title || '').toLowerCase().trim();
    const buttonText = String(slide.buttonText || '')
      .toLowerCase()
      .trim();

    // Zuxu: open the internal Zuxu Store.
    // Do not redirect to /zuxu or reload the page.
    if (
      slideId === 'zuxu' ||
      title === 'zuxu' ||
      buttonText.includes('explore zuxu') ||
      slide.link === '/zuxu'
    ) {
      if (typeof onExploreZuxu === 'function') {
        onExploreZuxu();
      } else {
        console.error(
          'Zuxu navigation callback is missing. Pass onExploreZuxu from App.js.'
        );
      }

      return;
    }

    // Advertisement slide.
    if (
      slideId === 'advertisement' ||
      buttonText.includes('advertise')
    ) {
      window.alert(
        'Interested in advertising with Bhook_Lgi?\n\nPlease contact the Bhook_Lgi admin for details.'
      );

      return;
    }

    // Open custom links for other slides.
    // (The server only allows "/..." app paths and https:// links.)
    if (slide.link) {
      if (slide.link.startsWith('/')) {
        // "/menu" and "/" are this page already.
        if (slide.link !== '/menu' && slide.link !== '/') {
          window.location.href = slide.link;
        }
      } else if (slide.link.startsWith('https://')) {
        window.open(
          slide.link,
          '_blank',
          'noopener,noreferrer'
        );
      }
    }
  };

  return (
    <section
      className="relative mb-4 overflow-hidden rounded-3xl shadow-card-lift"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div
        className={`relative min-h-[140px] sm:min-h-[190px] bg-gradient-to-br ${
          slide.background || 'from-[#FFB800] to-[#F59E0B]'
        } text-black transition-all duration-500`}
      >
        {/* Admin-uploaded banner photo fills the whole banner */}
        {isPhotoBanner && (
          <>
            <img
              src={resolveMediaUrl(slide.image)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/40 to-transparent" />
          </>
        )}

        {/* Background decorative circles */}
        {!isPhotoBanner && (
          <>
            <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full bg-white/15 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-24 -left-12 h-64 w-64 rounded-full bg-black/5 blur-2xl" />
          </>
        )}

        <div className="relative z-10 flex min-h-[140px] items-center justify-between gap-3 px-5 py-4 sm:min-h-[190px] sm:px-10 sm:py-6">
          {/* Slide content */}
          <div className={isPhotoBanner ? 'max-w-[85%]' : 'max-w-[68%]'}>
            {slide.badge && (
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-black px-2.5 py-1 text-[9px] font-black tracking-wider text-[#FFB800] sm:mb-3 sm:text-xs">
                <Zap size={11} fill="currentColor" />
                {slide.badge}
              </div>
            )}

            <h2
              className={`text-2xl font-black leading-tight sm:text-4xl ${
                lightText
                  ? 'text-white'
                  : 'text-black'
              }`}
            >
              {slide.title}
            </h2>

            <p
              className={`mt-1 max-w-sm text-xs font-semibold line-clamp-2 sm:text-base ${
                lightText
                  ? 'text-white/80'
                  : 'text-black/75'
              }`}
            >
              {slide.subtitle}
            </p>

            {/* Main action button */}
            {slide.buttonText && (
              <button
                type="button"
                onClick={handleSlideClick}
                className={`mt-3 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-black shadow-md transition hover:scale-105 sm:text-sm ${
                  lightText
                    ? 'bg-[#FFB800] text-black'
                    : 'bg-black text-white'
                }`}
              >
                {slide.buttonText}
                <ArrowUpRight size={13} />
              </button>
            )}
          </div>

          {/* Slide image or emoji */}
          {!isPhotoBanner && (
          <div className="flex w-[32%] items-center justify-center">
            {slide.image ? (
              <img
                src={resolveMediaUrl(slide.image)}
                alt={slide.title}
                className="max-h-24 max-w-full rounded-2xl object-contain drop-shadow-xl sm:max-h-36"
                onError={(event) => {
                  event.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <span className="text-5xl drop-shadow-lg sm:text-7xl">
                {slide.emoji}
              </span>
            )}
          </div>
          )}
        </div>

        {/* Navigation arrows and dots */}
        {visibleSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => goTo(activeIndex - 1)}
              aria-label="Previous slide"
              className="absolute left-2 top-1/2 z-20 hidden sm:flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 shadow-md transition hover:bg-white sm:left-3 sm:h-9 sm:w-9"
            >
              <ChevronLeft size={20} />
            </button>

            <button
              type="button"
              onClick={() => goTo(activeIndex + 1)}
              aria-label="Next slide"
              className="absolute right-2 top-1/2 z-20 hidden sm:flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 shadow-md transition hover:bg-white sm:right-3 sm:h-9 sm:w-9"
            >
              <ChevronRight size={20} />
            </button>

            {/* Slide indicators */}
            <div className="absolute bottom-2 left-1/2 z-20 flex -translate-x-1/2 gap-1.5">
              {visibleSlides.map((item, index) => (
                <button
                  key={item.id || index}
                  type="button"
                  onClick={() => goTo(index)}
                  aria-label={`Go to slide ${index + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    activeIndex === index
                      ? 'w-5 bg-black'
                      : 'w-1.5 bg-black/30 hover:bg-black/60'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
