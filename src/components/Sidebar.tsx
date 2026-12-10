import React from 'react';
import { useAttendance } from '../context/AttendanceContext';
import { SoldOutShieldLogo } from './BrandLogo';
import {
  LayoutGrid,
  Users,
  CalendarCheck2,
  FileText,
  Settings,
  LogOut,
  Plus,
  AlertCircle,
  X
} from 'lucide-react';

export type ActiveRoute = '/dashboard' | '/roster' | '/attendance' | '/reports' | '/admin';

interface SidebarProps {
  activeRoute: ActiveRoute;
  navigate: (route: ActiveRoute) => void;
  onOpenNewMember: () => void;
  onQuickExport: () => void;
  isMobileOpen: boolean;
  setIsMobileOpen: (open: boolean) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  navigate,
  onOpenNewMember,
  onQuickExport,
  isMobileOpen,
  setIsMobileOpen
}) => {
  const {
    systemRole,
    logout,
    isFirebaseConnected,
    firebaseError,
    activeMembers
  } = useAttendance();

  const isAdmin = systemRole === 'admin';

  const navItems: {
    route: ActiveRoute;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    hasPlusAction?: boolean;
    adminOnly?: boolean;
  }[] = [
    { route: '/dashboard', label: 'Dashboard', icon: LayoutGrid },
    { route: '/roster', label: 'Partners & Trainees', icon: Users },
    { route: '/attendance', label: 'Attendance', icon: CalendarCheck2 },
    { route: '/reports', label: 'Reports', icon: FileText, hasPlusAction: true },
    { route: '/admin', label: 'Admin Settings', icon: Settings, adminOnly: true }
  ];

  const visibleNavItems = navItems.filter((item) => !item.adminOnly || isAdmin);
  const avatarSamples = activeMembers.slice(0, 3);

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 bg-[#111827]/25 z-40 lg:hidden"
        />
      )}

      {/* Left Sidebar (230px Fixed Width on Desktop) */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 w-[230px] lg:static lg:z-auto lg:w-[230px] shrink-0 bg-white border-r border-[#EFEFEF] flex flex-col justify-between transition-transform duration-150 ease-out lg:translate-x-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top: Brand Header + Main Menu */}
        <div className="px-5 pt-6 pb-4 flex flex-col flex-1 overflow-y-auto">
          <div className="flex items-center justify-between mb-7">
            <div className="flex items-center gap-2.5">
              <SoldOutShieldLogo className="w-6 h-6 shrink-0" />
              <span className="text-[16px] font-bold tracking-tight text-[#111827] whitespace-nowrap">
                Sold Out
              </span>
            </div>

            <button
              onClick={() => setIsMobileOpen(false)}
              className="lg:hidden text-[#6B7280] hover:text-[#111827] p-1 rounded-md cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="text-[12px] font-bold text-[#111827] mb-3 px-1">
            Main Menu
          </div>

          <nav className="space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeRoute === item.route;

              return (
                <div
                  key={item.route}
                  className={`group flex items-center justify-between rounded-xl px-2.5 py-2 transition-colors ${
                    isActive
                      ? 'bg-[#FFF5F5] text-[#111827]'
                      : 'text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      navigate(item.route);
                      setIsMobileOpen(false);
                    }}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <Icon
                      className={`w-[17px] h-[17px] shrink-0 ${
                        isActive ? 'text-[#111827]' : 'text-[#6B7280] group-hover:text-[#111827]'
                      }`}
                      strokeWidth={isActive ? 2.25 : 1.75}
                    />
                    <span
                      className={`text-[13px] truncate ${
                        isActive ? 'font-bold text-[#111827]' : 'font-medium'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.hasPlusAction && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickExport();
                        }}
                        className="w-5 h-5 rounded-md flex items-center justify-center text-[#6B7280] hover:text-[#CC0000] hover:bg-white transition-colors cursor-pointer"
                        title="Quick Export CSV"
                        aria-label="Quick Export CSV"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isActive && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-[#CC0000]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </nav>

          {/* Quick Add New Members Card (Mid-Bottom, Admin Only) */}
          {isAdmin && (
            <div className="mt-8 bg-[#F8F9FA] rounded-[20px] p-5 text-center border border-[#EFEFEF]">
              <div className="flex items-center justify-center -space-x-2 mb-3">
                {avatarSamples.length > 0 ? (
                  avatarSamples.map((m, idx) =>
                    m.avatarUrl ? (
                      <img
                        key={m.id}
                        src={m.avatarUrl}
                        alt={m.name}
                        className="w-8 h-8 rounded-full border-2 border-white object-cover"
                        style={{ zIndex: 3 - idx }}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div
                        key={m.id}
                        className="w-8 h-8 rounded-full border-2 border-white bg-[#111827] text-white text-[11px] font-semibold flex items-center justify-center"
                        style={{ zIndex: 3 - idx }}
                      >
                        {m.name.charAt(0).toUpperCase()}
                      </div>
                    )
                  )
                ) : (
                  <>
                    <div className="w-8 h-8 rounded-full border-2 border-white bg-[#111827] text-white text-[11px] font-semibold flex items-center justify-center z-30">
                      P
                    </div>
                    <div className="w-8 h-8 rounded-full border-2 border-white bg-[#CC0000] text-white text-[11px] font-semibold flex items-center justify-center z-20">
                      S
                    </div>
                    <div className="w-8 h-8 rounded-full border-2 border-white bg-[#E5E7EB] text-[#111827] text-[11px] font-semibold flex items-center justify-center z-10">
                      T
                    </div>
                  </>
                )}
              </div>

              <div className="text-[13px] font-bold text-[#111827] leading-snug mb-3.5">
                Quick Add New
                <br />
                Members
              </div>

              <button
                type="button"
                onClick={() => {
                  onOpenNewMember();
                  setIsMobileOpen(false);
                }}
                className="w-full h-9 px-3 rounded-full text-[12px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Person</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom Utility Links */}
        <div className="px-5 py-4 border-t border-[#EFEFEF] space-y-2.5">
          {firebaseError && (
            <div className="text-[11px] text-[#CC0000] bg-[#FFF5F5] px-2.5 py-2 rounded-xl border border-[#CC0000]/25 flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span className="line-clamp-2 leading-snug">{firebaseError}</span>
            </div>
          )}

          <div className="flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[#6B7280]">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isFirebaseConnected ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
              <span>{isFirebaseConnected ? 'Synced' : 'Syncing'}</span>
            </span>
            <span className="text-[11px] text-[#6B7280] tabular-nums">
              {activeMembers.length} active
            </span>
          </div>

          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[#6B7280] hover:text-[#CC0000] hover:bg-[#FFF5F5] transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
};
