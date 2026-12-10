import React from 'react';
import { useAttendance } from '../context/AttendanceContext';

export const StatsOverview: React.FC = () => {
  const { stats } = useAttendance();

  return (
    <section aria-label="Attendance summary metrics">
      <div className="bg-[#F8F9FA] border border-[#EFEFEF] rounded-[16px] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#EFEFEF]">
        
        {/* 1. Daily Turnout */}
        <div className="px-5 py-4 flex flex-col justify-between">
          <div className="text-[12px] font-medium text-[#6B7280]">
            Daily Turnout
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[24px] font-bold tracking-tight leading-none text-[#111827] tabular-nums">
              {stats.overallAttendanceRate}%
            </span>
            <span className="text-[12px] text-[#6B7280] tabular-nums">
              ({stats.presentCount + stats.lateCount} of {stats.totalMembers})
            </span>
          </div>
          <div className="mt-3 w-full bg-[#EFEFEF] h-[4px] rounded-full overflow-hidden">
            <div
              className="bg-[#CC0000] h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, stats.overallAttendanceRate)}%` }}
            />
          </div>
        </div>

        {/* 2. Partners */}
        <div className="px-5 py-4 flex flex-col justify-between">
          <div className="text-[12px] font-medium text-[#6B7280]">
            Partners
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[24px] font-bold tracking-tight leading-none text-[#111827] tabular-nums">
              {stats.partnerAttendanceRate}%
            </span>
            <span className="text-[12px] text-[#6B7280] tabular-nums">
              ({stats.totalPartners} enrolled)
            </span>
          </div>
          <div className="mt-3 text-[12px] text-[#6B7280]">
            Leadership attendance
          </div>
        </div>

        {/* 3. Trainees */}
        <div className="px-5 py-4 flex flex-col justify-between sm:border-t lg:border-t-0 border-[#EFEFEF]">
          <div className="text-[12px] font-medium text-[#6B7280]">
            Trainees
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[24px] font-bold tracking-tight leading-none text-[#111827] tabular-nums">
              {stats.traineeAttendanceRate}%
            </span>
            <span className="text-[12px] text-[#6B7280] tabular-nums">
              ({stats.totalTrainees} enrolled)
            </span>
          </div>
          <div className="mt-3 text-[12px] text-[#6B7280]">
            Cohort participation
          </div>
        </div>

        {/* 4. Status Summary */}
        <div className="px-5 py-4 flex flex-col justify-between sm:border-t lg:border-t-0 border-[#EFEFEF]">
          <div className="text-[12px] font-medium text-[#6B7280]">
            Status Summary
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px] tabular-nums">
            <div className="flex items-center gap-1.5 text-[#111827]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <span className="font-semibold">{stats.presentCount}</span>
              <span className="text-[#6B7280]">Present</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#111827]">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
              <span className="font-semibold">{stats.lateCount}</span>
              <span className="text-[#6B7280]">Late</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#111827]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#CC0000] shrink-0" aria-hidden="true" />
              <span className="font-semibold">{stats.absentCount}</span>
              <span className="text-[#6B7280]">Absent</span>
            </div>
            <div className="flex items-center gap-1.5 text-[#111827]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#9CA3AF] shrink-0" aria-hidden="true" />
              <span className="font-semibold">{stats.excusedCount}</span>
              <span className="text-[#6B7280]">Excused</span>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
};
