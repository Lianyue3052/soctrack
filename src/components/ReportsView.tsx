import React, { useState, useMemo } from 'react';
import { useAttendance } from '../context/AttendanceContext';
import { MemberRole, AttendanceRecord } from '../types/attendance';
import { calculateNetWorkHours, formatTotalHoursLabel } from '../utils/workHours';
import { getPayrollCutoffPeriods } from '../utils/payrollCutoff';
import { Download, User as UserIcon } from 'lucide-react';

type RangePreset = 'current_cutoff' | 'previous_cutoff' | 'month' | 'custom';

export const ReportsView: React.FC = () => {
  const { members, records, todayDate, settings } = useAttendance();

  const [preset, setPreset] = useState<RangePreset>('current_cutoff');
  const [roleFilter, setRoleFilter] = useState<'All' | MemberRole>('All');

  const cutoffPeriods = useMemo(
    () =>
      getPayrollCutoffPeriods(
        todayDate,
        settings.payrollPeriod1StartDay ?? 1,
        settings.payrollPeriod1EndDay ?? 15
      ),
    [todayDate, settings.payrollPeriod1StartDay, settings.payrollPeriod1EndDay]
  );

  const defaultMonthStart = useMemo(() => {
    const [y, m] = todayDate.split('-');
    return `${y}-${m}-01`;
  }, [todayDate]);

  const [customStart, setCustomStart] = useState<string>(cutoffPeriods.current.startDate);
  const [customEnd, setCustomEnd] = useState<string>(todayDate);

  const { startDate, endDate, periodHeading } = useMemo(() => {
    if (preset === 'current_cutoff') {
      return {
        startDate: cutoffPeriods.current.startDate,
        endDate: cutoffPeriods.current.endDate,
        periodHeading: `Current Cutoff (${cutoffPeriods.current.label})`
      };
    }
    if (preset === 'previous_cutoff') {
      return {
        startDate: cutoffPeriods.previous.startDate,
        endDate: cutoffPeriods.previous.endDate,
        periodHeading: `Previous Cutoff (${cutoffPeriods.previous.label})`
      };
    }
    if (preset === 'month') {
      return {
        startDate: defaultMonthStart,
        endDate: todayDate,
        periodHeading: 'This Month'
      };
    }
    const s = customStart <= customEnd ? customStart : customEnd;
    const e = customEnd >= customStart ? customEnd : customStart;
    return {
      startDate: s,
      endDate: e,
      periodHeading: 'Custom Range'
    };
  }, [preset, cutoffPeriods, defaultMonthStart, todayDate, customStart, customEnd]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (!r.date) return false;
      if (r.date < startDate || r.date > endDate) return false;
      if (roleFilter !== 'All' && r.role !== roleFilter) return false;
      return true;
    });
  }, [records, startDate, endDate, roleFilter]);

  const distinctDatesCount = useMemo(() => {
    return new Set(filteredRecords.map((r) => r.date)).size;
  }, [filteredRecords]);

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      if (m.status !== 'Active') return false;
      if (roleFilter !== 'All' && m.role !== roleFilter) return false;
      return true;
    });
  }, [members, roleFilter]);

  const getRecordTotalHours = (rec: AttendanceRecord): number => {
    if (typeof rec.totalHours === 'number' && !isNaN(rec.totalHours)) {
      return Math.min(8.0, Math.max(0, rec.totalHours));
    }
    if (typeof rec.netHours === 'number' && !isNaN(rec.netHours)) {
      return Math.min(8.0, Math.max(0, rec.netHours));
    }
    if (typeof rec.netMinutes === 'number' && rec.netMinutes >= 0) {
      return Math.min(8.0, Math.max(0, Math.round((rec.netMinutes / 60) * 100) / 100));
    }
    if (rec.checkInAt && rec.checkOutAt) {
      return Math.min(
        8.0,
        calculateNetWorkHours(rec.checkInAt, rec.checkOutAt, rec.lunchMinutes || 0, {
          applyAutoLunch: true
        }).netHours
      );
    }
    return 0;
  };

  const memberSummaries = useMemo(() => {
    return filteredMembers.map((m) => {
      const emailLower = m.email.trim().toLowerCase();
      const memRecs = filteredRecords.filter(
        (r) =>
          r.memberId === m.id ||
          (emailLower && r.memberEmail?.toLowerCase() === emailLower)
      );
      const present = memRecs.filter((r) => r.status === 'Present').length;
      const late = memRecs.filter((r) => r.status === 'Late').length;
      const absent = memRecs.filter((r) => r.status === 'Absent').length;
      const excused = memRecs.filter((r) => r.status === 'Excused').length;
      const totalHours = memRecs.reduce((sum, r) => sum + getRecordTotalHours(r), 0);
      const total = memRecs.length;
      const rate = total > 0 ? Math.round(((present + late) / total) * 100) : 0;
      return {
        member: m,
        present,
        late,
        absent,
        excused,
        totalHours: Math.round(totalHours * 100) / 100,
        total,
        rate
      };
    });
  }, [filteredMembers, filteredRecords]);

  const summaryMetrics = useMemo(() => {
    const totalLogs = filteredRecords.length;
    const presentCount = filteredRecords.filter((r) => r.status === 'Present').length;
    const lateCount = filteredRecords.filter((r) => r.status === 'Late').length;
    const avgRate = totalLogs > 0 ? Math.round(((presentCount + lateCount) / totalLogs) * 100) : 0;
    const onTimeRate =
      presentCount + lateCount > 0
        ? Math.round((presentCount / (presentCount + lateCount)) * 100)
        : 0;
    return { totalLogs, avgRate, onTimeRate };
  }, [filteredRecords]);

  const exportBulkCSV = () => {
    if (filteredRecords.length === 0) return;
    const headers = [
      'Date',
      'Member Name',
      'Email',
      'Role',
      'Status',
      'Check-In',
      'Check-Out',
      'Lunch (m)',
      'Auto Lunch',
      'TOTAL HRS',
      'Remarks',
      'Recorded By'
    ];
    const sorted = [...filteredRecords].sort((a, b) => b.date.localeCompare(a.date));
    const rows = sorted.map((r) => {
      const hrs = getRecordTotalHours(r);
      const hrsFormatted =
        Math.abs(hrs * 10 - Math.round(hrs * 10)) < 0.001
          ? hrs.toFixed(1)
          : hrs.toFixed(2);
      const lunchMins = r.autoLunchDeducted
        ? Math.max(r.lunchMinutes || 0, 60)
        : r.lunchMinutes || 0;
      return [
        r.date,
        `"${r.memberName}"`,
        `"${r.memberEmail || ''}"`,
        r.role,
        r.status,
        r.checkInTime || '',
        r.checkOutTime || '',
        String(lunchMins),
        r.autoLunchDeducted ? 'Yes' : 'No',
        hrsFormatted,
        `"${(r.notes || '').replace(/"/g, '""')}"`,
        `"${r.recordedBy || ''}"`
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `sold_out_report_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="bg-[#F8F9FA] border border-[#EFEFEF] rounded-[16px] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EFEFEF]">
        <div className="px-5 py-4">
          <div className="text-[12px] font-medium text-[#6B7280] truncate">{periodHeading}</div>
          <div className="mt-1.5 text-[16px] font-semibold text-[#111827] tabular-nums">
            {startDate} — {endDate}
          </div>
          <div className="mt-2 text-[12px] text-[#6B7280] tabular-nums">
            {distinctDatesCount} {distinctDatesCount === 1 ? 'session day' : 'session days'} logged
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="text-[12px] font-medium text-[#6B7280]">Total Records</div>
          <div className="mt-1.5 text-[24px] font-semibold leading-none text-[#111827] tabular-nums">
            {summaryMetrics.totalLogs}
          </div>
          <div className="mt-2.5 text-[12px] text-[#6B7280]">Marked entries in cutoff</div>
        </div>

        <div className="px-5 py-4 sm:border-t lg:border-t-0 border-[#E5E7EB]">
          <div className="text-[12px] font-medium text-[#6B7280]">Average Attendance</div>
          <div className="mt-1.5 text-[24px] font-semibold leading-none text-[#111827] tabular-nums">
            {summaryMetrics.avgRate}%
          </div>
          <div className="mt-2.5 w-full bg-[#F3F4F6] h-[3px] rounded-full overflow-hidden">
            <div className="bg-[#CC0000] h-full" style={{ width: `${summaryMetrics.avgRate}%` }} />
          </div>
        </div>

        <div className="px-5 py-4 sm:border-t lg:border-t-0 border-[#E5E7EB]">
          <div className="text-[12px] font-medium text-[#6B7280]">On-Time Rate</div>
          <div className="mt-1.5 text-[24px] font-semibold leading-none text-[#111827] tabular-nums">
            {summaryMetrics.onTimeRate}%
          </div>
          <div className="mt-2.5 text-[12px] text-[#6B7280]">Present vs late arrivals</div>
        </div>
      </div>

      {/* Unified Reports Table Card */}
      <div className="bg-white border border-[#EFEFEF] rounded-[16px] overflow-hidden">
        <div className="p-3.5 border-b border-[#EFEFEF] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-wrap">
            {/* Payroll Cutoff & Date Range Pills */}
            <div className="inline-flex items-center p-0.5 bg-[#F3F4F6] border border-[#E5E7EB] rounded-md self-start sm:self-auto flex-wrap">
              {(
                [
                  { id: 'current_cutoff', label: 'Current Cutoff' },
                  { id: 'previous_cutoff', label: 'Previous Cutoff' },
                  { id: 'month', label: 'This Month' },
                  { id: 'custom', label: 'Custom' }
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreset(item.id)}
                  className={`px-2.5 h-7 rounded-[5px] text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    preset === item.id
                      ? 'bg-[#FFF5F5] text-[#CC0000] border border-[#CC0000]/25'
                      : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {preset === 'custom' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-8 bg-white border border-[#E5E7EB] rounded-md px-2 text-[12px] text-[#111827] tabular-nums focus:outline-none focus:border-[#111827]"
                />
                <span className="text-[12px] text-[#6B7280]">to</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-8 bg-white border border-[#E5E7EB] rounded-md px-2 text-[12px] text-[#111827] tabular-nums focus:outline-none focus:border-[#111827]"
                />
              </div>
            )}

            {/* Role Filter */}
            <div className="inline-flex items-center p-0.5 bg-[#F3F4F6] border border-[#E5E7EB] rounded-md self-start sm:self-auto">
              {(['All', 'Partner', 'Trainee'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-2.5 h-7 rounded-[5px] text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    roleFilter === r
                      ? 'bg-[#FFF5F5] text-[#CC0000] border border-[#CC0000]/25'
                      : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                  }`}
                >
                  {r === 'All' ? 'All' : `${r}s`}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={exportBulkCSV}
            disabled={filteredRecords.length === 0}
            className="h-8 px-3 rounded-md text-[13px] font-medium text-[#111827] bg-white hover:bg-[#F9FAFB] border border-[#E5E7EB] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none self-start lg:self-auto whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#6B7280]" />
            <span>Export Bulk CSV</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[#6B7280] text-[13px] font-medium uppercase tracking-wider">
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Track / Department</th>
                <th className="py-3 px-4 text-right">Present</th>
                <th className="py-3 px-4 text-right">Late</th>
                <th className="py-3 px-4 text-right">Absent</th>
                <th className="py-3 px-4 text-right">Excused</th>
                <th className="py-3 px-4 text-right">TOTAL HRS</th>
                <th className="py-3 px-4 text-right">Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-[14px]">
              {memberSummaries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-16 px-4 text-center">
                    <div className="flex flex-col items-center justify-center max-w-xs mx-auto">
                      <div className="w-9 h-9 rounded-full bg-[#F3F4F6] border border-[#E5E7EB] flex items-center justify-center mb-3">
                        <UserIcon className="w-4 h-4 text-[#9CA3AF]" />
                      </div>
                      <p className="text-[14px] font-medium text-[#111827]">
                        No member records in this range
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                memberSummaries.map(
                  ({ member, present, late, absent, excused, totalHours, total, rate }) => (
                    <tr key={member.id} className="hover:bg-[#F9FAFB] transition-colors">
                      <td className="py-[14px] px-4">
                        <div className="font-medium text-[#111827]">{member.name}</div>
                        <div className="text-[12px] text-[#6B7280]">{member.email}</div>
                      </td>
                      <td className="py-[14px] px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[12px] font-medium border ${
                            member.role === 'Partner'
                              ? 'bg-[#FFF5F5] text-[#CC0000] border-[#CC0000]/25'
                              : 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]'
                          }`}
                        >
                          {member.role}
                        </span>
                      </td>
                      <td className="py-[14px] px-4 text-[#6B7280]">{member.track || 'General'}</td>
                      <td className="py-[14px] px-4 text-right tabular-nums text-[#111827]">
                        {present}
                      </td>
                      <td className="py-[14px] px-4 text-right tabular-nums text-[#111827]">
                        {late}
                      </td>
                      <td className="py-[14px] px-4 text-right tabular-nums text-[#111827]">
                        {absent}
                      </td>
                      <td className="py-[14px] px-4 text-right tabular-nums text-[#111827]">
                        {excused}
                      </td>
                      <td className="py-[14px] px-4 text-right tabular-nums font-semibold text-[#111827] whitespace-nowrap">
                        {formatTotalHoursLabel(totalHours)}
                      </td>
                      <td className="py-[14px] px-4 text-right tabular-nums whitespace-nowrap">
                        <div className="inline-flex items-center gap-2.5 justify-end">
                          <div className="w-16 bg-[#F3F4F6] h-[3px] rounded-full overflow-hidden hidden sm:block">
                            <div className="bg-[#CC0000] h-full" style={{ width: `${rate}%` }} />
                          </div>
                          <span className="font-medium text-[#111827] w-10 text-right">
                            {total > 0 ? `${rate}%` : '—'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )
                )
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
