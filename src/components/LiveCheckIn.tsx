import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useAttendance } from '../context/AttendanceContext';
import { AttendanceRecord, AttendanceStatus, Member, MemberRole } from '../types/attendance';
import {
  formatLunchHoursLabel,
  formatMinutesAsHoursMinutes,
  formatTotalHoursLabel,
  getRecordLunchHours
} from '../utils/workHours';
import { MemberAvatar } from './member/MemberAvatar';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronsUpDown,
  Pencil,
  Download,
  Plus,
  User as UserIcon,
  Lock,
  X,
  Check
} from 'lucide-react';

interface LiveCheckInProps {
  searchQuery?: string;
  onOpenNewMember: () => void;
  onEditMember?: (member: Member, sessionDate?: string) => void;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function parseYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

function toYMD(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayOfWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay(); // 0 = Sun, 1 = Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
}

interface ActiveCellState {
  memberId: string;
  memberEmail: string;
  memberName: string;
  date: string;
  colIndex: number;
  rowIndex: number;
  status: AttendanceStatus;
  notes: string;
  anchorRect: AnchorRect;
}

export const LiveCheckIn: React.FC<LiveCheckInProps> = ({
  searchQuery = '',
  onOpenNewMember,
  onEditMember
}) => {
  const {
    activeMembers,
    records,
    todayDate,
    settings,
    systemRole,
    markAttendanceForDate,
    bulkMarkAttendanceForDate,
    isLoading
  } = useAttendance();

  const isAdmin = systemRole === 'admin';

  const [weekStartDate, setWeekStartDate] = useState<Date>(() =>
    getMondayOfWeek(parseYMD(todayDate))
  );
  const [roleFilter, setRoleFilter] = useState<'All' | MemberRole>('All');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Bulk edit bar toggle
  const [showBulkBar, setShowBulkBar] = useState(false);
  const [bulkDate, setBulkDate] = useState<string>(todayDate);
  const [bulkStatus, setBulkStatus] = useState<AttendanceStatus>('Present');
  const [bulkNote, setBulkNote] = useState('');

  // Interactive cell popover (rendered via Portal)
  const [activeCell, setActiveCell] = useState<ActiveCellState | null>(null);
  const [savingCell, setSavingCell] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const anchorElRef = useRef<HTMLElement | null>(null);

  // Build the 7 days (Mon..Sun) of the visible week
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const d = addDays(weekStartDate, idx);
      return {
        date: toYMD(d),
        dayNum: String(d.getDate()).padStart(2, '0'),
        weekday: WEEKDAYS[idx],
        monthIndex: d.getMonth(),
        year: d.getFullYear()
      };
    });
  }, [weekStartDate]);

  // Keep bulkDate synced to today if in current week, otherwise Monday of visible week
  useEffect(() => {
    const inWeek = weekDays.some((wd) => wd.date === todayDate);
    setBulkDate(inWeek ? todayDate : weekDays[0].date);
  }, [weekDays, todayDate]);

  // Close popover on click outside, Escape, or reposition on scroll/resize
  useEffect(() => {
    if (!activeCell) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveCell(null);
    };
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        (!anchorElRef.current || !anchorElRef.current.contains(target))
      ) {
        setActiveCell(null);
      }
    };
    const handleViewportChange = () => {
      if (!anchorElRef.current) {
        setActiveCell(null);
        return;
      }
      const rect = anchorElRef.current.getBoundingClientRect();
      setActiveCell((prev) =>
        prev
          ? {
              ...prev,
              anchorRect: {
                top: rect.top,
                bottom: rect.bottom,
                left: rect.left,
                right: rect.right,
                width: rect.width
              }
            }
          : null
      );
    };

    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleViewportChange, { passive: true });
    window.addEventListener('resize', handleViewportChange, { passive: true });
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleViewportChange);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [activeCell]);

  const weekRangeLabel = useMemo(() => {
    const first = weekDays[0];
    const last = weekDays[6];
    const firstD = parseYMD(first.date);
    const lastD = parseYMD(last.date);
    return `${String(firstD.getDate()).padStart(2, '0')} ${MONTHS_SHORT[firstD.getMonth()]} - ${String(lastD.getDate()).padStart(2, '0')} ${MONTHS_SHORT[lastD.getMonth()]} ${lastD.getFullYear()}`;
  }, [weekDays]);

  const activeMonthIndex = weekDays[3].monthIndex; // Thursday determines week's primary month
  const activeYear = weekDays[3].year;

  const handleSelectMonth = (monthIdx: number) => {
    const firstOfMonth = new Date(activeYear, monthIdx, 1);
    setWeekStartDate(getMondayOfWeek(firstOfMonth));
  };

  // Filtered + sorted members
  const filteredMembers = useMemo(() => {
    const list = activeMembers.filter((member) => {
      if (roleFilter !== 'All' && member.role !== roleFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          member.name.toLowerCase().includes(q) ||
          member.email.toLowerCase().includes(q) ||
          (member.track || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) =>
      sortAsc ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)
    );
  }, [activeMembers, roleFilter, searchQuery, sortAsc]);

  // Map records by `${date}_${memberId}` and fallback `${date}_${memberEmail}`
  const { weekRecordMap, weekRecordEmailMap } = useMemo(() => {
    const dateSet = new Set(weekDays.map((wd) => wd.date));
    const map = new Map<string, AttendanceRecord>();
    const emailMap = new Map<string, AttendanceRecord>();
    for (const r of records) {
      if (dateSet.has(r.date)) {
        map.set(`${r.date}_${r.memberId}`, r);
        if (r.memberEmail) {
          emailMap.set(`${r.date}_${r.memberEmail.toLowerCase()}`, r);
        }
      }
    }
    return { weekRecordMap: map, weekRecordEmailMap: emailMap };
  }, [records, weekDays]);

  const getCellRecord = (date: string, member: Member): AttendanceRecord | undefined => {
    return (
      weekRecordMap.get(`${date}_${member.id}`) ||
      (member.email ? weekRecordEmailMap.get(`${date}_${member.email.toLowerCase()}`) : undefined)
    );
  };

  // Compute live inline percentage metrics for the displayed week
  const weekPercentages = useMemo(() => {
    const visibleMemberIds = new Set(filteredMembers.map((m) => m.id));
    let present = 0;
    let late = 0;
    let absent = 0;
    let totalLogged = 0;

    weekDays.forEach((wd) => {
      filteredMembers.forEach((m) => {
        const rec = getCellRecord(wd.date, m);
        if (rec && visibleMemberIds.has(m.id)) {
          if (rec.status === 'Present') {
            present++;
            totalLogged++;
          } else if (rec.status === 'Late') {
            late++;
            totalLogged++;
          } else if (rec.status === 'Absent') {
            absent++;
            totalLogged++;
          }
        }
      });
    });

    const presentPct = totalLogged > 0 ? Math.round((present / totalLogged) * 100) : 0;
    const latePct = totalLogged > 0 ? Math.round((late / totalLogged) * 100) : 0;
    const absentPct = totalLogged > 0 ? Math.round((absent / totalLogged) * 100) : 0;

    return { presentPct, latePct, absentPct };
  }, [filteredMembers, weekDays, weekRecordMap, weekRecordEmailMap]);

  // Checkboxes
  const allVisibleSelected =
    filteredMembers.length > 0 && filteredMembers.every((m) => selectedIds.has(m.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredMembers.map((m) => m.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Export Displayed Week Matrix to CSV
  const exportWeekCSV = () => {
    if (filteredMembers.length === 0) return;
    const headers = [
      'Member Name',
      'Role',
      'Email',
      'Track',
      ...weekDays.map((wd) => `${wd.date} (${wd.weekday.slice(0, 3)})`)
    ];
    const rows = filteredMembers.map((m) => {
      const dayCols = weekDays.map((wd) => {
        const rec = getCellRecord(wd.date, m);
        if (!rec) return 'No Session';
        const lunchLabel =
          getRecordLunchHours(rec) > 0 ? ` · Lunch ${formatLunchHoursLabel(getRecordLunchHours(rec))}` : '';
        return rec.notes
          ? `${rec.status} (${rec.notes.replace(/"/g, '""')}${lunchLabel})`
          : `${rec.status}${lunchLabel}`;
      });
      return [
        `"${m.name}"`,
        m.role,
        `"${m.email}"`,
        `"${m.track || 'General'}"`,
        ...dayCols.map((c) => `"${c}"`)
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `sold_out_matrix_${weekDays[0].date}_to_${weekDays[6].date}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenCellPopover = (
    member: Member,
    date: string,
    colIndex: number,
    rowIndex: number,
    targetEl: HTMLElement
  ) => {
    const existing = getCellRecord(date, member);
    const rect = targetEl.getBoundingClientRect();
    anchorElRef.current = targetEl;
    setActiveCell({
      memberId: member.id,
      memberEmail: member.email,
      memberName: member.name,
      date,
      colIndex,
      rowIndex,
      status: existing?.status || 'Present',
      notes: existing?.notes || '',
      anchorRect: {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width
      }
    });
  };

  const handleSavePopover = async () => {
    if (!activeCell) return;
    setSavingCell(true);
    await markAttendanceForDate(
      activeCell.memberId,
      activeCell.date,
      activeCell.status,
      activeCell.notes
    );
    setSavingCell(false);
    setActiveCell(null);
  };

  const handleApplyBulk = async () => {
    const targetIds =
      selectedIds.size > 0
        ? Array.from(selectedIds)
        : filteredMembers.map((m) => m.id);
    if (targetIds.length === 0) return;
    await bulkMarkAttendanceForDate(targetIds, bulkDate, bulkStatus, bulkNote);
    setShowBulkBar(false);
    setBulkNote('');
  };

  return (
    <div className="space-y-4">
      
      {/* Sub-Header Filter & Percentage Strip */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        
        {/* Left: Solid #CC0000 Week Range Pill + Month Pill + Role Filter Pill */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="h-9 bg-[#CC0000] text-white rounded-full px-2 flex items-center gap-1 text-[12px] font-semibold tabular-nums">
            <button
              type="button"
              onClick={() => setWeekStartDate((prev) => addDays(prev, -7))}
              className="w-6 h-6 rounded-full hover:bg-[#A30000] flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setWeekStartDate(getMondayOfWeek(parseYMD(todayDate)))}
              className="px-1.5 inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
              title="Jump to current week"
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span>{weekRangeLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setWeekStartDate((prev) => addDays(prev, 7))}
              className="w-6 h-6 rounded-full hover:bg-[#A30000] flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Next week"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Month Selector Pill */}
          <div className="relative">
            <select
              value={activeMonthIndex}
              onChange={(e) => handleSelectMonth(Number(e.target.value))}
              aria-label="Select month"
              className="appearance-none h-9 bg-[#F8F9FA] hover:bg-[#EFEFEF] border border-[#EFEFEF] rounded-full pl-4 pr-8 text-[12px] font-medium text-[#111827] focus:outline-none cursor-pointer transition-colors"
            >
              {MONTHS_FULL.map((mName, idx) => (
                <option key={mName} value={idx}>
                  {mName}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Role Filter Pill */}
          <div className="relative">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'All' | MemberRole)}
              aria-label="Filter by role"
              className="appearance-none h-9 bg-[#F8F9FA] hover:bg-[#EFEFEF] border border-[#EFEFEF] rounded-full pl-4 pr-8 text-[12px] font-medium text-[#111827] focus:outline-none cursor-pointer transition-colors"
            >
              <option value="All">All Roles</option>
              <option value="Partner">Partners</option>
              <option value="Trainee">Trainees</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Right: #F8F9FA Inline Dot Legend Bar + Circular Bulk Edit & Export CSV Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="h-9 bg-[#F8F9FA] border border-[#EFEFEF] rounded-full px-4 flex items-center gap-3.5 text-[12px] font-medium text-[#111827] tabular-nums overflow-x-auto">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#6B7280]">
              <span className="w-2 h-2 rounded-full bg-[#9CA3AF]" aria-hidden="true" />
              <span>No Session</span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#10B981]" aria-hidden="true" />
              <span>Present {weekPercentages.presentPct}%</span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#F59E0B]" aria-hidden="true" />
              <span>Late {weekPercentages.latePct}%</span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#CC0000]" aria-hidden="true" />
              <span>Absent {weekPercentages.absentPct}%</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (selectedIds.size === 1 && isAdmin && onEditMember) {
                const selectedId = Array.from(selectedIds)[0];
                const targetMember =
                  filteredMembers.find((m) => m.id === selectedId) ||
                  activeMembers.find((m) => m.id === selectedId);
                if (targetMember) {
                  onEditMember(targetMember, todayDate);
                  return;
                }
              }
              setShowBulkBar((v) => !v);
            }}
            className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              showBulkBar || selectedIds.size === 1
                ? 'bg-[#FFF5F5] border-[#CC0000]/30 text-[#CC0000]'
                : 'bg-[#F8F9FA] border-[#EFEFEF] text-[#6B7280] hover:text-[#111827] hover:bg-[#EFEFEF]'
            }`}
            title={
              selectedIds.size === 1 && isAdmin
                ? 'Edit Selected Member & Today Log'
                : 'Bulk Edit Attendance'
            }
            aria-label={
              selectedIds.size === 1 && isAdmin
                ? 'Edit Selected Member & Today Log'
                : 'Bulk Edit Attendance'
            }
          >
            <Pencil className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={exportWeekCSV}
            disabled={filteredMembers.length === 0}
            className="w-9 h-9 rounded-full bg-[#F8F9FA] border border-[#EFEFEF] text-[#6B7280] hover:text-[#111827] hover:bg-[#EFEFEF] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none shrink-0"
            title="Export Week CSV"
            aria-label="Export Week CSV"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Collapsible Bulk Edit Action Bar */}
      {showBulkBar && (
        <div className="bg-[#F8F9FA] border border-[#EFEFEF] rounded-[16px] px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-[12px]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[#111827]">
              Bulk Mark ({selectedIds.size > 0 ? `${selectedIds.size} selected` : `all ${filteredMembers.length} shown`}):
            </span>

            <select
              value={bulkDate}
              onChange={(e) => setBulkDate(e.target.value)}
              className="h-8 bg-white border border-[#EFEFEF] rounded-full px-3 text-[12px] font-medium text-[#111827] tabular-nums focus:outline-none"
            >
              {weekDays.map((wd) => (
                <option key={wd.date} value={wd.date}>
                  {wd.weekday.slice(0, 3)}, {wd.dayNum} {MONTHS_SHORT[wd.monthIndex]}
                </option>
              ))}
            </select>

            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as AttendanceStatus)}
              className="h-8 bg-white border border-[#EFEFEF] rounded-full px-3 text-[12px] font-medium text-[#111827] focus:outline-none"
            >
              <option value="Present">Present</option>
              <option value="Late">Late</option>
              <option value="Absent">Absent</option>
              <option value="Excused">Excused</option>
            </select>

            <input
              type="text"
              value={bulkNote}
              onChange={(e) => setBulkNote(e.target.value)}
              placeholder="Optional remark..."
              className="h-8 bg-white border border-[#EFEFEF] rounded-full px-3 text-[12px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none w-44"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowBulkBar(false)}
              className="h-8 px-3 rounded-full text-[#6B7280] hover:text-[#111827] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyBulk}
              disabled={settings.lockPastDates && bulkDate < todayDate}
              className="h-8 px-4 rounded-full font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] transition-colors cursor-pointer disabled:opacity-40"
            >
              Apply Status
            </button>
          </div>
        </div>
      )}

      {/* Multi-Day Attendance Matrix Container (no inner clipping or desktop scrollbars) */}
      <div className="bg-white border border-[#F0F0F0] rounded-[16px]">
        <div className="overflow-x-auto lg:overflow-visible">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EFEFEF] bg-white">
                {/* Left Column: Checkbox + Member Profile + Sort */}
                <th className="w-[196px] xl:w-[220px] min-w-[190px] bg-white py-3.5 px-3.5 border-r border-[#EFEFEF] rounded-tl-[16px]">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all visible members"
                        className="w-4 h-4 rounded border-[#D1D5DB] accent-[#CC0000] cursor-pointer"
                      />
                      <span className="text-[12px] font-semibold text-[#111827]">
                        Member Profile
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setSortAsc((s) => !s)}
                      className="p-1 rounded hover:bg-[#F8F9FA] text-[#6B7280] hover:text-[#111827] transition-colors cursor-pointer"
                      title="Sort alphabetically"
                      aria-label="Sort members alphabetically"
                    >
                      <ChevronsUpDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </th>

                {/* 7 Day Columns (Monday through Sunday) */}
                {weekDays.map((wd) => {
                  const isToday = wd.date === todayDate;
                  return (
                    <th
                      key={wd.date}
                      className="min-w-[82px] py-3 px-1.5 text-center font-normal border-r last:border-r-0 border-[#F4F5F7]"
                    >
                      <div
                        className={`text-[13px] font-bold tabular-nums leading-tight ${
                          isToday ? 'text-[#CC0000]' : 'text-[#111827]'
                        }`}
                      >
                        {wd.dayNum}
                      </div>
                      <div className="text-[11px] text-[#6B7280] mt-0.5">
                        {wd.weekday}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#F4F5F7]">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-[#6B7280]">
                    <div className="w-5 h-5 border-2 border-[#EFEFEF] border-t-[#CC0000] animate-spin rounded-full mx-auto mb-2.5" />
                    <p className="text-[13px]">Syncing attendance matrix...</p>
                  </td>
                </tr>
              ) : activeMembers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 px-4 text-center">
                    <div className="flex flex-col items-center justify-center max-w-xs mx-auto">
                      <div className="w-10 h-10 rounded-full bg-[#F8F9FA] border border-[#EFEFEF] flex items-center justify-center mb-3">
                        <UserIcon className="w-4 h-4 text-[#9CA3AF]" />
                      </div>
                      <p className="text-[14px] font-semibold text-[#111827]">
                        No active members enrolled yet
                      </p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={onOpenNewMember}
                          className="mt-3.5 h-9 px-4 rounded-full text-[13px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Person</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : filteredMembers.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-[13px] text-[#6B7280]">
                    No members match your search or role filter.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member, rowIndex) => {
                  const isChecked = selectedIds.has(member.id);

                  return (
                    <tr
                      key={member.id}
                      className="group hover:bg-[#FAFAFA] transition-colors"
                    >
                      {/* Member Profile Cell */}
                      <td className="w-[196px] xl:w-[220px] min-w-[190px] bg-white group-hover:bg-[#FAFAFA] py-2.5 px-3.5 border-r border-[#EFEFEF] transition-colors">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleSelectOne(member.id)}
                            aria-label={`Select ${member.name}`}
                            className="w-4 h-4 rounded border-[#D1D5DB] accent-[#CC0000] cursor-pointer shrink-0"
                          />

                          {isAdmin && onEditMember ? (
                            <button
                              type="button"
                              onClick={() => onEditMember(member, todayDate)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group/member"
                              title={`Edit ${member.name} & attendance log`}
                            >
                              <MemberAvatar
                                name={member.name}
                                avatarUrl={member.avatarUrl}
                                avatarTheme={member.avatarTheme}
                                avatarColor={member.avatarColor}
                                sizeClass="w-8 h-8"
                                textSizeClass="text-[11px]"
                              />

                              <div className="min-w-0 flex-1">
                                <div className="text-[13px] font-medium text-[#111827] group-hover/member:text-[#CC0000] truncate leading-tight transition-colors">
                                  {member.name}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                                  <span className="text-[11px] text-[#6B7280] leading-tight shrink-0">
                                    {member.role}
                                  </span>
                                  {(member.customStatusEmoji || member.customStatusText) && (
                                    <span
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#FAFAFA] border text-[10px] font-medium text-[#111827] truncate max-w-[115px]"
                                      style={{ borderColor: `${member.avatarColor || '#CC0000'}33` }}
                                      title={`${member.customStatusEmoji || ''} ${member.customStatusText || ''}`.trim()}
                                    >
                                      <span
                                        className="w-1.5 h-1.5 rounded-full shrink-0"
                                        style={{ backgroundColor: member.avatarColor || '#CC0000' }}
                                        aria-hidden="true"
                                      />
                                      {member.customStatusEmoji && (
                                        <span className="shrink-0">{member.customStatusEmoji}</span>
                                      )}
                                      {member.customStatusText && (
                                        <span className="truncate">{member.customStatusText}</span>
                                      )}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          ) : (
                            <>
                              <MemberAvatar
                                name={member.name}
                                avatarUrl={member.avatarUrl}
                                avatarTheme={member.avatarTheme}
                                avatarColor={member.avatarColor}
                                sizeClass="w-8 h-8"
                                textSizeClass="text-[11px]"
                              />

                              <div className="min-w-0 flex-1">
                                <div className="text-[13px] font-medium text-[#111827] truncate leading-tight">
                                  {member.name}
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                                  <span className="text-[11px] text-[#6B7280] leading-tight shrink-0">
                                    {member.role}
                                  </span>
                                  {(member.customStatusEmoji || member.customStatusText) && (
                                    <span
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#FAFAFA] border text-[10px] font-medium text-[#111827] truncate max-w-[115px]"
                                      style={{ borderColor: `${member.avatarColor || '#CC0000'}33` }}
                                      title={`${member.customStatusEmoji || ''} ${member.customStatusText || ''}`.trim()}
                                    >
                                      <span
                                        className="w-1.5 h-1.5 rounded-full shrink-0"
                                        style={{ backgroundColor: member.avatarColor || '#CC0000' }}
                                        aria-hidden="true"
                                      />
                                      {member.customStatusEmoji && (
                                        <span className="shrink-0">{member.customStatusEmoji}</span>
                                      )}
                                      {member.customStatusText && (
                                        <span className="truncate">{member.customStatusText}</span>
                                      )}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </td>

                      {/* 7 Day Status Cells */}
                      {weekDays.map((wd, colIndex) => {
                        const rec = getCellRecord(wd.date, member);
                        const isCellActive =
                          activeCell?.memberId === member.id && activeCell?.date === wd.date;

                        let cellBg = 'bg-[#F8F9FA]/70 hover:bg-[#F4F5F7]';
                        let leftBar = 'border-l-[3px] border-l-transparent';
                        let titleColor = 'text-[#9CA3AF]';
                        let statusTitle = 'No Session';
                        let subNote = '';

                        if (rec?.status === 'Present') {
                          cellBg = 'bg-[#F7FCF9] hover:bg-[#ECFDF5]';
                          leftBar = 'border-l-[3px] border-l-[#10B981]';
                          titleColor = 'text-[#111827]';
                          statusTitle = 'Present';
                          subNote =
                            rec.notes ||
                            (rec.checkOutTime && typeof rec.netMinutes === 'number'
                              ? formatMinutesAsHoursMinutes(rec.netMinutes)
                              : rec.lunchStartAt
                              ? 'On Lunch'
                              : rec.checkInTime || '');
                        } else if (rec?.status === 'Late') {
                          cellBg = 'bg-[#FEFCE8] hover:bg-[#FEF9C3]/70';
                          leftBar = 'border-l-[3px] border-l-[#F59E0B]';
                          titleColor = 'text-[#111827]';
                          statusTitle = 'Late';
                          subNote =
                            rec.notes ||
                            (rec.checkOutTime && typeof rec.netMinutes === 'number'
                              ? formatMinutesAsHoursMinutes(rec.netMinutes)
                              : rec.lunchStartAt
                              ? 'On Lunch'
                              : rec.checkInTime || '');
                        } else if (rec?.status === 'Absent') {
                          cellBg = 'bg-[#FFF5F5] hover:bg-[#FEE2E2]/70';
                          leftBar = 'border-l-[3px] border-l-[#CC0000]';
                          titleColor = 'text-[#CC0000]';
                          statusTitle = 'Absent';
                          subNote = rec.notes || '';
                        } else if (rec?.status === 'Excused') {
                          cellBg = 'bg-[#F4F5F7] hover:bg-[#E5E7EB]/60';
                          leftBar = 'border-l-[3px] border-l-[#9CA3AF]';
                          titleColor = 'text-[#4B5563]';
                          statusTitle = 'Excused';
                          subNote = rec.notes || '';
                        }

                        return (
                          <td
                            key={wd.date}
                            className="p-1 border-r last:border-r-0 border-[#F4F5F7] align-middle"
                          >
                            <button
                              type="button"
                              onClick={(e) =>
                                handleOpenCellPopover(
                                  member,
                                  wd.date,
                                  colIndex,
                                  rowIndex,
                                  e.currentTarget
                                )
                              }
                              className={`w-full min-h-[48px] px-1.5 py-1.5 rounded-[6px] flex flex-col items-center justify-center text-center transition-colors cursor-pointer ${cellBg} ${leftBar} ${
                                isCellActive ? 'ring-2 ring-[#CC0000]/40' : ''
                              }`}
                            >
                              <span className={`text-[12px] font-medium leading-tight ${titleColor}`}>
                                {statusTitle}
                              </span>
                              {subNote && (
                                <span className="text-[10.5px] text-[#6B7280] leading-tight mt-0.5 max-w-[96px] truncate tabular-nums">
                                  ({subNote})
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unclipped Cell Detail Popover via Portal with Viewport Boundary Detection */}
      {activeCell &&
        typeof document !== 'undefined' &&
        (() => {
          const POPOVER_WIDTH = 276;
          const EDGE_PAD = 12;
          const viewportW = window.innerWidth;
          const viewportH = window.innerHeight;
          const { anchorRect, colIndex } = activeCell;

          const preferredLeft =
            colIndex >= 4 ? anchorRect.right - POPOVER_WIDTH : anchorRect.left;
          const clampedLeft = Math.max(
            EDGE_PAD,
            Math.min(preferredLeft, viewportW - POPOVER_WIDTH - EDGE_PAD)
          );

          const spaceBelow = viewportH - anchorRect.bottom;
          const spaceAbove = anchorRect.top;
          const openUpward = spaceBelow < 350 && spaceAbove > spaceBelow;

          const activeMember =
            filteredMembers.find((m) => m.id === activeCell.memberId) ||
            activeMembers.find((m) => m.id === activeCell.memberId);
          const activeRec = activeMember
            ? getCellRecord(activeCell.date, activeMember)
            : weekRecordMap.get(`${activeCell.date}_${activeCell.memberId}`);
          const isDateLocked = settings.lockPastDates && activeCell.date < todayDate;

          return createPortal(
            <div
              ref={popoverRef}
              style={{
                position: 'fixed',
                left: clampedLeft,
                width: POPOVER_WIDTH,
                zIndex: 60,
                ...(openUpward
                  ? {
                      bottom: Math.max(EDGE_PAD, viewportH - anchorRect.top + 6),
                      maxHeight: Math.max(220, spaceAbove - 18)
                    }
                  : {
                      top: Math.max(EDGE_PAD, anchorRect.bottom + 6),
                      maxHeight: Math.max(220, spaceBelow - 18)
                    })
              }}
              className="bg-white border border-[#EFEFEF] rounded-[16px] p-4 shadow-[0_14px_36px_rgba(17,24,39,0.14)] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#EFEFEF]">
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#111827] truncate">
                    {activeCell.memberName}
                  </div>
                  <div className="text-[11px] text-[#6B7280] tabular-nums">
                    {activeCell.date}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCell(null)}
                  className="p-1 rounded-full text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA] cursor-pointer"
                  aria-label="Close popover"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {activeRec && (activeRec.checkInTime || activeRec.checkOutTime) && (
                <div className="mt-2.5 p-2.5 rounded-xl bg-[#F8F9FA] border border-[#EFEFEF] text-[11px] text-[#6B7280] space-y-1 tabular-nums">
                  <div className="flex justify-between gap-2">
                    <span>Shift</span>
                    <span className="font-medium text-[#111827]">
                      {activeRec.checkInTime || '—'}
                      {activeRec.checkOutTime ? ` – ${activeRec.checkOutTime}` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Lunch Excluded</span>
                    <span className="font-medium text-[#111827]">
                      {formatLunchHoursLabel(getRecordLunchHours(activeRec))}
                      {activeRec.autoLunchDeducted ? ' (Auto)' : ''}
                    </span>
                  </div>
                  {(typeof activeRec.totalHours === 'number' ||
                    (typeof activeRec.netMinutes === 'number' && activeRec.checkOutTime)) && (
                    <div className="flex justify-between gap-2">
                      <span>Total Hrs</span>
                      <span className="font-semibold text-[#111827]">
                        {typeof activeRec.totalHours === 'number'
                          ? formatTotalHoursLabel(activeRec.totalHours)
                          : formatMinutesAsHoursMinutes(activeRec.netMinutes || 0)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {isDateLocked ? (
                <div className="mt-3 p-2.5 rounded-xl bg-[#F8F9FA] border border-[#EFEFEF] flex items-center gap-2 text-[12px] text-[#6B7280]">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>This past date is locked by Admin Settings.</span>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['Present', 'Late', 'Absent', 'Excused'] as AttendanceStatus[]).map(
                      (st) => {
                        const selected = activeCell.status === st;
                        const activeStyle =
                          st === 'Present'
                            ? 'bg-[#F7FCF9] text-emerald-700 border-[#10B981]'
                            : st === 'Late'
                            ? 'bg-[#FEFCE8] text-amber-800 border-[#F59E0B]'
                            : st === 'Absent'
                            ? 'bg-[#FFF5F5] text-[#CC0000] border-[#CC0000]'
                            : 'bg-[#F4F5F7] text-[#374151] border-[#9CA3AF]';

                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() =>
                              setActiveCell((prev) =>
                                prev ? { ...prev, status: st } : null
                              )
                            }
                            className={`h-8 px-2.5 rounded-lg text-[12px] font-medium border flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                              selected
                                ? activeStyle
                                : 'bg-white text-[#6B7280] border-[#EFEFEF] hover:bg-[#F8F9FA]'
                            }`}
                          >
                            {selected && <Check className="w-3 h-3 shrink-0" />}
                            <span>{st}</span>
                          </button>
                        );
                      }
                    )}
                  </div>

                  <div>
                    <input
                      type="text"
                      value={activeCell.notes}
                      onChange={(e) =>
                        setActiveCell((prev) =>
                          prev ? { ...prev, notes: e.target.value } : null
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSavePopover();
                        }
                      }}
                      placeholder="Remark (e.g. Traffic Jam, Client Call)"
                      className="w-full h-8 bg-[#F8F9FA] border border-[#EFEFEF] rounded-lg px-2.5 text-[12px] text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#CC0000]/40"
                    />
                    <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                      {['Traffic Jam', 'Client Call', 'Health'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            setActiveCell((prev) =>
                              prev ? { ...prev, notes: preset } : null
                            )
                          }
                          className="px-2 py-0.5 rounded-full bg-[#F8F9FA] hover:bg-[#FFF5F5] text-[10.5px] text-[#6B7280] hover:text-[#CC0000] border border-[#EFEFEF] transition-colors cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSavePopover}
                    disabled={savingCell}
                    className="w-full h-8 rounded-full text-[12px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {savingCell ? 'Saving...' : 'Save Update'}
                  </button>
                </div>
              )}

              {isAdmin && onEditMember && activeMember && (
                <button
                  type="button"
                  onClick={() => {
                    const targetDate = activeCell.date;
                    setActiveCell(null);
                    onEditMember(activeMember, targetDate);
                  }}
                  className="mt-2.5 w-full h-8 rounded-full border border-[#EFEFEF] bg-[#F8F9FA] hover:bg-[#FFF5F5] hover:border-[#CC0000]/25 text-[11.5px] font-medium text-[#111827] hover:text-[#CC0000] transition-colors cursor-pointer"
                >
                  Edit Time In/Out &amp; Profile
                </button>
              )}
            </div>,
            document.body
          );
        })()}

    </div>
  );
};
