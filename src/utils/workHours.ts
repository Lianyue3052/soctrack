export const MAX_DAILY_NET_MINUTES = 480; // 8.0 hours strict cap (no overtime)
export const MAX_DAILY_NET_HOURS = 8.0;
export const AUTO_LUNCH_THRESHOLD_HOURS = 5.0; // 5 hours
export const AUTO_LUNCH_DEDUCTION_HOURS = 1.0; // 1 hour

export interface NetWorkResult {
  grossMinutes: number;
  grossHours: number;
  effectiveLunchHours: number;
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
 * Resolves lunch duration in decimal hours with backward compatibility:
 * Uses lunchHours if defined; otherwise converts legacy lunchMinutes / 60.
 */
export function getRecordLunchHours(
  rec?: { lunchHours?: number; lunchMinutes?: number; autoLunchDeducted?: boolean } | null
): number {
  if (!rec) return 0;
  if (typeof rec.lunchHours === 'number' && isFinite(rec.lunchHours)) {
    const base = Math.max(0, Math.round(rec.lunchHours * 100) / 100);
    return rec.autoLunchDeducted ? Math.max(base, 1.0) : base;
  }
  if (typeof rec.lunchMinutes === 'number' && isFinite(rec.lunchMinutes)) {
    const base = Math.max(0, Math.round((rec.lunchMinutes / 60) * 100) / 100);
    return rec.autoLunchDeducted ? Math.max(base, 1.0) : base;
  }
  return rec.autoLunchDeducted ? 1.0 : 0;
}

/**
 * Formats decimal lunch hours for Shift Hero Card ("0.00 hrs", "1.00 hrs").
 */
export function formatLunchDecimalHours(hours: number): string {
  const safe = Math.max(0, isFinite(hours) ? hours : 0);
  return `${safe.toFixed(2)} hrs`;
}

/**
 * Formats lunch hours for Matrix Popover & Admin logs ("1.0 hr", "0.5 hrs", "0.0 hrs").
 */
export function formatLunchHoursLabel(hours: number): string {
  const safe = Math.max(0, isFinite(hours) ? hours : 0);
  const rounded = Math.round(safe * 100) / 100;
  const formatted =
    Math.abs(rounded * 10 - Math.round(rounded * 10)) < 0.001
      ? rounded.toFixed(1)
      : rounded.toFixed(2);
  return `${formatted} ${Math.abs(rounded - 1) < 0.001 ? 'hr' : 'hrs'}`;
}

/**
 * Computes net credited work hours in hours (`lunchHours`) enforcing:
 * 1. Subtraction of all recorded lunchHours from gross elapsed time (with legacy lunchMinutes fallback).
 * 2. Automatic 1.0 hr lunch deduction if gross > 5.0 hrs with 0 recorded lunch.
 * 3. Strict 0..8.0 hrs (480 mins) cap with zero overtime.
 */
export function calculateNetWorkHours(
  checkIn: string | number | Date | null | undefined,
  checkOut: string | number | Date | null | undefined,
  lunchHours: number = 0,
  options?: { applyAutoLunch?: boolean; legacyLunchMinutes?: number }
): NetWorkResult {
  const startMs = toTimestampMs(checkIn);
  const endMs = toTimestampMs(checkOut);

  const resolvedLunchHours =
    typeof lunchHours === 'number' && isFinite(lunchHours) && lunchHours > 0
      ? Math.max(0, lunchHours)
      : typeof options?.legacyLunchMinutes === 'number' && isFinite(options.legacyLunchMinutes)
      ? Math.max(0, options.legacyLunchMinutes / 60)
      : Math.max(0, lunchHours || 0);

  const recordedLunchHours = Math.round(resolvedLunchHours * 100) / 100;
  const applyAutoLunch = options?.applyAutoLunch !== false;

  if (startMs === null || endMs === null || endMs <= startMs) {
    return {
      grossMinutes: 0,
      grossHours: 0,
      effectiveLunchHours: recordedLunchHours,
      effectiveLunchMinutes: Math.round(recordedLunchHours * 60),
      autoLunchDeducted: false,
      netMinutes: 0,
      netHours: 0,
      formattedNet: '0h 00m',
      formattedLunch: formatLunchDecimalHours(recordedLunchHours),
      progressPct: 0
    };
  }

  const grossMinutes = Math.floor((endMs - startMs) / 60000);
  const grossHours = grossMinutes / 60;
  const shouldAutoDeduct =
    applyAutoLunch && grossHours > AUTO_LUNCH_THRESHOLD_HOURS && recordedLunchHours === 0;
  const effectiveLunchHours = shouldAutoDeduct
    ? AUTO_LUNCH_DEDUCTION_HOURS
    : recordedLunchHours;
  const effectiveLunchMinutes = Math.round(effectiveLunchHours * 60);

  const rawNetHours = Math.max(0, grossHours - effectiveLunchHours);
  const netHours = Math.min(MAX_DAILY_NET_HOURS, Math.round(rawNetHours * 100) / 100);
  const netMinutes = Math.min(
    MAX_DAILY_NET_MINUTES,
    Math.max(0, Math.round(netHours * 60))
  );
  const progressPct = Math.min(
    100,
    Math.round((netMinutes / MAX_DAILY_NET_MINUTES) * 100)
  );

  return {
    grossMinutes,
    grossHours: Math.round(grossHours * 100) / 100,
    effectiveLunchHours,
    effectiveLunchMinutes,
    autoLunchDeducted: shouldAutoDeduct,
    netMinutes,
    netHours,
    formattedNet: formatMinutesAsHoursMinutes(netMinutes),
    formattedLunch: formatLunchDecimalHours(effectiveLunchHours),
    progressPct
  };
}

/**
 * Converts a 12-hour ("09:00 AM", "9:00\u202fAM"), 24-hour ("09:00"), or ISO timestamp string into "HH:MM" (24h).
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
  const trimmed = displayTime.replace(/[\u00A0\u202F]/g, ' ').trim();
  const match12 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (match12) {
    let h = parseInt(match12[1], 10);
    const m = parseInt(match12[2], 10);
    const period = match12[3].toUpperCase();
    if (period === 'PM' && h < 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  const match24 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (match24) {
    const h = Math.min(23, Math.max(0, parseInt(match24[1], 10)));
    const m = Math.min(59, Math.max(0, parseInt(match24[2], 10)));
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  return '';
}

/**
 * Computes net work hours capped strictly at 8.0 hrs (zero overtime) from HH:MM timeIn/timeOut and lunchHours.
 */
export function computeHoursFromTimeRange(
  timeIn24: string,
  timeOut24: string,
  lunchHours: number = 1.0
): number {
  const mIn = timeIn24.match(/^(\d{2}):(\d{2})$/);
  const mOut = timeOut24.match(/^(\d{2}):(\d{2})$/);
  if (!mIn || !mOut) return 0;

  const inHours = parseInt(mIn[1], 10) + parseInt(mIn[2], 10) / 60;
  const outHours = parseInt(mOut[1], 10) + parseInt(mOut[2], 10) / 60;
  if (outHours <= inHours) return 0;

  const lunch = Math.max(0, isFinite(lunchHours) ? lunchHours : 0);
  const net = Math.min(MAX_DAILY_NET_HOURS, Math.max(0, outHours - inHours - lunch));
  return Math.round(net * 100) / 100;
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
