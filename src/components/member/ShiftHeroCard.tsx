import React, { useEffect, useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { AttendanceRecord } from '../../types/attendance';
import { MAX_DAILY_NET_HOURS } from '../../utils/workHours';
import { GoalProgressRing } from './GoalProgressRing';

interface ShiftHeroCardProps {
  todayRecord?: AttendanceRecord;
}

function formatWorkedHoursDisplay(hours: number, isWorking: boolean): string {
  const clamped = Math.min(MAX_DAILY_NET_HOURS, Math.max(0, hours));
  const rounded = Math.round(clamped * 100) / 100;

  if (rounded === 0) {
    return isWorking ? '0.00 Hrs' : '0Hrs';
  }
  if (Number.isInteger(rounded)) {
    return `${rounded} Hrs`;
  }
  return `${Number(rounded.toFixed(2))} Hrs`;
}

export const ShiftHeroCard: React.FC<ShiftHeroCardProps> = ({ todayRecord }) => {
  const [isMounted, setIsMounted] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Entrance fade/slide via requestAnimationFrame
  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setIsMounted(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, []);

  // Live 1000ms clock & persistent stopwatch interval
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const isExcused = todayRecord?.status === 'Excused';
  const hasCheckedIn = Boolean(
    todayRecord &&
      todayRecord.status !== 'Absent' &&
      (todayRecord.checkInTimestamp || todayRecord.checkInAt || todayRecord.checkInTime)
  );
  const hasCheckedOut = Boolean(
    todayRecord &&
      (todayRecord.checkOutTimestamp || todayRecord.checkOutAt || todayRecord.checkOutTime)
  );

  // Top-left status pill
  const statusDisplay = useMemo(() => {
    if (isExcused) {
      return { label: 'Excused', dotClass: 'bg-[#6B7280]' };
    }
    if (hasCheckedOut) {
      return { label: 'Checked Out', dotClass: 'bg-[#10B981]' };
    }
    if (hasCheckedIn) {
      return { label: 'Working', dotClass: 'bg-[#10B981]' };
    }
    return { label: 'Absent', dotClass: 'bg-[#9CA3AF]' };
  }, [isExcused, hasCheckedOut, hasCheckedIn]);

  // Resolve numeric checkInTimestamp / checkOutTimestamp
  const checkInMs = useMemo(() => {
    if (!todayRecord) return null;
    if (typeof todayRecord.checkInTimestamp === 'number' && isFinite(todayRecord.checkInTimestamp)) {
      return todayRecord.checkInTimestamp;
    }
    if (todayRecord.checkInAt) {
      const parsed = Date.parse(todayRecord.checkInAt);
      if (!isNaN(parsed)) return parsed;
    }
    return null;
  }, [todayRecord]);

  const checkOutMs = useMemo(() => {
    if (!todayRecord) return null;
    if (typeof todayRecord.checkOutTimestamp === 'number' && isFinite(todayRecord.checkOutTimestamp)) {
      return todayRecord.checkOutTimestamp;
    }
    if (todayRecord.checkOutAt) {
      const parsed = Date.parse(todayRecord.checkOutAt);
      if (!isNaN(parsed)) return parsed;
    }
    return null;
  }, [todayRecord]);

  // Live stopwatch & completed hour metrics (strict 8.0 Hrs cap, no lunch deduction)
  const metrics = useMemo(() => {
    if (!hasCheckedIn || isExcused) {
      return {
        workedDisplay: '0Hrs',
        timeInDisplay: '00:00 PM',
        timeOutDisplay: '00:00 PM',
        hasTimeIn: false,
        hasTimeOut: false,
        progressPct: 0
      };
    }

    if (hasCheckedOut) {
      const computedHours =
        typeof todayRecord?.totalHours === 'number' && isFinite(todayRecord.totalHours)
          ? Math.min(MAX_DAILY_NET_HOURS, Math.max(0, todayRecord.totalHours))
          : checkInMs !== null && checkOutMs !== null && checkOutMs > checkInMs
          ? Math.min(MAX_DAILY_NET_HOURS, Math.max(0, (checkOutMs - checkInMs) / 3600000))
          : typeof todayRecord?.netHours === 'number' && isFinite(todayRecord.netHours)
          ? Math.min(MAX_DAILY_NET_HOURS, Math.max(0, todayRecord.netHours))
          : 0;

      const pct = Math.min(100, Math.round((computedHours / MAX_DAILY_NET_HOURS) * 100));

      return {
        workedDisplay: formatWorkedHoursDisplay(computedHours, false),
        timeInDisplay: todayRecord?.checkInTime || '00:00 PM',
        timeOutDisplay: todayRecord?.checkOutTime || '00:00 PM',
        hasTimeIn: Boolean(todayRecord?.checkInTime),
        hasTimeOut: Boolean(todayRecord?.checkOutTime),
        progressPct: pct
      };
    }

    // Active stopwatch ticking from checkInTimestamp
    const elapsedMs = checkInMs !== null ? Math.max(0, nowMs - checkInMs) : 0;
    const liveHours = Math.min(MAX_DAILY_NET_HOURS, Math.max(0, elapsedMs / 3600000));
    const pct = Math.min(100, Math.round((liveHours / MAX_DAILY_NET_HOURS) * 100));

    return {
      workedDisplay: formatWorkedHoursDisplay(liveHours, true),
      timeInDisplay: todayRecord?.checkInTime || '00:00 PM',
      timeOutDisplay: '00:00 PM',
      hasTimeIn: Boolean(todayRecord?.checkInTime),
      hasTimeOut: false,
      progressPct: pct
    };
  }, [hasCheckedIn, hasCheckedOut, isExcused, todayRecord, checkInMs, checkOutMs, nowMs]);

  const nowDate = useMemo(() => new Date(nowMs), [nowMs]);

  // Live clock formatting ("07:56 AM")
  const timeParts = useMemo(() => {
    const hours24 = nowDate.getHours();
    const ampm = hours24 >= 12 ? 'PM' : 'AM';
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    const mins = String(nowDate.getMinutes()).padStart(2, '0');
    return {
      clock: `${String(hours12).padStart(2, '0')}:${mins}`,
      ampm
    };
  }, [nowDate]);

  // Formatted date ("Friday, December 11")
  const dateDisplay = useMemo(() => {
    return nowDate.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    });
  }, [nowDate]);

  return (
    <div
      className="w-full max-w-[480px] rounded-[24px] p-7 sm:p-8 text-white relative overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, #CC0000 0%, #B30000 60%, #990000 100%)',
        opacity: isMounted ? 1 : 0,
        transform: isMounted ? 'translateY(0px)' : 'translateY(12px)',
        transition:
          'opacity 380ms cubic-bezier(0.22, 1, 0.36, 1), transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
        boxShadow: '0 20px 44px rgba(139, 0, 0, 0.22)'
      }}
    >
      {/* Top Row: White Status Pill + Goal 8h Progress Ring */}
      <div className="flex items-start justify-between gap-4">
        <div className="inline-flex items-center gap-2 bg-white text-[#111827] px-3.5 py-1.5 rounded-full text-[12px] font-semibold">
          <span
            className={`w-2 h-2 rounded-full ${statusDisplay.dotClass}`}
            aria-hidden="true"
          />
          <span>{statusDisplay.label}</span>
        </div>

        <GoalProgressRing progressPct={metrics.progressPct} goalLabel="8h" />
      </div>

      {/* Middle Row: 44px White Rounded-Square Clock Icon + Digital Clock + Date */}
      <div className="mt-2 flex items-center gap-4">
        <div className="w-[44px] h-[44px] rounded-[12px] bg-white flex items-center justify-center shrink-0">
          <Clock className="w-5 h-5 text-[#CC0000]" strokeWidth={2.25} />
        </div>

        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5 leading-none tabular-nums">
            <span className="text-[34px] font-bold tracking-tight text-white">
              {timeParts.clock}
            </span>
            <span className="text-[18px] font-semibold text-white/95">
              {timeParts.ampm}
            </span>
          </div>
          <div className="text-[13.5px] text-white/85 mt-1.5 truncate">
            {dateDisplay}
          </div>
        </div>
      </div>

      {/* Bottom 3-Column Metrics Strip: Worked Hrs | Time in | Time out */}
      <div className="mt-8 grid grid-cols-3 gap-4 items-start">
        {/* Column 1: Worked Hrs */}
        <div className="min-w-0">
          <div className="text-[12.5px] font-semibold text-white/95 leading-tight">
            Worked Hrs
          </div>
          <div className="mt-1.5 text-[24px] sm:text-[26px] font-bold text-white tabular-nums leading-none tracking-tight">
            {metrics.workedDisplay}
          </div>
        </div>

        {/* Column 2: Time in */}
        <div className="min-w-0">
          <div className="text-[12.5px] font-semibold text-white/95 leading-tight">
            Time in
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[13.5px] text-white tabular-nums leading-tight">
            <Clock className="w-3.5 h-3.5 text-white/80 shrink-0" />
            <span
              className={
                metrics.hasTimeIn
                  ? 'font-bold text-white whitespace-nowrap'
                  : 'font-medium text-white/80 whitespace-nowrap'
              }
            >
              {metrics.timeInDisplay}
            </span>
          </div>
        </div>

        {/* Column 3: Time out */}
        <div className="min-w-0">
          <div className="text-[12.5px] font-semibold text-white/95 leading-tight">
            Time out
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[13.5px] text-white tabular-nums leading-tight">
            <Clock className="w-3.5 h-3.5 text-white/80 shrink-0" />
            <span
              className={
                metrics.hasTimeOut
                  ? 'font-bold text-white whitespace-nowrap'
                  : 'font-medium text-white/80 whitespace-nowrap'
              }
            >
              {metrics.timeOutDisplay}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
