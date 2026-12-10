export const MAX_DAILY_NET_MINUTES = 480; // 8.0 hours strict cap (no overtime)
export const AUTO_LUNCH_THRESHOLD_MINUTES = 300; // 5 hours
export const AUTO_LUNCH_DEDUCTION_MINUTES = 60; // 1 hour

export interface NetWorkResult {
  grossMinutes: number;
  effectiveLunchMinutes: number;
  autoLunchDeducted: boolean;
  netMinutes: number;
  netHours: number;
  formattedNet: string;
  formattedLunch: string;
  progressPct: number;
}

function toTimestampMs(value: string | number | Date | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return isFinite(value) ? value : null;
  if (value instanceof Date) {
    const ms = value.getTime();
    return isFinite(ms) ? ms : null;
  }
  const parsed = Date.parse(value);
  return isNaN(parsed) ? null : parsed;
}

export function formatMinutesAsHoursMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatMinutesAsClockDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}h`;
}

/**
 * Computes net credited work hours enforcing:
 * 1. Subtraction of all recorded lunchMinutes from gross elapsed time.
 * 2. Automatic 60-minute lunch deduction if gross > 300m (5 hours) with 0 recorded lunch.
 * 3. Strict 0..480 minute (8.0h) cap with zero overtime.
 */
export function calculateNetWorkHours(
  checkIn: string | number | Date | null | undefined,
  checkOut: string | number | Date | null | undefined,
  lunchMinutes: number = 0,
  options?: { applyAutoLunch?: boolean }
): NetWorkResult {
  const startMs = toTimestampMs(checkIn);
  const endMs = toTimestampMs(checkOut);
  const recordedLunch = Math.max(0, Math.floor(lunchMinutes || 0));
  const applyAutoLunch = options?.applyAutoLunch !== false;

  if (startMs === null || endMs === null || endMs <= startMs) {
    return {
      grossMinutes: 0,
      effectiveLunchMinutes: recordedLunch,
      autoLunchDeducted: false,
      netMinutes: 0,
      netHours: 0,
      formattedNet: '0h 00m',
      formattedLunch: formatMinutesAsClockDuration(recordedLunch),
      progressPct: 0
    };
  }

  const grossMinutes = Math.floor((endMs - startMs) / 60000);
  const shouldAutoDeduct =
    applyAutoLunch && grossMinutes > AUTO_LUNCH_THRESHOLD_MINUTES && recordedLunch === 0;
  const effectiveLunchMinutes = shouldAutoDeduct
    ? AUTO_LUNCH_DEDUCTION_MINUTES
    : recordedLunch;

  const rawNetMinutes = Math.max(0, grossMinutes - effectiveLunchMinutes);
  const netMinutes = Math.min(MAX_DAILY_NET_MINUTES, rawNetMinutes);
  const netHours = Math.round((netMinutes / 60) * 100) / 100;
  const progressPct = Math.min(
    100,
    Math.round((netMinutes / MAX_DAILY_NET_MINUTES) * 100)
  );

  return {
    grossMinutes,
    effectiveLunchMinutes,
    autoLunchDeducted: shouldAutoDeduct,
    netMinutes,
    netHours,
    formattedNet: formatMinutesAsHoursMinutes(netMinutes),
    formattedLunch: formatMinutesAsClockDuration(effectiveLunchMinutes),
    progressPct
  };
}
