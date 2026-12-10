import React, { useEffect, useState } from 'react';
import { X, Calendar, AlertTriangle } from 'lucide-react';

interface EmergencyLeaveModalProps {
  isOpen: boolean;
  todayDate: string;
  onClose: () => void;
  onSubmit: (reason: string, targetDate: string) => Promise<boolean>;
}

const PRESET_REASONS = [
  'Medical / Health Issue',
  'Family Emergency',
  'Power / Internet Outage',
  'Urgent Personal Matter'
];

export const EmergencyLeaveModal: React.FC<EmergencyLeaveModalProps> = ({
  isOpen,
  todayDate,
  onClose,
  onSubmit
}) => {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);

  const [targetDate, setTargetDate] = useState(todayDate);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Two-phase modal animation via requestAnimationFrame (open) & timer (close)
  useEffect(() => {
    if (isOpen) {
      setTargetDate(todayDate);
      setErrorMsg(null);
      setShouldRender(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        window.cancelAnimationFrame(raf2);
      };
    } else {
      setIsVisible(false);
      const timer = window.setTimeout(() => {
        setShouldRender(false);
        setReason('');
      }, 220);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, todayDate]);

  useEffect(() => {
    if (!shouldRender) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shouldRender, submitting, onClose]);

  if (!shouldRender) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMsg('Please provide a short reason for your leave.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    const ok = await onSubmit(reason.trim(), targetDate);
    setSubmitting(false);
    if (ok) {
      onClose();
    } else {
      setErrorMsg('Unable to log leave request. Please try again.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="leave-modal-title"
    >
      {/* Animated Backdrop */}
      <div
        onClick={() => !submitting && onClose()}
        className="fixed inset-0 bg-[#111827]/40 backdrop-blur-[2px]"
        style={{
          opacity: isVisible ? 1 : 0,
          transition: 'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
      />

      {/* Animated Modal Card */}
      <div
        className="relative z-10 w-full max-w-[420px] bg-white border border-[#EFEFEF] rounded-[24px] p-6"
        style={{
          opacity: isVisible ? 1 : 0,
          transform: isVisible ? 'scale(1) translateY(0px)' : 'scale(0.95) translateY(10px)',
          transition:
            'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          boxShadow: '0 24px 48px rgba(17, 24, 39, 0.14)'
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[#FFF5F5] border border-[#CC0000]/20 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 text-[#CC0000]" />
            </div>
            <div>
              <h2
                id="leave-modal-title"
                className="text-[16px] font-bold text-[#111827] leading-tight"
              >
                Emergency Leave
              </h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5">
                Marks your attendance status as Excused
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="w-8 h-8 rounded-full text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="leave-date"
              className="block text-[12px] font-semibold text-[#111827] mb-1.5"
            >
              Leave Date
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="leave-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                required
                className="w-full h-10 bg-[#F8F9FA] border border-[#EFEFEF] focus:bg-white focus:border-[#CC0000]/40 rounded-xl pl-10 pr-3 text-[13px] text-[#111827] tabular-nums focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="leave-reason"
                className="text-[12px] font-semibold text-[#111827]"
              >
                Reason
              </label>
              <span className="text-[11px] text-[#6B7280]">Visible to Admin</span>
            </div>

            <div className="flex flex-wrap gap-1.5 mb-2">
              {PRESET_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                    reason === preset
                      ? 'bg-[#FFF5F5] text-[#CC0000] border-[#CC0000]/30'
                      : 'bg-[#F8F9FA] text-[#6B7280] border-[#EFEFEF] hover:text-[#111827]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <textarea
              id="leave-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Briefly explain your emergency or absence..."
              className="w-full bg-[#F8F9FA] border border-[#EFEFEF] focus:bg-white focus:border-[#CC0000]/40 rounded-xl p-3 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none resize-none"
            />
          </div>

          {errorMsg && (
            <div className="text-[12px] text-[#CC0000] bg-[#FFF5F5] border border-[#CC0000]/20 rounded-xl px-3 py-2">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-10 px-4 rounded-full text-[13px] font-medium text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-full text-[13px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Leave'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
