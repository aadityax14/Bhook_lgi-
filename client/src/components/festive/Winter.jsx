import { useMemo } from 'react';
import { useCart } from '../../context/CartContext';

/*
 * Winter look for customers: a little falling snow + a soft morning
 * mist at the top of the screen. The admin turns it on / off
 * (Admin → Banners → "Winter theme"); nothing shows when off.
 */

export function useWinter() {
  const { feeSettings } = useCart();
  return feeSettings?.winterTheme === true;
}

// Just a few small, slow flakes — doesn't block taps or slow phones.
function LightSnow({ count = 8 }) {
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const r = (n) => (Math.sin((i + 1) * n) + 1) / 2; // stable "random"
        return {
          left: `${(i / count) * 100 + r(7.1) * (100 / count)}%`,
          size: 6 + r(3.3) * 6,
          duration: 14 + r(5.7) * 10,
          delay: -r(9.9) * 24,
          opacity: 0.45 + r(2.2) * 0.35,
          drift: `${-16 + r(4.4) * 32}px`,
        };
      }),
    [count]
  );

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" style={{ zIndex: 35 }} aria-hidden="true">
      {flakes.map((flake, i) => (
        <span
          key={i}
          className="snowflake"
          style={{
            left: flake.left,
            fontSize: `${flake.size}px`,
            opacity: flake.opacity,
            animationDuration: `${flake.duration}s, ${flake.duration / 3}s`,
            animationDelay: `${flake.delay}s, ${flake.delay}s`,
            '--drift': flake.drift,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}

// Soft white mist along the top + a little snow
export function WinterSky() {
  return (
    <>
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-28 winter-mist"
        style={{
          zIndex: 34,
          background: 'linear-gradient(to bottom, rgba(255,255,255,0.75), rgba(255,255,255,0.25) 55%, rgba(255,255,255,0))',
        }}
        aria-hidden="true"
      />
      <LightSnow />
    </>
  );
}
