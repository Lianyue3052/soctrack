import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bell, Check, X, ChevronDown, ArrowRight } from 'lucide-react';
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  db,
  handleFirestoreError,
  OperationType
} from '../lib/firebase';
import { useAttendance } from '../context/AttendanceContext';
import { AvatarTheme, Member, MemberRole } from '../types/attendance';
import { MemberAvatar } from './member/MemberAvatar';

interface ApprovalNotificationBellProps {
  onNavigatePartners: () => void;
}

function normalizeAvatarTheme(raw?: unknown): AvatarTheme {
  if (raw === 'charcoal' || raw === 'tint' || raw === 'slate' || raw === 'crimson') {
    return raw;
  }
  return 'crimson';
}

function getCreatedAtMs(val: any): number {
  if (!val) return 0;
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export const ApprovalNotificationBell: React.FC<ApprovalNotificationBellProps> = ({
  onNavigatePartners
}) => {
  const { user, systemRole, approveMember, declineMember } = useAttendance();
  const isAdmin = systemRole.toLowerCase() === 'admin';

  // Real-time pending members queue from Firestore
  const [pendingMembers, setPendingMembers] = useState<Member[]>([]);
  const [roleSelections, setRoleSelections] = useState<Record<string, MemberRole>>({});
  const [exitingIds, setExitingIds] = useState<string[]>([]);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});

  // Two-phase popover transition state
  const [shouldRender, setShouldRender] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  // Damped sine-wave bell oscillation state
  const [bellAngle, setBellAngle] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(0);
  const ringRafRef = useRef<number>(0);
  const openRaf1Ref = useRef<number>(0);
  const openRaf2Ref = useRef<number>(0);
  const closeTimerRef = useRef<number>(0);
  const exitTimersRef = useRef<number[]>([]);

  // 1. Real-time Firestore listener for pending user approvals
  useEffect(() => {
    if (!user || !isAdmin) {
      setPendingMembers([]);
      return;
    }

    const pendingQuery = query(
      collection(db, 'members'),
      where('status', 'in', ['pending', 'Pending']),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      pendingQuery,
      (snapshot) => {
        const list: { member: Member; createdMs: number }[] = [];
        snapshot.forEach((docSnap) => {
          const d = docSnap.data();
          const resolvedName = d.fullName || d.name || 'Unnamed User';
          list.push({
            createdMs: getCreatedAtMs(d.createdAt),
            member: {
              id: docSnap.id,
              name: resolvedName,
              fullName: d.fullName || resolvedName,
              role:
                String(d.role || '').trim().toLowerCase() === 'partner'
                  ? 'Partner'
                  : 'Trainee',
              email: String(d.email || '').trim().toLowerCase(),
              track: d.track || 'General',
              status: 'Pending',
              avatarUrl: d.avatarUrl || '',
              avatarTheme: normalizeAvatarTheme(d.avatarTheme),
              avatarColor: /^#[0-9a-fA-F]{6}$/.test(String(d.avatarColor || '').trim())
                ? String(d.avatarColor).trim().toUpperCase()
                : '#CC0000',
              createdAt: d.createdAt,
              updatedAt: d.updatedAt
            }
          });
        });

        list.sort((a, b) => {
          if (b.createdMs !== a.createdMs) return b.createdMs - a.createdMs;
          return a.member.name.localeCompare(b.member.name);
        });

        setPendingMembers(list.map((item) => item.member));
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'members(pending)');
      }
    );

    return () => unsubscribe();
  }, [user, isAdmin]);

  const pendingCount = pendingMembers.length;

  // 2. Damped sine-wave bell ring oscillation when pendingCount > 0 or increases
  useEffect(() => {
    const prevCount = prevCountRef.current;
    prevCountRef.current = pendingCount;

    if (pendingCount === 0) {
      window.cancelAnimationFrame(ringRafRef.current);
      setBellAngle(0);
      return;
    }

    const shouldRing = pendingCount > prevCount;
    if (!shouldRing) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setBellAngle(0);
      return;
    }

    window.cancelAnimationFrame(ringRafRef.current);
    const durationMs = 1400;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsedMs = now - startTime;
      if (elapsedMs >= durationMs) {
        setBellAngle(0);
        return;
      }
      const t = elapsedMs / 1000;
      const angle = Math.sin(24 * t) * Math.exp(-2.8 * t) * 18;
      setBellAngle(angle);
      ringRafRef.current = window.requestAnimationFrame(tick);
    };

    ringRafRef.current = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(ringRafRef.current);
    };
  }, [pendingCount]);

  // 3. Two-phase popover open & close helpers
  const openPopover = useCallback(() => {
    window.clearTimeout(closeTimerRef.current);
    window.cancelAnimationFrame(openRaf1Ref.current);
    window.cancelAnimationFrame(openRaf2Ref.current);

    setShouldRender(true);
    openRaf1Ref.current = window.requestAnimationFrame(() => {
      openRaf2Ref.current = window.requestAnimationFrame(() => {
        setIsVisible(true);
      });
    });
  }, []);

  const closePopover = useCallback(() => {
    window.cancelAnimationFrame(openRaf1Ref.current);
    window.cancelAnimationFrame(openRaf2Ref.current);
    window.clearTimeout(closeTimerRef.current);

    setIsVisible(false);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = 0;
      setShouldRender(false);
    }, 200);
  }, []);

  const togglePopover = () => {
    if (isVisible) {
      closePopover();
    } else {
      openPopover();
    }
  };

  // Close on outside click or Escape
  useEffect(() => {
    if (!shouldRender) return;

    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        closePopover();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePopover();
      }
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [shouldRender, closePopover]);

  // Clean up timers & RAFs on unmount
  useEffect(() => {
    return () => {
      window.cancelAnimationFrame(ringRafRef.current);
      window.cancelAnimationFrame(openRaf1Ref.current);
      window.cancelAnimationFrame(openRaf2Ref.current);
      window.clearTimeout(closeTimerRef.current);
      exitTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // 4. Smooth row exit animation before Firestore Accept / Decline mutation
  const handleAccept = async (member: Member) => {
    if (busyIds[member.id] || exitingIds.includes(member.id)) return;
    const assignedRole: MemberRole = roleSelections[member.id] || 'Trainee';

    setBusyIds((prev) => ({ ...prev, [member.id]: true }));
    setExitingIds((prev) => [...prev, member.id]);

    await new Promise<void>((resolve) => {
      const tid = window.setTimeout(() => resolve(), 240);
      exitTimersRef.current.push(tid);
    });

    try {
      await approveMember(member.id, assignedRole);
    } finally {
      setExitingIds((prev) => prev.filter((id) => id !== member.id));
      setBusyIds((prev) => ({ ...prev, [member.id]: false }));
    }
  };

  const handleDecline = async (member: Member) => {
    if (busyIds[member.id] || exitingIds.includes(member.id)) return;

    setBusyIds((prev) => ({ ...prev, [member.id]: true }));
    setExitingIds((prev) => [...prev, member.id]);

    await new Promise<void>((resolve) => {
      const tid = window.setTimeout(() => resolve(), 240);
      exitTimersRef.current.push(tid);
    });

    try {
      await declineMember(member.id);
    } finally {
      setExitingIds((prev) => prev.filter((id) => id !== member.id));
      setBusyIds((prev) => ({ ...prev, [member.id]: false }));
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={togglePopover}
        className={`w-10 h-10 rounded-full border flex items-center justify-center relative transition-colors cursor-pointer ${
          isVisible
            ? 'bg-[#FFF5F5] border-[#CC0000]/30 text-[#CC0000]'
            : 'bg-[#F8F9FA] hover:bg-[#EFEFEF] border-[#EFEFEF] text-[#111827]'
        }`}
        aria-label={
          pendingCount > 0
            ? `Pending user approvals (${pendingCount})`
            : 'Pending user approvals'
        }
        aria-expanded={isVisible}
      >
        <span
          className="inline-flex items-center justify-center"
          style={{
            transform: `rotate(${bellAngle}deg)`,
            transformOrigin: 'top center',
            willChange: 'transform'
          }}
        >
          <Bell className="w-4 h-4" />
        </span>

        {pendingCount > 0 && (
          <span
            className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#CC0000] text-white text-[10px] font-bold flex items-center justify-center absolute -top-1 -right-1 ring-2 ring-white tabular-nums leading-none"
            aria-label={`${pendingCount} pending approvals`}
          >
            {pendingCount}
          </span>
        )}
      </button>

      {shouldRender && (
        <div
          style={{
            opacity: isVisible ? 1 : 0,
            transform: isVisible
              ? 'translateY(0px) scale(1)'
              : 'translateY(-8px) scale(0.96)',
            transformOrigin: 'top right',
            transition:
              'opacity 200ms cubic-bezier(0.16, 1, 0.3, 1), transform 200ms cubic-bezier(0.16, 1, 0.3, 1)'
          }}
          className="absolute right-0 mt-2 w-[380px] max-w-[calc(100vw-2rem)] bg-white border border-[#E5E7EB] rounded-[16px] shadow-[0_16px_40px_rgba(17,24,39,0.12)] z-50 overflow-hidden"
        >
          {/* Popover Header */}
          <div className="px-4 py-3.5 border-b border-[#EFEFEF] flex items-center justify-between gap-3">
            <h3 className="text-[14px] font-semibold text-[#111827] leading-tight">
              Pending Approvals
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-[#FFF5F5] text-[#CC0000] text-[11px] font-bold tabular-nums whitespace-nowrap">
              {pendingCount} pending
            </span>
          </div>

          {/* Pending User Rows or Empty State */}
          {pendingCount === 0 ? (
            <div className="px-5 py-9 flex flex-col items-center justify-center text-center">
              <div className="w-10 h-10 rounded-full bg-[#F3F4F6] border border-[#E5E7EB] flex items-center justify-center mb-2.5">
                <Check className="w-4 h-4 text-[#6B7280]" strokeWidth={2.25} />
              </div>
              <p className="text-[13px] font-medium text-[#6B7280]">
                No pending user approvals
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFEFEF] max-h-[340px] overflow-y-auto overflow-x-hidden">
              {pendingMembers.map((member) => {
                const chosenRole: MemberRole = roleSelections[member.id] || 'Trainee';
                const isExiting = exitingIds.includes(member.id);
                const isBusy = Boolean(busyIds[member.id]);

                return (
                  <div
                    key={member.id}
                    style={{
                      opacity: isExiting ? 0 : 1,
                      transform: isExiting ? 'translateX(16px)' : 'translateX(0px)',
                      transition:
                        'opacity 240ms cubic-bezier(0.16, 1, 0.3, 1), transform 240ms cubic-bezier(0.16, 1, 0.3, 1)'
                    }}
                    className="px-4 py-3 hover:bg-[#FAFAFA] transition-colors space-y-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <MemberAvatar
                        name={member.name}
                        avatarUrl={member.avatarUrl}
                        avatarTheme={member.avatarTheme}
                        avatarColor={member.avatarColor}
                        sizeClass="w-8 h-8"
                        textSizeClass="text-[11px]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold text-[#111827] truncate leading-snug">
                          {member.name}
                        </div>
                        <div className="text-[12px] text-[#6B7280] truncate leading-snug">
                          {member.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <div className="relative">
                        <select
                          value={chosenRole}
                          disabled={isBusy || isExiting}
                          onChange={(e) =>
                            setRoleSelections((prev) => ({
                              ...prev,
                              [member.id]: e.target.value as MemberRole
                            }))
                          }
                          aria-label={`Assign role for ${member.name}`}
                          className="appearance-none h-7 bg-[#F8F9FA] hover:bg-[#EFEFEF] border border-[#E5E7EB] rounded-full pl-3 pr-7 text-[12px] font-medium text-[#111827] focus:outline-none focus:border-[#CC0000]/40 cursor-pointer transition-colors"
                        >
                          <option value="Trainee">Trainee</option>
                          <option value="Partner">Partner</option>
                        </select>
                        <ChevronDown className="w-3 h-3 text-[#6B7280] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>

                      <button
                        type="button"
                        disabled={isBusy || isExiting}
                        onClick={() => handleAccept(member)}
                        className="h-7 px-3.5 rounded-full bg-[#CC0000] hover:bg-[#A30000] disabled:opacity-60 text-white text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Accept
                      </button>

                      <button
                        type="button"
                        disabled={isBusy || isExiting}
                        onClick={() => handleDecline(member)}
                        className="w-7 h-7 rounded-full text-[#6B7280] hover:text-[#CC0000] hover:bg-[#FFF5F5] disabled:opacity-60 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                        title="Decline request"
                        aria-label={`Decline ${member.name}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Footer Link */}
          <div className="px-4 py-2.5 bg-[#FAFAFA] border-t border-[#EFEFEF]">
            <button
              type="button"
              onClick={() => {
                closePopover();
                onNavigatePartners();
              }}
              className="w-full flex items-center justify-between text-[12px] font-semibold text-[#6B7280] hover:text-[#CC0000] transition-colors cursor-pointer"
            >
              <span>Open Partners &amp; Trainees</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
