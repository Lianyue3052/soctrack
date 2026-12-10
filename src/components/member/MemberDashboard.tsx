import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  Bell,
  CalendarCheck2,
  Clock,
  FileWarning,
  LogOut,
  Menu,
  Plus,
  X
} from 'lucide-react';
import { formatTime24To12, useAttendance } from '../../context/AttendanceContext';
import { SoldOutShieldLogo } from '../BrandLogo';
import { calculateNetWorkHours, formatMinutesAsHoursMinutes } from '../../utils/workHours';
import { ShiftHeroCard } from './ShiftHeroCard';
import { RippleCheckButton, ShiftButtonPhase } from './RippleCheckButton';
import { EmergencyLeaveModal } from './EmergencyLeaveModal';

type MemberTab = 'checkin' | 'history' | 'leave';

function getGreetingPrefix(hour: number): string {
  if (hour < 12) return 'Good Morning';
  if (hour < 18) return 'Good Afternoon';
  return 'Good Evening';
}

export const MemberDashboard: React.FC = () => {
  const {
    user,
    currentMember,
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
    memberSubmitLeave
  } = useAttendance();

  const [activeTab, setActiveTab] = useState<MemberTab>('checkin');
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [showNotifPopover, setShowNotifPopover] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);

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
    currentMember?.name || user?.displayName || user?.email?.split('@')[0] || 'Member';
  const firstName = displayName.trim().split(/\s+/)[0] || displayName;
  const avatarUrl = user?.photoURL || currentMember?.avatarUrl;
  const roleLabel = systemRole === 'partner' ? 'Partner' : 'Trainee';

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

  const leaveRecords = useMemo(
    () => myRecords.filter((r) => r.status === 'Excused'),
    [myRecords]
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
        todayRecord.lunchMinutes || 0,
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

  const navItems: {
    id: MemberTab;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  }[] = [
    { id: 'checkin', label: 'Check-In', icon: CalendarCheck2 },
    { id: 'history', label: 'My History', icon: Clock },
    { id: 'leave', label: 'Leave Requests', icon: FileWarning }
  ];

  return (
    <div className="min-h-screen bg-[#F4F5F7] lg:p-4 font-sans text-[#111827] pb-16 lg:pb-4">
      {/* Main Rounded Application Shell */}
      <div className="bg-white lg:rounded-[24px] lg:border lg:border-[#EFEFEF] min-h-screen lg:min-h-[calc(100vh-2rem)] flex overflow-hidden">
        {/* Mobile Backdrop */}
        {isMobileOpen && (
          <div
            onClick={() => setIsMobileOpen(false)}
            className="fixed inset-0 bg-[#111827]/25 z-40 lg:hidden"
          />
        )}

        {/* Left Member Sidebar (230px fixed on desktop) */}
        <aside
          className={`fixed top-0 bottom-0 left-0 z-50 w-[230px] lg:static lg:z-auto lg:w-[230px] shrink-0 bg-white border-r border-[#EFEFEF] flex flex-col justify-between transition-transform duration-150 ease-out lg:translate-x-0 ${
            isMobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="px-5 pt-6 pb-4 flex flex-col flex-1 overflow-y-auto">
            <div className="flex items-center justify-between mb-7">
              <div className="flex items-center gap-2.5">
                <SoldOutShieldLogo className="w-6 h-6 shrink-0" />
                <span className="text-[16px] font-bold tracking-tight text-[#111827] whitespace-nowrap">
                  Sold Out
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsMobileOpen(false)}
                className="lg:hidden text-[#6B7280] hover:text-[#111827] p-1 rounded-md cursor-pointer"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[12px] font-bold text-[#111827] mb-3 px-1">
              Main Menu
            </div>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsMobileOpen(false);
                    }}
                    className={`w-full group flex items-center justify-between rounded-xl px-2.5 py-2.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FFF5F5] text-[#111827]'
                        : 'text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 ${
                          isActive
                            ? 'text-[#CC0000]'
                            : 'text-[#6B7280] group-hover:text-[#111827]'
                        }`}
                        strokeWidth={isActive ? 2.25 : 1.75}
                      />
                      <span
                        className={`text-[13px] truncate ${
                          isActive ? 'font-bold text-[#111827]' : 'font-medium'
                        }`}
                      >
                        {item.label}
                      </span>
                    </span>

                    {isActive && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#CC0000] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="px-5 py-4 border-t border-[#EFEFEF]">
            <div className="px-2.5 pb-3 mb-2 border-b border-[#F4F5F7]">
              <div className="text-[12px] font-semibold text-[#111827] truncate">
                {displayName}
              </div>
              <div className="text-[11px] text-[#6B7280]">{roleLabel} Account</div>
            </div>

            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[#6B7280] hover:text-[#CC0000] hover:bg-[#FFF5F5] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Right Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header Bar: Mobile Menu Button (mobile) + Top-Right Greeting & Notification Bell */}
          <header className="px-5 sm:px-8 pt-5 pb-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 lg:hidden">
              <button
                type="button"
                onClick={() => setIsMobileOpen(true)}
                className="p-2 -ml-2 text-[#6B7280] hover:text-[#111827] rounded-lg cursor-pointer"
                aria-label="Open Navigation Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <SoldOutShieldLogo className="w-5 h-5 shrink-0" />
              <span className="text-[15px] font-bold text-[#111827]">Sold Out</span>
            </div>

            {/* Spacer on desktop so greeting aligns strictly top-right matching wireframe */}
            <div className="hidden lg:block" />

            {/* User Greeting Cluster */}
            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="relative shrink-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      className="w-10 h-10 rounded-full object-cover border border-[#EFEFEF]"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#CC0000] text-white text-[14px] font-bold flex items-center justify-center">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span
                    className="w-2.5 h-2.5 rounded-full bg-[#10B981] border-2 border-white absolute bottom-0 right-0"
                    aria-hidden="true"
                  />
                </div>

                <div className="hidden sm:block leading-tight">
                  <div className="text-[14px] font-bold text-[#111827] flex items-center gap-1">
                    <span>{greetingText}</span>
                    <span aria-hidden="true">👋</span>
                  </div>
                  <div className="text-[12px] text-[#6B7280] mt-0.5">
                    Have a productive day
                  </div>
                </div>
              </div>

              {/* Notification Bell */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setShowNotifPopover((v) => !v)}
                  className="w-10 h-10 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] flex items-center justify-center relative transition-colors cursor-pointer"
                  aria-label="Shift policy and notifications"
                >
                  <Bell className="w-4 h-4 text-[#CC0000]" />
                  {firebaseError && (
                    <span className="w-2 h-2 rounded-full bg-[#CC0000] absolute top-2.5 right-2.5 ring-2 ring-[#F3F4F6]" />
                  )}
                </button>

                {showNotifPopover && (
                  <div className="absolute right-0 mt-2 w-72 bg-white border border-[#EFEFEF] rounded-[16px] p-4 shadow-[0_12px_32px_rgba(17,24,39,0.08)] z-40 space-y-2.5">
                    <div className="text-[13px] font-semibold text-[#111827]">
                      Shift Rules &amp; Policy
                    </div>
                    <div className="text-[12px] text-[#6B7280] space-y-1.5 tabular-nums">
                      <div className="flex justify-between">
                        <span>Daily Cap</span>
                        <span className="font-semibold text-[#111827]">8h 00m max</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Auto-Late Cutoff</span>
                        <span className="font-semibold text-[#111827]">
                          {formatTime24To12(settings.lateCutoffTime)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Lunch Rule (&gt;5h)</span>
                        <span className="font-semibold text-[#111827]">1h excluded</span>
                      </div>
                    </div>
                    {firebaseError && (
                      <div className="text-[11px] text-[#CC0000] bg-[#FFF5F5] border border-[#CC0000]/20 rounded-lg px-2.5 py-2">
                        {firebaseError}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Inline Error Banner if Firestore write/read encounters an error */}
          {firebaseError && (
            <div className="mx-5 sm:mx-8 mt-1 px-4 py-2.5 rounded-xl bg-[#FFF5F5] border border-[#CC0000]/25 text-[12px] text-[#CC0000]">
              {firebaseError}
            </div>
          )}

          {/* Main Tab Content */}
          <main className="flex-1 px-5 sm:px-8 py-6 flex flex-col">
            {activeTab === 'checkin' && (
              <div className="flex-1 flex flex-col lg:flex-row items-center justify-center gap-10 xl:gap-16 py-4">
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
            )}

            {activeTab === 'history' && (
              <div className="space-y-4 max-w-5xl w-full mx-auto">
                <div>
                  <h1 className="text-[20px] font-bold text-[#111827]">My History</h1>
                  <p className="text-[13px] text-[#6B7280] mt-0.5">
                    Your daily check-in timestamps, lunch breaks, and net credited hours (8h daily cap)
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
                          <th className="py-3 px-4 text-right">Credited Hrs</th>
                          <th className="py-3 px-4">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFEFEF] text-[13px]">
                        {myRecords.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-12 px-4 text-center text-[#6B7280]">
                              No attendance logs recorded yet. Check in on the Check-In tab to start your first shift.
                            </td>
                          </tr>
                        ) : (
                          myRecords.map((rec) => {
                            const computedNet =
                              typeof rec.netMinutes === 'number'
                                ? formatMinutesAsHoursMinutes(rec.netMinutes)
                                : rec.checkInAt && rec.checkOutAt
                                ? calculateNetWorkHours(
                                    rec.checkInAt,
                                    rec.checkOutAt,
                                    rec.lunchMinutes || 0,
                                    { applyAutoLunch: true }
                                  ).formattedNet
                                : '—';

                            const lunchMins = rec.lunchMinutes || 0;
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
                                  {lunchMins > 0 ? `${lunchMins}m` : '0m'}
                                  {rec.autoLunchDeducted && (
                                    <span className="ml-1.5 text-[11px] text-[#CC0000] font-medium">
                                      (Auto 1h)
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-right font-semibold text-[#111827] tabular-nums whitespace-nowrap">
                                  {computedNet}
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

            {activeTab === 'leave' && (
              <div className="space-y-4 max-w-4xl w-full mx-auto">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h1 className="text-[20px] font-bold text-[#111827]">Leave Requests</h1>
                    <p className="text-[13px] text-[#6B7280] mt-0.5">
                      Log an emergency leave or review your excused absences
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsLeaveModalOpen(true)}
                    className="h-10 px-4 rounded-full text-[13px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] inline-flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Log Emergency Leave</span>
                  </button>
                </div>

                <div className="bg-white border border-[#EFEFEF] rounded-[16px] overflow-hidden">
                  {leaveRecords.length === 0 ? (
                    <div className="py-12 px-4 text-center text-[13px] text-[#6B7280]">
                      You have no excused or emergency leave entries recorded.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EFEFEF]">
                      {leaveRecords.map((rec) => (
                        <div
                          key={rec.id}
                          className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#FAFAFA] transition-colors"
                        >
                          <div>
                            <div className="text-[14px] font-semibold text-[#111827] tabular-nums">
                              {rec.date}
                            </div>
                            <div className="text-[13px] text-[#6B7280] mt-0.5">
                              {rec.notes || 'Emergency Leave'}
                            </div>
                          </div>
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-[12px] font-medium bg-[#F4F5F7] text-[#374151] border border-[#E5E7EB] self-start sm:self-auto">
                            Excused
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Member mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#EFEFEF] h-14 px-4 flex items-center justify-around"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                isActive ? 'text-[#CC0000] font-semibold' : 'text-[#6B7280]'
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={isActive ? 2.25 : 1.75} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Emergency Leave Modal */}
      <EmergencyLeaveModal
        isOpen={isLeaveModalOpen}
        todayDate={todayDate}
        onClose={() => setIsLeaveModalOpen(false)}
        onSubmit={memberSubmitLeave}
      />
    </div>
  );
};
