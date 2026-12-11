import React, { useMemo, useState, useEffect } from 'react';
import { useAttendance, formatTime24To12 } from '../context/AttendanceContext';
import {
  calculateNetWorkHours,
  formatLunchHoursLabel,
  formatTotalHoursLabel,
  getRecordLunchHours
} from '../utils/workHours';
import { Member } from '../types/attendance';
import { MemberAvatar } from './member/MemberAvatar';
import { StatsOverview } from './StatsOverview';
import { ArrowRight, Clock, ShieldCheck } from 'lucide-react';

interface DashboardOverviewProps {
  onOpenAttendance: () => void;
  onOpenReports: () => void;
}

const PRESENCE_STALE_MS = 75000;

function isMemberOnline(member: Member, nowMs: number): boolean {
  return (
    member.status === 'Active' &&
    member.isOnline === true &&
    typeof member.lastSeenMs === 'number' &&
    nowMs - member.lastSeenMs < PRESENCE_STALE_MS
  );
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  onOpenAttendance,
  onOpenReports
}) => {
  const { activeMembers, records, todayDate, settings } = useAttendance();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const todayRecords = useMemo(() => {
    return records
      .filter((r) => r.date === todayDate)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [records, todayDate]);

  const sortedPresenceRoster = useMemo(() => {
    return [...activeMembers].sort((a, b) => {
      const aOnline = isMemberOnline(a, nowMs) ? 0 : 1;
      const bOnline = isMemberOnline(b, nowMs) ? 0 : 1;
      if (aOnline !== bOnline) return aOnline - bOnline;
      return a.name.localeCompare(b.name);
    });
  }, [activeMembers, nowMs]);

  const onlineMembersCount = useMemo(() => {
    return activeMembers.filter((m) => isMemberOnline(m, nowMs)).length;
  }, [activeMembers, nowMs]);

  const tracksBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; presentOrLate: number }>();
    const todayById = new Map(todayRecords.map((r) => [r.memberId, r]));
    const todayByEmail = new Map(
      todayRecords
        .filter((r) => Boolean(r.memberEmail))
        .map((r) => [(r.memberEmail || '').toLowerCase(), r])
    );

    for (const m of activeMembers) {
      const trackName = m.track || 'General';
      const entry = map.get(trackName) || { total: 0, presentOrLate: 0 };
      entry.total += 1;
      const rec =
        todayById.get(m.id) ||
        (m.email ? todayByEmail.get(m.email.toLowerCase()) : undefined);
      if (rec && (rec.status === 'Present' || rec.status === 'Late')) {
        entry.presentOrLate += 1;
      }
      map.set(trackName, entry);
    }

    return Array.from(map.entries()).map(([track, data]) => ({
      track,
      total: data.total,
      presentOrLate: data.presentOrLate,
      rate: data.total > 0 ? Math.round((data.presentOrLate / data.total) * 100) : 0
    }));
  }, [activeMembers, todayRecords]);

  return (
    <div className="space-y-5">
      <StatsOverview />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        
        {/* Left Column: Today's Recent Activity + Active Roster Presence */}
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-white border border-[#EFEFEF] rounded-[16px] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EFEFEF] flex items-center justify-between">
              <div>
                <h2 className="text-[15px] font-semibold text-[#111827]">Today&apos;s Session Log</h2>
                <p className="text-[12px] text-[#6B7280] tabular-nums mt-0.5">
                  {todayDate} · {todayRecords.length} logged
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenAttendance}
                className="h-8 px-3.5 rounded-full text-[12px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>Open Attendance Matrix</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {todayRecords.length === 0 ? (
              <div className="px-5 py-12 text-center text-[13px] text-[#6B7280]">
                No check-ins recorded for today yet. Open the Attendance Matrix to log statuses.
              </div>
            ) : (
              <div className="divide-y divide-[#EFEFEF]">
                {todayRecords.map((rec) => {
                  const badgeStyle =
                    rec.status === 'Present'
                      ? 'bg-[#F7FCF9] text-emerald-700 border-l-[3px] border-l-[#10B981]'
                      : rec.status === 'Late'
                      ? 'bg-[#FEFCE8] text-amber-800 border-l-[3px] border-l-[#F59E0B]'
                      : rec.status === 'Absent'
                      ? 'bg-[#FFF5F5] text-[#CC0000] border-l-[3px] border-l-[#CC0000]'
                      : 'bg-[#F4F5F7] text-[#4B5563] border-l-[3px] border-l-[#9CA3AF]';

                  const baseLunchHrs = getRecordLunchHours(rec);
                  const activeLunchMs = rec.lunchStartAt ? Date.parse(rec.lunchStartAt) : NaN;
                  const liveLunchHrs =
                    !rec.checkOutTime && !isNaN(activeLunchMs)
                      ? baseLunchHrs + Math.max(0, (nowMs - activeLunchMs) / 3600000)
                      : baseLunchHrs;

                  let displayTotalHrs = 0;
                  let hasTotalHrs = false;
                  if (typeof rec.totalHours === 'number' && (rec.checkOutTime || rec.totalHours > 0 || rec.status === 'Absent' || rec.status === 'Excused')) {
                    displayTotalHrs = Math.min(8.0, Math.max(0, rec.totalHours));
                    hasTotalHrs = true;
                  } else if (typeof rec.netHours === 'number' && rec.checkOutTime) {
                    displayTotalHrs = Math.min(8.0, Math.max(0, rec.netHours));
                    hasTotalHrs = true;
                  } else if (rec.checkInAt && !rec.checkOutTime && (rec.status === 'Present' || rec.status === 'Late')) {
                    const liveNet = calculateNetWorkHours(rec.checkInAt, nowMs, liveLunchHrs, {
                      applyAutoLunch: false
                    });
                    displayTotalHrs = liveNet.netHours;
                    hasTotalHrs = true;
                  } else if (typeof rec.netMinutes === 'number' && rec.checkOutTime) {
                    displayTotalHrs = Math.min(8.0, Math.max(0, rec.netMinutes / 60));
                    hasTotalHrs = true;
                  }

                  const shiftRangeLabel = rec.checkInTime
                    ? rec.checkOutTime
                      ? `${rec.checkInTime} – ${rec.checkOutTime}`
                      : rec.lunchStartAt
                      ? `In ${rec.checkInTime} · On Lunch`
                      : `In ${rec.checkInTime} · Active`
                    : '—';

                  return (
                    <div
                      key={rec.id}
                      className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-[#F8F9FA] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[#111827] truncate">
                          {rec.memberName}
                        </div>
                        <div className="text-[12px] text-[#6B7280] truncate">
                          {rec.role} {rec.notes ? `· ${rec.notes}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right tabular-nums">
                          <div className="text-[12px] text-[#6B7280]">
                            {shiftRangeLabel}
                          </div>
                          <div className="text-[11px] text-[#6B7280] flex items-center justify-end gap-2 mt-0.5">
                            <span>Lunch: {formatLunchHoursLabel(liveLunchHrs)}</span>
                            {hasTotalHrs && (
                              <span className="font-semibold text-[#111827]">
                                · {formatTotalHoursLabel(displayTotalHrs)}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className={`px-3 py-1 rounded-md text-[12px] font-medium ${badgeStyle}`}>
                          {rec.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Roster & Live Presence */}
          <div className="bg-white border border-[#EFEFEF] rounded-[16px] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#EFEFEF] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-semibold text-[#111827]">
                  Active Roster &amp; Live Presence
                </h2>
                <p className="text-[12px] text-[#6B7280] mt-0.5">
                  Real-time workspace heartbeat across enrolled Partners &amp; Trainees
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F8F9FA] border border-[#EFEFEF] text-[12px] font-medium text-[#111827] tabular-nums shrink-0">
                <span className="w-2 h-2 rounded-full bg-[#10B981]" aria-hidden="true" />
                <span>{onlineMembersCount} Online</span>
                <span className="text-[#9CA3AF]">/</span>
                <span className="text-[#6B7280]">{activeMembers.length} Active</span>
              </div>
            </div>

            {sortedPresenceRoster.length === 0 ? (
              <div className="px-5 py-10 text-center text-[13px] text-[#6B7280]">
                No active members enrolled yet.
              </div>
            ) : (
              <div className="divide-y divide-[#EFEFEF]">
                {sortedPresenceRoster.map((member) => {
                  const online = isMemberOnline(member, nowMs);
                  return (
                    <div
                      key={member.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F8F9FA] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <MemberAvatar
                          name={member.name}
                          avatarUrl={member.avatarUrl}
                          avatarTheme={member.avatarTheme}
                          avatarColor={member.avatarColor}
                          sizeClass="w-8 h-8"
                          textSizeClass="text-[11px]"
                          showLiveDot={online}
                          showOfflineDot={!online}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[13px] font-medium text-[#111827] truncate">
                              {member.name}
                            </span>
                            {(member.customStatusEmoji || member.customStatusText) && (
                              <span
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FAFAFA] border text-[11px] font-medium text-[#111827] whitespace-nowrap"
                                style={{ borderColor: `${member.avatarColor || '#CC0000'}33` }}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{ backgroundColor: member.avatarColor || '#CC0000' }}
                                  aria-hidden="true"
                                />
                                {member.customStatusEmoji && <span>{member.customStatusEmoji}</span>}
                                {member.customStatusText && <span>{member.customStatusText}</span>}
                              </span>
                            )}
                          </div>
                          <div className="text-[12px] text-[#6B7280] truncate">
                            {member.role} · {member.track || 'General'}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {online ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium border bg-emerald-50 text-emerald-700 border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                            <span>Online</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium border bg-[#F3F4F6] text-[#6B7280] border-[#E5E7EB]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#9CA3AF]" aria-hidden="true" />
                            <span>Offline</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Track Breakdown & Session Policy */}
        <div className="space-y-5">
          <div className="bg-white border border-[#EFEFEF] rounded-[16px] p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[15px] font-semibold text-[#111827]">Tracks &amp; Teams</h2>
              <button
                type="button"
                onClick={onOpenReports}
                className="text-[12px] font-medium text-[#CC0000] hover:text-[#A30000] cursor-pointer"
              >
                Full Report
              </button>
            </div>

            {tracksBreakdown.length === 0 ? (
              <p className="text-[13px] text-[#6B7280]">No active members enrolled yet.</p>
            ) : (
              <div className="space-y-3.5">
                {tracksBreakdown.map((item) => (
                  <div key={item.track} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-medium text-[#111827] truncate">{item.track}</span>
                      <span className="text-[#6B7280] tabular-nums">
                        {item.presentOrLate}/{item.total} ({item.rate}%)
                      </span>
                    </div>
                    <div className="w-full bg-[#F4F5F7] h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-[#CC0000] h-full rounded-full transition-all duration-300"
                        style={{ width: `${item.rate}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#F8F9FA] border border-[#EFEFEF] rounded-[16px] p-5 space-y-3">
            <h3 className="text-[13px] font-semibold text-[#111827]">Session Configuration</h3>
            <div className="flex items-center justify-between text-[12px]">
              <span className="inline-flex items-center gap-1.5 text-[#6B7280]">
                <Clock className="w-3.5 h-3.5" />
                <span>Auto-Late Cutoff</span>
              </span>
              <span className="font-semibold text-[#111827] tabular-nums">
                {formatTime24To12(settings.lateCutoffTime)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[12px]">
              <span className="inline-flex items-center gap-1.5 text-[#6B7280]">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Past Date Lock</span>
              </span>
              <span className="font-semibold text-[#111827]">
                {settings.lockPastDates ? 'Enabled' : 'Unlocked'}
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};
