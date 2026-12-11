import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  LogOut,
  Pencil,
  Clock,
  CalendarCheck2,
  RotateCcw,
  Download,
  CalendarRange
} from 'lucide-react';
import { useAttendance } from '../../context/AttendanceContext';
import { SoldOutShieldLogo } from '../BrandLogo';
import {
  calculateNetWorkHours,
  formatHoursValue,
  formatLunchHoursLabel,
  formatMinutesAsHoursMinutes,
  formatTotalHoursLabel,
  getRecordLunchHours
} from '../../utils/workHours';
import { getPayrollCutoffPeriods } from '../../utils/payrollCutoff';
import {
  downloadTimesheetTxt,
  formatFullDateYMD,
  getCappedRecordHours,
  getWeekdaysInRange,
  isWeekdayYMD
} from '../../utils/timesheetExport';
import { ShiftHeroCard } from './ShiftHeroCard';
import { RippleCheckButton, ShiftButtonPhase } from './RippleCheckButton';
import { EmergencyLeaveModal } from './EmergencyLeaveModal';
import { ProfileStatusModal } from './ProfileStatusModal';
import { MemberAvatar, isValidHexColor } from './MemberAvatar';

type MemberViewMode = 'stage' | 'history';
type HistoryCutoffMode = 'current' | 'previous' | 'custom';

function getGreetingPrefix(hour: number): string {
  if (hour < 12) return 'Good Morning';
  if (hour < 18) return 'Good Afternoon';
  return 'Good Evening';
}

export const MemberDashboard: React.FC = () => {
  const {
    user,
    currentMember,
    ownAppUser,
    systemRole,
    records,
    todayDate,
    settings,
    firebaseError,
    logout,
    memberCheckIn,
    memberStartLunch,
    memberEndLunch,
    memberCheckOut,
    memberResetShift,
    memberSubmitLeave,
    updateOwnProfileAndStatus,
    setMemberPresence
  } = useAttendance();

  const [viewMode, setViewMode] = useState<MemberViewMode>('stage');
  const [busy, setBusy] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  // History Payroll Cutoff Selector
  const cutoffWindows = useMemo(
    () =>
      getPayrollCutoffPeriods(
        todayDate,
        settings.payrollPeriod1StartDay ?? 1,
        settings.payrollPeriod1EndDay ?? 15
      ),
    [todayDate, settings.payrollPeriod1StartDay, settings.payrollPeriod1EndDay]
  );

  const [cutoffMode, setCutoffMode] = useState<HistoryCutoffMode>('current');
  const [customStartDate, setCustomStartDate] = useState<string>(cutoffWindows.current.startDate);
  const [customEndDate, setCustomEndDate] = useState<string>(cutoffWindows.current.endDate);

  useEffect(() => {
    if (cutoffMode === 'current') {
      setCustomStartDate(cutoffWindows.current.startDate);
      setCustomEndDate(cutoffWindows.current.endDate);
    } else if (cutoffMode === 'previous') {
      setCustomStartDate(cutoffWindows.previous.startDate);
      setCustomEndDate(cutoffWindows.previous.endDate);
    }
  }, [cutoffMode, cutoffWindows]);

  const activeRange = useMemo(() => {
    if (cutoffMode === 'current') {
      return {
        startDate: cutoffWindows.current.startDate,
        endDate: cutoffWindows.current.endDate
      };
    }
    if (cutoffMode === 'previous') {
      return {
        startDate: cutoffWindows.previous.startDate,
        endDate: cutoffWindows.previous.endDate
      };
    }
    const start = customStartDate <= customEndDate ? customStartDate : customEndDate;
    const end = customStartDate <= customEndDate ? customEndDate : customStartDate;
    return { startDate: start, endDate: end };
  }, [cutoffMode, cutoffWindows, customStartDate, customEndDate]);

  const presenceFnRef = useRef(setMemberPresence);
  presenceFnRef.current = setMemberPresence;

  // Real-time Online / Offline Presence Tracking (mount + 30s heartbeat + beforeunload)
  useEffect(() => {
    if (!currentMember?.id) return;

    void presenceFnRef.current(true).catch(() => {});

    const heartbeatTimer = window.setInterval(() => {
      void presenceFnRef.current(true).catch(() => {});
    }, 30000);

    const handleBeforeUnload = () => {
      void presenceFnRef.current(false).catch(() => {});
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.clearInterval(heartbeatTimer);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [currentMember?.id]);

  const displayName =
    currentMember?.name ||
    ownAppUser?.name ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'Member';
  const firstName = displayName.trim().split(/\s+/)[0] || displayName;
  const avatarUrl = currentMember?.avatarUrl ?? ownAppUser?.avatarUrl ?? user?.photoURL ?? '';
  const rawAvatarColor = currentMember?.avatarColor ?? ownAppUser?.avatarColor ?? '#CC0000';
  const avatarColor = isValidHexColor(rawAvatarColor) ? rawAvatarColor.toUpperCase() : '#CC0000';
  const statusEmoji = currentMember?.customStatusEmoji ?? ownAppUser?.customStatusEmoji ?? '';
  const statusText = currentMember?.customStatusText ?? ownAppUser?.customStatusText ?? '';
  const hasCustomStatus = Boolean(statusEmoji || statusText);
  const activeStatusDisplay = hasCustomStatus
    ? `${statusEmoji ? `${statusEmoji} ` : ''}${statusText}`.trim()
    : 'Available';

  const greetingText = useMemo(() => {
    const h = new Date().getHours();
    return `${getGreetingPrefix(h)}, ${firstName}`;
  }, [firstName]);

  // Records belonging strictly to this member, newest first
  const myRecords = useMemo(() => {
    const emailLower = user?.email?.trim().toLowerCase() || '';
    return [...records]
      .filter(
        (r) =>
          (currentMember && r.memberId === currentMember.id) ||
          (emailLower && r.memberEmail?.toLowerCase() === emailLower)
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [records, currentMember, user]);

  // Weekdays-only (Mon-Fri) records inside the selected cutoff range
  const filteredWeekdayRecords = useMemo(() => {
    return myRecords.filter(
      (r) =>
        r.date >= activeRange.startDate &&
        r.date <= activeRange.endDate &&
        isWeekdayYMD(r.date)
    );
  }, [myRecords, activeRange]);

  const historySummary = useMemo(() => {
    const weekdaysCount = getWeekdaysInRange(activeRange.startDate, activeRange.endDate).length;
    const totalHours = filteredWeekdayRecords.reduce(
      (acc, rec) => acc + getCappedRecordHours(rec),
      0
    );
    const loggedDays = filteredWeekdayRecords.filter(
      (r) => r.status === 'Present' || r.status === 'Late'
    ).length;
    return {
      weekdaysCount,
      loggedDays,
      totalHoursLabel: formatHoursValue(totalHours)
    };
  }, [activeRange, filteredWeekdayRecords]);

  const todayRecord = useMemo(
    () => myRecords.find((r) => r.date === todayDate),
    [myRecords, todayDate]
  );

  // Derive RippleCheckButton phase
  const buttonPhase: ShiftButtonPhase = useMemo(() => {
    if (!todayRecord) return 'before';
    if (todayRecord.status === 'Excused') return 'excused';
    if (todayRecord.checkOutAt || todayRecord.checkOutTime) return 'completed';
    if (todayRecord.lunchStartAt) return 'on_lunch';
    if (todayRecord.checkInAt || todayRecord.checkInTime) return 'working';
    return 'before';
  }, [todayRecord]);

  const canResetShift = Boolean(
    todayRecord &&
      (todayRecord.checkInAt ||
        todayRecord.checkInTime ||
        todayRecord.checkOutAt ||
        todayRecord.checkOutTime ||
        todayRecord.status === 'Excused')
  );

  // Formatted completed net hours subtext
  const completedSubtext = useMemo(() => {
    if (!todayRecord) return '0h 00m Logged';
    if (todayRecord.status === 'Excused') return 'Excused Leave';
    if (typeof todayRecord.netMinutes === 'number') {
      return `${formatMinutesAsHoursMinutes(todayRecord.netMinutes)} Logged`;
    }
    if (todayRecord.checkInAt && todayRecord.checkOutAt) {
      const res = calculateNetWorkHours(
        todayRecord.checkInAt,
        todayRecord.checkOutAt,
        getRecordLunchHours(todayRecord),
        { applyAutoLunch: true }
      );
      return `${res.formattedNet} Logged`;
    }
    return '8h 00m Logged';
  }, [todayRecord]);

  const handlePrimaryAction = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (buttonPhase === 'before') {
        await memberCheckIn();
      } else if (buttonPhase === 'working') {
        await memberCheckOut();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleStartLunch = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await memberStartLunch();
    } finally {
      setBusy(false);
    }
  };

  const handleEndLunch = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await memberEndLunch();
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmResetShift = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await memberResetShift();
      if (ok) {
        setIsResetModalOpen(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const memberRoleLabel =
    systemRole.toLowerCase() === 'partner' ? 'Partner' : 'Trainee';

  return (
    <div className="min-h-screen bg-[#FAFAFA] flex flex-col font-sans text-[#111827]">
      {/* Full-Width Top Navigation Bar (Sidebar-Free) */}
      <header className="w-full bg-white border-b border-[#EFEFEF] sticky top-0 z-30">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-8 h-[68px] flex items-center justify-between gap-3">
          {/* Left: Brand Crest + Wordmark + Compact Stage/History Switch */}
          <div className="flex items-center gap-4 sm:gap-6 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <SoldOutShieldLogo className="w-6 h-6 shrink-0" />
              <span className="text-[16px] font-bold tracking-tight text-[#111827] whitespace-nowrap">
                Sold Out
              </span>
            </div>

            <nav
              aria-label="Member views"
              className="inline-flex items-center p-0.5 bg-[#F4F5F7] border border-[#EFEFEF] rounded-full"
            >
              <button
                type="button"
                onClick={() => setViewMode('stage')}
                className={`h-8 px-3 sm:px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'stage'
                    ? 'bg-white text-[#111827] border border-[#EFEFEF] font-semibold'
                    : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                }`}
              >
                <CalendarCheck2 className="w-3.5 h-3.5 text-[#CC0000] shrink-0" />
                <span>Check-In</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('history')}
                className={`h-8 px-3 sm:px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'history'
                    ? 'bg-white text-[#111827] border border-[#EFEFEF] font-semibold'
                    : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                }`}
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>My History</span>
              </button>
            </nav>
          </div>

          {/* Right: Interactive Profile & Status Pill + Sign Out */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsProfileModalOpen(true)}
              className="h-11 bg-[#FAFAFA] hover:bg-[#FFF5F5] border border-[#EFEFEF] hover:border-[#CC0000]/25 rounded-full pl-1.5 pr-3 sm:pr-3.5 flex items-center gap-2.5 transition-colors cursor-pointer group"
              title="Customize Profile & Custom Status"
            >
              <MemberAvatar
                name={displayName}
                avatarUrl={avatarUrl}
                avatarColor={avatarColor}
                sizeClass="w-8 h-8"
                textSizeClass="text-[12px]"
                showLiveDot
              />

              <div className="text-left leading-tight hidden md:block max-w-[220px]">
                <div className="text-[12.5px] font-bold text-[#111827] truncate flex items-center gap-1">
                  <span>{greetingText}</span>
                  <span aria-hidden="true">👋</span>
                </div>
                <div className="text-[11px] font-medium text-[#6B7280] truncate mt-0.5 flex items-center gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: avatarColor }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{activeStatusDisplay}</span>
                </div>
              </div>

              <span className="md:hidden text-[12px] font-semibold text-[#111827] max-w-[90px] truncate">
                {statusEmoji || firstName}
              </span>

              <Pencil className="w-3.5 h-3.5 text-[#9CA3AF] group-hover:text-[#CC0000] transition-colors shrink-0" />
            </button>

            <button
              type="button"
              onClick={logout}
              className="h-10 px-3 sm:px-3.5 rounded-full bg-white hover:bg-[#FFF5F5] border border-[#EFEFEF] hover:border-[#CC0000]/25 text-[12px] font-medium text-[#6B7280] hover:text-[#CC0000] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              aria-label="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Inline Error Banner if Firestore encounters an error */}
      {firebaseError && (
        <div className="max-w-[1280px] w-full mx-auto px-4 sm:px-8 pt-4">
          <div className="px-4 py-2.5 rounded-xl bg-[#FFF5F5] border border-[#CC0000]/25 text-[12px] text-[#CC0000]">
            {firebaseError}
          </div>
        </div>
      )}

      {/* Main Centered Stage */}
      <main className="flex-1 flex flex-col max-w-[1280px] w-full mx-auto px-4 sm:px-8 py-6">
        {viewMode === 'stage' ? (
          <div className="flex-1 flex flex-col lg:flex-row items-center justify-center gap-10 xl:gap-20 py-4">
            <ShiftHeroCard
              todayRecord={todayRecord}
              busy={busy}
              onStartLunch={handleStartLunch}
              onEndLunch={handleEndLunch}
              onOpenEmergencyLeave={() => setIsLeaveModalOpen(true)}
            />

            <div className="flex flex-col items-center">
              <RippleCheckButton
                phase={buttonPhase}
                completedSubtext={completedSubtext}
                busy={busy}
                onAction={handlePrimaryAction}
              />

              {canResetShift && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setIsResetModalOpen(true)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-medium text-[#6B7280] hover:text-[#CC0000] hover:bg-[#FFF5F5] border border-transparent hover:border-[#CC0000]/20 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Shift</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4 max-w-5xl w-full mx-auto py-2">
            {/* History Header + Cutoff Selector + Export Timesheet Button */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h1 className="text-[20px] font-bold text-[#111827]">My Shift History</h1>
                <p className="text-[13px] text-[#6B7280] mt-0.5">
                  Weekdays only (Mon–Fri) · Lunch breaks in hrs · Strict 8.0 hrs daily cap
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center p-0.5 bg-white border border-[#EFEFEF] rounded-full">
                  {(
                    [
                      { id: 'current', label: 'Current Cutoff' },
                      { id: 'previous', label: 'Previous Cutoff' },
                      { id: 'custom', label: 'Custom' }
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCutoffMode(item.id)}
                      className={`h-8 px-3 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                        cutoffMode === item.id
                          ? 'bg-[#FFF5F5] text-[#CC0000] font-semibold'
                          : 'text-[#6B7280] hover:text-[#111827]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {cutoffMode === 'custom' && (
                  <div className="inline-flex items-center gap-1.5 bg-white border border-[#EFEFEF] rounded-full px-3 h-9">
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      aria-label="Custom start date"
                      className="text-[12px] text-[#111827] bg-transparent focus:outline-none tabular-nums"
                    />
                    <span className="text-[#9CA3AF] text-[12px]">–</span>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      aria-label="Custom end date"
                      className="text-[12px] text-[#111827] bg-transparent focus:outline-none tabular-nums"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() =>
                    downloadTimesheetTxt(
                      myRecords,
                      activeRange.startDate,
                      activeRange.endDate
                    )
                  }
                  className="h-9 px-4 rounded-full bg-[#CC0000] hover:bg-[#A30000] text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Timesheet</span>
                </button>
              </div>
            </div>

            {/* Active Cutoff Banner & Summary */}
            <div className="bg-white border border-[#EFEFEF] rounded-[16px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#111827]">
                <CalendarRange className="w-4 h-4 text-[#CC0000] shrink-0" />
                <span>
                  {formatFullDateYMD(activeRange.startDate, true)} -{' '}
                  {formatFullDateYMD(activeRange.endDate, true)}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6B7280] text-[11px] font-medium">
                  Weekdays only ({historySummary.weekdaysCount} workdays)
                </span>
              </div>

              <div className="flex items-center gap-4 text-[12.5px] tabular-nums">
                <span className="text-[#6B7280]">
                  Logged Days:{' '}
                  <strong className="text-[#111827]">{historySummary.loggedDays}</strong>
                </span>
                <span className="text-[#6B7280]">
                  Total Hours:{' '}
                  <strong className="text-[#CC0000]">{historySummary.totalHoursLabel} hrs</strong>
                </span>
              </div>
            </div>

            {/* Weekday-Only History Table */}
            <div className="bg-white border border-[#EFEFEF] rounded-[16px] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#FAFAFA] border-b border-[#EFEFEF] text-[12px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Check In</th>
                      <th className="py-3 px-4">Check Out</th>
                      <th className="py-3 px-4">Lunch Break</th>
                      <th className="py-3 px-4 text-right">Total Hrs</th>
                      <th className="py-3 px-4">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEFEF] text-[13px]">
                    {filteredWeekdayRecords.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 px-4 text-center text-[#6B7280]">
                          No weekday attendance logs recorded in this cutoff range yet.
                        </td>
                      </tr>
                    ) : (
                      filteredWeekdayRecords.map((rec) => {
                        const lunchHours = getRecordLunchHours(rec);
                        const cappedHours = getCappedRecordHours(rec);
                        const hasHours =
                          rec.status !== 'Absent' &&
                          rec.status !== 'Excused' &&
                          (typeof rec.totalHours === 'number' ||
                            typeof rec.netHours === 'number' ||
                            typeof rec.netMinutes === 'number' ||
                            Boolean(rec.checkInAt && rec.checkOutAt));
                        const computedTotalDisplay = hasHours
                          ? formatTotalHoursLabel(cappedHours)
                          : '—';

                        const badgeClass =
                          rec.status === 'Present'
                            ? 'bg-[#F7FCF9] text-emerald-700 border-emerald-200'
                            : rec.status === 'Late'
                            ? 'bg-[#FEFCE8] text-amber-800 border-amber-200'
                            : rec.status === 'Excused'
                            ? 'bg-[#F4F5F7] text-[#4B5563] border-[#E5E7EB]'
                            : 'bg-[#FFF5F5] text-[#CC0000] border-[#CC0000]/20';

                        return (
                          <tr key={rec.id} className="hover:bg-[#FAFAFA] transition-colors">
                            <td className="py-3.5 px-4 font-medium text-[#111827] tabular-nums whitespace-nowrap">
                              {rec.date}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[12px] font-medium border ${badgeClass}`}
                              >
                                {rec.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-[#111827] tabular-nums whitespace-nowrap">
                              {rec.checkInTime || '—'}
                            </td>
                            <td className="py-3.5 px-4 text-[#111827] tabular-nums whitespace-nowrap">
                              {rec.checkOutTime || '—'}
                            </td>
                            <td className="py-3.5 px-4 text-[#6B7280] tabular-nums whitespace-nowrap">
                              {formatLunchHoursLabel(lunchHours)}
                              {rec.autoLunchDeducted && (
                                <span className="ml-1.5 text-[11px] text-[#CC0000] font-medium">
                                  (Auto 1.0 hr)
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right font-semibold text-[#111827] tabular-nums whitespace-nowrap">
                              {computedTotalDisplay}
                            </td>
                            <td className="py-3.5 px-4 text-[#6B7280] max-w-[220px] truncate">
                              {rec.notes || '—'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Emergency Leave Modal */}
      <EmergencyLeaveModal
        isOpen={isLeaveModalOpen}
        todayDate={todayDate}
        onClose={() => setIsLeaveModalOpen(false)}
        onSubmit={memberSubmitLeave}
      />

      {/* Profile & Custom Status Customization Modal */}
      <ProfileStatusModal
        isOpen={isProfileModalOpen}
        initialName={displayName}
        initialAvatarUrl={avatarUrl}
        initialAvatarColor={avatarColor}
        initialStatusEmoji={statusEmoji}
        initialStatusText={statusText}
        role={memberRoleLabel}
        track={currentMember?.track || 'General'}
        email={user?.email || ''}
        onClose={() => setIsProfileModalOpen(false)}
        onSave={updateOwnProfileAndStatus}
      />

      {/* Reset Shift Confirmation Modal */}
      {isResetModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-shift-modal-title"
        >
          <div
            onClick={() => !busy && setIsResetModalOpen(false)}
            className="fixed inset-0 bg-[#111827]/40 backdrop-blur-[2px]"
          />
          <div
            className="relative z-10 w-full max-w-[380px] bg-white border border-[#EFEFEF] rounded-[24px] p-6 space-y-4"
            style={{ boxShadow: '0 24px 48px rgba(17, 24, 39, 0.14)' }}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#FFF5F5] text-[#CC0000] flex items-center justify-center shrink-0">
                <RotateCcw className="w-4 h-4" />
              </div>
              <div>
                <h2
                  id="reset-shift-modal-title"
                  className="text-[15px] font-bold text-[#111827]"
                >
                  Reset today&apos;s shift timestamps?
                </h2>
                <p className="text-[12.5px] text-[#6B7280] mt-1">
                  This clears today&apos;s Check In, Check Out, Lunch Break, and Total Hours so
                  you can re-log your shift cleanly.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFEFEF]">
              <button
                type="button"
                disabled={busy}
                onClick={() => setIsResetModalOpen(false)}
                className="h-9 px-4 rounded-full text-[13px] font-medium text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmResetShift}
                className="h-9 px-4 rounded-full text-[13px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] transition-colors cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Resetting...' : 'Reset Shift'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
