import { useEffect, useRef, useState } from 'react';

/**
 * Smoothly animates a numeric value using React hooks and requestAnimationFrame
 * with a cubic ease-out curve. Respects prefers-reduced-motion.
 */
export function useAnimatedNumber(
  target: number,
  durationMs: number = 650,
  initialValue: number = 0
): number {
  const [displayValue, setDisplayValue] = useState<number>(initialValue);
  const currentRef = useRef<number>(initialValue);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || durationMs <= 0) {
      currentRef.current = target;
      setDisplayValue(target);
      return;
    }

    const from = currentRef.current;
    const delta = target - from;

    if (Math.abs(delta) < 0.01) {
      currentRef.current = target;
      setDisplayValue(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + delta * eased;
      currentRef.current = next;
      setDisplayValue(next);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplayValue(target);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return displayValue;
}
