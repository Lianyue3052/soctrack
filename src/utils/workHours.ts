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

/**
 * Converts a 12-hour ("09:00 AM"), 24-hour ("09:00"), or ISO timestamp string into "HH:MM" (24h).
 */
export function parseTimeTo24Hour(
  displayTime?: string | null,
  isoTimestamp?: string | null
): string {
  if (isoTimestamp) {
    const parsed = new Date(isoTimestamp);
    if (!isNaN(parsed.getTime())) {
      return `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`;
    }
  }
  if (!displayTime) return '';
  const trimmed = displayTime.trim();
  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = parseInt(match12[2], 10);
    const period = match12[3].toUpperCase();
    if (period === 'PM' && h < 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (match24) {
    const h = Math.min(23, Math.max(0, parseInt(match24[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(match24[2], 10)));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  return '';
}

/**
 * Computes net work hours capped strictly at 8.0 hrs (zero overtime) from HH:MM timeIn/timeOut and lunchMinutes.
 */
export function computeHoursFromTimeRange(
  timeIn24: string,
  timeOut24: string,
  lunchMinutes: number = 60
): number {
  const mIn = timeIn24.match(/^(\d{2}):(\d{2})$/);
  const mOut = timeOut24.match(/^(\d{2}):(\d{2})$/);
  if (!mIn || !mOut) return 0;

  const inMins = parseInt(mIn[1], 10) * 60 + parseInt(mIn[2], 10);
  const outMins = parseInt(mOut[1], 10) * 60 + parseInt(mOut[2], 10);
  if (outMins <= inMins) return 0;

  const lunch = Math.max(0, Math.floor(lunchMinutes || 0));
  const netMins = Math.min(MAX_DAILY_NET_MINUTES, Math.max(0, outMins - inMins - lunch));
  return Math.round((netMins / 60) * 100) / 100;
}

export function formatHoursValue(hours: number): string {
  const safe = Math.min(8.0, Math.max(0, isFinite(hours) ? hours : 0));
  const rounded = Math.round(safe * 100) / 100;
  return Math.abs(rounded * 10 - Math.round(rounded * 10)) < 0.001
    ? rounded.toFixed(1)
    : rounded.toFixed(2);
}

export function formatTotalHoursLabel(hours: number): string {
  const safe = Math.max(0, isFinite(hours) ? hours : 0);
  const rounded = Math.round(safe * 100) / 100;
  const formatted =
    Math.abs(rounded * 10 - Math.round(rounded * 10)) < 0.001
      ? rounded.toFixed(1)
      : rounded.toFixed(2);
  return `${formatted} hrs`;
}

