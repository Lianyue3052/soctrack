import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Play, Utensils } from 'lucide-react';
import { AttendanceRecord } from '../../types/attendance';
import {
  calculateNetWorkHours,
  formatLunchDecimalHours,
  formatMinutesAsClockDuration,
  getRecordLunchHours
} from '../../utils/workHours';
import { GoalProgressRing } from './GoalProgressRing';

interface ShiftHeroCardProps {
  todayRecord?: AttendanceRecord;
  busy?: boolean;
  onStartLunch: () => void;
  onEndLunch: () => void;
  onOpenEmergencyLeave: () => void;
}

export const ShiftHeroCard: React.FC<ShiftHeroCardProps> = ({
  todayRecord,
  busy = false,
  onStartLunch,
  onEndLunch,
  onOpenEmergencyLeave
}) => {
  const [isMounted, setIsMounted] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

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

  // Live 1000ms clock & shift duration ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const isExcused = todayRecord?.status === 'Excused';
  const hasCheckedIn = Boolean(todayRecord?.checkInAt || todayRecord?.checkInTime);
  const hasCheckedOut = Boolean(todayRecord?.checkOutAt || todayRecord?.checkOutTime);
  const isOnLunch = Boolean(todayRecord?.lunchStartAt && !hasCheckedOut);

  // Derive shift status pill
  const statusDisplay = useMemo(() => {
    if (isExcused) {
      return { label: 'Excused', dotClass: 'bg-[#6B7280]' };
    }
    if (hasCheckedOut) {
      return { label: 'Completed', dotClass: 'bg-[#10B981]' };
    }
    if (isOnLunch) {
      return { label: 'On Lunch', dotClass: 'bg-[#F59E0B]' };
    }
    if (hasCheckedIn) {
      return { label: 'Working', dotClass: 'bg-[#10B981]' };
    }
    return { label: 'Absent', dotClass: 'bg-[#9CA3AF]' };
  }, [isExcused, hasCheckedOut, isOnLunch, hasCheckedIn]);

  // Compute live lunch & net worked metrics (with strict 8h cap and lunch exclusion)
  const metrics = useMemo(() => {
    const storedLunchHours = getRecordLunchHours(todayRecord);

    let liveLunchAddHours = 0;
    if (isOnLunch && todayRecord?.lunchStartAt) {
      const lunchStartMs = Date.parse(todayRecord.lunchStartAt);
      if (!isNaN(lunchStartMs)) {
        liveLunchAddHours = Math.max(0, (now.getTime() - lunchStartMs) / 3600000);
      }
    }

    const totalLunchHours = storedLunchHours + liveLunchAddHours;

    if (!todayRecord?.checkInAt || isExcused) {
      return {
        workedDisplay: '00:00h',
        workedRange: '00:00 - 08:00h',
        checkInDisplay: todayRecord?.checkInTime || '00:00 PM',
        checkOutDisplay: '',
        hasCheckInValue: Boolean(todayRecord?.checkInTime),
        lunchDisplay: formatLunchDecimalHours(storedLunchHours),
        progressPct: 0,
        autoLunchDeducted: false
      };
    }

    if (hasCheckedOut && todayRecord.checkOutAt) {
      const finalNet = calculateNetWorkHours(
        todayRecord.checkInAt,
        todayRecord.checkOutAt,
        storedLunchHours,
        { applyAutoLunch: true }
      );
      const netMins =
        typeof todayRecord.totalHours === 'number'
          ? Math.min(480, Math.max(0, Math.round(todayRecord.totalHours * 60)))
          : typeof todayRecord.netMinutes === 'number'
          ? todayRecord.netMinutes
          : finalNet.netMinutes;
      const pct = Math.min(100, Math.round((netMins / 480) * 100));

      return {
        workedDisplay: formatMinutesAsClockDuration(netMins),
        workedRange: '00:00 - 08:00h',
        checkInDisplay: todayRecord.checkInTime || '—',
        checkOutDisplay: todayRecord.checkOutTime || '',
        hasCheckInValue: true,
        lunchDisplay: formatLunchDecimalHours(
          todayRecord.autoLunchDeducted
            ? Math.max(storedLunchHours, 1.0)
            : storedLunchHours
        ),
        progressPct: pct,
        autoLunchDeducted: Boolean(todayRecord.autoLunchDeducted || finalNet.autoLunchDeducted)
      };
    }

    // Active shift: pause elapsed ticker at lunchStartAt while On Lunch
    const effectiveEnd =
      isOnLunch && todayRecord.lunchStartAt ? todayRecord.lunchStartAt : now;
    const liveNet = calculateNetWorkHours(
      todayRecord.checkInAt,
      effectiveEnd,
      storedLunchHours,
      { applyAutoLunch: false }
    );

    return {
      workedDisplay: formatMinutesAsClockDuration(liveNet.netMinutes),
      workedRange: '00:00 - 08:00h',
      checkInDisplay: todayRecord.checkInTime || '—',
      checkOutDisplay: '',
      hasCheckInValue: true,
      lunchDisplay: formatLunchDecimalHours(totalLunchHours),
      progressPct: liveNet.progressPct,
      autoLunchDeducted: false
    };
  }, [todayRecord, now, isOnLunch, isExcused, hasCheckedOut]);

  // Live clock formatting ("12:52 PM") & date ("Tuesday, February 17")
  const timeParts = useMemo(() => {
    const hours24 = now.getHours();
    const ampm = hours24 >= 12 ? 'PM' : 'AM';
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    const mins = String(now.getMinutes()).padStart(2, '0');
    return {
      clock: `${String(hours12).padStart(2, '0')}:${mins}`,
      ampm
    };
  }, [now]);

  const dateDisplay = useMemo(() => {
    return now.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric'
    });
  }, [now]);

  const showLunchButton = hasCheckedIn && !hasCheckedOut && !isExcused;

  return (
    <div
      className="w-full max-w-[460px] rounded-[24px] p-6 sm:p-7 text-white relative overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, #CC0000 0%, #A30000 55%, #8B0000 100%)',
        opacity: isMounted ? 1 : 0,
        transform: isMounted ? 'translateY(0px)' : 'translateY(12px)',
        transition:
          'opacity 380ms cubic-bezier(0.22, 1, 0.36, 1), transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
        boxShadow: '0 20px 44px rgba(139, 0, 0, 0.22)'
      }}
    >
      {/* Top Row: Status Pill + 8h Goal Progress Ring */}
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

      {/* Middle Row: 44px White Clock Square + Live 32px Clock + Date */}
      <div className="mt-3 flex items-center gap-4">
        <div className="w-[44px] h-[44px] rounded-[12px] bg-white flex items-center justify-center shrink-0">
          <Clock className="w-5 h-5 text-[#CC0000]" strokeWidth={2.25} />
        </div>

        <div className="min-w-0">
          <div className="flex items-baseline gap-1.5 leading-none tabular-nums">
            <span className="text-[32px] font-bold tracking-tight text-white">
              {timeParts.clock}
            </span>
            <span className="text-[18px] font-semibold text-white/95">
              {timeParts.ampm}
            </span>
          </div>
          <div className="text-[13px] text-white/80 mt-1.5 truncate">
            {dateDisplay}
          </div>
        </div>
      </div>

      {/* 3-Column Metrics Strip */}
      <div className="mt-6 grid grid-cols-3 divide-x divide-white/20">
        {/* Column 1: Worked Hrs */}
        <div className="pr-2.5">
          <div className="text-[13px] font-semibold text-white/95 leading-tight">
            Worked Hrs
          </div>
          <div className="mt-1.5 text-[14px] font-bold text-white tabular-nums leading-tight">
            {metrics.workedDisplay}
          </div>
          <div className="mt-0.5 text-[11px] text-white/70 tabular-nums truncate">
            {metrics.workedRange}
          </div>
        </div>

        {/* Column 2: Check In */}
        <div className="px-2.5">
          <div className="text-[13px] font-semibold text-white/95 leading-tight">
            Check In
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-[13px] text-white tabular-nums leading-tight">
            <Clock className="w-3.5 h-3.5 text-white/75 shrink-0" />
            <span
              className={
                metrics.hasCheckInValue
                  ? 'font-bold text-white'
                  : 'font-medium text-white/75'
              }
            >
              {metrics.checkInDisplay}
            </span>
          </div>
          {metrics.checkOutDisplay ? (
            <div className="mt-0.5 text-[11px] text-white/80 font-medium tabular-nums">
              Out: {metrics.checkOutDisplay}
            </div>
          ) : todayRecord?.status === 'Late' ? (
            <div className="mt-0.5 text-[11px] text-amber-200 font-medium">
              Late arrival
            </div>
          ) : null}
        </div>

        {/* Column 3: Lunch Break (hrs) */}
        <div className="pl-2.5">
          <div className="text-[13px] font-semibold text-white/95 leading-tight">
            Lunch Break
          </div>
          <div className="mt-1.5 flex items-center gap-1 text-[13px] text-white tabular-nums leading-tight">
            <Clock className="w-3.5 h-3.5 text-white/75 shrink-0" />
            <span className="font-bold text-white">{metrics.lunchDisplay}</span>
          </div>
          {metrics.autoLunchDeducted ? (
            <div className="mt-0.5 text-[10.5px] text-white/75">
              1.0 hr auto-deducted
            </div>
          ) : isOnLunch ? (
            <div className="mt-0.5 text-[10.5px] text-amber-200 font-medium">
              Lunch timer running
            </div>
          ) : null}
        </div>
      </div>

      {/* Dedicated Lunch Break Toggle Button (Visible when Working or On Lunch) */}
      {showLunchButton && (
        <button
          type="button"
          disabled={busy}
          onClick={isOnLunch ? onEndLunch : onStartLunch}
          className={`mt-5 w-full h-11 rounded-full text-[13.5px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
            isOnLunch
              ? 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
              : 'bg-white text-[#CC0000] hover:bg-white/95'
          }`}
        >
          <Utensils className="w-4 h-4 shrink-0" />
          <span>{isOnLunch ? 'End Lunch' : 'Start Lunch'}</span>
          {isOnLunch && (
            <span className="text-[12px] font-bold tabular-nums px-2 py-0.5 rounded-full bg-[#92400E]/10">
              {metrics.lunchDisplay}
            </span>
          )}
        </button>
      )}

      {/* Bottom Emergency Leave Translucent Dark-Crimson Pill CTA */}
      <button
        type="button"
        disabled={hasCheckedOut || isExcused || busy}
        onClick={onOpenEmergencyLeave}
        className={`${
          showLunchButton ? 'mt-3' : 'mt-6'
        } w-full h-12 rounded-full border border-white/15 text-white text-[14px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-default hover:brightness-110`}
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.22)' }}
      >
        <span>
          {isExcused
            ? 'Emergency Leave Logged'
            : hasCheckedOut
            ? 'Shift Finalized for Today'
            : 'Emergency Leave'}
        </span>
        {!isExcused && !hasCheckedOut && (
          <Play className="w-3.5 h-3.5 fill-white text-white" />
        )}
      </button>
    </div>
  );
};
