import React, { useState, useEffect } from 'react';
import { useAttendance } from '../context/AttendanceContext';
import { Member, MemberRole, MemberStatus } from '../types/attendance';
import { X } from 'lucide-react';

interface MemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  memberToEdit?: Member | null;
}

export const MemberModal: React.FC<MemberModalProps> = ({ 
  isOpen, 
  onClose, 
  memberToEdit 
}) => {
  const { addMember, updateMember } = useAttendance();

  const [name, setName] = useState('');
  const [role, setRole] = useState<MemberRole>('Trainee');
  const [email, setEmail] = useState('');
  const [track, setTrack] = useState('General');
  const [status, setStatus] = useState<MemberStatus>('Active');

  useEffect(() => {
    if (memberToEdit) {
      setName(memberToEdit.name);
      setRole(memberToEdit.role);
      setEmail(memberToEdit.email);
      setTrack(memberToEdit.track || 'General');
      setStatus(memberToEdit.status);
    } else {
      setName('');
      setRole('Trainee');
      setEmail('');
      setTrack('General');
      setStatus('Active');
    }
  }, [memberToEdit, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;

    if (memberToEdit) {
      await updateMember(memberToEdit.id, {
        name: name.trim(),
        role,
        email: email.trim().toLowerCase(),
        track: track.trim() || 'General',
        status
      });
    } else {
      await addMember({
        name: name.trim(),
        role,
        email: email.trim().toLowerCase(),
        track: track.trim() || 'General',
        status
      });
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#111827]/30 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E5E7EB] rounded-lg w-full max-w-md p-6 space-y-5">
        
        <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-4">
          <div>
            <h3 className="text-[18px] font-semibold text-[#111827]">
              {memberToEdit ? `Edit ${memberToEdit.name}` : 'Add Partner or Trainee'}
            </h3>
            <p className="text-[13px] text-[#6B7280] mt-0.5">
              Enrolled Google emails automatically match their role on sign-in.
            </p>
          </div>
          <button 
            onClick={onClose} 
            className="text-[#6B7280] hover:text-[#111827] cursor-pointer p-1 rounded-md"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-[13px]">
          
          {/* Role selector */}
          <div>
            <label className="block font-medium text-[#111827] mb-1.5">Role</label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-[#F3F4F6] border border-[#E5E7EB] rounded-md">
              <button
                type="button"
                onClick={() => setRole('Partner')}
                className={`py-1.5 rounded-[5px] text-center font-medium transition-colors cursor-pointer ${
                  role === 'Partner'
                    ? 'bg-[#FFF5F5] text-[#CC0000] border border-[#CC0000]/25'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Partner
              </button>
              <button
                type="button"
                onClick={() => setRole('Trainee')}
                className={`py-1.5 rounded-[5px] text-center font-medium transition-colors cursor-pointer ${
                  role === 'Trainee'
                    ? 'bg-white text-[#111827] border border-[#E5E7EB]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                Trainee
              </button>
            </div>
          </div>

          {/* Full Name */}
          <div>
            <label className="block font-medium text-[#111827] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rachel Adams"
              className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-md px-3 text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#111827]"
            />
          </div>

          {/* Email */}
          <div>
            <label className="block font-medium text-[#111827] mb-1">Google Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rachel@gmail.com"
              className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-md px-3 text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#111827]"
            />
          </div>

          {/* Track / Department & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#111827] mb-1">Track / Department</label>
              <input
                type="text"
                value={track}
                onChange={(e) => setTrack(e.target.value)}
                placeholder="e.g. Engineering"
                className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-md px-3 text-[#111827] placeholder:text-[#9CA3AF] focus:bg-white focus:outline-none focus:border-[#111827]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#111827] mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MemberStatus)}
                className="w-full h-9 bg-[#FAFAFA] border border-[#E5E7EB] rounded-md px-3 text-[#111827] focus:bg-white focus:outline-none focus:border-[#111827]"
              >
                <option value="Active">Active</option>
                <option value="Pending">Pending</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
          </div>

          {/* Modal Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3.5 rounded-md text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] font-medium cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-8 px-4 rounded-md font-medium text-white bg-[#CC0000] hover:bg-[#A30000] cursor-pointer transition-colors"
            >
              {memberToEdit ? 'Save Changes' : 'Enroll Person'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
