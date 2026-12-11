export type SystemRole = 'admin' | 'partner' | 'trainee' | 'unenrolled';

export type MemberRole = 'Partner' | 'Trainee';

export type MemberStatus = 'Active' | 'Pending' | 'Archived';

export type AttendanceStatus = 'Present' | 'Late' | 'Absent' | 'Excused';

export type AvatarTheme = 'crimson' | 'charcoal' | 'tint' | 'slate';

export interface AppUser {
  id: string;
  email: string;
  name?: string;
  role: 'admin' | 'partner';
  avatarUrl?: string;
  avatarTheme?: AvatarTheme;
  avatarColor?: string;
  customStatusEmoji?: string;
  customStatusText?: string;
  customStatusUpdatedAt?: string;
  isOnline?: boolean;
  lastSeenMs?: number | null;
  grantedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Member {
  id: string;
  name: string;
  fullName?: string;
  role: MemberRole;
  email: string;
  track: string;
  status: MemberStatus;
  avatarUrl?: string;
  avatarTheme?: AvatarTheme;
  avatarColor?: string;
  customStatusEmoji?: string;
  customStatusText?: string;
  customStatusUpdatedAt?: string;
  isOnline?: boolean;
  lastSeenMs?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  memberId: string;
  memberEmail?: string;
  memberName: string;
  role: MemberRole;
  status: AttendanceStatus;
  checkInTime: string | null;
  checkInAt?: string | null; // ISO timestamp
  checkInTimestamp?: number | null; // Unix epoch ms
  checkOutTime?: string | null;
  checkOutAt?: string | null; // ISO timestamp
  checkOutTimestamp?: number | null; // Unix epoch ms
  lunchStartAt?: string; // ISO timestamp when currently on lunch
  lunchHours?: number; // Total recorded lunch hours (e.g. 1.0, 0.5)
  lunchMinutes?: number; // Legacy recorded lunch minutes (converted via /60 if lunchHours undefined)
  autoLunchDeducted?: boolean;
  netMinutes?: number; // Clamped 0..480
  netHours?: number; // Clamped 0..8.0
  totalHours?: number; // Clamped 0..8.0 (admin override or computed netHours)
  notes?: string;
  recordedBy?: string;
  updatedAt?: string;
}

export interface AppSettings {
  lateCutoffTime: string; // HH:mm 24-hour format e.g. "21:00"
  lockPastDates: boolean;
  payrollPeriod1StartDay?: number; // Default 1 (1st - 15th)
  payrollPeriod1EndDay?: number; // Default 15 (16th - End of Month)
  updatedAt?: string;
  updatedBy?: string;
}

export interface AttendanceStats {
  totalMembers: number;
  totalPartners: number;
  totalTrainees: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  overallAttendanceRate: number;
  partnerAttendanceRate: number;
  traineeAttendanceRate: number;
}
