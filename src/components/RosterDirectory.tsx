import React, { useState, useMemo } from 'react';
import { useAttendance } from '../context/AttendanceContext';
import { Member, MemberRole, MemberStatus } from '../types/attendance';
import { MemberAvatar } from './member/MemberAvatar';
import { 
  Search, 
  Plus,
  Trash2, 
  Edit3,
  User as UserIcon
} from 'lucide-react';

interface RosterDirectoryProps {
  externalSearch?: string;
  onOpenNewMember: () => void;
  onEditMember: (member: Member) => void;
}

export const RosterDirectory: React.FC<RosterDirectoryProps> = ({ 
  externalSearch = '',
  onOpenNewMember, 
  onEditMember 
}) => {
  const { members, deleteMember, systemRole, isLoading } = useAttendance();
  const isAdmin = systemRole === 'admin';

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | MemberRole>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | MemberStatus>('All');

  const combinedSearch = (externalSearch || searchQuery).trim().toLowerCase();

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      if (roleFilter !== 'All' && m.role !== roleFilter) return false;
      if (statusFilter !== 'All' && m.status !== statusFilter) return false;
      if (combinedSearch) {
        return (
          m.name.toLowerCase().includes(combinedSearch) || 
          m.email.toLowerCase().includes(combinedSearch) || 
          (m.track || '').toLowerCase().includes(combinedSearch)
        );
      }
      return true;
    });
  }, [members, roleFilter, statusFilter, combinedSearch]);

  return (
    <div className="bg-white border border-[#EFEFEF] rounded-[16px] overflow-hidden">
      
      {/* Unified Toolbar Row */}
      <div className="p-3.5 border-b border-[#E5E7EB] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xs min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, track, or email..."
              className="w-full h-8 bg-[#FAFAFA] border border-[#E5E7EB] rounded-md focus:bg-white focus:border-[#111827] pl-8 pr-3 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none transition-colors"
            />
          </div>

          <div className="inline-flex items-center p-0.5 bg-[#F3F4F6] border border-[#E5E7EB] rounded-md self-start sm:self-auto">
            {(['All', 'Partner', 'Trainee'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r)}
                className={`px-2.5 h-7 rounded-[5px] text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  roleFilter === r
                    ? 'bg-[#FFF5F5] text-[#CC0000] border border-[#CC0000]/25'
                    : 'text-[#6B7280] hover:text-[#111827] border border-transparent'
                }`}
              >
                {r === 'All' ? 'All' : `${r}s`}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            aria-label="Filter by member status"
            className="h-8 bg-white border border-[#E5E7EB] rounded-md px-2.5 text-[12px] font-medium text-[#111827] focus:outline-none focus:border-[#111827] cursor-pointer self-start sm:self-auto"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Archived">Archived</option>
          </select>
        </div>

        {/* Admin-only + Add Person */}
        <div className="flex items-center gap-2 shrink-0">
          {!isAdmin && (
            <span className="text-[12px] text-[#6B7280]">Read-only</span>
          )}
          {isAdmin && (
            <button
              onClick={onOpenNewMember}
              className="h-8 px-4 rounded-full text-[12px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Person</span>
            </button>
          )}
        </div>
      </div>

      {/* Roster Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAFAFA] border-b border-[#E5E7EB] text-[#6B7280] text-[13px] font-medium uppercase tracking-wider">
              <th className="py-3 px-4">Full Name</th>
              <th className="py-3 px-4">Email</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Track / Department</th>
              <th className="py-3 px-4">Status</th>
              {isAdmin && <th className="py-3 px-4 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB] text-[14px]">
            {isLoading ? (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="py-14 text-center text-[#6B7280]">
                  <div className="w-5 h-5 border-2 border-[#E5E7EB] border-t-[#CC0000] animate-spin rounded-full mx-auto mb-2.5" />
                  <p className="text-[13px]">Fetching roster from Firebase...</p>
                </td>
              </tr>
            ) : members.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="py-16 px-4 text-center">
                  <div className="flex flex-col items-center justify-center max-w-xs mx-auto">
                    <div className="w-9 h-9 rounded-full bg-[#F3F4F6] border border-[#E5E7EB] flex items-center justify-center mb-3">
                      <UserIcon className="w-4 h-4 text-[#9CA3AF]" />
                    </div>
                    <p className="text-[14px] font-medium text-[#111827]">
                      No members enrolled yet
                    </p>
                    {isAdmin && (
                      <button
                        onClick={onOpenNewMember}
                        className="mt-3.5 h-8 px-3 rounded-md text-[13px] font-medium text-[#111827] bg-white hover:bg-[#F9FAFB] border border-[#E5E7EB] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#6B7280]" />
                        <span>Add First Person</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : filteredMembers.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="py-12 px-4 text-center text-[#6B7280] text-[13px]">
                  No members match the current search or filter.
                </td>
              </tr>
            ) : (
              filteredMembers.map((m) => (
                <tr key={m.id} className="hover:bg-[#F9FAFB] transition-colors">
                  {/* Full Name + Live Custom Status */}
                  <td className="py-[14px] px-4">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MemberAvatar
                        name={m.name}
                        avatarUrl={m.avatarUrl}
                        avatarTheme={m.avatarTheme}
                        sizeClass="w-7 h-7"
                        textSizeClass="text-[11px]"
                      />
                      <div className="flex items-center gap-2 min-w-0 flex-wrap">
                        <span className="font-medium text-[#111827] text-[14px] truncate">
                          {m.name}
                        </span>
                        {(m.customStatusEmoji || m.customStatusText) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFF5F5] border border-[#CC0000]/15 text-[11px] font-medium text-[#111827] whitespace-nowrap">
                            {m.customStatusEmoji && <span>{m.customStatusEmoji}</span>}
                            {m.customStatusText && <span>{m.customStatusText}</span>}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Email */}
                  <td className="py-[14px] px-4 text-[13px] text-[#6B7280]">
                    {m.email}
                  </td>

                  {/* Role */}
                  <td className="py-[14px] px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[12px] font-medium border ${
                        m.role === 'Partner'
                          ? 'bg-[#FFF5F5] text-[#CC0000] border-[#CC0000]/25'
                          : 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]'
                      }`}
                    >
                      {m.role}
                    </span>
                  </td>

                  {/* Track / Department */}
                  <td className="py-[14px] px-4 text-[#6B7280] text-[14px]">
                    {m.track || 'General'}
                  </td>

                  {/* Status */}
                  <td className="py-[14px] px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[12px] font-medium border ${
                        m.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-[#F3F4F6] text-[#6B7280] border-[#E5E7EB]'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          m.status === 'Active' ? 'bg-emerald-500' : 'bg-[#9CA3AF]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{m.status}</span>
                    </span>
                  </td>

                  {/* Admin-only Actions */}
                  {isAdmin && (
                    <td className="py-[14px] px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => onEditMember(m)}
                          className="p-1.5 rounded-md text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
                          title="Edit person"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (window.confirm(`Remove ${m.name} from the roster?`)) {
                              deleteMember(m.id);
                            }
                          }}
                          className="p-1.5 rounded-md text-[#6B7280] hover:text-[#CC0000] hover:bg-[#FFF5F5] transition-colors cursor-pointer"
                          title="Delete person"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
