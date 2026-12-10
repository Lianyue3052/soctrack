import React, { useMemo, useState } from 'react';
import { useAttendance, formatTime24To12 } from '../context/AttendanceContext';
import { SoldOutShieldLogo } from './BrandLogo';
import { AttendanceStatus } from '../types/attendance';
import { Check, Clock, LogOut } from 'lucide-react';

export const TraineeCheckIn: React.FC = () => {
  const {
    currentMember,
    records,
    todayDate,
    settings,
    selfCheckIn,
    logout,
    firebaseError
  } = useAttendance();

  const [submitting, setSubmitting] = useState(false);

  const todayRecord = useMemo(() => {
    return records.find((r) => r.date === todayDate) || null;
  }, [records, todayDate]);

  const recentRecords = useMemo(() => {
    return [...records]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 10);
  }, [records]);

  const handleCheckIn = async () => {
    setSubmitting(true);
    await selfCheckIn();
    setSubmitting(false);
  };

  const getStatusBadge = (status?: AttendanceStatus) => {
    if (!status) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-[#F3F4F6] text-[#6B7280] border border-[#E5E7EB]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#9CA3AF]" aria-hidden="true" />
          Not Checked In
        </span>
      );
    }
    const styles: Record<AttendanceStatus, { cls: string; dot: string }> = {
      Present: { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' },
      Late: { cls: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' },
      Absent: { cls: 'bg-[#FFF5F5] text-[#CC0000] border-[#CC0000]/25', dot: 'bg-[#CC0000]' },
      Excused: { cls: 'bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]', dot: 'bg-[#6B7280]' }
    };
    const s = styles[status];
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium border ${s.cls}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
        {status}
      </span>
    );
  };

  const alreadyCheckedIn =
    todayRecord?.status === 'Present' ||
    todayRecord?.status === 'Late' ||
    todayRecord?.status === 'Excused';

  return (
    <div className="min-h-screen bg-[#F4F5F7] flex flex-col font-sans text-[#111827]">
      
      {/* Minimal Top Bar */}
      <header className="bg-white border-b border-[#EFEFEF] h-13 px-4 sm:px-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SoldOutShieldLogo className="w-5 h-5" />
          <span className="text-[15px] font-semibold tracking-tight text-[#111827]">
            Sold Out
          </span>
        </div>

        <button
          onClick={logout}
          className="h-8 px-2.5 rounded-md text-[12px] font-medium text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </header>

      {/* Centered Check-In Card */}
      <main className="flex-1 flex items-start justify-center p-4 sm:p-8 pt-10">
        <div className="w-full max-w-[460px] space-y-4">
          
          <div className="bg-white border border-[#EFEFEF] rounded-[16px] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[12px] font-medium text-[#6B7280] tabular-nums">
                  {todayDate}
                </div>
                <h1 className="text-[20px] font-semibold tracking-tight text-[#111827] mt-0.5">
                  {currentMember?.name || 'Trainee'}
                </h1>
                <p className="text-[13px] text-[#6B7280] mt-0.5">
                  {currentMember?.track || 'General Track'}
                </p>
              </div>
              <div className="shrink-0">
                {getStatusBadge(todayRecord?.status)}
              </div>
            </div>

            <div className="pt-4 border-t border-[#E5E7EB] space-y-3">
              <div className="flex items-center justify-between text-[12px] text-[#6B7280]">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>On-time cutoff</span>
                </span>
                <span className="font-medium text-[#111827] tabular-nums">
                  {formatTime24To12(settings.lateCutoffTime)}
                </span>
              </div>

              {alreadyCheckedIn ? (
                <div className="w-full h-10 px-4 rounded-md bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center gap-2 text-[13px] font-medium text-[#111827] tabular-nums">
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>
                    Checked in{todayRecord?.checkInTime ? ` at ${todayRecord.checkInTime}` : ''}
                  </span>
                </div>
              ) : (
                <button
                  onClick={handleCheckIn}
                  disabled={submitting}
                  className="w-full h-10 px-4 rounded-full text-[14px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Checking In...' : 'Check In Now'}
                </button>
              )}

              {firebaseError && (
                <p className="text-[12px] text-[#CC0000]">{firebaseError}</p>
              )}
            </div>
          </div>

          {/* Compact Recent Check-Ins List */}
          <div className="bg-white border border-[#EFEFEF] rounded-[16px] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#EFEFEF] bg-[#F8F9FA]">
              <h2 className="text-[13px] font-medium uppercase tracking-wider text-[#6B7280]">
                Recent Check-Ins
              </h2>
            </div>

            {recentRecords.length === 0 ? (
              <div className="px-4 py-8 text-center text-[13px] text-[#6B7280]">
                No check-ins recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {recentRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 text-[13px]"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#111827] tabular-nums">
                        {rec.date}
                      </div>
                      {rec.notes && (
                        <div className="text-[12px] text-[#6B7280] truncate mt-0.5">
                          {rec.notes}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[12px] text-[#6B7280] tabular-nums">
                        {rec.checkInTime || '—'}
                      </span>
                      {getStatusBadge(rec.status)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </main>
    </div>
  );
};
