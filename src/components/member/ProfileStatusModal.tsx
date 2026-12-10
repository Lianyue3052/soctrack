import React, { useEffect, useState } from 'react';
import { X, Check, Sparkles, Image as ImageIcon } from 'lucide-react';
import { AvatarTheme, MemberRole } from '../../types/attendance';
import { ProfileStatusUpdatePayload } from '../../context/AttendanceContext';
import { AVATAR_THEME_STYLES, MemberAvatar } from './MemberAvatar';

interface ProfileStatusModalProps {
  isOpen: boolean;
  initialName: string;
  initialAvatarUrl: string;
  initialAvatarTheme: AvatarTheme;
  initialStatusEmoji: string;
  initialStatusText: string;
  googlePhotoUrl?: string;
  role: MemberRole;
  track: string;
  email: string;
  onClose: () => void;
  onSave: (payload: ProfileStatusUpdatePayload) => Promise<boolean>;
}

const STATUS_PRESETS = [
  { emoji: '🟢', text: 'Available' },
  { emoji: '💻', text: 'Deep Work' },
  { emoji: '🎧', text: 'Editing' },
  { emoji: '📞', text: 'In a Meeting' },
  { emoji: '☕', text: 'Stepping Out' }
];

const THEME_OPTIONS: AvatarTheme[] = ['crimson', 'charcoal', 'tint', 'slate'];

export const ProfileStatusModal: React.FC<ProfileStatusModalProps> = ({
  isOpen,
  initialName,
  initialAvatarUrl,
  initialAvatarTheme,
  initialStatusEmoji,
  initialStatusText,
  googlePhotoUrl,
  role,
  track,
  email,
  onClose,
  onSave
}) => {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);

  const [name, setName] = useState(initialName);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl);
  const [avatarTheme, setAvatarTheme] = useState<AvatarTheme>(initialAvatarTheme);
  const [statusEmoji, setStatusEmoji] = useState(initialStatusEmoji);
  const [statusText, setStatusText] = useState(initialStatusText);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(initialName);
      setAvatarUrl(initialAvatarUrl);
      setAvatarTheme(initialAvatarTheme);
      setStatusEmoji(initialStatusEmoji);
      setStatusText(initialStatusText);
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
      }, 220);
      return () => window.clearTimeout(timer);
    }
  }, [
    isOpen,
    initialName,
    initialAvatarUrl,
    initialAvatarTheme,
    initialStatusEmoji,
    initialStatusText
  ]);

  useEffect(() => {
    if (!shouldRender) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shouldRender, saving, onClose]);

  if (!shouldRender) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Display name cannot be empty.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);

    const ok = await onSave({
      name: name.trim(),
      avatarUrl: avatarUrl.trim(),
      avatarTheme,
      customStatusEmoji: statusEmoji.trim(),
      customStatusText: statusText.trim().slice(0, 32)
    });

    setSaving(false);
    if (ok) {
      onClose();
    } else {
      setErrorMsg('Could not save profile changes. Please try again.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-status-modal-title"
    >
      {/* Backdrop */}
      <div
        onClick={() => !saving && onClose()}
        className="fixed inset-0 bg-[#111827]/40 backdrop-blur-[2px]"
        style={{
          opacity: isVisible ? 1 : 0,
          transition: 'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
      />

      {/* Modal Card */}
      <div
        className="relative z-10 w-full max-w-[480px] max-h-[92vh] overflow-y-auto bg-white border border-[#EFEFEF] rounded-[24px] p-6"
        style={{
          opacity: isVisible ? 1 : 0,
          transform: isVisible ? 'scale(1) translateY(0px)' : 'scale(0.95) translateY(10px)',
          transition:
            'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
          boxShadow: '0 24px 48px rgba(17, 24, 39, 0.14)'
        }}
      >
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EFEFEF]">
          <div className="flex items-center gap-3">
            <MemberAvatar
              name={name || initialName}
              avatarUrl={avatarUrl}
              avatarTheme={avatarTheme}
              sizeClass="w-11 h-11"
              textSizeClass="text-[16px]"
              showLiveDot
            />
            <div>
              <h2
                id="profile-status-modal-title"
                className="text-[16px] font-bold text-[#111827] leading-tight"
              >
                Customize Profile &amp; Status
              </h2>
              <p className="text-[12px] text-[#6B7280] mt-0.5 truncate max-w-[260px]">
                {email}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="w-8 h-8 rounded-full text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA] flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close profile customization"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* Read-only Role & Track Info */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#FAFAFA] border border-[#EFEFEF] rounded-xl px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#6B7280] uppercase tracking-wider">
                Role
              </div>
              <div className="text-[13px] font-semibold text-[#111827] mt-0.5">
                {role}
              </div>
            </div>
            <div className="bg-[#FAFAFA] border border-[#EFEFEF] rounded-xl px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#6B7280] uppercase tracking-wider">
                Track / Dept
              </div>
              <div className="text-[13px] font-semibold text-[#111827] mt-0.5 truncate">
                {track || 'General'}
              </div>
            </div>
          </div>

          {/* Display Name */}
          <div>
            <label
              htmlFor="profile-display-name"
              className="block text-[12px] font-semibold text-[#111827] mb-1.5"
            >
              Display Name
            </label>
            <input
              id="profile-display-name"
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your display name"
              className="w-full h-10 bg-[#FAFAFA] border border-[#EFEFEF] focus:bg-white focus:border-[#CC0000]/40 rounded-xl px-3.5 text-[13px] text-[#111827] focus:outline-none"
            />
          </div>

          {/* Avatar Photo URL or Curated Monogram Themes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="profile-avatar-url"
                className="text-[12px] font-semibold text-[#111827] flex items-center gap-1.5"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#6B7280]" />
                <span>Avatar Image URL or Monogram</span>
              </label>
              <div className="flex items-center gap-2">
                {googlePhotoUrl && avatarUrl !== googlePhotoUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl(googlePhotoUrl)}
                    className="text-[11px] font-medium text-[#CC0000] hover:text-[#A30000] cursor-pointer"
                  >
                    Use Google Photo
                  </button>
                )}
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => setAvatarUrl('')}
                    className="text-[11px] font-medium text-[#6B7280] hover:text-[#111827] cursor-pointer"
                  >
                    Use Monogram
                  </button>
                )}
              </div>
            </div>

            <input
              id="profile-avatar-url"
              type="url"
              maxLength={500}
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://... (leave blank to use monogram badge)"
              className="w-full h-10 bg-[#FAFAFA] border border-[#EFEFEF] focus:bg-white focus:border-[#CC0000]/40 rounded-xl px-3.5 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
            />

            <div>
              <div className="text-[11px] text-[#6B7280] mb-2">
                Curated Monogram Themes (applied when no image URL is set)
              </div>
              <div className="grid grid-cols-4 gap-2">
                {THEME_OPTIONS.map((themeKey) => {
                  const cfg = AVATAR_THEME_STYLES[themeKey];
                  const isSelected = avatarTheme === themeKey && !avatarUrl.trim();
                  return (
                    <button
                      key={themeKey}
                      type="button"
                      onClick={() => {
                        setAvatarTheme(themeKey);
                        setAvatarUrl('');
                      }}
                      className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#FFF5F5] border-[#CC0000]'
                          : 'bg-[#FAFAFA] border-[#EFEFEF] hover:bg-white'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full ${cfg.bgClass} ${cfg.textClass} text-[11px] font-bold flex items-center justify-center`}
                      >
                        {(name || 'M').trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="text-[10.5px] font-medium text-[#111827] truncate max-w-full">
                        {cfg.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Custom Status */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#111827] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#CC0000]" />
                <span>Live Custom Status</span>
              </span>
              {(statusEmoji || statusText) && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusEmoji('');
                    setStatusText('');
                  }}
                  className="text-[11px] font-medium text-[#6B7280] hover:text-[#CC0000] cursor-pointer"
                >
                  Clear status
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {STATUS_PRESETS.map((preset) => {
                const active =
                  statusEmoji === preset.emoji && statusText === preset.text;
                return (
                  <button
                    key={preset.text}
                    type="button"
                    onClick={() => {
                      setStatusEmoji(preset.emoji);
                      setStatusText(preset.text);
                    }}
                    className={`px-3 py-1.5 rounded-full text-[12px] font-medium border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FFF5F5] text-[#CC0000] border-[#CC0000]/35'
                        : 'bg-[#FAFAFA] text-[#111827] border-[#EFEFEF] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    <span>{preset.emoji}</span>
                    <span>{preset.text}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                maxLength={16}
                value={statusEmoji}
                onChange={(e) => setStatusEmoji(e.target.value)}
                placeholder="😀"
                aria-label="Custom status emoji"
                className="w-14 h-10 bg-[#FAFAFA] border border-[#EFEFEF] focus:bg-white focus:border-[#CC0000]/40 rounded-xl text-center text-[15px] focus:outline-none"
              />
              <div className="flex-1 relative">
                <input
                  type="text"
                  maxLength={32}
                  value={statusText}
                  onChange={(e) => setStatusText(e.target.value)}
                  placeholder="What are you working on?"
                  aria-label="Custom status text"
                  className="w-full h-10 bg-[#FAFAFA] border border-[#EFEFEF] focus:bg-white focus:border-[#CC0000]/40 rounded-xl pl-3.5 pr-12 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none"
                />
                <span className="text-[11px] text-[#9CA3AF] tabular-nums absolute right-3 top-1/2 -translate-y-1/2">
                  {statusText.length}/32
                </span>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="text-[12px] text-[#CC0000] bg-[#FFF5F5] border border-[#CC0000]/20 rounded-xl px-3 py-2">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFEFEF]">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-10 px-4 rounded-full text-[13px] font-medium text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 px-5 rounded-full text-[13px] font-semibold text-white bg-[#CC0000] hover:bg-[#A30000] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
