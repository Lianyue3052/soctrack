import { AttendanceRecord } from '../types/attendance';
import {
  calculateNetWorkHours,
  getRecordLunchHours,
  parseTimeTo24Hour
} from './workHours';

const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

function parseYMDParts(ymd: string): { year: number; month1: number; day: number } | null {
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month1 = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  if (month1 < 1 || month1 > 12 || day < 1 || day > 31) return null;
  return { year, month1, day };
}

export function isWeekdayYMD(ymd: string): boolean {
  const parts = parseYMDParts(ymd);
  if (!parts) return false;
  const d = new Date(parts.year, parts.month1 - 1, parts.day);
  const dow = d.getDay();
  return dow !== 0 && dow !== 6;
}

export function formatFullDateYMD(ymd: string, includeYear: boolean = true): string {
  const parts = parseYMDParts(ymd);
  if (!parts) return ymd;
  const monthName = MONTHS_FULL[parts.month1 - 1] || '';
  return includeYear
    ? `${monthName} ${parts.day}, ${parts.year}`
    : `${monthName} ${parts.day}`;
}

export function getWeekdaysInRange(startYMD: string, endYMD: string): string[] {
  const startParts = parseYMDParts(startYMD);
  const endParts = parseYMDParts(endYMD);
  if (!startParts || !endParts || startYMD > endYMD) return [];

  const cursor = new Date(startParts.year, startParts.month1 - 1, startParts.day);
  const endDate = new Date(endParts.year, endParts.month1 - 1, endParts.day);
  const weekdays: string[] = [];

  for (let i = 0; i < 366 && cursor.getTime() <= endDate.getTime(); i++) {
    const dow = cursor.getDay();
    if (dow !== 0 && dow !== 6) {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      weekdays.push(`${y}-${m}-${d}`);
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return weekdays;
}

/**
 * Formats check-in or check-out timestamp as H:MM (no AM/PM, e.g. "9:00", "6:07"), or "—" if unlogged.
 */
export function formatExportTimeHMM(
  displayTime?: string | null,
  isoTimestamp?: string | null
): string {
  const time24 = parseTimeTo24Hour(displayTime, isoTimestamp);
  if (!time24) return '—';
  const [hStr, mStr] = time24.split(':');
  const h24 = parseInt(hStr, 10);
  if (isNaN(h24)) return '—';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mStr}`;
}

export function getCappedRecordHours(rec?: AttendanceRecord | null): number {
  if (!rec || rec.status === 'Absent' || rec.status === 'Excused') return 0;
  if (typeof rec.totalHours === 'number' && isFinite(rec.totalHours) && rec.totalHours > 0) {
    return Math.min(8, Math.max(0, Math.round(rec.totalHours * 100) / 100));
  }
  if (typeof rec.netHours === 'number' && isFinite(rec.netHours) && rec.netHours > 0) {
    return Math.min(8, Math.max(0, Math.round(rec.netHours * 100) / 100));
  }
  if (typeof rec.netMinutes === 'number' && isFinite(rec.netMinutes) && rec.netMinutes > 0) {
    return Math.min(8, Math.max(0, Math.round((rec.netMinutes / 60) * 100) / 100));
  }
  const start = rec.checkInTimestamp ?? rec.checkInAt;
  const end = rec.checkOutTimestamp ?? rec.checkOutAt;
  if (start && end) {
    return calculateNetWorkHours(start, end).netHours;
  }
  return 0;
}

export function formatExportHoursLabel(hours: number): string {
  const clamped = Math.min(8, Math.max(0, Math.round(hours * 100) / 100));
  const cleanNum = Number.isInteger(clamped)
    ? String(clamped)
    : String(Number(clamped.toFixed(2)));
  return `${cleanNum} Hours`;
}

export function buildTimesheetTxtFilename(startYMD: string, endYMD: string): string {
  const s = parseYMDParts(startYMD);
  const e = parseYMDParts(endYMD);
  if (!s || !e) return `Timesheet_${startYMD}_${endYMD}.txt`;

  const sMonth = MONTHS_FULL[s.month1 - 1] || 'Month';
  const eMonth = MONTHS_FULL[e.month1 - 1] || 'Month';

  if (s.year === e.year && s.month1 === e.month1) {
    return `Timesheet_${sMonth}_${s.day}-${e.day}_${e.year}.txt`;
  }
  if (s.year === e.year) {
    return `Timesheet_${sMonth}_${s.day}-${eMonth}_${e.day}_${e.year}.txt`;
  }
  return `Timesheet_${sMonth}_${s.day}_${s.year}-${eMonth}_${e.day}_${e.year}.txt`;
}

export function buildTimesheetTxtContent(
  records: AttendanceRecord[],
  startYMD: string,
  endYMD: string
): string {
  const byDate = new Map<string, AttendanceRecord>();
  for (const rec of records) {
    if (!rec.date) continue;
    const prev = byDate.get(rec.date);
    if (!prev || (!prev.checkInTime && rec.checkInTime)) {
      byDate.set(rec.date, rec);
    }
  }

  const header = `Timesheet\n${formatFullDateYMD(startYMD, true)} - ${formatFullDateYMD(
    endYMD,
    true
  )}`;

  const weekdays = getWeekdaysInRange(startYMD, endYMD);
  const blocks = weekdays.map((ymd) => {
    const rec = byDate.get(ymd);
    const isLogged = Boolean(rec && rec.status !== 'Absent' && rec.status !== 'Excused');
    const timeIn = isLogged ? formatExportTimeHMM(rec?.checkInTime, rec?.checkInAt) : '—';
    const timeOut = isLogged ? formatExportTimeHMM(rec?.checkOutTime, rec?.checkOutAt) : '—';
    const totalHours = formatExportHoursLabel(getCappedRecordHours(rec));

    return `${formatFullDateYMD(
      ymd,
      false
    )}\nTime in: ${timeIn}\nTime Out: ${timeOut}\nTotal Hours: ${totalHours}`;
  });

  if (blocks.length === 0) {
    return `${header}\n`;
  }

  return `${header}\n\n${blocks.join('\n\n')}\n`;
}

export function downloadTimesheetTxt(
  records: AttendanceRecord[],
  startYMD: string,
  endYMD: string
): void {
  const content = buildTimesheetTxtContent(records, startYMD, endYMD);
  const filename = buildTimesheetTxtFilename(startYMD, endYMD);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
