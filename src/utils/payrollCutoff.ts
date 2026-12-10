export interface CutoffWindow {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  label: string;     // Human-readable label e.g. "Dec 1 – Dec 15, 2026"
}

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

export function formatYMD(year: number, monthIndex0: number, day: number): string {
  const m = String(monthIndex0 + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function getLastDayOfMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

export function formatCutoffLabel(startYMD: string, endYMD: string): string {
  const [sy, sm, sd] = startYMD.split('-').map((n) => parseInt(n, 10));
  const [ey, em, ed] = endYMD.split('-').map((n) => parseInt(n, 10));
  const sMonth = MONTHS_SHORT[(sm || 1) - 1] || '';
  const eMonth = MONTHS_SHORT[(em || 1) - 1] || '';
  if (sy === ey && sm === em) {
    return `${sMonth} ${sd} – ${ed}, ${ey}`;
  }
  if (sy === ey) {
    return `${sMonth} ${sd} – ${eMonth} ${ed}, ${ey}`;
  }
  return `${sMonth} ${sd}, ${sy} – ${eMonth} ${ed}, ${ey}`;
}

function clampDayForMonth(year: number, monthIndex0: number, day: number): number {
  const last = getLastDayOfMonth(year, monthIndex0);
  return Math.min(Math.max(1, day), last);
}

function addMonths(year: number, monthIndex0: number, delta: number): { year: number; monthIndex0: number } {
  const d = new Date(year, monthIndex0 + delta, 1);
  return { year: d.getFullYear(), monthIndex0: d.getMonth() };
}

/**
 * Computes the Current and Previous semi-monthly payroll cutoff windows for a given YYYY-MM-DD date.
 * Default schedule: Period 1 = 1st – 15th, Period 2 = 16th – End of Month.
 * Supports custom semi-monthly schedules (e.g. 1st–14th / 15th–End or 11th–25th / 26th–10th).
 */
export function getPayrollCutoffPeriods(
  todayYMD: string,
  period1StartDayRaw: number = 1,
  period1EndDayRaw: number = 15
): { current: CutoffWindow; previous: CutoffWindow } {
  const [yParsed, mParsed, dParsed] = todayYMD.split('-').map((n) => parseInt(n, 10));
  const now = new Date();
  const year = isNaN(yParsed) ? now.getFullYear() : yParsed;
  const monthIndex0 = isNaN(mParsed) ? now.getMonth() : mParsed - 1;
  const day = isNaN(dParsed) ? now.getDate() : dParsed;

  const p1Start = Math.min(27, Math.max(1, Math.floor(period1StartDayRaw || 1)));
  const p1End = Math.min(28, Math.max(p1Start + 1, Math.floor(period1EndDayRaw || 15)));

  // Standard 1st-aligned semi-monthly schedule (e.g., 1st–15th and 16th–End of Month)
  if (p1Start === 1) {
    if (day <= p1End) {
      const currStart = formatYMD(year, monthIndex0, 1);
      const currEnd = formatYMD(year, monthIndex0, clampDayForMonth(year, monthIndex0, p1End));

      const prevMonth = addMonths(year, monthIndex0, -1);
      const prevStartDay = Math.min(
        p1End + 1,
        getLastDayOfMonth(prevMonth.year, prevMonth.monthIndex0)
      );
      const prevLastDay = getLastDayOfMonth(prevMonth.year, prevMonth.monthIndex0);
      const prevStart = formatYMD(prevMonth.year, prevMonth.monthIndex0, prevStartDay);
      const prevEnd = formatYMD(prevMonth.year, prevMonth.monthIndex0, prevLastDay);

      return {
        current: {
          startDate: currStart,
          endDate: currEnd,
          label: formatCutoffLabel(currStart, currEnd)
        },
        previous: {
          startDate: prevStart,
          endDate: prevEnd,
          label: formatCutoffLabel(prevStart, prevEnd)
        }
      };
    }

    const lastDay = getLastDayOfMonth(year, monthIndex0);
    const currStartDay = Math.min(p1End + 1, lastDay);
    const currStart = formatYMD(year, monthIndex0, currStartDay);
    const currEnd = formatYMD(year, monthIndex0, lastDay);

    const prevStart = formatYMD(year, monthIndex0, 1);
    const prevEnd = formatYMD(year, monthIndex0, clampDayForMonth(year, monthIndex0, p1End));

    return {
      current: {
        startDate: currStart,
        endDate: currEnd,
        label: formatCutoffLabel(currStart, currEnd)
      },
      previous: {
        startDate: prevStart,
        endDate: prevEnd,
        label: formatCutoffLabel(prevStart, prevEnd)
      }
    };
  }

  // General offset semi-monthly schedule (e.g., 6th–20th and 21st–5th)
  const p2Start = p1End + 1;
  const p2End = p1Start - 1;

  if (day >= p1Start && day <= p1End) {
    const currStart = formatYMD(year, monthIndex0, clampDayForMonth(year, monthIndex0, p1Start));
    const currEnd = formatYMD(year, monthIndex0, clampDayForMonth(year, monthIndex0, p1End));

    const prevMonth = addMonths(year, monthIndex0, -1);
    const prevStart = formatYMD(
      prevMonth.year,
      prevMonth.monthIndex0,
      clampDayForMonth(prevMonth.year, prevMonth.monthIndex0, p2Start)
    );
    const prevEnd = formatYMD(year, monthIndex0, clampDayForMonth(year, monthIndex0, p2End));

    return {
      current: {
        startDate: currStart,
        endDate: currEnd,
        label: formatCutoffLabel(currStart, currEnd)
      },
      previous: {
        startDate: prevStart,
        endDate: prevEnd,
        label: formatCutoffLabel(prevStart, prevEnd)
      }
    };
  }

  if (day >= p2Start) {
    const nextMonth = addMonths(year, monthIndex0, 1);
    const currStart = formatYMD(year, monthIndex0, clampDayForMonth(year, monthIndex0, p2Start));
    const currEnd = formatYMD(
      nextMonth.year,
      nextMonth.monthIndex0,
      clampDayForMonth(nextMonth.year, nextMonth.monthIndex0, p2End)
    );

    const prevStart = formatYMD(year, monthIndex0, clampDayForMonth(year, monthIndex0, p1Start));
    const prevEnd = formatYMD(year, monthIndex0, clampDayForMonth(year, monthIndex0, p1End));

    return {
      current: {
        startDate: currStart,
        endDate: currEnd,
        label: formatCutoffLabel(currStart, currEnd)
      },
      previous: {
        startDate: prevStart,
        endDate: prevEnd,
        label: formatCutoffLabel(prevStart, prevEnd)
      }
    };
  }

  // day <= p2End (early days of month belonging to Period 2 that started last month)
  const prevMonth = addMonths(year, monthIndex0, -1);
  const currStart = formatYMD(
    prevMonth.year,
    prevMonth.monthIndex0,
    clampDayForMonth(prevMonth.year, prevMonth.monthIndex0, p2Start)
  );
  const currEnd = formatYMD(year, monthIndex0, clampDayForMonth(year, monthIndex0, p2End));

  const prevStart = formatYMD(
    prevMonth.year,
    prevMonth.monthIndex0,
    clampDayForMonth(prevMonth.year, prevMonth.monthIndex0, p1Start)
  );
  const prevEnd = formatYMD(
    prevMonth.year,
    prevMonth.monthIndex0,
    clampDayForMonth(prevMonth.year, prevMonth.monthIndex0, p1End)
  );

  return {
    current: {
      startDate: currStart,
      endDate: currEnd,
      label: formatCutoffLabel(currStart, currEnd)
    },
    previous: {
      startDate: prevStart,
      endDate: prevEnd,
      label: formatCutoffLabel(prevStart, prevEnd)
    }
  };
}

export function formatOrdinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}
