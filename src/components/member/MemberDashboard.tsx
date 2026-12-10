import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Bell, LogOut, Pencil, Clock, CalendarCheck2 } from 'lucide-react';
import { formatTime24To12, useAttendance } from '../../context/AttendanceContext';
import { SoldOutShieldLogo } from '../BrandLogo';
import {
  calculateNetWorkHours,
  formatLunchHoursLabel,
  formatMinutesAsHoursMinutes,
  formatTotalHoursLabel,
  getRecordLunchHours
} from '../../utils/workHours';
import { ShiftHeroCard } from './ShiftHeroCard';
import { RippleCheckButton, ShiftButtonPhase } from './RippleCheckButton';
import { EmergencyLeaveModal } from './EmergencyLeaveModal';
import { ProfileStatusModal } from './ProfileStatusModal';
import { MemberAvatar } from './MemberAvatar';

type MemberViewMode = 'stage' | 'history';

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
    memberSubmitLeave,
    updateOwnProfileAndStatus,
    setMemberPresence
  } = useAttendance();

  const [viewMode, setViewMode] = useState<MemberViewMode>('stage');
  const [busy, setBusy] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [showNotifPopover, setShowNotifPopover] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifPopover(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const displayName =
    currentMember?.name ||
    ownAppUser?.name ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'Member';
  const firstName = displayName.trim().split(/\s+/)[0] || displayName;
  const avatarUrl = currentMember?.avatarUrl ?? ownAppUser?.avatarUrl ?? user?.photoURL ?? '';
  const avatarTheme = currentMember?.avatarTheme || ownAppUser?.avatarTheme || 'crimson';
  const statusEmoji = currentMember?.customStatusEmoji ?? ownAppUser?.customStatusEmoji ?? '';
  const statusText = currentMember?.customStatusText ?? ownAppUser?.customStatusText ?? '';
  const activeStatusDisplay =
    statusEmoji || statusText
      ? `${statusEmoji ? `${statusEmoji} ` : ''}${statusText}`.trim()
      : '🟢 Available';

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

  const todayRecord = useMemo(
    () => myRecords.find((r) => r.date === todayDate),
    [myRecords, todayDate]
  );

  // Recent Admin remarks / updates for Notification Bell
  const recentRemarks = useMemo(() => {
    return myRecords
      .filter((r) => Boolean(r.notes && r.notes.trim()))
      .slice(0, 4);
  }, [myRecords]);

  // Derive RippleCheckButton phase
  const buttonPhase: ShiftButtonPhase = useMemo(() => {
    if (!todayRecord) return 'before';
    if (todayRecord.status === 'Excused') return 'excused';
    if (todayRecord.checkOutAt || todayRecord.checkOutTime) return 'completed';
    if (todayRecord.lunchStartAt) return 'on_lunch';
    if (todayRecord.checkInAt || todayRecord.checkInTime) return 'working';
    return 'before';
  }, [todayRecord]);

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

          {/* Right: Interactive Profile & Status Pill + Notification Bell + Sign Out */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Interactive Profile & Status Pill */}
            <button
              type="button"
              onClick={() => setIsProfileModalOpen(true)}
              className="h-11 bg-[#FAFAFA] hover:bg-[#FFF5F5] border border-[#EFEFEF] hover:border-[#CC0000]/25 rounded-full pl-1.5 pr-3 sm:pr-3.5 flex items-center gap-2.5 transition-colors cursor-pointer group"
              title="Customize Profile & Live Status"
            >
              <MemberAvatar
                name={displayName}
                avatarUrl={avatarUrl}
                avatarTheme={avatarTheme}
                sizeClass="w-8 h-8"
                textSizeClass="text-[12px]"
                showLiveDot
              />

              <div className="text-left leading-tight hidden md:block max-w-[220px]">
                <div className="text-[12.5px] font-bold text-[#111827] truncate flex items-center gap-1">
                  <span>{greetingText}</span>
                  <span aria-hidden="true">👋</span>
                </div>
                <div className="text-[11px] font-medium text-[#6B7280] truncate mt-0.5">
                  {activeStatusDisplay}
                </div>
              </div>

              <span className="md:hidden text-[12px] font-semibold text-[#111827] max-w-[90px] truncate">
                {statusEmoji || firstName}
              </span>

              <Pencil className="w-3.5 h-3.5 text-[#9CA3AF] group-hover:text-[#CC0000] transition-colors shrink-0" />
            </button>

            {/* Notification Bell Icon */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setShowNotifPopover((v) => !v)}
                className="w-10 h-10 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] flex items-center justify-center relative transition-colors cursor-pointer"
                aria-label="Recent updates and Admin remarks"
              >
                <Bell className="w-4 h-4 text-[#CC0000]" />
                {(recentRemarks.length > 0 || firebaseError) && (
                  <span
                    className="w-2 h-2 rounded-full bg-[#CC0000] absolute top-2.5 right-2.5 ring-2 ring-[#F3F4F6]"
                    aria-hidden="true"
                  />
                )}
              </button>

              {showNotifPopover && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#EFEFEF] rounded-[16px] p-4 shadow-[0_12px_32px_rgba(17,24,39,0.08)] z-40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-semibold text-[#111827]">
                      Updates &amp; Shift Rules
                    </span>
                    <span className="text-[11px] text-[#6B7280] tabular-nums">
                      Max 8.0h/day
                    </span>
                  </div>

                  {recentRemarks.length > 0 ? (
                    <div className="space-y-2 border-b border-[#EFEFEF] pb-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        Recent Remarks &amp; Logs
                      </div>
                      {recentRemarks.map((rec) => (
                        <div
                          key={rec.id}
                          className="p-2.5 rounded-xl bg-[#FAFAFA] border border-[#EFEFEF] text-[12px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#111827] tabular-nums">
                              {rec.date}
                            </span>
                            <span className="text-[11px] font-medium text-[#6B7280]">
                              {rec.status}
                            </span>
                          </div>
                          <p className="text-[#6B7280] mt-0.5 line-clamp-2">
                            {rec.notes}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[12px] text-[#6B7280] border-b border-[#EFEFEF] pb-3">
                      No recent Admin remarks on your logs.
                    </div>
                  )}

                  <div className="text-[12px] text-[#6B7280] space-y-1 tabular-nums">
                    <div className="flex justify-between">
                      <span>Auto-Late Cutoff</span>
                      <span className="font-semibold text-[#111827]">
                        {formatTime24To12(settings.lateCutoffTime)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Auto-Lunch (&gt;5h)</span>
                      <span className="font-semibold text-[#111827]">1.0 hr excluded</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Compact Sign Out Button */}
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

            <RippleCheckButton
              phase={buttonPhase}
              completedSubtext={completedSubtext}
              busy={busy}
              onAction={handlePrimaryAction}
            />
          </div>
        ) : (
          <div className="space-y-4 max-w-5xl w-full mx-auto py-2">
            <div>
              <h1 className="text-[20px] font-bold text-[#111827]">My Shift History</h1>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                Daily check-in timestamps, lunch breaks, and net credited hours (strict 8h daily cap)
              </p>
            </div>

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
                    {myRecords.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 px-4 text-center text-[#6B7280]">
                          No attendance logs recorded yet. Check in to start your first shift.
                        </td>
                      </tr>
                    ) : (
                      myRecords.map((rec) => {
                        const lunchHours = getRecordLunchHours(rec);
                        const computedTotalDisplay =
                          typeof rec.totalHours === 'number'
                            ? formatTotalHoursLabel(Math.min(8.0, Math.max(0, rec.totalHours)))
                            : typeof rec.netHours === 'number'
                            ? formatTotalHoursLabel(Math.min(8.0, Math.max(0, rec.netHours)))
                            : typeof rec.netMinutes === 'number'
                            ? formatTotalHoursLabel(Math.min(8.0, Math.max(0, rec.netMinutes / 60)))
                            : rec.checkInAt && rec.checkOutAt
                            ? formatTotalHoursLabel(
                                calculateNetWorkHours(rec.checkInAt, rec.checkOutAt, lunchHours, {
                                  applyAutoLunch: true
                                }).netHours
                              )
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
        initialAvatarTheme={avatarTheme}
        initialStatusEmoji={statusEmoji}
        initialStatusText={statusText}
        googlePhotoUrl={user?.photoURL || ''}
        role={memberRoleLabel}
        track={currentMember?.track || 'General'}
        email={user?.email || ''}
        onClose={() => setIsProfileModalOpen(false)}
        onSave={updateOwnProfileAndStatus}
      />
    </div>
  );
};
