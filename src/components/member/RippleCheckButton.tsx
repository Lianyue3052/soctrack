import React, { useEffect, useRef, useState } from 'react';

export type ShiftButtonPhase = 'before' | 'working' | 'completed' | 'excused';

interface RippleItem {
  id: number;
  startedAt: number;
  progress: number;
}

interface RippleCheckButtonProps {
  phase: ShiftButtonPhase;
  busy?: boolean;
  onAction: () => void;
}

const RIPPLE_DURATION_MS = 650;

export const RippleCheckButton: React.FC<RippleCheckButtonProps> = ({
  phase,
  busy = false,
  onAction
}) => {
  const [pulsePhase, setPulsePhase] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const nextRippleId = useRef(1);
  const ripplesRef = useRef<RippleItem[]>([]);

  const isExcused = phase === 'excused';
  const isWorking = phase === 'working';
  const isCompleted = phase === 'completed';
  const isDisabled = isExcused || busy;

  // Idle breathing pulse oscillator via React useEffect + requestAnimationFrame
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || isExcused) {
      setPulsePhase(0);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const loop = (now: number) => {
      const elapsed = now - start;
      // Calm breathing rhythm (~2.8s per cycle)
      setPulsePhase(elapsed * 0.0022);
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [isExcused]);

  // Transient ripple expansion animation via requestAnimationFrame (650ms)
  useEffect(() => {
    if (ripples.length === 0) return;

    let rafId = 0;

    const animateRipples = (now: number) => {
      const updated = ripplesRef.current
        .map((r) => ({
          ...r,
          progress: Math.min(1, (now - r.startedAt) / RIPPLE_DURATION_MS)
        }))
        .filter((r) => r.progress < 1);

      ripplesRef.current = updated;
      setRipples(updated);

      if (updated.length > 0) {
        rafId = window.requestAnimationFrame(animateRipples);
      }
    };

    rafId = window.requestAnimationFrame(animateRipples);
    return () => window.cancelAnimationFrame(rafId);
  }, [ripples.length]);

  const handleClick = () => {
    if (isDisabled) return;

    const newRipple: RippleItem = {
      id: nextRippleId.current++,
      startedAt: performance.now(),
      progress: 0
    };
    const nextList = [...ripplesRef.current, newRipple];
    ripplesRef.current = nextList;
    setRipples(nextList);

    onAction();
  };

  // Concentric ring scales & opacities driven by Math.sin oscillator
  const outerScale = isExcused ? 1 : 1 + Math.sin(pulsePhase) * 0.038;
  const outerOpacity = isExcused ? 0.7 : 0.72 + Math.sin(pulsePhase) * 0.28;
  const innerScale = isExcused ? 1 : 1 + Math.sin(pulsePhase - 0.85) * 0.042;
  const innerOpacity = isExcused ? 0.75 : 0.76 + Math.sin(pulsePhase - 0.85) * 0.24;

  // Interactive spring scale
  const buttonScale = isDisabled
    ? 1
    : isPressed
    ? 0.95
    : isHovered
    ? 1.04
    : 1;

  // Colors per state (State 1 & State 3 use crimson; State 2 uses deep charcoal #111827)
  const outerRingColor = isExcused
    ? 'rgba(107, 114, 128, 0.1)'
    : isWorking
    ? 'rgba(17, 24, 39, 0.06)'
    : 'rgba(204, 0, 0, 0.08)';

  const innerRingColor = isExcused
    ? 'rgba(107, 114, 128, 0.16)'
    : isWorking
    ? 'rgba(17, 24, 39, 0.11)'
    : 'rgba(204, 0, 0, 0.15)';

  const rippleStrokeColor = isWorking
    ? 'rgba(17, 24, 39, 0.35)'
    : 'rgba(204, 0, 0, 0.35)';

  let buttonBackground = 'linear-gradient(145deg, #E00000 0%, #CC0000 55%, #A30000 100%)';
  if (isExcused) {
    buttonBackground = 'linear-gradient(145deg, #4B5563 0%, #374151 100%)';
  } else if (isWorking) {
    buttonBackground = isHovered && !isDisabled
      ? 'linear-gradient(145deg, #1F2937 0%, #111827 100%)'
      : 'linear-gradient(145deg, #18181B 0%, #111827 100%)';
  } else if (isHovered && !isDisabled) {
    buttonBackground = 'linear-gradient(145deg, #CC0000 0%, #A30000 75%, #8B0000 100%)';
  }

  const label = busy
    ? 'Saving...'
    : isExcused
    ? 'Excused'
    : isWorking
    ? 'Check Out'
    : 'Check In';

  const subLabel = busy
    ? ''
    : isWorking
    ? 'Click to clock out'
    : isCompleted
    ? 'Resume Shift'
    : '';

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <div className="relative w-[280px] h-[280px] sm:w-[324px] sm:h-[324px] flex items-center justify-center">
        {/* Outer Concentric Ring */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            backgroundColor: outerRingColor,
            transform: `scale(${outerScale.toFixed(4)})`,
            opacity: outerOpacity
          }}
        />

        {/* Inner Concentric Ring */}
        <div
          aria-hidden="true"
          className="absolute w-[212px] h-[212px] sm:w-[244px] sm:h-[244px] rounded-full pointer-events-none"
          style={{
            backgroundColor: innerRingColor,
            transform: `scale(${innerScale.toFixed(4)})`,
            opacity: innerOpacity
          }}
        />

        {/* Transient Click Ripples expanding scale(1 -> 2.1) & fading over 650ms */}
        {ripples.map((r) => {
          const eased = 1 - Math.pow(1 - r.progress, 2);
          const scale = 1 + eased * 1.1;
          const opacity = Math.max(0, 0.45 * (1 - r.progress));
          return (
            <span
              key={r.id}
              aria-hidden="true"
              className="absolute w-[164px] h-[164px] rounded-full pointer-events-none border-2"
              style={{
                borderColor: rippleStrokeColor,
                backgroundColor: rippleStrokeColor.replace('0.35', '0.12'),
                transform: `scale(${scale.toFixed(4)})`,
                opacity
              }}
            />
          );
        })}

        {/* Primary 164px Circular Action Button (Re-clickable Check In <-> Check Out) */}
        <button
          type="button"
          disabled={isDisabled}
          onClick={handleClick}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => {
            setIsHovered(false);
            setIsPressed(false);
          }}
          onPointerDown={() => {
            if (!isDisabled) setIsPressed(true);
          }}
          onPointerUp={() => setIsPressed(false)}
          onPointerCancel={() => setIsPressed(false)}
          className={`relative z-10 w-[164px] h-[164px] rounded-full text-white flex flex-col items-center justify-center gap-1 focus:outline-none focus-visible:ring-4 focus-visible:ring-[#CC0000]/30 ${
            isDisabled ? 'cursor-default' : 'cursor-pointer'
          }`}
          style={{
            background: buttonBackground,
            transform: `scale(${buttonScale})`,
            transition: 'transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 180ms ease',
            boxShadow: isExcused
              ? '0 14px 32px rgba(75, 85, 99, 0.24)'
              : isWorking
              ? '0 14px 32px rgba(17, 24, 39, 0.24)'
              : '0 14px 32px rgba(204, 0, 0, 0.28)'
          }}
        >
          <span className="text-[19px] font-bold tracking-tight leading-tight">
            {label}
          </span>

          {subLabel && (
            <span className="text-[11px] font-medium text-white/85 leading-tight">
              {subLabel}
            </span>
          )}
        </button>
      </div>
    </div>
  );
};
