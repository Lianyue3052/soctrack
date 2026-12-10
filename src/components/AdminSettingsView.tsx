import React, { useState, useEffect } from 'react';
import { useAttendance, formatTime24To12 } from '../context/AttendanceContext';
import { Trash2, Plus, Check } from 'lucide-react';

export const AdminSettingsView: React.FC = () => {
  const {
    user,
    appUsers,
    settings,
    grantUserRole,
    revokeUserRole,
    updateSettings
  } = useAttendance();

  const [emailInput, setEmailInput] = useState('');
  const [roleInput, setRoleInput] = useState<'admin' | 'partner'>('partner');
  const [cutoffInput, setCutoffInput] = useState(settings.lateCutoffTime);
  const [savedCutoffNotice, setSavedCutoffNotice] = useState(false);

  useEffect(() => {
    setCutoffInput(settings.lateCutoffTime);
  }, [settings.lateCutoffTime]);

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) return;
    await grantUserRole(emailInput.trim().toLowerCase(), roleInput);
    setEmailInput('');
  };

  const handleSaveCutoff = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateSettings({ lateCutoffTime: cutoffInput });
    setSavedCutoffNotice(true);
    setTimeout(() => setSavedCutoffNotice(false), 2000);
  };

  const handleToggleLock = async () => {
    await updateSettings({ lockPastDates: !settings.lockPastDates });
  };

  return (
    <div className="space-y-5 max-w-3xl">
      
      {/* 1. Role Manager */}
      <section className="bg-white border border-[#EFEFEF] rounded-[16px] overflow-hidden">
        <div className="p-5 border-b border-[#EFEFEF]">
          <h2 className="text-[15px] font-semibold text-[#111827]">Role Manager</h2>
          <p className="text-[13px] text-[#6B7280] mt-0.5">
            Grant or revoke Admin and Partner permissions by Google email address.
          </p>

          <form onSubmit={handleGrantSubmit} className="mt-4 flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              required
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="name@gmail.com"
              className="flex-1 h-9 bg-[#F8F9FA] border border-[#EFEFEF] rounded-full px-4 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#CC0000]/30"
            />
            <select
              value={roleInput}
              onChange={(e) => setRoleInput(e.target.value as 'admin' | 'partner')}
              aria-label="Select role to grant"
              className="h-9 bg-white border border-[#EFEFEF] rounded-full px-3.5 text-[13px] font-medium text-[#111827] focus:outline-none focus:border-[#CC0000]/30"
            >
              <option value="partner">Partner</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              className="h-9 px-4 rounded-full text-[13px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Grant Access</span>
            </button>
          </form>
        </div>

        <div className="divide-y divide-[#EFEFEF]">
          {appUsers.length === 0 ? (
            <div className="px-5 py-6 text-[13px] text-[#6B7280] text-center">
              No privileged users configured.
            </div>
          ) : (
            appUsers.map((u) => {
              const isSelf = u.email.toLowerCase() === (user?.email || '').toLowerCase();
              return (
                <div
                  key={u.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F9FAFB] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium text-[#111827] truncate">
                      {u.email}
                      {isSelf && <span className="ml-2 text-[12px] text-[#6B7280] font-normal">(You)</span>}
                    </div>
                    {u.name && (
                      <div className="text-[12px] text-[#6B7280] truncate">{u.name}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[12px] font-medium border ${
                        u.role === 'admin'
                          ? 'bg-[#FFF5F5] text-[#CC0000] border-[#CC0000]/25'
                          : 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]'
                      }`}
                    >
                      {u.role === 'admin' ? 'Admin' : 'Partner'}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Revoke ${u.role} access for ${u.email}?`)) {
                          revokeUserRole(u.email);
                        }
                      }}
                      className="p-1.5 rounded-md text-[#6B7280] hover:text-[#CC0000] hover:bg-[#FFF5F5] transition-colors cursor-pointer"
                      title="Revoke access"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 2. Auto-Late Cutoff Time */}
      <section className="bg-white border border-[#EFEFEF] rounded-[16px] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold text-[#111827]">Auto-Late Cutoff Time</h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Trainee self check-ins after <span className="font-medium text-[#111827] tabular-nums">{formatTime24To12(settings.lateCutoffTime)}</span> are automatically marked Late.
            </p>
          </div>

          <form onSubmit={handleSaveCutoff} className="flex items-center gap-2 shrink-0">
            <input
              type="time"
              value={cutoffInput}
              onChange={(e) => setCutoffInput(e.target.value)}
              aria-label="Auto-late cutoff time"
              className="h-9 bg-[#F8F9FA] border border-[#EFEFEF] rounded-full px-3.5 text-[13px] font-medium text-[#111827] tabular-nums focus:bg-white focus:outline-none focus:border-[#CC0000]/30"
            />
            <button
              type="submit"
              className="h-9 px-4 rounded-full text-[13px] font-medium text-[#111827] bg-white hover:bg-[#F8F9FA] border border-[#EFEFEF] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {savedCutoffNotice ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Saved</span>
                </>
              ) : (
                <span>Save</span>
              )}
            </button>
          </form>
        </div>
      </section>

      {/* 3. Session Lock */}
      <section className="bg-white border border-[#EFEFEF] rounded-[16px] p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold text-[#111827]">Session Lock on Past Dates</h2>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Prevent attendance status or remark edits on any date prior to today.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.lockPastDates}
            onClick={handleToggleLock}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors duration-150 ease-in-out focus:outline-none ${
              settings.lockPastDates
                ? 'bg-[#CC0000] border-[#CC0000]'
                : 'bg-[#E5E7EB] border-[#D1D5DB]'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white transition duration-150 ease-in-out ${
                settings.lockPastDates ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

    </div>
  );
};
