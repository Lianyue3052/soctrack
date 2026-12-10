import React, { useState, useEffect, useRef } from 'react';
import { AttendanceProvider, useAttendance, formatTime24To12 } from './context/AttendanceContext';
import { Sidebar, ActiveRoute } from './components/Sidebar';
import { SoldOutShieldLogo } from './components/BrandLogo';
import { DashboardOverview } from './components/DashboardOverview';
import { LiveCheckIn } from './components/LiveCheckIn';
import { RosterDirectory } from './components/RosterDirectory';
import { ReportsView } from './components/ReportsView';
import { AdminSettingsView } from './components/AdminSettingsView';
import { LoginView } from './components/LoginView';
import { MemberDashboard } from './components/member/MemberDashboard';
import { MemberModal } from './components/MemberModal';
import { Member } from './types/attendance';
import { getRecordLunchHours } from './utils/workHours';
import { Menu, Search, Bell, ChevronDown, LogOut, Settings, FileText } from 'lucide-react';

const ALLOWED_ADMIN_ROUTES: ActiveRoute[] = ['/dashboard', '/roster', '/attendance', '/reports', '/admin'];

function parseRouteFromPath(pathname: string): ActiveRoute {
  if (pathname === '/dashboard') return '/dashboard';
  if (pathname === '/roster') return '/roster';
  if (pathname === '/reports') return '/reports';
  if (pathname === '/admin') return '/admin';
  return '/attendance';
}

const DashboardContent: React.FC = () => {
  const {
    user,
    authLoading,
    roleLoading,
    systemRole,
    currentMember,
    stats,
    records,
    todayDate,
    settings,
    logout
  } = useAttendance();

  const [activeRoute, setActiveRoute] = useState<ActiveRoute>(() =>
    parseRouteFromPath(window.location.pathname)
  );
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [memberToEdit, setMemberToEdit] = useState<Member | null>(null);
  const [memberEditInitialDate, setMemberEditInitialDate] = useState<string | undefined>(undefined);
  const [globalSearch, setGlobalSearch] = useState('');
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const navigate = (route: ActiveRoute) => {
    if (window.location.pathname !== route) {
      window.history.pushState({}, '', route);
    }
    setActiveRoute(route);
  };

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      setActiveRoute(parseRouteFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Keyboard shortcut Cmd+F / Ctrl+F focuses top search bar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        if (searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
        }
      } else if (e.key === 'Escape') {
        setShowNotifMenu(false);
        setShowProfileMenu(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close header menus on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setShowNotifMenu(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Role-based automatic route enforcement (case-insensitive)
  useEffect(() => {
    if (authLoading || roleLoading) return;
    const roleLower = systemRole.toLowerCase();

    if (!user || roleLower === 'unenrolled') {
      if (window.location.pathname !== '/login') {
        window.history.replaceState({}, '', '/login');
      }
      return;
    }

    if (roleLower === 'trainee' || roleLower === 'partner') {
      if (window.location.pathname !== '/member') {
        window.history.replaceState({}, '', '/member');
      }
      return;
    }

    if (roleLower === 'admin') {
      const current = window.location.pathname as ActiveRoute;
      if (!ALLOWED_ADMIN_ROUTES.includes(current)) {
        window.history.replaceState({}, '', '/attendance');
        setActiveRoute('/attendance');
      } else {
        setActiveRoute(current);
      }
    }
  }, [user, authLoading, roleLoading, systemRole]);

  const roleLower = systemRole.toLowerCase();

  // 1. Auth Gate (/login)
  if (authLoading || roleLoading || !user || roleLower === 'unenrolled') {
    return <LoginView />;
  }

  // 2. Partner & Trainee Member Dashboard (/member)
  if (roleLower === 'trainee' || roleLower === 'partner') {
    return <MemberDashboard />;
  }

  // 3. Admin Workspace
  const isAdmin = roleLower === 'admin';
  const effectiveRoute: ActiveRoute = activeRoute;

  const handleOpenNewMember = () => {
    if (!isAdmin) return;
    setMemberToEdit(null);
    setMemberEditInitialDate(undefined);
    setIsMemberModalOpen(true);
  };

  const handleEditMember = (member: Member, sessionDate?: string) => {
    if (!isAdmin) return;
    setMemberToEdit(member);
    setMemberEditInitialDate(sessionDate);
    setIsMemberModalOpen(true);
  };

  const handleQuickExport = () => {
    if (records.length === 0) {
      navigate('/reports');
      return;
    }
    const headers = [
      'Date',
      'Member Name',
      'Email',
      'Role',
      'Status',
      'Check-In',
      'Check-Out',
      'Lunch (hrs)',
      'TOTAL HRS',
      'Remarks'
    ];
    const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date));
    const rows = sorted.map((r) => {
      const hrs =
        typeof r.totalHours === 'number'
          ? Math.min(8, Math.max(0, r.totalHours)).toFixed(1)
          : typeof r.netHours === 'number'
          ? Math.min(8, Math.max(0, r.netHours)).toFixed(1)
          : '0.0';
      return [
        r.date,
        `"${r.memberName}"`,
        `"${r.memberEmail || ''}"`,
        r.role,
        r.status,
        r.checkInTime || '',
        r.checkOutTime || '',
        getRecordLunchHours(r).toFixed(2),
        hrs,
        `"${(r.notes || '').replace(/"/g, '""')}"`
      ];
    });
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `sold_out_attendance_${todayDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const headerMeta: Record<ActiveRoute, { title: string; subtitle: string }> = {
    '/dashboard': {
      title: 'Dashboard',
      subtitle: 'Cohort overview and daily analytics'
    },
    '/roster': {
      title: 'Partners & Trainees',
      subtitle: 'Manage enrolled cohort members'
    },
    '/attendance': {
      title: 'Attendance',
      subtitle: 'Manage and review records'
    },
    '/reports': {
      title: 'Reports',
      subtitle: 'Analyze attendance rates and export CSV'
    },
    '/admin': {
      title: 'Admin Settings',
      subtitle: 'Manage permissions, cutoffs, and session locks'
    }
  };

  const displayName =
    currentMember?.name || user.displayName || user.email?.split('@')[0] || 'User';
  const roleLabel = isAdmin ? 'Admin' : 'Partner';

  return (
    <div className="min-h-screen bg-[#F4F5F7] lg:p-4 font-sans text-[#111827]">
      
      {/* Pure White Rounded Shell Container (24px Radius) */}
      <div className="bg-white lg:rounded-[24px] lg:border lg:border-[#EFEFEF] min-h-screen lg:min-h-[calc(100vh-2rem)] flex overflow-x-clip">
        
        {/* Left Sidebar (230px Fixed Width) */}
        <Sidebar
          activeRoute={effectiveRoute}
          navigate={navigate}
          onQuickExport={handleQuickExport}
          isMobileOpen={isMobileOpen}
          setIsMobileOpen={setIsMobileOpen}
        />

        {/* Right Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0">
          
          {/* Mobile Compact Brand Bar */}
          <div className="lg:hidden bg-white border-b border-[#EFEFEF] px-4 h-12 flex items-center justify-between sticky top-0 z-30">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsMobileOpen(true)}
                className="p-1.5 -ml-1.5 text-[#6B7280] hover:text-[#111827] rounded-md cursor-pointer"
                aria-label="Open Navigation Menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <SoldOutShieldLogo className="w-5 h-5 shrink-0" />
              <span className="text-[15px] font-bold text-[#111827]">Sold Out</span>
            </div>
            <span className="text-[12px] text-[#6B7280] tabular-nums">{todayDate}</span>
          </div>

          {/* Top Header Row */}
          <header className="px-5 sm:px-7 pt-5 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#F4F5F7]">
            
            {/* Left: Bold Title + Subtitle */}
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold tracking-tight text-[#111827] leading-tight">
                {headerMeta[effectiveRoute].title}
              </h1>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                {headerMeta[effectiveRoute].subtitle}
              </p>
            </div>

            {/* Center: Wide Pill Search Bar (#F8F9FA) with ⌘ F Badge */}
            <div className="flex-1 max-w-[380px] w-full">
              <div className="h-10 bg-[#F8F9FA] border border-[#EFEFEF] focus-within:border-[#CC0000]/30 focus-within:bg-white rounded-full px-3.5 flex items-center gap-2.5 transition-colors">
                <Search className="w-4 h-4 text-[#6B7280] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Search here..."
                  aria-label="Search members"
                  className="flex-1 bg-transparent text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none min-w-0"
                />
                <button
                  type="button"
                  onClick={() => searchInputRef.current?.focus()}
                  className="bg-white border border-[#EFEFEF] rounded-full px-2 py-0.5 text-[11px] font-medium text-[#6B7280] shrink-0 cursor-pointer"
                >
                  ⌘ F
                </button>
              </div>
            </div>

            {/* Right: Notification Bell + User Profile Pill */}
            <div className="flex items-center gap-3 self-end md:self-auto shrink-0">
              
              {/* Notification Bell */}
              <div className="relative" ref={notifMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowNotifMenu((v) => !v)}
                  className="w-10 h-10 rounded-full bg-[#F8F9FA] hover:bg-[#EFEFEF] border border-[#EFEFEF] flex items-center justify-center relative transition-colors cursor-pointer"
                  aria-label="Session status notifications"
                >
                  <Bell className="w-4 h-4 text-[#111827]" />
                  <span
                    className="w-2 h-2 rounded-full bg-[#CC0000] absolute top-2.5 right-2.5 ring-2 ring-[#F8F9FA]"
                    aria-hidden="true"
                  />
                </button>

                {showNotifMenu && (
                  <div className="absolute right-0 mt-2 w-72 bg-white border border-[#EFEFEF] rounded-[16px] p-4 shadow-[0_12px_32px_rgba(17,24,39,0.08)] z-40 space-y-2.5">
                    <div className="text-[13px] font-semibold text-[#111827]">
                      Today&apos;s Session Summary
                    </div>
                    <div className="text-[12px] text-[#6B7280] space-y-1.5 tabular-nums">
                      <div className="flex justify-between">
                        <span>Turnout ({todayDate})</span>
                        <span className="font-semibold text-[#111827]">
                          {stats.overallAttendanceRate}% ({stats.presentCount + stats.lateCount}/{stats.totalMembers})
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Auto-Late Cutoff</span>
                        <span className="font-semibold text-[#111827]">
                          {formatTime24To12(settings.lateCutoffTime)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Past Date Editing</span>
                        <span className="font-semibold text-[#111827]">
                          {settings.lockPastDates ? 'Locked' : 'Open'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile Pill */}
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowProfileMenu((v) => !v)}
                  className="h-10 bg-[#F8F9FA] hover:bg-[#EFEFEF] border border-[#EFEFEF] rounded-full pl-1.5 pr-3 flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={displayName}
                      className="w-7 h-7 rounded-full object-cover shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-full bg-[#CC0000] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                  )}

                  <div className="text-left leading-tight hidden sm:block">
                    <div className="text-[12px] font-semibold text-[#111827] max-w-[120px] truncate">
                      {displayName}
                    </div>
                    <div className="text-[11px] text-[#6B7280]">{roleLabel}</div>
                  </div>

                  <ChevronDown className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                </button>

                {showProfileMenu && (
                  <div className="absolute right-0 mt-2 w-52 bg-white border border-[#EFEFEF] rounded-[16px] p-2 shadow-[0_12px_32px_rgba(17,24,39,0.08)] z-40">
                    <div className="px-3 py-2 border-b border-[#EFEFEF] mb-1">
                      <div className="text-[12px] font-semibold text-[#111827] truncate">
                        {displayName}
                      </div>
                      <div className="text-[11px] text-[#6B7280] truncate">{user.email}</div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        navigate('/reports');
                      }}
                      className="w-full px-3 py-2 rounded-xl text-[12px] font-medium text-[#111827] hover:bg-[#F8F9FA] flex items-center gap-2 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#6B7280]" />
                      <span>View Reports</span>
                    </button>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowProfileMenu(false);
                          navigate('/admin');
                        }}
                        className="w-full px-3 py-2 rounded-xl text-[12px] font-medium text-[#111827] hover:bg-[#F8F9FA] flex items-center gap-2 cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5 text-[#6B7280]" />
                        <span>Admin Settings</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        logout();
                      }}
                      className="w-full px-3 py-2 rounded-xl text-[12px] font-medium text-[#CC0000] hover:bg-[#FFF5F5] flex items-center gap-2 cursor-pointer mt-0.5"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>

            </div>
          </header>

          {/* Main Viewport */}
          <main className="flex-1 px-5 sm:px-7 py-5">
            {effectiveRoute === '/dashboard' && (
              <DashboardOverview
                onOpenAttendance={() => navigate('/attendance')}
                onOpenReports={() => navigate('/reports')}
              />
            )}

            {effectiveRoute === '/attendance' && (
              <LiveCheckIn
                searchQuery={globalSearch}
                onOpenNewMember={handleOpenNewMember}
                onEditMember={handleEditMember}
              />
            )}

            {effectiveRoute === '/roster' && (
              <RosterDirectory
                externalSearch={globalSearch}
                onOpenNewMember={handleOpenNewMember}
                onEditMember={handleEditMember}
              />
            )}

            {effectiveRoute === '/reports' && <ReportsView />}

            {effectiveRoute === '/admin' && isAdmin && <AdminSettingsView />}
          </main>

        </div>
      </div>

      {/* Member Enrollment & Edit Modal (Admin only) */}
      {isAdmin && (
        <MemberModal
          isOpen={isMemberModalOpen}
          onClose={() => setIsMemberModalOpen(false)}
          memberToEdit={memberToEdit}
          initialSessionDate={memberEditInitialDate}
        />
      )}

    </div>
  );
};

export default function App() {
  return (
    <AttendanceProvider>
      <DashboardContent />
    </AttendanceProvider>
  );
}
