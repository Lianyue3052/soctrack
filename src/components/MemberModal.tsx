import React, { useState, useEffect, useMemo } from 'react';
import { useAttendance } from '../context/AttendanceContext';
import {
  AttendanceStatus,
  Member,
  MemberRole,
  MemberStatus
} from '../types/attendance';
import {
  computeHoursFromTimeRange,
  formatHoursValue,
  getRecordLunchHours,
  parseTimeTo24Hour
} from '../utils/workHours';
import { X, Clock, Calendar, Check } from 'lucide-react';

interface MemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  memberToEdit?: Member | null;
  initialSessionDate?: string;
}

const STATUS_OPTIONS: AttendanceStatus[] = ['Present', 'Late', 'Excused', 'Absent'];

export const MemberModal: React.FC<MemberModalProps> = ({
  isOpen,
  onClose,
  memberToEdit,
  initialSessionDate
}) => {
  const {
    addMember,
    updateMember,
    saveAdminAttendanceOverride,
    records,
    todayDate
  } = useAttendance();

  // Profile fields
  const [name, setName] = useState('');
  const [role, setRole] = useState<MemberRole>('Trainee');
  const [email, setEmail] = useState('');
  const [track, setTrack] = useState('General');
  const [status, setStatus] = useState<MemberStatus>('Active');

  // Daily Attendance & Time Override fields
  const [sessionDate, setSessionDate] = useState(todayDate);
  const [attStatus, setAttStatus] = useState<AttendanceStatus>('Present');
  const [timeIn, setTimeIn] = useState('');
  const [timeOut, setTimeOut] = useState('');
  const [lunchHoursStr, setLunchHoursStr] = useState<string>('1.0');
  const [totalHoursStr, setTotalHoursStr] = useState<string>('0.0');
  const [attNotes, setAttNotes] = useState('');
  const [applyOverride, setApplyOverride] = useState(false);
  const [saving, setSaving] = useState(false);

  // Locate matching record for the selected member & sessionDate
  const matchingRecord = useMemo(() => {
    if (!memberToEdit || !sessionDate) return undefined;
    const emailLower = memberToEdit.email.trim().toLowerCase();
    return records.find(
      (r) =>
        r.date === sessionDate &&
        (r.memberId === memberToEdit.id ||
          (emailLower && r.memberEmail?.toLowerCase() === emailLower))
    );
  }, [memberToEdit, sessionDate, records]);

  // Reset profile fields when modal opens or memberToEdit changes
  useEffect(() => {
    if (!isOpen) return;
    if (memberToEdit) {
      setName(memberToEdit.name);
      setRole(memberToEdit.role);
      setEmail(memberToEdit.email);
      setTrack(memberToEdit.track || 'General');
      setStatus(memberToEdit.status);
      setSessionDate(initialSessionDate || todayDate);
    } else {
      setName('');
      setRole('Trainee');
      setEmail('');
      setTrack('General');
      setStatus('Active');
      setSessionDate(todayDate);
      setAttStatus('Present');
      setTimeIn('');
      setTimeOut('');
      setLunchHoursStr('1.0');
      setTotalHoursStr('0.0');
      setAttNotes('');
      setApplyOverride(false);
    }
  }, [memberToEdit, initialSessionDate, todayDate, isOpen]);

  const parseLunchHours = (raw: string): number => {
    const parsed = parseFloat(raw);
    if (isNaN(parsed)) return 0;
    return Math.min(4.0, Math.max(0, Math.round(parsed * 100) / 100));
  };

  // Populate attendance override fields whenever memberToEdit or sessionDate changes
  useEffect(() => {
    if (!isOpen || !memberToEdit) return;

    if (matchingRecord) {
      const parsedIn = parseTimeTo24Hour(matchingRecord.checkInTime, matchingRecord.checkInAt);
      const parsedOut = parseTimeTo24Hour(matchingRecord.checkOutTime, matchingRecord.checkOutAt);

      const hasStoredLunch =
        typeof matchingRecord.lunchHours === 'number' ||
        typeof matchingRecord.lunchMinutes === 'number' ||
        Boolean(matchingRecord.autoLunchDeducted);
      const storedLunch = hasStoredLunch ? getRecordLunchHours(matchingRecord) : 1.0;
      const isIncompleteActiveShift =
        !parsedOut &&
        storedLunch === 0 &&
        (matchingRecord.status === 'Present' || matchingRecord.status === 'Late');
      const effectiveLunch = isIncompleteActiveShift ? 1.0 : storedLunch;

      let hrs = 0;
      if (matchingRecord.status === 'Absent' || matchingRecord.status === 'Excused') {
        hrs =
          typeof matchingRecord.totalHours === 'number'
            ? Math.min(8.0, Math.max(0, matchingRecord.totalHours))
            : 0;
      } else if (typeof matchingRecord.totalHours === 'number') {
        hrs = Math.min(8.0, Math.max(0, matchingRecord.totalHours));
      } else if (typeof matchingRecord.netHours === 'number' && matchingRecord.netHours > 0) {
        hrs = Math.min(8.0, Math.max(0, matchingRecord.netHours));
      } else if (typeof matchingRecord.netMinutes === 'number' && matchingRecord.netMinutes > 0) {
        hrs = Math.min(8.0, Math.max(0, matchingRecord.netMinutes / 60));
      } else if (parsedIn && parsedOut) {
        hrs = computeHoursFromTimeRange(parsedIn, parsedOut, effectiveLunch);
      }

      setAttStatus(matchingRecord.status);
      setTimeIn(parsedIn);
      setTimeOut(parsedOut);
      setLunchHoursStr(formatHoursValue(effectiveLunch));
      setTotalHoursStr(formatHoursValue(hrs));
      setAttNotes(matchingRecord.notes || '');
      setApplyOverride(true);
    } else {
      setAttStatus('Present');
      setTimeIn('');
      setTimeOut('');
      setLunchHoursStr('1.0');
      setTotalHoursStr('0.0');
      setAttNotes('');
      setApplyOverride(Boolean(initialSessionDate));
    }
  }, [isOpen, memberToEdit, sessionDate, matchingRecord, initialSessionDate]);

  if (!isOpen) return null;

  const recalcTotalHours = (nextIn: string, nextOut: string, nextLunchHrs: number) => {
    if (!nextIn || !nextOut) return;
    const computed = computeHoursFromTimeRange(nextIn, nextOut, nextLunchHrs);
    setTotalHoursStr(formatHoursValue(computed));
  };

  const handleStatusSelect = (nextStatus: AttendanceStatus) => {
    setAttStatus(nextStatus);
    setApplyOverride(true);
    if (nextStatus === 'Absent' || nextStatus === 'Excused') {
      setTotalHoursStr('0.0');
    } else if (timeIn && timeOut) {
      recalcTotalHours(timeIn, timeOut, parseLunchHours(lunchHoursStr));
    }
  };

  const handleTimeInChange = (val: string) => {
    setTimeIn(val);
    setApplyOverride(true);
    if (val && timeOut) {
      recalcTotalHours(val, timeOut, parseLunchHours(lunchHoursStr));
    }
  };

  const handleTimeOutChange = (val: string) => {
    setTimeOut(val);
    setApplyOverride(true);
    if (timeIn && val) {
      recalcTotalHours(timeIn, val, parseLunchHours(lunchHoursStr));
    }
  };

  const handleLunchChange = (val: string) => {
    setLunchHoursStr(val);
    setApplyOverride(true);
    const parsed = parseFloat(val);
    const safeLunch = isNaN(parsed) ? 0 : Math.min(4.0, Math.max(0, parsed));
    if (timeIn && timeOut) {
      recalcTotalHours(timeIn, timeOut, safeLunch);
    }
  };

  const handleLunchBlur = () => {
    const safe = parseLunchHours(lunchHoursStr);
    setLunchHoursStr(formatHoursValue(safe));
  };

  const handleTotalHoursChange = (val: string) => {
    setTotalHoursStr(val);
    setApplyOverride(true);
  };

  const handleTotalHoursBlur = () => {
    const parsed = parseFloat(totalHoursStr);
    const clamped = isNaN(parsed) ? 0 : Math.min(8.0, Math.max(0, parsed));
    setTotalHoursStr(formatHoursValue(clamped));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || saving) return;

    setSaving(true);
    try {
      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();
      const cleanTrack = track.trim() || 'General';

      if (memberToEdit) {
        await updateMember(memberToEdit.id, {
          name: cleanName,
          fullName: cleanName,
          role,
          email: cleanEmail,
          track: cleanTrack,
          status
        });

        const shouldSaveAttendance =
          applyOverride || Boolean(matchingRecord) || Boolean(timeIn) || Boolean(timeOut);

        if (shouldSaveAttendance && sessionDate) {
          const parsedHrs = parseFloat(totalHoursStr);
          const clampedHrs = isNaN(parsedHrs) ? 0 : Math.min(8.0, Math.max(0, parsedHrs));

          await saveAdminAttendanceOverride({
            memberId: memberToEdit.id,
            memberName: cleanName,
            memberEmail: cleanEmail,
            role,
            date: sessionDate,
            status: attStatus,
            timeIn24: timeIn,
            timeOut24: timeOut,
            lunchHours: parseLunchHours(lunchHoursStr),
            totalHours: clampedHrs,
            notes: attNotes
          });
        }
      } else {
        await addMember({
          name: cleanName,
          fullName: cleanName,
          role,
          email: cleanEmail,
          track: cleanTrack,
          status
        });
      }

      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#111827]/35 flex items-center justify-center p-4">
      <div className="bg-white border border-[#EFEFEF] rounded-[16px] w-full max-w-lg max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-[0_20px_50px_rgba(17,24,39,0.12)]">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#EFEFEF] pb-4">
          <div>
            <h3 className="text-[18px] font-semibold text-[#111827]">
              {memberToEdit ? `Edit ${memberToEdit.name}` : 'Add Partner or Trainee'}
            </h3>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              {memberToEdit
                ? 'Update profile details or override a daily attendance log.'
                : 'Enrolled Google emails automatically match their role on sign-in.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] cursor-pointer p-1.5 rounded-full transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-[13px]">
          {/* Role selector */}
          <div>
            <label className="block font-medium text-[#111827] mb-1.5">Role</label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#F3F4F6] border border-[#E5E7EB] rounded-lg">
              <button
                type="button"
                onClick={() => setRole('Partner')}
                className={`py-1.5 rounded-md text-center font-medium transition-colors cursor-pointer ${
                  role === 'Partner'
                    ? 'bg-[#FFF5F5] text-[#CC0000] border border-[#CC0000]/25'
                    : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                }`}
              >
                Partner
              </button>
              <button
                type="button"
                onClick={() => setRole('Trainee')}
                className={`py-1.5 rounded-md text-center font-medium transition-colors cursor-pointer ${
                  role === 'Trainee'
                    ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                    : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                }`}
              >
                Trainee
              </button>
            </div>
          </div>

          {/* Full Name & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#111827] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rachel Adams"
                className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg px-3 text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
              />
            </div>

            <div>
              <label className="block font-medium text-[#111827] mb-1">Google Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rachel@gmail.com"
                className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg px-3 text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
              />
            </div>
          </div>

          {/* Track / Department & Account Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#111827] mb-1">Track / Department</label>
              <input
                type="text"
                value={track}
                onChange={(e) => setTrack(e.target.value)}
                placeholder="e.g. Engineering"
                className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg px-3 text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
              />
            </div>
            <div>
              <label className="block font-medium text-[#111827] mb-1">Account Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MemberStatus)}
                className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg px-3 text-[#111827] focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
              >
                <option value="Active">Active</option>
                <option value="Pending">Pending</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
          </div>

          {/* Daily Attendance & Time Override Section (Edit Member Mode) */}
          {memberToEdit && (
            <div className="pt-4 border-t border-[#EFEFEF] space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 text-[14px] font-semibold text-[#111827]">
                    <Clock className="w-4 h-4 text-[#CC0000]" />
                    <span>Daily Attendance &amp; Time Override</span>
                  </div>
                  <p className="text-[12px] text-[#6B7280] mt-0.5">
                    Fix forgotten check-ins or check-outs for any date (8.0h daily cap).
                  </p>
                </div>

                <label className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#111827] cursor-pointer select-none shrink-0 mt-0.5">
                  <input
                    type="checkbox"
                    checked={applyOverride}
                    onChange={(e) => setApplyOverride(e.target.checked)}
                    className="w-4 h-4 rounded border-[#D1D5DB] accent-[#CC0000] cursor-pointer"
                  />
                  <span>Sync log</span>
                </label>
              </div>

              {/* Session Date & Status Pill Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5">
                  <label className="block font-medium text-[#111827] mb-1">Session Date</label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={sessionDate}
                      onChange={(e) => {
                        setSessionDate(e.target.value);
                        setApplyOverride(true);
                      }}
                      className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg pl-8 pr-2.5 text-[#111827] tabular-nums focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
                    />
                  </div>
                </div>

                <div className="sm:col-span-7">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-medium text-[#111827]">Attendance Status</label>
                    <span className="text-[11px] text-[#6B7280]">
                      {matchingRecord ? 'Existing log loaded' : 'New daily log'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-[#F3F4F6] border border-[#E5E7EB] rounded-lg">
                    {STATUS_OPTIONS.map((opt) => {
                      const active = attStatus === opt;
                      const activeClasses =
                        opt === 'Present'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : opt === 'Late'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : opt === 'Absent'
                          ? 'bg-[#FFF5F5] text-[#CC0000] border-[#CC0000]/30'
                          : 'bg-white text-[#111827] border-[#D1D5DB]';

                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleStatusSelect(opt)}
                          className={`h-7 rounded-[5px] text-[12px] font-medium border transition-colors cursor-pointer inline-flex items-center justify-center gap-1 ${
                            active
                              ? activeClasses
                              : 'border-transparent text-[#6B7280] hover:text-[#111827]'
                          }`}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" />}
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Time In, Time Out & Lunch Break */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-[#111827] mb-1">Time In</label>
                  <input
                    type="time"
                    value={timeIn}
                    onChange={(e) => handleTimeInChange(e.target.value)}
                    className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg px-3 text-[#111827] tabular-nums focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#111827] mb-1">Time Out</label>
                  <input
                    type="time"
                    value={timeOut}
                    onChange={(e) => handleTimeOutChange(e.target.value)}
                    className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg px-3 text-[#111827] tabular-nums focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#111827] mb-1">
                    Lunch Break (hrs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={4}
                    step={0.25}
                    value={lunchHoursStr}
                    onChange={(e) => handleLunchChange(e.target.value)}
                    onBlur={handleLunchBlur}
                    className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg px-3 text-[#111827] tabular-nums focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
                  />
                </div>
              </div>

              {/* Total Hours (0.0 - 8.0) & Remarks */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block font-medium text-[#111827] mb-1">
                    Total Hours (0.0 – 8.0)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="number"
                      min={0}
                      max={8}
                      step={0.1}
                      value={totalHoursStr}
                      onChange={(e) => handleTotalHoursChange(e.target.value)}
                      onBlur={handleTotalHoursBlur}
                      className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg pl-3 pr-11 text-[#111827] font-semibold tabular-nums focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
                    />
                    <span className="absolute right-3 text-[12px] font-medium text-[#6B7280] pointer-events-none">
                      hrs
                    </span>
                  </div>
                </div>

                <div className="sm:col-span-7">
                  <label className="block font-medium text-[#111827] mb-1">
                    Remarks (Optional)
                  </label>
                  <input
                    type="text"
                    value={attNotes}
                    onChange={(e) => {
                      setAttNotes(e.target.value);
                      setApplyOverride(true);
                    }}
                    placeholder="e.g. Manual time correction"
                    className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-lg px-3 text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Modal Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EFEFEF]">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-full text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] font-medium cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-5 rounded-full font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] disabled:opacity-60 cursor-pointer transition-colors"
            >
              {saving ? 'Saving...' : memberToEdit ? 'Save Changes' : 'Enroll Person'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
