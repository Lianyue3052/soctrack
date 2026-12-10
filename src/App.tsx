import React, { useState, useEffect } from 'react';
import { AttendanceProvider, useAttendance } from './context/AttendanceContext';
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
import { ApprovalNotificationBell } from './components/ApprovalNotificationBell';
import { Member } from './types/attendance';
import { getRecordLunchHours } from './utils/workHours';
import { Menu } from 'lucide-react';

const ALLOWED_ADMIN_ROUTES: ActiveRoute[] = ['/dashboard', '/partners', '/attendance', '/reports', '/admin'];

function parseRouteFromPath(pathname: string): ActiveRoute {
  if (pathname === '/dashboard') return '/dashboard';
  if (pathname === '/partners' || pathname === '/roster') return '/partners';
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
    records,
    todayDate
  } = useAttendance();

  const [activeRoute, setActiveRoute] = useState<ActiveRoute>(() =>
    parseRouteFromPath(window.location.pathname)
  );
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [memberToEdit, setMemberToEdit] = useState<Member | null>(null);
  const [memberEditInitialDate, setMemberEditInitialDate] = useState<string | undefined>(undefined);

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
      const path = window.location.pathname;
      if (path === '/roster') {
        window.history.replaceState({}, '', '/partners');
        setActiveRoute('/partners');
      } else if (!ALLOWED_ADMIN_ROUTES.includes(path as ActiveRoute)) {
        window.history.replaceState({}, '', '/attendance');
        setActiveRoute('/attendance');
      } else {
        setActiveRoute(path as ActiveRoute);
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
    '/partners': {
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
          <header className="px-5 sm:px-7 pt-5 pb-4 flex items-center justify-between gap-4 border-b border-[#F4F5F7]">
            
            {/* Left: Bold Title + Subtitle */}
            <div className="min-w-0">
              <h1 className="text-[22px] font-bold tracking-tight text-[#111827] leading-tight">
                {headerMeta[effectiveRoute].title}
              </h1>
              <p className="text-[13px] text-[#6B7280] mt-0.5">
                {headerMeta[effectiveRoute].subtitle}
              </p>
            </div>

            {/* Right: Live Pending Approvals Bell + Static Admin Profile Badge */}
            <div className="flex items-center gap-3 shrink-0">
              <ApprovalNotificationBell
                onNavigatePartners={() => navigate('/partners')}
              />

              {/* Non-clickable static Admin badge */}
              <div className="h-10 bg-[#F8F9FA] border border-[#EFEFEF] rounded-full pl-1.5 pr-3.5 flex items-center gap-2.5">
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
                  <div className="text-[12px] font-semibold text-[#111827] max-w-[140px] truncate">
                    {displayName}
                  </div>
                  <div className="text-[11px] text-[#6B7280]">{roleLabel}</div>
                </div>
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
                onOpenNewMember={handleOpenNewMember}
                onEditMember={handleEditMember}
              />
            )}

            {effectiveRoute === '/partners' && (
              <RosterDirectory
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
