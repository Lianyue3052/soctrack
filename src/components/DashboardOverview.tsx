import React, { useMemo } from 'react';
import { useAttendance, formatTime24To12 } from '../context/AttendanceContext';
import { formatMinutesAsHoursMinutes } from '../utils/workHours';
import { StatsOverview } from './StatsOverview';
import { ArrowRight, Clock, ShieldCheck } from 'lucide-react';

interface DashboardOverviewProps {
  onOpenAttendance: () => void;
  onOpenReports: () => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  onOpenAttendance,
  onOpenReports
}) => {
  const { activeMembers, records, todayDate, settings } = useAttendance();

  const todayRecords = useMemo(() => {
    return records
      .filter((r) => r.date === todayDate)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  }, [records, todayDate]);

  const tracksBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; presentOrLate: number }>();
    const todayMap = new Map(todayRecords.map((r) => [r.memberId, r]));

    for (const m of activeMembers) {
      const trackName = m.track || 'General';
      const entry = map.get(trackName) || { total: 0, presentOrLate: 0 };
      entry.total += 1;
      const rec = todayMap.get(m.id);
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
        
        {/* Today's Recent Activity */}
        <div className="lg:col-span-2 bg-white border border-[#EFEFEF] rounded-[16px] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EFEFEF] flex items-center justify-between">
            <div>
              <h2 className="text-[15px] font-semibold text-[#111827]">Today&apos;s Session Log</h2>
              <p className="text-[12px] text-[#6B7280] tabular-nums mt-0.5">{todayDate}</p>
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
              {todayRecords.slice(0, 6).map((rec) => {
                const badgeStyle =
                  rec.status === 'Present'
                    ? 'bg-[#F7FCF9] text-emerald-700 border-l-[3px] border-l-[#10B981]'
                    : rec.status === 'Late'
                    ? 'bg-[#FEFCE8] text-amber-800 border-l-[3px] border-l-[#F59E0B]'
                    : rec.status === 'Absent'
                    ? 'bg-[#FFF5F5] text-[#CC0000] border-l-[3px] border-l-[#CC0000]'
                    : 'bg-[#F4F5F7] text-[#4B5563] border-l-[3px] border-l-[#9CA3AF]';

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
                          {rec.checkInTime
                            ? rec.checkOutTime
                              ? `${rec.checkInTime} – ${rec.checkOutTime}`
                              : rec.checkInTime
                            : '—'}
                        </div>
                        {typeof rec.netMinutes === 'number' && rec.checkOutTime ? (
                          <div className="text-[11px] font-semibold text-[#111827]">
                            {formatMinutesAsHoursMinutes(rec.netMinutes)}
                          </div>
                        ) : rec.lunchStartAt && !rec.checkOutTime ? (
                          <div className="text-[11px] font-medium text-amber-700">
                            On Lunch
                          </div>
                        ) : null}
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
