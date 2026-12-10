import React, { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';

export type ShiftButtonPhase = 'before' | 'working' | 'on_lunch' | 'completed' | 'excused';

interface RippleItem {
  id: number;
  startedAt: number;
  progress: number;
}

interface RippleCheckButtonProps {
  phase: ShiftButtonPhase;
  completedSubtext?: string;
  busy?: boolean;
  onAction: () => void;
}

const RIPPLE_DURATION_MS = 650;

export const RippleCheckButton: React.FC<RippleCheckButtonProps> = ({
  phase,
  completedSubtext = '8h 00m Logged',
  busy = false,
  onAction
}) => {
  const [pulsePhase, setPulsePhase] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const nextRippleId = useRef(1);
  const ripplesRef = useRef<RippleItem[]>([]);

  const isCompleted = phase === 'completed' || phase === 'excused';
  const isOnLunch = phase === 'on_lunch';
  const isDisabled = isCompleted || isOnLunch || busy;

  // Idle breathing pulse oscillator via React useEffect + requestAnimationFrame
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || isCompleted) {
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
  }, [isCompleted]);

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
  const outerScale = isCompleted ? 1 : 1 + Math.sin(pulsePhase) * 0.038;
  const outerOpacity = isCompleted ? 0.7 : 0.72 + Math.sin(pulsePhase) * 0.28;
  const innerScale = isCompleted ? 1 : 1 + Math.sin(pulsePhase - 0.85) * 0.042;
  const innerOpacity = isCompleted ? 0.75 : 0.76 + Math.sin(pulsePhase - 0.85) * 0.24;

  // Interactive spring scale
  const buttonScale = isDisabled
    ? 1
    : isPressed
    ? 0.95
    : isHovered
    ? 1.04
    : 1;

  // Colors per state
  const outerRingColor = isCompleted
    ? 'rgba(16, 185, 129, 0.09)'
    : phase === 'working' || phase === 'on_lunch'
    ? 'rgba(17, 24, 39, 0.06)'
    : 'rgba(204, 0, 0, 0.08)';

  const innerRingColor = isCompleted
    ? 'rgba(16, 185, 129, 0.16)'
    : phase === 'working' || phase === 'on_lunch'
    ? 'rgba(17, 24, 39, 0.11)'
    : 'rgba(204, 0, 0, 0.15)';

  const rippleStrokeColor =
    phase === 'working' ? 'rgba(17, 24, 39, 0.35)' : 'rgba(204, 0, 0, 0.35)';

  let buttonBackground = 'linear-gradient(145deg, #E00000 0%, #CC0000 55%, #A30000 100%)';
  if (isHovered && phase === 'before' && !isDisabled) {
    buttonBackground = 'linear-gradient(145deg, #CC0000 0%, #A30000 75%, #8B0000 100%)';
  } else if (phase === 'working' || phase === 'on_lunch') {
    buttonBackground = isHovered && !isDisabled
      ? 'linear-gradient(145deg, #1F2937 0%, #111827 100%)'
      : 'linear-gradient(145deg, #18181B 0%, #111827 100%)';
  } else if (isCompleted) {
    buttonBackground = 'linear-gradient(145deg, #10B981 0%, #059669 100%)';
  }

  const label =
    busy
      ? 'Saving...'
      : phase === 'before'
      ? 'Check In'
      : phase === 'working' || phase === 'on_lunch'
      ? 'Check Out'
      : phase === 'excused'
      ? 'Excused'
      : 'Completed';

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <div className="relative w-[280px] h-[280px] sm:w-[324px] sm:h-[324px] flex items-center justify-center">
        {/* Outer Concentric Ring (324px desktop, 280px small mobile) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            backgroundColor: outerRingColor,
            transform: `scale(${outerScale.toFixed(4)})`,
            opacity: outerOpacity
          }}
        />

        {/* Inner Concentric Ring (244px desktop, 212px small mobile) */}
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

        {/* Primary 164px Circular Action Button */}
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
          } ${isOnLunch ? 'opacity-75' : ''}`}
          style={{
            background: buttonBackground,
            transform: `scale(${buttonScale})`,
            transition: 'transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1), opacity 180ms ease',
            boxShadow: isCompleted
              ? '0 14px 32px rgba(16, 185, 129, 0.28)'
              : phase === 'working' || phase === 'on_lunch'
              ? '0 14px 32px rgba(17, 24, 39, 0.24)'
              : '0 14px 32px rgba(204, 0, 0, 0.28)'
          }}
        >
          {isCompleted && (
            <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center mb-0.5">
              <Check className="w-3.5 h-3.5 text-white" strokeWidth={2.5} />
            </span>
          )}

          <span className="text-[19px] font-bold tracking-tight leading-tight">
            {label}
          </span>

          {isCompleted && (
            <span className="text-[12px] font-medium text-white/90 tabular-nums">
              {completedSubtext}
            </span>
          )}

          {isOnLunch && (
            <span className="text-[11px] font-medium text-white/80 px-3 text-center leading-tight">
              End lunch first
            </span>
          )}
        </button>
      </div>

      {/* Helpful status hint below rings for accessibility */}
      {isOnLunch && (
        <p className="mt-1 text-[12px] font-medium text-[#CC0000]">
          End your lunch break before checking out.
        </p>
      )}
    </div>
  );
};
