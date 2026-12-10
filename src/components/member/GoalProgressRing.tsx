import React from 'react';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';

interface GoalProgressRingProps {
  progressPct: number;
  goalLabel?: string;
}

export const GoalProgressRing: React.FC<GoalProgressRingProps> = ({
  progressPct,
  goalLabel = '8h'
}) => {
  const clampedTarget = Math.max(0, Math.min(100, progressPct));
  const animatedPct = useAnimatedNumber(clampedTarget, 700, 0);

  const size = 78;
  const strokeWidth = 6;
  const center = size / 2;
  const radius = center - strokeWidth / 2 - 1;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - animatedPct / 100);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      aria-label={`Daily goal progress ${Math.round(clampedTarget)}% of ${goalLabel}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        {/* Background track */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.24)"
          strokeWidth={strokeWidth}
        />
        {/* Animated progress arc */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center select-none">
        <span className="text-[11px] font-medium text-white/85 leading-none">
          Goal
        </span>
        <span className="text-[15px] font-bold text-white leading-tight tabular-nums mt-0.5">
          {goalLabel}
        </span>
      </div>
    </div>
  );
};
