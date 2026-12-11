import React, { createContext, useContext, useEffect, useState, useMemo, useRef, useCallback } from 'react';
import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  fbSignOut,
  onAuthStateChanged,
  User,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
  query,
  where,
  serverTimestamp,
  handleFirestoreError,
  OperationType
} from '../lib/firebase';
import {
  SystemRole,
  AppUser,
  Member,
  MemberRole,
  MemberStatus,
  AvatarTheme,
  AttendanceRecord,
  AttendanceStatus,
  AttendanceStats,
  AppSettings
} from '../types/attendance';
import { calculateNetWorkHours, getRecordLunchHours } from '../utils/workHours';

export interface ProfileStatusUpdatePayload {
  name: string;
  avatarUrl: string;
  avatarTheme?: AvatarTheme;
  avatarColor: string;
  customStatusEmoji: string;
  customStatusText: string;
}

export interface AdminAttendanceOverridePayload {
  memberId: string;
  memberName: string;
  memberEmail: string;
  role: MemberRole;
  date: string;
  status: AttendanceStatus;
  timeIn24: string;
  timeOut24: string;
  lunchHours: number;
  totalHours: number;
  notes?: string;
}

interface AttendanceContextType {
  // Auth & RBAC
  user: User | null;
  authLoading: boolean;
  roleLoading: boolean;
  systemRole: SystemRole;
  currentMember: Member | null;
  ownAppUser: AppUser | null;
  ownMemberStatus: MemberStatus | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (payload: {
    name: string;
    track: string;
    email: string;
    password: string;
  }) => Promise<boolean>;
  resetPassword: (email: string) => Promise<boolean>;
  logout: () => Promise<void>;

  // Data
  appUsers: AppUser[];
  members: Member[];
  activeMembers: Member[];
  pendingMembersCount: number;
  records: AttendanceRecord[];
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  todayDate: string;
  isSelectedDateLocked: boolean;
  settings: AppSettings;
  isLoading: boolean;
  isFirebaseConnected: boolean;
  firebaseError: string | null;

  // Attendance Actions (Admin only)
  markAttendance: (memberId: string, status: AttendanceStatus, notes?: string) => Promise<void>;
  markAttendanceForDate: (
    memberId: string,
    date: string,
    status: AttendanceStatus,
    notes?: string
  ) => Promise<void>;
  updateRemarks: (memberId: string, notes: string) => Promise<void>;
  bulkMarkAttendance: (memberIds: string[], status: AttendanceStatus) => Promise<void>;
  bulkMarkAttendanceForDate: (
    memberIds: string[],
    date: string,
    status: AttendanceStatus,
    notes?: string
  ) => Promise<void>;
  saveAdminAttendanceOverride: (payload: AdminAttendanceOverridePayload) => Promise<void>;

  // Member Shift, Self Check-In, Profile & Presence Actions (Partner & Trainee)
  selfCheckIn: () => Promise<{ status: AttendanceStatus; time: string } | null>;
  memberCheckIn: () => Promise<{ status: AttendanceStatus; time: string } | null>;
  memberStartLunch: () => Promise<boolean>;
  memberEndLunch: () => Promise<boolean>;
  memberCheckOut: () => Promise<boolean>;
  memberResetShift: () => Promise<boolean>;
  memberSubmitLeave: (reason: string, targetDate?: string) => Promise<boolean>;
  updateOwnProfileAndStatus: (payload: ProfileStatusUpdatePayload) => Promise<boolean>;
  setMemberPresence: (online: boolean) => Promise<void>;

  // Member CRUD & Approval (Admin only)
  addMember: (member: Omit<Member, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateMember: (id: string, updates: Partial<Member>) => Promise<void>;
  deleteMember: (id: string) => Promise<void>;
  approveMember: (id: string, assignedRole: MemberRole) => Promise<void>;
  declineMember: (id: string) => Promise<void>;

  // Admin Settings Actions (Admin only)
  grantUserRole: (email: string, role: 'admin' | 'partner', name?: string) => Promise<void>;
  revokeUserRole: (email: string) => Promise<void>;
  updateSettings: (updates: Partial<AppSettings>) => Promise<void>;

  // Computed Stats for selectedDate (using Active members)
  stats: AttendanceStats;
}

const AttendanceContext = createContext<AttendanceContextType | undefined>(undefined);

export const getTodayString = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatTime24To12 = (time24: string) => {
  if (!time24 || !time24.includes(':')) return time24;
  const [hStr, mStr] = time24.split(':');
  const h = parseInt(hStr, 10);
  if (isNaN(h)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
};

const DEFAULT_SETTINGS: AppSettings = {
  lateCutoffTime: '21:00', // 9:00 PM
  lockPastDates: false,
  payrollPeriod1StartDay: 1,
  payrollPeriod1EndDay: 15
};

const SHIFT_CACHE_PREFIX = 'soldout_shift_cache_';

function getShiftCacheKey(emailLower: string, dateYMD: string): string {
  return `${SHIFT_CACHE_PREFIX}${emailLower}_${dateYMD}`;
}

function readCachedShift(emailLower: string, dateYMD: string): AttendanceRecord | null {
  if (typeof window === 'undefined' || !emailLower || !dateYMD) return null;
  try {
    const raw = window.localStorage.getItem(getShiftCacheKey(emailLower, dateYMD));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.date === dateYMD) {
      return parsed as AttendanceRecord;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeCachedShift(
  emailLower: string,
  dateYMD: string,
  record: AttendanceRecord | null
): void {
  if (typeof window === 'undefined' || !emailLower || !dateYMD) return;
  try {
    const key = getShiftCacheKey(emailLower, dateYMD);
    if (!record) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(record));
    }
  } catch {
    // Ignore storage write errors
  }
}

function formatClock12(date: Date): string {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

function normalizeAvatarTheme(raw?: unknown): AvatarTheme {
  if (raw === 'charcoal' || raw === 'tint' || raw === 'slate' || raw === 'crimson') {
    return raw;
  }
  return 'crimson';
}

function normalizeAvatarColor(raw?: unknown): string {
  const str = String(raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(str) ? str.toUpperCase() : '#CC0000';
}

function normalizeMemberRole(raw?: unknown): MemberRole {
  return String(raw || '').trim().toLowerCase() === 'partner' ? 'Partner' : 'Trainee';
}

function normalizeAppUserRole(raw?: unknown): 'admin' | 'partner' {
  return String(raw || '').trim().toLowerCase() === 'admin' ? 'admin' : 'partner';
}

function parseTimestampMs(val: any): number | null {
  if (!val) return null;
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (typeof val === 'number' && isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return isNaN(parsed) ? null : parsed;
  }
  return null;
}

function parseAppUserDoc(id: string, d: Record<string, any>): AppUser {
  return {
    id,
    email: String(d.email || id).trim().toLowerCase(),
    name: d.name || '',
    role: normalizeAppUserRole(d.role),
    avatarUrl: d.avatarUrl || '',
    avatarTheme: normalizeAvatarTheme(d.avatarTheme),
    avatarColor: normalizeAvatarColor(d.avatarColor),
    customStatusEmoji: d.customStatusEmoji || '',
    customStatusText: d.customStatusText || '',
    customStatusUpdatedAt: d.customStatusUpdatedAt || '',
    isOnline: Boolean(d.isOnline),
    lastSeenMs: parseTimestampMs(d.lastSeen),
    grantedBy: d.grantedBy || '',
    createdAt: d.createdAt,
    updatedAt: d.updatedAt
  };
}

function parseMemberDoc(id: string, d: Record<string, any>): Member {
  const statusLower = String(d.status || '').trim().toLowerCase();
  const normalizedStatus: MemberStatus =
    statusLower === 'pending'
      ? 'Pending'
      : statusLower === 'archived'
      ? 'Archived'
      : 'Active';
  const resolvedName = d.fullName || d.name || 'Unnamed';
  return {
    id,
    name: resolvedName,
    fullName: d.fullName || resolvedName,
    role: normalizeMemberRole(d.role),
    email: String(d.email || '').trim().toLowerCase(),
    track: d.track || 'General',
    status: normalizedStatus,
    avatarUrl: d.avatarUrl || '',
    avatarTheme: normalizeAvatarTheme(d.avatarTheme),
    avatarColor: normalizeAvatarColor(d.avatarColor),
    customStatusEmoji: d.customStatusEmoji || '',
    customStatusText: d.customStatusText || '',
    customStatusUpdatedAt: d.customStatusUpdatedAt || '',
    isOnline: Boolean(d.isOnline),
    lastSeenMs: parseTimestampMs(d.lastSeen),
    createdAt: d.createdAt,
    updatedAt: d.updatedAt
  };
}

export const AttendanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [bootstrapChecked, setBootstrapChecked] = useState(false);

  // Self-scoped role state (read for every signed-in user without global collection scans)
  const [ownAppUser, setOwnAppUser] = useState<AppUser | null>(null);
  const [ownUserLoaded, setOwnUserLoaded] = useState(false);

  const [ownMember, setOwnMember] = useState<Member | null>(null);
  const [ownMemberLoaded, setOwnMemberLoaded] = useState(false);

  // Admin-only full collection state
  const [adminAppUsers, setAdminAppUsers] = useState<AppUser[]>([]);
  const [adminMembers, setAdminMembers] = useState<Member[]>([]);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [recordsLoaded, setRecordsLoaded] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [todayDate, setTodayDate] = useState<string>(() => getTodayString());
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayString());

  useEffect(() => {
    const syncDate = () => {
      const current = getTodayString();
      setTodayDate((prevToday) => {
        if (prevToday !== current) {
          setSelectedDate((prevSel) => (prevSel === prevToday ? current : prevSel));
          return current;
        }
        return prevToday;
      });
    };

    const intervalId = window.setInterval(syncDate, 30000);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncDate();
      }
    };
    window.addEventListener('focus', syncDate);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncDate);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);
  const [isFirebaseConnected, setIsFirebaseConnected] = useState(false);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const [enrollingAccount, setEnrollingAccount] = useState(false);
  const autoPendingAttemptedRef = useRef<Set<string>>(new Set());

  const formatAuthError = (err: any): string => {
    const code = err?.code || '';
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    if (code === 'auth/unauthorized-domain') {
      return `Domain "${host}" is not authorized for Google Sign-In in Firebase Authentication. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return 'Google sign-in was cancelled.';
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return 'Invalid email address or password.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in must be enabled in Firebase Authentication settings.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a moment and try again.';
    }
    return err?.message || 'Authentication failed. Please try again.';
  };

  // 1. Auth state listener + safe First-User Admin Bootstrap
  useEffect(() => {
    getRedirectResult(auth).catch((err: any) => {
      console.warn('Google Redirect Sign-In Note:', err?.code || err?.message);
      setFirebaseError(formatAuthError(err));
    });

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (!currentUser || !currentUser.email) {
        setBootstrapChecked(true);
        setOwnAppUser(null);
        setOwnMember(null);
        setOwnUserLoaded(false);
        setOwnMemberLoaded(false);
        setAdminAppUsers([]);
        setAdminMembers([]);
        setRecords([]);
        return;
      }

      setBootstrapChecked(false);
      const emailLower = currentUser.email.trim().toLowerCase();

      try {
        // Check bootstrap sentinel doc first so non-admins never run global collection scans
        const bootstrapSnap = await getDoc(doc(db, 'settings', 'bootstrap'));
        if (!bootstrapSnap.exists()) {
          const usersSnap = await getDocs(collection(db, 'users'));
          let hasAdmin = false;
          usersSnap.forEach((d) => {
            if (String(d.data().role || '').trim().toLowerCase() === 'admin') {
              hasAdmin = true;
            }
          });

          if (!hasAdmin) {
            const batch = writeBatch(db);
            const now = new Date().toISOString();
            batch.set(doc(db, 'users', emailLower), {
              email: emailLower,
              name: currentUser.displayName || emailLower.split('@')[0],
              role: 'admin',
              avatarUrl: currentUser.photoURL || '',
              avatarTheme: 'crimson',
              grantedBy: 'bootstrap',
              createdAt: now,
              updatedAt: now
            });
            batch.set(doc(db, 'settings', 'bootstrap'), {
              adminEmail: emailLower,
              bootstrappedAt: now
            });
            await batch.commit();
          }
        }
      } catch (err: any) {
        console.warn('Bootstrap check note:', err?.message || err);
      } finally {
        setBootstrapChecked(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const userEmailLower = user?.email?.trim().toLowerCase() || '';

  // 2. Scoped personal listeners for the signed-in user + shared app_config settings
  useEffect(() => {
    if (!user || !userEmailLower) return;

    setFirebaseError(null);
    setOwnUserLoaded(false);
    setOwnMemberLoaded(false);

    const unsubOwnUser = onSnapshot(
      doc(db, 'users', userEmailLower),
      (docSnap) => {
        if (docSnap.exists()) {
          setOwnAppUser(parseAppUserDoc(docSnap.id, docSnap.data()));
        } else {
          setOwnAppUser(null);
        }
        setOwnUserLoaded(true);
        setIsFirebaseConnected(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${userEmailLower}`);
        setOwnUserLoaded(true);
      }
    );

    const unsubOwnMember = onSnapshot(
      query(collection(db, 'members'), where('email', '==', userEmailLower)),
      (snapshot) => {
        let matched: Member | null = null;
        snapshot.forEach((docSnap) => {
          const parsed = parseMemberDoc(docSnap.id, docSnap.data());
          if (!matched || parsed.status === 'Active') {
            matched = parsed;
          }
        });
        setOwnMember(matched);
        setOwnMemberLoaded(true);
        setIsFirebaseConnected(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'members(self)');
        setOwnMemberLoaded(true);
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'app_config'),
      (docSnap) => {
        if (docSnap.exists()) {
          const d = docSnap.data();
          setSettings({
            lateCutoffTime: d.lateCutoffTime || '21:00',
            lockPastDates: Boolean(d.lockPastDates),
            payrollPeriod1StartDay:
              typeof d.payrollPeriod1StartDay === 'number' ? d.payrollPeriod1StartDay : 1,
            payrollPeriod1EndDay:
              typeof d.payrollPeriod1EndDay === 'number' ? d.payrollPeriod1EndDay : 15,
            updatedAt: d.updatedAt,
            updatedBy: d.updatedBy
          });
        } else {
          setSettings(DEFAULT_SETTINGS);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/app_config');
      }
    );

    return () => {
      unsubOwnUser();
      unsubOwnMember();
      unsubSettings();
    };
  }, [user, userEmailLower]);

  // 2B. Auto-create a pending self-sign-in request if authenticated user is not yet in users or members
  useEffect(() => {
    if (
      !user ||
      !userEmailLower ||
      !bootstrapChecked ||
      !ownUserLoaded ||
      !ownMemberLoaded ||
      enrollingAccount
    ) {
      return;
    }
    if (ownAppUser || ownMember) return;
    if (autoPendingAttemptedRef.current.has(user.uid)) return;
    autoPendingAttemptedRef.current.add(user.uid);

    const memberId = `mem_${user.uid}`;
    const resolvedName = (
      user.displayName ||
      userEmailLower.split('@')[0] ||
      'New Member'
    ).trim();

    setDoc(doc(db, 'members', memberId), {
      id: memberId,
      fullName: resolvedName,
      name: resolvedName,
      email: userEmailLower,
      role: 'Trainee',
      track: 'General',
      status: 'pending',
      avatarUrl: user.photoURL || '',
      avatarTheme: 'crimson',
      isOnline: false,
      createdAt: serverTimestamp(),
      updatedAt: new Date().toISOString()
    }).catch((err: any) => {
      console.warn('Auto pending signup note:', err?.code || err?.message);
    });
  }, [
    user,
    userEmailLower,
    bootstrapChecked,
    ownUserLoaded,
    ownMemberLoaded,
    enrollingAccount,
    ownAppUser,
    ownMember
  ]);

  // 3. Case-Insensitive Role Normalization (.toLowerCase())
  const systemRole: SystemRole = useMemo(() => {
    if (!user || !userEmailLower) return 'unenrolled';

    const appRole = ownAppUser?.role?.toLowerCase();
    if (appRole === 'admin') return 'admin';
    if (appRole === 'partner') return 'partner';

    if (ownMember && ownMember.status === 'Active') {
      const memRole = ownMember.role?.toLowerCase();
      if (memRole === 'partner') return 'partner';
      if (memRole === 'trainee') return 'trainee';
    }

    return 'unenrolled';
  }, [user, userEmailLower, ownAppUser, ownMember]);

  const roleLoading =
    Boolean(user) &&
    (!bootstrapChecked || !ownUserLoaded || !ownMemberLoaded || enrollingAccount);

  const ownMemberStatus: MemberStatus | null = ownMember?.status || null;

  const currentMember: Member | null = useMemo(() => {
    if (ownMember && ownMember.status === 'Active') {
      return {
        ...ownMember,
        name: ownMember.name || ownAppUser?.name || user?.displayName || userEmailLower.split('@')[0],
        avatarUrl: ownMember.avatarUrl || ownAppUser?.avatarUrl || user?.photoURL || '',
        avatarTheme: ownMember.avatarTheme || ownAppUser?.avatarTheme || 'crimson',
        avatarColor: ownMember.avatarColor || ownAppUser?.avatarColor || '#CC0000',
        customStatusEmoji: ownMember.customStatusEmoji || ownAppUser?.customStatusEmoji || '',
        customStatusText: ownMember.customStatusText || ownAppUser?.customStatusText || ''
      };
    }
    if (!user || !userEmailLower || systemRole === 'unenrolled') return null;

    return {
      id: `usr_${user.uid}`,
      name: ownAppUser?.name || user.displayName || userEmailLower.split('@')[0],
      role: systemRole === 'partner' ? 'Partner' : 'Trainee',
      email: userEmailLower,
      track: systemRole === 'partner' ? 'Leadership' : 'General',
      status: 'Active',
      avatarUrl: ownAppUser?.avatarUrl || user.photoURL || '',
      avatarTheme: ownAppUser?.avatarTheme || 'crimson',
      avatarColor: ownAppUser?.avatarColor || '#CC0000',
      customStatusEmoji: ownAppUser?.customStatusEmoji || '',
      customStatusText: ownAppUser?.customStatusText || ''
    };
  }, [ownMember, ownAppUser, user, userEmailLower, systemRole]);

  // 4A. Admin-ONLY global listeners for 'users' and 'members'
  useEffect(() => {
    if (!user || roleLoading || systemRole.toLowerCase() !== 'admin') {
      setAdminAppUsers([]);
      setAdminMembers([]);
      return;
    }

    const unsubAllUsers = onSnapshot(
      collection(db, 'users'),
      (snapshot) => {
        const list: AppUser[] = [];
        snapshot.forEach((docSnap) => {
          list.push(parseAppUserDoc(docSnap.id, docSnap.data()));
        });
        list.sort((a, b) => {
          if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
          return a.email.localeCompare(b.email);
        });
        setAdminAppUsers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'users(admin)');
        setFirebaseError(error.message);
      }
    );

    const unsubAllMembers = onSnapshot(
      collection(db, 'members'),
      (snapshot) => {
        const list: Member[] = [];
        snapshot.forEach((docSnap) => {
          list.push(parseMemberDoc(docSnap.id, docSnap.data()));
        });
        list.sort((a, b) => {
          if (a.role !== b.role) return a.role === 'Partner' ? -1 : 1;
          return a.name.localeCompare(b.name);
        });
        setAdminMembers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'members(admin)');
        setFirebaseError(error.message);
      }
    );

    return () => {
      unsubAllUsers();
      unsubAllMembers();
    };
  }, [user, roleLoading, systemRole]);

  // 4B. Role-scoped attendance_records listener (Admin reads all; Partner/Trainee reads strictly own)
  useEffect(() => {
    if (!user || roleLoading || systemRole === 'unenrolled') {
      setRecords([]);
      setRecordsLoaded(false);
      return;
    }

    const isAdminUser = systemRole.toLowerCase() === 'admin';
    if (!isAdminUser && userEmailLower) {
      const cached = readCachedShift(userEmailLower, todayDate);
      if (cached) {
        setRecords([cached]);
      }
    }
    setRecordsLoaded(false);

    const recordsRef = collection(db, 'attendance_records');
    const recordsQuery = isAdminUser
      ? recordsRef
      : query(recordsRef, where('memberEmail', '==', userEmailLower));

    const unsubRecords = onSnapshot(
      recordsQuery,
      (snapshot) => {
        const list: AttendanceRecord[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          const parsedCheckInAt = d.checkInAt ?? null;
          const parsedCheckOutAt = d.checkOutAt ?? null;
          const parsedCheckInMs =
            typeof d.checkInTimestamp === 'number' && isFinite(d.checkInTimestamp)
              ? d.checkInTimestamp
              : parsedCheckInAt
              ? Date.parse(parsedCheckInAt) || null
              : null;
          const parsedCheckOutMs =
            typeof d.checkOutTimestamp === 'number' && isFinite(d.checkOutTimestamp)
              ? d.checkOutTimestamp
              : parsedCheckOutAt
              ? Date.parse(parsedCheckOutAt) || null
              : null;

          list.push({
            id: docSnap.id,
            date: d.date || '',
            memberId: d.memberId || '',
            memberEmail: (d.memberEmail || '').toLowerCase(),
            memberName: d.memberName || '',
            role: normalizeMemberRole(d.role),
            status: d.status,
            checkInTime: d.checkInTime ?? null,
            checkInAt: parsedCheckInAt,
            checkInTimestamp: parsedCheckInMs,
            checkOutTime: d.checkOutTime ?? null,
            checkOutAt: parsedCheckOutAt,
            checkOutTimestamp: parsedCheckOutMs,
            lunchStartAt: d.lunchStartAt || undefined,
            lunchHours:
              typeof d.lunchHours === 'number'
                ? d.lunchHours
                : typeof d.lunchMinutes === 'number'
                ? Math.round((d.lunchMinutes / 60) * 100) / 100
                : 0,
            lunchMinutes: typeof d.lunchMinutes === 'number' ? d.lunchMinutes : 0,
            autoLunchDeducted: Boolean(d.autoLunchDeducted),
            netMinutes: typeof d.netMinutes === 'number' ? d.netMinutes : undefined,
            netHours: typeof d.netHours === 'number' ? d.netHours : undefined,
            totalHours: typeof d.totalHours === 'number' ? d.totalHours : undefined,
            notes: d.notes || '',
            recordedBy: d.recordedBy || '',
            updatedAt: d.updatedAt
          });
        });

        setRecords(list);
        setRecordsLoaded(true);

        if (!isAdminUser && userEmailLower) {
          const todayLive = list.find((r) => r.date === todayDate);
          if (todayLive && (todayLive.checkInTimestamp || todayLive.checkInTime)) {
            writeCachedShift(userEmailLower, todayDate, todayLive);
          } else {
            writeCachedShift(userEmailLower, todayDate, null);
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'attendance_records');
        setFirebaseError(error.message);
        setRecordsLoaded(true);
      }
    );

    return () => unsubRecords();
  }, [user, roleLoading, systemRole, userEmailLower, todayDate]);

  // Expose scoped arrays for non-admins and full arrays for Admins
  const appUsers = useMemo(() => {
    if (systemRole.toLowerCase() === 'admin') return adminAppUsers;
    return ownAppUser ? [ownAppUser] : [];
  }, [systemRole, adminAppUsers, ownAppUser]);

  const members = useMemo(() => {
    if (systemRole.toLowerCase() === 'admin') return adminMembers;
    return ownMember ? [ownMember] : [];
  }, [systemRole, adminMembers, ownMember]);

  const signInWithGoogle = async () => {
    try {
      setFirebaseError(null);
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      if (err?.code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr: any) {
          console.warn('Google Redirect Fallback Note:', redirectErr?.code || redirectErr?.message);
          setFirebaseError(formatAuthError(redirectErr));
          return;
        }
      }
      console.warn('Google Sign-In Note:', err?.code || err?.message);
      setFirebaseError(formatAuthError(err));
    }
  };

  const signInWithEmail = async (email: string, password: string): Promise<boolean> => {
    try {
      setFirebaseError(null);
      await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      return true;
    } catch (err: any) {
      console.warn('Email Sign-In Note:', err?.code || err?.message);
      setFirebaseError(formatAuthError(err));
      return false;
    }
  };

  const signUpWithEmail = async (payload: {
    name: string;
    track: string;
    email: string;
    password: string;
  }): Promise<boolean> => {
    const emailLower = payload.email.trim().toLowerCase();
    const cleanName = payload.name.trim();
    const cleanTrack = payload.track.trim() || 'General';

    setEnrollingAccount(true);
    try {
      setFirebaseError(null);
      const cred = await createUserWithEmailAndPassword(auth, emailLower, payload.password);
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName });
      }

      const bootstrapSnap = await getDoc(doc(db, 'settings', 'bootstrap'));
      const ownUserSnap = await getDoc(doc(db, 'users', emailLower));

      if (bootstrapSnap.exists() && !ownUserSnap.exists()) {
        autoPendingAttemptedRef.current.add(cred.user.uid);
        const ownMemberSnap = await getDocs(
          query(collection(db, 'members'), where('email', '==', emailLower))
        );
        if (ownMemberSnap.empty) {
          const memberId = `mem_${cred.user.uid}`;
          const resolvedName = cleanName || emailLower.split('@')[0];
          await setDoc(doc(db, 'members', memberId), {
            id: memberId,
            fullName: resolvedName,
            name: resolvedName,
            role: 'Trainee',
            email: emailLower,
            track: cleanTrack,
            status: 'pending',
            avatarTheme: 'crimson',
            isOnline: false,
            createdAt: serverTimestamp(),
            updatedAt: new Date().toISOString()
          });
        }
      }

      return true;
    } catch (err: any) {
      console.warn('Sign Up Note:', err?.code || err?.message);
      setFirebaseError(formatAuthError(err));
      return false;
    } finally {
      setEnrollingAccount(false);
    }
  };

  const resetPassword = async (email: string): Promise<boolean> => {
    try {
      setFirebaseError(null);
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());
      return true;
    } catch (err: any) {
      console.warn('Password Reset Note:', err?.code || err?.message);
      setFirebaseError(formatAuthError(err));
      return false;
    }
  };

  const setMemberPresence = useCallback(
    async (online: boolean): Promise<void> => {
      if (!user || !userEmailLower) return;
      const nowIso = new Date().toISOString();
      const writes: Promise<void>[] = [];
      if (ownMember && ownMember.status === 'Active') {
        writes.push(
          updateDoc(doc(db, 'members', ownMember.id), {
            isOnline: online,
            lastSeen: serverTimestamp(),
            updatedAt: nowIso
          })
        );
      }
      if (ownAppUser) {
        writes.push(
          updateDoc(doc(db, 'users', userEmailLower), {
            isOnline: online,
            lastSeen: serverTimestamp(),
            updatedAt: nowIso
          })
        );
      }
      if (writes.length > 0) {
        await Promise.all(writes);
      }
    },
    [user, userEmailLower, ownMember, ownAppUser]
  );

  const logout = async () => {
    try {
      setFirebaseError(null);
      if (user && systemRole.toLowerCase() !== 'admin') {
        await setMemberPresence(false).catch(() => {});
      }
      await fbSignOut(auth);
    } catch (err: any) {
      console.warn('Sign Out Note:', err);
    }
  };

  const isSelectedDateLocked = useMemo(() => {
    return settings.lockPastDates && selectedDate < todayDate;
  }, [settings.lockPastDates, selectedDate, todayDate]);

  // Mark attendance for a specific YYYY-MM-DD date (Admin only)
  const markAttendanceForDate = async (
    memberId: string,
    targetDate: string,
    status: AttendanceStatus,
    notes?: string
  ) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    if (settings.lockPastDates && targetDate < todayDate) {
      setFirebaseError('Past dates are locked by Admin Settings.');
      return;
    }

    const member = members.find((m) => m.id === memberId);
    if (!member) return;

    const recordId = `rec_${targetDate}_${memberId}`;
    const existingRec = records.find(
      (r) => r.id === recordId || (r.date === targetDate && r.memberId === memberId)
    );
    const now = new Date();
    const timeString =
      status === 'Absent' || status === 'Excused'
        ? ''
        : existingRec?.checkInTime && existingRec.status !== 'Absent'
        ? existingRec.checkInTime
        : now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const updatedRecord: AttendanceRecord = {
      id: recordId,
      date: targetDate,
      memberId: member.id,
      memberEmail: member.email.toLowerCase(),
      memberName: member.name,
      role: member.role,
      status,
      checkInTime: timeString,
      notes: notes !== undefined ? notes.trim() : existingRec?.notes || '',
      recordedBy: userEmailLower || 'admin',
      updatedAt: now.toISOString()
    };

    try {
      setFirebaseError(null);
      await setDoc(doc(db, 'attendance_records', recordId), updatedRecord, { merge: true });
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `attendance_records/${recordId}`);
      setFirebaseError(err.message);
    }
  };

  const markAttendance = async (memberId: string, status: AttendanceStatus, notes?: string) => {
    await markAttendanceForDate(memberId, selectedDate, status, notes);
  };

  const updateRemarks = async (memberId: string, notes: string) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    if (isSelectedDateLocked) {
      setFirebaseError('This past date is locked by Admin Settings.');
      return;
    }

    const member = members.find((m) => m.id === memberId);
    if (!member) return;

    const recordId = `rec_${selectedDate}_${memberId}`;
    const existingRec = records.find(
      (r) => r.id === recordId || (r.date === selectedDate && r.memberId === memberId)
    );
    const now = new Date();
    const status: AttendanceStatus = existingRec?.status || 'Present';
    const timeString =
      existingRec?.checkInTime ||
      (status === 'Absent' ? '' : now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

    const updatedRecord: AttendanceRecord = {
      id: recordId,
      date: selectedDate,
      memberId: member.id,
      memberEmail: member.email.toLowerCase(),
      memberName: member.name,
      role: member.role,
      status,
      checkInTime: timeString,
      notes: notes.trim(),
      recordedBy: userEmailLower || 'admin',
      updatedAt: now.toISOString()
    };

    try {
      setFirebaseError(null);
      await setDoc(doc(db, 'attendance_records', recordId), updatedRecord, { merge: true });
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `attendance_records/${recordId}`);
      setFirebaseError(err.message);
    }
  };

  const bulkMarkAttendanceForDate = async (
    memberIds: string[],
    targetDate: string,
    status: AttendanceStatus,
    notes?: string
  ) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    if (settings.lockPastDates && targetDate < todayDate) {
      setFirebaseError('Past dates are locked by Admin Settings.');
      return;
    }

    const now = new Date();
    const timeString =
      status === 'Absent' || status === 'Excused'
        ? ''
        : now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const batch = writeBatch(db);

    for (const mId of memberIds) {
      const member = members.find((m) => m.id === mId);
      if (!member) continue;
      const recordId = `rec_${targetDate}_${mId}`;
      const rec: AttendanceRecord = {
        id: recordId,
        date: targetDate,
        memberId: mId,
        memberEmail: member.email.toLowerCase(),
        memberName: member.name,
        role: member.role,
        status,
        checkInTime: timeString,
        notes: notes !== undefined ? notes.trim() : '',
        recordedBy: userEmailLower || 'admin',
        updatedAt: now.toISOString()
      };
      batch.set(doc(db, 'attendance_records', recordId), rec, { merge: true });
    }

    try {
      setFirebaseError(null);
      await batch.commit();
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, 'attendance_records/bulk');
      setFirebaseError(err.message);
    }
  };

  const bulkMarkAttendance = async (memberIds: string[], status: AttendanceStatus) => {
    await bulkMarkAttendanceForDate(memberIds, selectedDate, status);
  };

  const saveAdminAttendanceOverride = async (payload: AdminAttendanceOverridePayload) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    if (!payload.date || !payload.memberId) return;

    const existingRec = records.find(
      (r) =>
        r.id === `${payload.memberId}_${payload.date}` ||
        r.id === `rec_${payload.date}_${payload.memberId}` ||
        (r.date === payload.date &&
          (r.memberId === payload.memberId ||
            (payload.memberEmail && r.memberEmail?.toLowerCase() === payload.memberEmail.toLowerCase())))
    );
    const recordId = existingRec?.id || `${payload.memberId}_${payload.date}`;
    const nowIso = new Date().toISOString();

    const clampedHours = Math.min(
      8.0,
      Math.max(0, Math.round((isFinite(payload.totalHours) ? payload.totalHours : 0) * 100) / 100)
    );
    const netMinutes = Math.min(480, Math.max(0, Math.round(clampedHours * 60)));
    const lunchHours = Math.min(
      8.0,
      Math.max(0, Math.round((isFinite(payload.lunchHours) ? payload.lunchHours : 0) * 100) / 100)
    );
    const lunchMinutes = Math.min(480, Math.max(0, Math.round(lunchHours * 60)));

    const cleanIn = (payload.timeIn24 || '').trim();
    const cleanOut = (payload.timeOut24 || '').trim();
    const checkInTime = cleanIn ? formatTime24To12(cleanIn) : '';
    const checkOutTime = cleanOut ? formatTime24To12(cleanOut) : '';
    const checkInAt = cleanIn ? `${payload.date}T${cleanIn}:00` : '';
    const checkOutAt = cleanOut ? `${payload.date}T${cleanOut}:00` : '';
    const parsedInMs = checkInAt ? Date.parse(checkInAt) : NaN;
    const parsedOutMs = checkOutAt ? Date.parse(checkOutAt) : NaN;

    const record: AttendanceRecord = {
      id: recordId,
      date: payload.date,
      memberId: payload.memberId,
      memberEmail: payload.memberEmail.trim().toLowerCase(),
      memberName: payload.memberName.trim(),
      role: payload.role,
      status: payload.status,
      checkInTime,
      checkInAt,
      checkInTimestamp: !isNaN(parsedInMs) ? parsedInMs : null,
      checkOutTime,
      checkOutAt,
      checkOutTimestamp: !isNaN(parsedOutMs) ? parsedOutMs : null,
      lunchStartAt: '',
      lunchHours,
      lunchMinutes,
      autoLunchDeducted: false,
      netMinutes,
      netHours: clampedHours,
      totalHours: clampedHours,
      notes: payload.notes !== undefined ? payload.notes.trim() : existingRec?.notes || '',
      recordedBy: userEmailLower || 'admin',
      updatedAt: nowIso
    };

    try {
      setFirebaseError(null);
      await setDoc(doc(db, 'attendance_records', recordId), record, { merge: true });
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `attendance_records/${recordId}`);
      setFirebaseError(err.message);
    }
  };

  // Partner & Trainee Self Shift Lifecycle
  const findTodayMemberRecord = () => {
    if (!currentMember) return undefined;
    const primaryId = `${currentMember.id}_${todayDate}`;
    const legacyId = `rec_${todayDate}_${currentMember.id}`;
    return records.find(
      (r) =>
        r.id === primaryId ||
        r.id === legacyId ||
        (r.date === todayDate &&
          (r.memberId === currentMember.id || r.memberEmail?.toLowerCase() === userEmailLower))
    );
  };

  const memberCheckIn = async () => {
    const roleLower = systemRole.toLowerCase();
    if ((roleLower !== 'trainee' && roleLower !== 'partner') || !currentMember || !userEmailLower) {
      return null;
    }
    const existing = findTodayMemberRecord();
    if (existing?.status === 'Excused') {
      return null;
    }

    const hasExistingCheckIn = Boolean(
      existing && (existing.checkInTimestamp || existing.checkInAt || existing.checkInTime)
    );
    const hasExistingCheckOut = Boolean(
      existing && (existing.checkOutTimestamp || existing.checkOutAt || existing.checkOutTime)
    );

    // State 3 -> State 2: Accidental Clock-Out Recovery ("Resume Shift")
    // Preserve original checkInTime and checkInTimestamp; clear checkOut fields.
    if (existing && hasExistingCheckIn && hasExistingCheckOut) {
      const nowIso = new Date().toISOString();
      const preservedCheckInMs =
        typeof existing.checkInTimestamp === 'number' && isFinite(existing.checkInTimestamp)
          ? existing.checkInTimestamp
          : existing.checkInAt
          ? Date.parse(existing.checkInAt) || Date.now()
          : Date.now();
      const preservedCheckInAt =
        existing.checkInAt || new Date(preservedCheckInMs).toISOString();
      const preservedCheckInTime =
        existing.checkInTime || formatClock12(new Date(preservedCheckInMs));

      const resumedRecord: AttendanceRecord = {
        ...existing,
        status: existing.status === 'Absent' ? 'Present' : existing.status,
        checkInTime: preservedCheckInTime,
        checkInAt: preservedCheckInAt,
        checkInTimestamp: preservedCheckInMs,
        checkOutTime: null,
        checkOutAt: null,
        checkOutTimestamp: null,
        lunchStartAt: '',
        lunchHours: 0,
        lunchMinutes: 0,
        autoLunchDeducted: false,
        netMinutes: 0,
        netHours: 0,
        totalHours: 0,
        updatedAt: nowIso
      };

      try {
        setFirebaseError(null);
        writeCachedShift(userEmailLower, todayDate, resumedRecord);
        await setDoc(
          doc(db, 'attendance_records', existing.id),
          {
            status: resumedRecord.status,
            checkInTime: preservedCheckInTime,
            checkInAt: preservedCheckInAt,
            checkInTimestamp: preservedCheckInMs,
            checkOutTime: null,
            checkOutAt: null,
            checkOutTimestamp: null,
            lunchStartAt: '',
            lunchHours: 0,
            lunchMinutes: 0,
            autoLunchDeducted: false,
            netMinutes: 0,
            netHours: 0,
            totalHours: 0,
            updatedAt: nowIso
          },
          { merge: true }
        );
        return { status: resumedRecord.status, time: preservedCheckInTime };
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `attendance_records/${existing.id}`);
        setFirebaseError(err.message);
        return null;
      }
    }

    // Already actively working
    if (hasExistingCheckIn && !hasExistingCheckOut) {
      return null;
    }

    // State 1 -> State 2: Initial Check-In
    const nowMs = Date.now();
    const now = new Date(nowMs);
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const [cutH, cutM] = (settings.lateCutoffTime || '21:00').split(':').map((n) => parseInt(n, 10));
    const cutoffMinutes = (isNaN(cutH) ? 21 : cutH) * 60 + (isNaN(cutM) ? 0 : cutM);

    const computedStatus: AttendanceStatus = currentMinutes > cutoffMinutes ? 'Late' : 'Present';
    const timeString = formatClock12(now);
    const recordId = existing?.id || `${currentMember.id}_${todayDate}`;

    const record: AttendanceRecord = {
      id: recordId,
      date: todayDate,
      memberId: currentMember.id,
      memberEmail: userEmailLower,
      memberName: currentMember.name,
      role: currentMember.role,
      status: computedStatus,
      checkInTime: timeString,
      checkInAt: now.toISOString(),
      checkInTimestamp: nowMs,
      checkOutTime: null,
      checkOutAt: null,
      checkOutTimestamp: null,
      lunchStartAt: '',
      lunchHours: 0,
      lunchMinutes: 0,
      autoLunchDeducted: false,
      netMinutes: 0,
      netHours: 0,
      totalHours: 0,
      notes:
        computedStatus === 'Late'
          ? `Checked in after ${formatTime24To12(settings.lateCutoffTime)} cutoff`
          : '',
      recordedBy: userEmailLower,
      updatedAt: now.toISOString()
    };

    try {
      setFirebaseError(null);
      writeCachedShift(userEmailLower, todayDate, record);
      await setDoc(doc(db, 'attendance_records', recordId), record, { merge: true });
      return { status: computedStatus, time: timeString };
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `attendance_records/${recordId}`);
      setFirebaseError(err.message);
      return null;
    }
  };

  const selfCheckIn = memberCheckIn;

  const memberStartLunch = async (): Promise<boolean> => {
    const roleLower = systemRole.toLowerCase();
    if ((roleLower !== 'trainee' && roleLower !== 'partner') || !currentMember || !userEmailLower) {
      return false;
    }
    const existing = findTodayMemberRecord();
    if (!existing || !existing.checkInAt || existing.checkOutAt || existing.lunchStartAt) {
      return false;
    }

    const now = new Date();
    try {
      setFirebaseError(null);
      await setDoc(
        doc(db, 'attendance_records', existing.id),
        {
          lunchStartAt: now.toISOString(),
          updatedAt: now.toISOString()
        },
        { merge: true }
      );
      return true;
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `attendance_records/${existing.id}`);
      setFirebaseError(err.message);
      return false;
    }
  };

  const memberEndLunch = async (): Promise<boolean> => {
    const roleLower = systemRole.toLowerCase();
    if ((roleLower !== 'trainee' && roleLower !== 'partner') || !currentMember || !userEmailLower) {
      return false;
    }
    const existing = findTodayMemberRecord();
    if (!existing || !existing.lunchStartAt || existing.checkOutAt) {
      return false;
    }

    const now = new Date();
    const lunchStartMs = Date.parse(existing.lunchStartAt);
    const addedMs = isNaN(lunchStartMs) ? 0 : Math.max(60000, now.getTime() - lunchStartMs);
    const prevLunchHours = getRecordLunchHours(existing);
    const totalLunchHours = Math.round((prevLunchHours + addedMs / 3600000) * 100) / 100;
    const totalLunchMinutes = Math.round(totalLunchHours * 60);

    try {
      setFirebaseError(null);
      await setDoc(
        doc(db, 'attendance_records', existing.id),
        {
          lunchStartAt: '',
          lunchHours: totalLunchHours,
          lunchMinutes: totalLunchMinutes,
          updatedAt: now.toISOString()
        },
        { merge: true }
      );
      return true;
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `attendance_records/${existing.id}`);
      setFirebaseError(err.message);
      return false;
    }
  };

  const memberCheckOut = async (): Promise<boolean> => {
    const roleLower = systemRole.toLowerCase();
    if ((roleLower !== 'trainee' && roleLower !== 'partner') || !currentMember || !userEmailLower) {
      return false;
    }
    const existing = findTodayMemberRecord();
    const hasExistingCheckIn = Boolean(
      existing && (existing.checkInTimestamp || existing.checkInAt || existing.checkInTime)
    );
    const hasExistingCheckOut = Boolean(
      existing && (existing.checkOutTimestamp || existing.checkOutAt || existing.checkOutTime)
    );
    if (!existing || !hasExistingCheckIn || hasExistingCheckOut) {
      return false;
    }

    const nowMs = Date.now();
    const now = new Date(nowMs);
    const timeString = formatClock12(now);
    const startMs =
      typeof existing.checkInTimestamp === 'number' && isFinite(existing.checkInTimestamp)
        ? existing.checkInTimestamp
        : existing.checkInAt
        ? Date.parse(existing.checkInAt) || nowMs
        : nowMs;

    const netResult = calculateNetWorkHours(startMs, nowMs);
    const updatedRecord: AttendanceRecord = {
      ...existing,
      checkOutTime: timeString,
      checkOutAt: now.toISOString(),
      checkOutTimestamp: nowMs,
      lunchStartAt: '',
      lunchHours: 0,
      lunchMinutes: 0,
      autoLunchDeducted: false,
      netMinutes: netResult.netMinutes,
      netHours: netResult.netHours,
      totalHours: netResult.netHours,
      updatedAt: now.toISOString()
    };

    try {
      setFirebaseError(null);
      writeCachedShift(userEmailLower, todayDate, updatedRecord);
      await setDoc(
        doc(db, 'attendance_records', existing.id),
        {
          checkOutTime: timeString,
          checkOutAt: now.toISOString(),
          checkOutTimestamp: nowMs,
          lunchStartAt: '',
          lunchHours: 0,
          lunchMinutes: 0,
          autoLunchDeducted: false,
          netMinutes: netResult.netMinutes,
          netHours: netResult.netHours,
          totalHours: netResult.netHours,
          updatedAt: now.toISOString()
        },
        { merge: true }
      );
      return true;
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `attendance_records/${existing.id}`);
      setFirebaseError(err.message);
      return false;
    }
  };

  const memberResetShift = async (): Promise<boolean> => {
    const roleLower = systemRole.toLowerCase();
    if ((roleLower !== 'trainee' && roleLower !== 'partner') || !currentMember || !userEmailLower) {
      return false;
    }
    const existing = findTodayMemberRecord();
    if (!existing) return false;

    const now = new Date();
    try {
      setFirebaseError(null);
      writeCachedShift(userEmailLower, todayDate, null);
      await setDoc(
        doc(db, 'attendance_records', existing.id),
        {
          status: 'Absent',
          checkInTime: null,
          checkInAt: null,
          checkInTimestamp: null,
          checkOutTime: null,
          checkOutAt: null,
          checkOutTimestamp: null,
          lunchStartAt: '',
          lunchHours: 0,
          lunchMinutes: 0,
          autoLunchDeducted: false,
          netMinutes: 0,
          netHours: 0,
          totalHours: 0,
          notes: '',
          recordedBy: userEmailLower,
          updatedAt: now.toISOString()
        },
        { merge: true }
      );
      return true;
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `attendance_records/${existing.id}`);
      setFirebaseError(err.message);
      return false;
    }
  };

  const memberSubmitLeave = async (reason: string, targetDate?: string): Promise<boolean> => {
    const roleLower = systemRole.toLowerCase();
    if ((roleLower !== 'trainee' && roleLower !== 'partner') || !currentMember || !userEmailLower) {
      return false;
    }
    const dateStr = targetDate || todayDate;
    const cleanReason = reason.trim();
    if (!cleanReason) return false;

    const existing = records.find(
      (r) =>
        r.date === dateStr &&
        (r.memberId === currentMember.id || r.memberEmail?.toLowerCase() === userEmailLower)
    );
    const recordId = existing?.id || `rec_${dateStr}_${currentMember.id}`;
    const now = new Date();

    const leaveRecord: AttendanceRecord = {
      id: recordId,
      date: dateStr,
      memberId: currentMember.id,
      memberEmail: userEmailLower,
      memberName: currentMember.name,
      role: currentMember.role,
      status: 'Excused',
      checkInTime: '',
      checkInAt: '',
      checkOutTime: '',
      checkOutAt: '',
      lunchStartAt: '',
      lunchHours: 0,
      lunchMinutes: 0,
      autoLunchDeducted: false,
      netMinutes: 0,
      netHours: 0,
      totalHours: 0,
      notes: cleanReason,
      recordedBy: userEmailLower,
      updatedAt: now.toISOString()
    };

    try {
      setFirebaseError(null);
      await setDoc(doc(db, 'attendance_records', recordId), leaveRecord, { merge: true });
      return true;
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `attendance_records/${recordId}`);
      setFirebaseError(err.message);
      return false;
    }
  };

  // Profile & Live Custom Status Sync (Partner & Trainee)
  const updateOwnProfileAndStatus = async (
    payload: ProfileStatusUpdatePayload
  ): Promise<boolean> => {
    if (!user || !userEmailLower) return false;

    const cleanName = payload.name.trim().slice(0, 100);
    if (!cleanName) return false;

    const now = new Date().toISOString();
    const safeColor = normalizeAvatarColor(payload.avatarColor);
    const safeAvatarUrl = payload.avatarUrl.trim().slice(0, 150000);

    const commonFields = {
      name: cleanName,
      avatarUrl: safeAvatarUrl,
      avatarTheme: payload.avatarTheme || 'crimson',
      avatarColor: safeColor,
      customStatusEmoji: payload.customStatusEmoji.trim().slice(0, 16),
      customStatusText: payload.customStatusText.trim().slice(0, 32),
      customStatusUpdatedAt: now,
      updatedAt: now
    };

    try {
      setFirebaseError(null);
      const writes: Promise<void>[] = [];
      if (ownMember) {
        writes.push(
          updateDoc(doc(db, 'members', ownMember.id), {
            ...commonFields,
            fullName: cleanName
          })
        );
      }
      if (ownAppUser) {
        writes.push(updateDoc(doc(db, 'users', userEmailLower), commonFields));
      }
      await Promise.all(writes);
      return true;
    } catch (err: any) {
      handleFirestoreError(err, OperationType.UPDATE, 'profile/status');
      setFirebaseError(err.message);
      return false;
    }
  };

  // Helper to sync Partner privilege in 'users' collection when Admin manages a Partner
  const syncPartnerPrivilege = async (email: string, shouldBePartner: boolean, name?: string) => {
    const emailLower = email.trim().toLowerCase();
    if (!emailLower) return;
    const existingAppUser = adminAppUsers.find((u) => u.email.toLowerCase() === emailLower);
    if (existingAppUser?.role?.toLowerCase() === 'admin') return;

    const now = new Date().toISOString();
    if (shouldBePartner) {
      await setDoc(
        doc(db, 'users', emailLower),
        {
          email: emailLower,
          name: name || existingAppUser?.name || '',
          role: 'partner',
          grantedBy: userEmailLower,
          createdAt: existingAppUser?.createdAt || now,
          updatedAt: now
        },
        { merge: true }
      );
    } else if (existingAppUser?.role?.toLowerCase() === 'partner') {
      await deleteDoc(doc(db, 'users', emailLower));
    }
  };

  // Member CRUD (Admin only)
  const addMember = async (memberData: Omit<Member, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    const id = `mem_${Date.now()}`;
    const emailLower = memberData.email.trim().toLowerCase();
    const now = new Date().toISOString();

    const newMember: Member = {
      ...memberData,
      email: emailLower,
      avatarTheme: memberData.avatarTheme || 'crimson',
      id,
      createdAt: now,
      updatedAt: now
    };

    try {
      setFirebaseError(null);
      await setDoc(doc(db, 'members', id), newMember);
      if (newMember.role === 'Partner' && newMember.status === 'Active') {
        await syncPartnerPrivilege(emailLower, true, newMember.name);
      }
    } catch (err: any) {
      handleFirestoreError(err, OperationType.CREATE, `members/${id}`);
      setFirebaseError(err.message);
    }
  };

  const updateMember = async (id: string, updates: Partial<Member>) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    const existingMember = members.find((m) => m.id === id);
    const now = new Date().toISOString();
    const cleanedUpdates = {
      ...updates,
      ...(updates.email ? { email: updates.email.trim().toLowerCase() } : {}),
      updatedAt: now
    };

    try {
      setFirebaseError(null);
      await setDoc(doc(db, 'members', id), cleanedUpdates, { merge: true });

      const finalRole = updates.role || existingMember?.role;
      const finalStatus = updates.status || existingMember?.status;
      const finalEmail = cleanedUpdates.email || existingMember?.email;
      const finalName = updates.name || existingMember?.name;

      if (finalEmail) {
        const shouldBePartner = finalRole === 'Partner' && finalStatus === 'Active';
        await syncPartnerPrivilege(finalEmail, shouldBePartner, finalName);
      }
    } catch (err: any) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${id}`);
      setFirebaseError(err.message);
    }
  };

  const deleteMember = async (id: string) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    const existingMember = members.find((m) => m.id === id);

    try {
      setFirebaseError(null);
      await deleteDoc(doc(db, 'members', id));
      if (existingMember?.email && existingMember.role === 'Partner') {
        await syncPartnerPrivilege(existingMember.email, false);
      }
    } catch (err: any) {
      handleFirestoreError(err, OperationType.DELETE, `members/${id}`);
      setFirebaseError(err.message);
    }
  };

  const approveMember = async (id: string, assignedRole: MemberRole) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    const existingMember = members.find((m) => m.id === id);
    const now = new Date().toISOString();

    try {
      setFirebaseError(null);
      await setDoc(
        doc(db, 'members', id),
        {
          role: assignedRole,
          status: 'active',
          updatedAt: now
        },
        { merge: true }
      );
      if (existingMember?.email) {
        await syncPartnerPrivilege(
          existingMember.email,
          assignedRole === 'Partner',
          existingMember.name
        );
      }
    } catch (err: any) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${id}`);
      setFirebaseError(err.message);
    }
  };

  const declineMember = async (id: string) => {
    await deleteMember(id);
  };

  // Admin Settings: Role Manager & Config
  const grantUserRole = async (email: string, role: 'admin' | 'partner', name?: string) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    const emailLower = email.trim().toLowerCase();
    if (!emailLower) return;
    const now = new Date().toISOString();
    const existingUser = adminAppUsers.find((u) => u.email.toLowerCase() === emailLower);

    try {
      setFirebaseError(null);
      await setDoc(
        doc(db, 'users', emailLower),
        {
          email: emailLower,
          name: name?.trim() || existingUser?.name || emailLower.split('@')[0],
          role,
          grantedBy: userEmailLower,
          createdAt: existingUser?.createdAt || now,
          updatedAt: now
        },
        { merge: true }
      );
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `users/${emailLower}`);
      setFirebaseError(err.message);
    }
  };

  const revokeUserRole = async (email: string) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    const emailLower = email.trim().toLowerCase();
    const adminCount = adminAppUsers.filter((u) => u.role?.toLowerCase() === 'admin').length;
    const target = adminAppUsers.find((u) => u.email.toLowerCase() === emailLower);
    if (target?.role?.toLowerCase() === 'admin' && adminCount <= 1) {
      setFirebaseError('Cannot revoke the last remaining Admin.');
      return;
    }

    try {
      setFirebaseError(null);
      await deleteDoc(doc(db, 'users', emailLower));
    } catch (err: any) {
      handleFirestoreError(err, OperationType.DELETE, `users/${emailLower}`);
      setFirebaseError(err.message);
    }
  };

  const updateSettings = async (updates: Partial<AppSettings>) => {
    if (systemRole.toLowerCase() !== 'admin') return;
    const nextSettings: AppSettings = {
      ...settings,
      ...updates,
      updatedAt: new Date().toISOString(),
      updatedBy: userEmailLower
    };

    try {
      setFirebaseError(null);
      await setDoc(doc(db, 'settings', 'app_config'), nextSettings, { merge: true });
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/app_config');
      setFirebaseError(err.message);
    }
  };

  const activeMembers = useMemo(() => {
    return members.filter((m) => m.status === 'Active');
  }, [members]);

  const pendingMembersCount = useMemo(() => {
    return members.filter((m) => m.status === 'Pending').length;
  }, [members]);

  // Compute daily stats on selectedDate for Active members
  const stats: AttendanceStats = useMemo(() => {
    const totalMembers = activeMembers.length;
    const partners = activeMembers.filter((m) => m.role === 'Partner');
    const trainees = activeMembers.filter((m) => m.role === 'Trainee');
    const totalPartners = partners.length;
    const totalTrainees = trainees.length;

    const activeIds = new Set(activeMembers.map((m) => m.id));
    const activeEmails = new Set(
      activeMembers.map((m) => m.email?.toLowerCase()).filter(Boolean)
    );
    const memberById = new Map(activeMembers.map((m) => [m.id, m]));
    const memberByEmail = new Map(
      activeMembers
        .filter((m) => Boolean(m.email))
        .map((m) => [m.email.toLowerCase(), m])
    );

    const dateRecords = records.filter(
      (r) =>
        r.date === selectedDate &&
        (activeIds.has(r.memberId) ||
          (r.memberEmail && activeEmails.has(r.memberEmail.toLowerCase())))
    );

    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let excusedCount = 0;
    let partnerPresent = 0;
    let traineePresent = 0;

    for (const r of dateRecords) {
      if (r.status === 'Present') presentCount++;
      else if (r.status === 'Late') lateCount++;
      else if (r.status === 'Absent') absentCount++;
      else if (r.status === 'Excused') excusedCount++;

      const matchedMember =
        memberById.get(r.memberId) ||
        (r.memberEmail ? memberByEmail.get(r.memberEmail.toLowerCase()) : undefined);
      const effectiveRole = matchedMember?.role || r.role;

      if (r.status === 'Present' || r.status === 'Late') {
        if (effectiveRole === 'Partner') partnerPresent++;
        else if (effectiveRole === 'Trainee') traineePresent++;
      }
    }

    const totalTurnout = presentCount + lateCount;
    const overallAttendanceRate =
      totalMembers > 0 ? Math.round((totalTurnout / totalMembers) * 100) : 0;
    const partnerAttendanceRate =
      totalPartners > 0 ? Math.round((partnerPresent / totalPartners) * 100) : 0;
    const traineeAttendanceRate =
      totalTrainees > 0 ? Math.round((traineePresent / totalTrainees) * 100) : 0;

    return {
      totalMembers,
      totalPartners,
      totalTrainees,
      presentCount,
      lateCount,
      absentCount,
      excusedCount,
      overallAttendanceRate,
      partnerAttendanceRate,
      traineeAttendanceRate
    };
  }, [activeMembers, records, selectedDate]);

  const isLoading = authLoading || roleLoading;

  return (
    <AttendanceContext.Provider
      value={{
        user,
        authLoading,
        roleLoading,
        systemRole,
        currentMember,
        ownAppUser,
        ownMemberStatus,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        logout,
        appUsers,
        members,
        activeMembers,
        pendingMembersCount,
        records,
        selectedDate,
        setSelectedDate,
        todayDate,
        isSelectedDateLocked,
        settings,
        isLoading,
        isFirebaseConnected,
        firebaseError,
        markAttendance,
        markAttendanceForDate,
        updateRemarks,
        bulkMarkAttendance,
        bulkMarkAttendanceForDate,
        saveAdminAttendanceOverride,
        selfCheckIn,
        memberCheckIn,
        memberStartLunch,
        memberEndLunch,
        memberCheckOut,
        memberResetShift,
        memberSubmitLeave,
        updateOwnProfileAndStatus,
        setMemberPresence,
        addMember,
        updateMember,
        deleteMember,
        approveMember,
        declineMember,
        grantUserRole,
        revokeUserRole,
        updateSettings,
        stats
      }}
    >
      {children}
    </AttendanceContext.Provider>
  );
};

export const useAttendance = () => {
  const context = useContext(AttendanceContext);
  if (!context) {
    throw new Error('useAttendance must be used within an AttendanceProvider');
  }
  return context;
};
