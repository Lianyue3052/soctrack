import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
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
  getDocs,
  setDoc, 
  deleteDoc, 
  writeBatch,
  onSnapshot,
  query,
  where,
  handleFirestoreError,
  OperationType
} from '../lib/firebase';
import { 
  SystemRole,
  AppUser,
  Member, 
  AttendanceRecord, 
  AttendanceStatus, 
  AttendanceStats,
  AppSettings
} from '../types/attendance';
import { calculateNetWorkHours } from '../utils/workHours';

interface AttendanceContextType {
  // Auth & RBAC
  user: User | null;
  authLoading: boolean;
  roleLoading: boolean;
  systemRole: SystemRole;
  currentMember: Member | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (payload: { name: string; track: string; email: string; password: string }) => Promise<boolean>;
  resetPassword: (email: string) => Promise<boolean>;
  logout: () => Promise<void>;

  // Data
  appUsers: AppUser[];
  members: Member[];
  activeMembers: Member[];
  records: AttendanceRecord[];
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  todayDate: string;
  isSelectedDateLocked: boolean;
  settings: AppSettings;
  isLoading: boolean;
  isFirebaseConnected: boolean;
  firebaseError: string | null;

  // Attendance Actions (Admin & Partner)
  markAttendance: (memberId: string, status: AttendanceStatus, notes?: string) => Promise<void>;
  markAttendanceForDate: (memberId: string, date: string, status: AttendanceStatus, notes?: string) => Promise<void>;
  updateRemarks: (memberId: string, notes: string) => Promise<void>;
  bulkMarkAttendance: (memberIds: string[], status: AttendanceStatus) => Promise<void>;
  bulkMarkAttendanceForDate: (memberIds: string[], date: string, status: AttendanceStatus, notes?: string) => Promise<void>;

  // Member Shift & Self Check-In Actions (Partner & Trainee)
  selfCheckIn: () => Promise<{ status: AttendanceStatus; time: string } | null>;
  memberCheckIn: () => Promise<{ status: AttendanceStatus; time: string } | null>;
  memberStartLunch: () => Promise<boolean>;
  memberEndLunch: () => Promise<boolean>;
  memberCheckOut: () => Promise<boolean>;
  memberSubmitLeave: (reason: string, targetDate?: string) => Promise<boolean>;

  // Member CRUD (Admin only)
  addMember: (member: Omit<Member, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateMember: (id: string, updates: Partial<Member>) => Promise<void>;
  deleteMember: (id: string) => Promise<void>;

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
  lockPastDates: false
};

export const AttendanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [bootstrapChecked, setBootstrapChecked] = useState(false);

  const [appUsers, setAppUsers] = useState<AppUser[]>([]);
  const [usersLoaded, setUsersLoaded] = useState(false);

  const [members, setMembers] = useState<Member[]>([]);
  const [membersLoaded, setMembersLoaded] = useState(false);

  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const todayDate = useMemo(() => getTodayString(), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [isFirebaseConnected, setIsFirebaseConnected] = useState(false);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const [enrollingAccount, setEnrollingAccount] = useState(false);

  // 1. Process redirect result (if returning from fallback redirect) + Auth state listener + First-User Admin Bootstrap
  useEffect(() => {
    getRedirectResult(auth).catch((err: any) => {
      console.error('Google Redirect Sign-In Error:', err);
      setFirebaseError(err?.message || 'Google sign-in redirect failed.');
    });

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (!currentUser || !currentUser.email) {
        setBootstrapChecked(true);
        setAppUsers([]);
        setMembers([]);
        setRecords([]);
        setUsersLoaded(false);
        setMembersLoaded(false);
        return;
      }

      setBootstrapChecked(false);
      const emailLower = currentUser.email.trim().toLowerCase();

      try {
        // Check if any admin exists in 'users' collection
        const usersSnap = await getDocs(collection(db, 'users'));
        let hasAdmin = false;
        usersSnap.forEach((d) => {
          if (d.data().role === 'admin') {
            hasAdmin = true;
          }
        });

        if (!hasAdmin) {
          // First-User Admin Bootstrap
          const batch = writeBatch(db);
          const now = new Date().toISOString();
          batch.set(doc(db, 'users', emailLower), {
            email: emailLower,
            name: currentUser.displayName || emailLower.split('@')[0],
            role: 'admin',
            avatarUrl: currentUser.photoURL || '',
            grantedBy: 'bootstrap',
            createdAt: now,
            updatedAt: now
          });
          batch.set(doc(db, 'settings', 'bootstrap'), {
            adminEmail: emailLower,
            bootstrappedAt: now
          });
          await batch.commit();

          // Also sync any pre-existing active Partner records from members into users
          try {
            const existingMembersSnap = await getDocs(collection(db, 'members'));
            const partnerBatch = writeBatch(db);
            let partnerCount = 0;
            existingMembersSnap.forEach((mDoc) => {
              const mData = mDoc.data();
              const mEmail = (mData.email || '').trim().toLowerCase();
              if (
                mData.role === 'Partner' &&
                mData.status !== 'Archived' &&
                mEmail &&
                mEmail !== emailLower
              ) {
                partnerBatch.set(doc(db, 'users', mEmail), {
                  email: mEmail,
                  name: mData.name || mEmail.split('@')[0],
                  role: 'partner',
                  grantedBy: 'bootstrap',
                  createdAt: now,
                  updatedAt: now
                });
                partnerCount++;
              }
            });
            if (partnerCount > 0) {
              await partnerBatch.commit();
            }
          } catch (syncErr) {
            console.warn('Initial partner sync note:', syncErr);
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

  // 2. Real-time listeners for 'users', 'members', and 'settings' once authenticated
  useEffect(() => {
    if (!user) return;

    setFirebaseError(null);

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snapshot) => {
        const list: AppUser[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            email: (d.email || docSnap.id).toLowerCase(),
            name: d.name || '',
            role: d.role === 'admin' ? 'admin' : 'partner',
            avatarUrl: d.avatarUrl || undefined,
            grantedBy: d.grantedBy || '',
            createdAt: d.createdAt,
            updatedAt: d.updatedAt
          });
        });
        list.sort((a, b) => {
          if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
          return a.email.localeCompare(b.email);
        });
        setAppUsers(list);
        setUsersLoaded(true);
        setIsFirebaseConnected(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'users');
        setFirebaseError(error.message);
        setUsersLoaded(true);
      }
    );

    const unsubMembers = onSnapshot(
      collection(db, 'members'),
      (snapshot) => {
        const list: Member[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          const normalizedStatus = d.status === 'Archived' ? 'Archived' : 'Active';
          list.push({
            id: docSnap.id,
            name: d.name || 'Unnamed',
            role: d.role === 'Partner' ? 'Partner' : 'Trainee',
            email: (d.email || '').trim().toLowerCase(),
            track: d.track || 'General',
            status: normalizedStatus,
            avatarUrl: d.avatarUrl || undefined,
            createdAt: d.createdAt,
            updatedAt: d.updatedAt
          });
        });
        list.sort((a, b) => {
          if (a.role !== b.role) return a.role === 'Partner' ? -1 : 1;
          return a.name.localeCompare(b.name);
        });
        setMembers(list);
        setMembersLoaded(true);
        setIsFirebaseConnected(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'members');
        setFirebaseError(error.message);
        setMembersLoaded(true);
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
      unsubUsers();
      unsubMembers();
      unsubSettings();
    };
  }, [user]);

  // 3. Automatic Role Detection via Firestore
  const userEmailLower = user?.email?.trim().toLowerCase() || '';

  const matchedMember = useMemo(() => {
    if (!userEmailLower) return null;
    return members.find((m) => m.email.toLowerCase() === userEmailLower && m.status !== 'Archived') || null;
  }, [members, userEmailLower]);

  const systemRole: SystemRole = useMemo(() => {
    if (!user || !userEmailLower) return 'unenrolled';

    // Check privileged users collection first
    const matchedAppUser = appUsers.find((u) => u.email.toLowerCase() === userEmailLower);
    if (matchedAppUser?.role === 'admin') return 'admin';
    if (matchedAppUser?.role === 'partner') return 'partner';

    // Active members without privileged role in 'users' default to trainee self check-in
    if (matchedMember) {
      return matchedMember.role === 'Partner' ? 'partner' : 'trainee';
    }

    return 'unenrolled';
  }, [user, userEmailLower, appUsers, matchedMember]);

  const currentMember: Member | null = useMemo(() => {
    if (matchedMember) return matchedMember;
    if (!user || !userEmailLower || systemRole === 'unenrolled') return null;
    const matchedAppUser = appUsers.find((u) => u.email.toLowerCase() === userEmailLower);
    return {
      id: `usr_${user.uid}`,
      name: matchedAppUser?.name || user.displayName || userEmailLower.split('@')[0],
      role: systemRole === 'partner' ? 'Partner' : 'Trainee',
      email: userEmailLower,
      track: systemRole === 'partner' ? 'Leadership' : 'General',
      status: 'Active',
      avatarUrl: user.photoURL || matchedAppUser?.avatarUrl
    };
  }, [matchedMember, user, userEmailLower, systemRole, appUsers]);

  const roleLoading = Boolean(user) && (!bootstrapChecked || !usersLoaded || !membersLoaded || enrollingAccount);

  // 4. Role-scoped attendance_records listener
  useEffect(() => {
    if (!user || roleLoading || systemRole === 'unenrolled') {
      setRecords([]);
      return;
    }

    const recordsRef = collection(db, 'attendance_records');
    const recordsQuery =
      systemRole === 'admin'
        ? recordsRef
        : query(recordsRef, where('memberEmail', '==', userEmailLower));

    const unsubRecords = onSnapshot(
      recordsQuery,
      (snapshot) => {
        const list: AttendanceRecord[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          list.push({
            id: docSnap.id,
            date: d.date || '',
            memberId: d.memberId || '',
            memberEmail: (d.memberEmail || '').toLowerCase(),
            memberName: d.memberName || '',
            role: d.role === 'Partner' ? 'Partner' : 'Trainee',
            status: d.status,
            checkInTime: d.checkInTime || '',
            checkInAt: d.checkInAt || undefined,
            checkOutTime: d.checkOutTime || undefined,
            checkOutAt: d.checkOutAt || undefined,
            lunchStartAt: d.lunchStartAt || undefined,
            lunchMinutes: typeof d.lunchMinutes === 'number' ? d.lunchMinutes : 0,
            autoLunchDeducted: Boolean(d.autoLunchDeducted),
            netMinutes: typeof d.netMinutes === 'number' ? d.netMinutes : undefined,
            netHours: typeof d.netHours === 'number' ? d.netHours : undefined,
            notes: d.notes || '',
            recordedBy: d.recordedBy || '',
            updatedAt: d.updatedAt
          });
        });
        setRecords(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'attendance_records');
        setFirebaseError(error.message);
      }
    );

    return () => unsubRecords();
  }, [user, roleLoading, systemRole, userEmailLower]);

  const formatAuthError = (err: any): string => {
    const code = err?.code || '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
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
          console.error('Google Redirect Fallback Error:', redirectErr);
          setFirebaseError(redirectErr?.message || 'Google sign-in redirect failed.');
          return;
        }
      }
      console.error('Google Sign-In Error:', err);
      setFirebaseError(err?.message || 'Google sign-in was cancelled.');
    }
  };

  const signInWithEmail = async (email: string, password: string): Promise<boolean> => {
    try {
      setFirebaseError(null);
      await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      return true;
    } catch (err: any) {
      console.error('Email Sign-In Error:', err);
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

      // Check if workspace already has an Admin and whether this email is already enrolled
      const usersSnap = await getDocs(collection(db, 'users'));
      let hasAdmin = false;
      let alreadyPrivileged = false;
      usersSnap.forEach((d) => {
        const data = d.data();
        if (data.role === 'admin') hasAdmin = true;
        if ((data.email || d.id).toLowerCase() === emailLower) alreadyPrivileged = true;
      });

      if (hasAdmin && !alreadyPrivileged) {
        const membersSnap = await getDocs(collection(db, 'members'));
        let alreadyMember = false;
        membersSnap.forEach((m) => {
          if ((m.data().email || '').trim().toLowerCase() === emailLower) {
            alreadyMember = true;
          }
        });

        if (!alreadyMember) {
          const memberId = `mem_${cred.user.uid}`;
          const now = new Date().toISOString();
          await setDoc(doc(db, 'members', memberId), {
            id: memberId,
            name: cleanName || emailLower.split('@')[0],
            role: 'Trainee',
            email: emailLower,
            track: cleanTrack,
            status: 'Active',
            createdAt: now,
            updatedAt: now
          });
        }
      }

      return true;
    } catch (err: any) {
      console.error('Sign Up Error:', err);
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
      console.error('Password Reset Error:', err);
      setFirebaseError(formatAuthError(err));
      return false;
    }
  };

  const logout = async () => {
    try {
      setFirebaseError(null);
      await fbSignOut(auth);
    } catch (err: any) {
      console.error('Sign Out Error:', err);
    }
  };

  const isSelectedDateLocked = useMemo(() => {
    return settings.lockPastDates && selectedDate < todayDate;
  }, [settings.lockPastDates, selectedDate, todayDate]);

  // Mark attendance for a specific YYYY-MM-DD date (Admin & Partner only)
  const markAttendanceForDate = async (
    memberId: string,
    targetDate: string,
    status: AttendanceStatus,
    notes?: string
  ) => {
    if (systemRole !== 'admin') return;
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

  // Mark attendance for selectedDate (Admin & Partner only)
  const markAttendance = async (memberId: string, status: AttendanceStatus, notes?: string) => {
    await markAttendanceForDate(memberId, selectedDate, status, notes);
  };

  // Inline remarks update (Admin & Partner only)
  const updateRemarks = async (memberId: string, notes: string) => {
    if (systemRole !== 'admin') return;
    if (isSelectedDateLocked) {
      setFirebaseError('This past date is locked by Admin Settings.');
      return;
    }

    const member = members.find((m) => m.id === memberId);
    if (!member) return;

    const recordId = `rec_${selectedDate}_${memberId}`;
    const existingRec = records.find((r) => r.id === recordId || (r.date === selectedDate && r.memberId === memberId));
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
    if (systemRole !== 'admin') return;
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

  // Partner & Trainee Self Shift Lifecycle
  const findTodayMemberRecord = () => {
    if (!currentMember) return undefined;
    const recordId = `rec_${todayDate}_${currentMember.id}`;
    return records.find(
      (r) =>
        r.id === recordId ||
        (r.date === todayDate &&
          (r.memberId === currentMember.id || r.memberEmail?.toLowerCase() === userEmailLower))
    );
  };

  const memberCheckIn = async () => {
    if ((systemRole !== 'trainee' && systemRole !== 'partner') || !currentMember || !userEmailLower) {
      return null;
    }
    const existing = findTodayMemberRecord();
    if (existing?.checkInAt || existing?.checkOutAt || existing?.status === 'Excused') {
      return null;
    }

    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const [cutH, cutM] = (settings.lateCutoffTime || '21:00').split(':').map((n) => parseInt(n, 10));
    const cutoffMinutes = (isNaN(cutH) ? 21 : cutH) * 60 + (isNaN(cutM) ? 0 : cutM);

    const computedStatus: AttendanceStatus = currentMinutes > cutoffMinutes ? 'Late' : 'Present';
    const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const recordId = existing?.id || `rec_${todayDate}_${currentMember.id}`;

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
      lunchStartAt: '',
      lunchMinutes: 0,
      autoLunchDeducted: false,
      netMinutes: 0,
      netHours: 0,
      notes: computedStatus === 'Late' ? `Checked in after ${formatTime24To12(settings.lateCutoffTime)} cutoff` : '',
      recordedBy: userEmailLower,
      updatedAt: now.toISOString()
    };

    try {
      setFirebaseError(null);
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
    if ((systemRole !== 'trainee' && systemRole !== 'partner') || !currentMember || !userEmailLower) {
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
    if ((systemRole !== 'trainee' && systemRole !== 'partner') || !currentMember || !userEmailLower) {
      return false;
    }
    const existing = findTodayMemberRecord();
    if (!existing || !existing.lunchStartAt || existing.checkOutAt) {
      return false;
    }

    const now = new Date();
    const lunchStartMs = Date.parse(existing.lunchStartAt);
    const addedMinutes = isNaN(lunchStartMs)
      ? 0
      : Math.max(1, Math.round((now.getTime() - lunchStartMs) / 60000));
    const totalLunchMinutes = (existing.lunchMinutes || 0) + addedMinutes;

    try {
      setFirebaseError(null);
      await setDoc(
        doc(db, 'attendance_records', existing.id),
        {
          lunchStartAt: '',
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
    if ((systemRole !== 'trainee' && systemRole !== 'partner') || !currentMember || !userEmailLower) {
      return false;
    }
    const existing = findTodayMemberRecord();
    if (!existing || !existing.checkInAt || existing.checkOutAt || existing.lunchStartAt) {
      return false;
    }

    const now = new Date();
    const timeString = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const netResult = calculateNetWorkHours(
      existing.checkInAt,
      now,
      existing.lunchMinutes || 0,
      { applyAutoLunch: true }
    );

    try {
      setFirebaseError(null);
      await setDoc(
        doc(db, 'attendance_records', existing.id),
        {
          checkOutTime: timeString,
          checkOutAt: now.toISOString(),
          lunchStartAt: '',
          lunchMinutes: netResult.effectiveLunchMinutes,
          autoLunchDeducted: netResult.autoLunchDeducted,
          netMinutes: netResult.netMinutes,
          netHours: netResult.netHours,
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
    if ((systemRole !== 'trainee' && systemRole !== 'partner') || !currentMember || !userEmailLower) {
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
      lunchMinutes: 0,
      autoLunchDeducted: false,
      netMinutes: 0,
      netHours: 0,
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

  // Helper to sync Partner privilege in 'users' collection when Admin manages a Partner
  const syncPartnerPrivilege = async (email: string, shouldBePartner: boolean, name?: string) => {
    const emailLower = email.trim().toLowerCase();
    if (!emailLower) return;
    const existingAppUser = appUsers.find((u) => u.email.toLowerCase() === emailLower);
    if (existingAppUser?.role === 'admin') return; // Never downgrade an admin automatically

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
    } else if (existingAppUser?.role === 'partner') {
      await deleteDoc(doc(db, 'users', emailLower));
    }
  };

  // Member CRUD (Admin only)
  const addMember = async (memberData: Omit<Member, 'id' | 'createdAt' | 'updatedAt'>) => {
    if (systemRole !== 'admin') return;
    const id = `mem_${Date.now()}`;
    const emailLower = memberData.email.trim().toLowerCase();
    const now = new Date().toISOString();

    const newMember: Member = {
      ...memberData,
      email: emailLower,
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
    if (systemRole !== 'admin') return;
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
    if (systemRole !== 'admin') return;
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

  // Admin Settings: Role Manager & Config
  const grantUserRole = async (email: string, role: 'admin' | 'partner', name?: string) => {
    if (systemRole !== 'admin') return;
    const emailLower = email.trim().toLowerCase();
    if (!emailLower) return;
    const now = new Date().toISOString();
    const existingUser = appUsers.find((u) => u.email.toLowerCase() === emailLower);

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
    if (systemRole !== 'admin') return;
    const emailLower = email.trim().toLowerCase();
    const adminCount = appUsers.filter((u) => u.role === 'admin').length;
    const target = appUsers.find((u) => u.email.toLowerCase() === emailLower);
    if (target?.role === 'admin' && adminCount <= 1) {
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
    if (systemRole !== 'admin') return;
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

  // Compute daily stats on selectedDate for Active members
  const stats: AttendanceStats = useMemo(() => {
    const totalMembers = activeMembers.length;
    const partners = activeMembers.filter((m) => m.role === 'Partner');
    const trainees = activeMembers.filter((m) => m.role === 'Trainee');
    const totalPartners = partners.length;
    const totalTrainees = trainees.length;

    const activeIds = new Set(activeMembers.map((m) => m.id));
    const dateRecords = records.filter((r) => r.date === selectedDate && activeIds.has(r.memberId));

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

      if (r.status === 'Present' || r.status === 'Late') {
        if (r.role === 'Partner') partnerPresent++;
        else if (r.role === 'Trainee') traineePresent++;
      }
    }

    const totalTurnout = presentCount + lateCount;
    const overallAttendanceRate = totalMembers > 0 ? Math.round((totalTurnout / totalMembers) * 100) : 0;
    const partnerAttendanceRate = totalPartners > 0 ? Math.round((partnerPresent / totalPartners) * 100) : 0;
    const traineeAttendanceRate = totalTrainees > 0 ? Math.round((traineePresent / totalTrainees) * 100) : 0;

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
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        logout,
        appUsers,
        members,
        activeMembers,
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
        selfCheckIn,
        memberCheckIn,
        memberStartLunch,
        memberEndLunch,
        memberCheckOut,
        memberSubmitLeave,
        addMember,
        updateMember,
        deleteMember,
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
