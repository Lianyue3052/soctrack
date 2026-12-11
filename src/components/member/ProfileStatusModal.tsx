import React, { useEffect, useRef, useState } from 'react';
import { X, Check, Sparkles, Upload, Trash2, Palette } from 'lucide-react';
import { MemberRole } from '../../types/attendance';
import { ProfileStatusUpdatePayload } from '../../context/AttendanceContext';
import { MemberAvatar, isValidHexColor } from './MemberAvatar';

interface ProfileStatusModalProps {
  isOpen: boolean;
  initialName: string;
  initialAvatarUrl: string;
  initialAvatarColor: string;
  initialStatusEmoji: string;
  initialStatusText: string;
  role: MemberRole;
  track: string;
  email: string;
  onClose: () => void;
  onSave: (payload: ProfileStatusUpdatePayload) => Promise<boolean>;
}

const MAX_CANVAS_SIZE = 200;
const MAX_DATA_URL_LENGTH = 140000;

async function compressImageToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to load selected image.'));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = MAX_CANVAS_SIZE;
    canvas.height = MAX_CANVAS_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');

    const side = Math.min(img.width, img.height);
    const sx = Math.max(0, (img.width - side) / 2);
    const sy = Math.max(0, (img.height - side) / 2);

    ctx.clearRect(0, 0, MAX_CANVAS_SIZE, MAX_CANVAS_SIZE);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, MAX_CANVAS_SIZE, MAX_CANVAS_SIZE);

    let dataUrl = canvas.toDataURL('image/webp', 0.82);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > MAX_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    }
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.6);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const ProfileStatusModal: React.FC<ProfileStatusModalProps> = ({
  isOpen,
  initialName,
  initialAvatarUrl,
  initialAvatarColor,
  initialStatusEmoji,
  initialStatusText,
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
  const [avatarColor, setAvatarColor] = useState(
    isValidHexColor(initialAvatarColor) ? initialAvatarColor.toUpperCase() : '#CC0000'
  );
  const [hexDraft, setHexDraft] = useState(
    isValidHexColor(initialAvatarColor) ? initialAvatarColor.toUpperCase() : '#CC0000'
  );
  const [statusEmoji, setStatusEmoji] = useState(initialStatusEmoji);
  const [statusText, setStatusText] = useState(initialStatusText);
  const [processingImage, setProcessingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      const normalizedColor = isValidHexColor(initialAvatarColor)
        ? initialAvatarColor.toUpperCase()
        : '#CC0000';
      setName(initialName);
      setAvatarUrl(initialAvatarUrl);
      setAvatarColor(normalizedColor);
      setHexDraft(normalizedColor);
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
    initialAvatarColor,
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

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPG, or WebP).');
      return;
    }

    setProcessingImage(true);
    setErrorMsg(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setAvatarUrl(compressed);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not process image. Please try another file.');
    } finally {
      setProcessingImage(false);
    }
  };

  const handleColorPickerChange = (val: string) => {
    const upper = val.toUpperCase();
    setAvatarColor(upper);
    setHexDraft(upper);
  };

  const handleHexInputChange = (val: string) => {
    let formatted = val.trim().toUpperCase();
    if (formatted && !formatted.startsWith('#')) {
      formatted = `#${formatted}`;
    }
    setHexDraft(formatted);
    if (isValidHexColor(formatted)) {
      setAvatarColor(formatted);
    }
  };

  const handleHexInputBlur = () => {
    if (!isValidHexColor(hexDraft)) {
      setHexDraft(avatarColor);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Display name cannot be empty.');
      return;
    }
    const finalColor = isValidHexColor(hexDraft)
      ? hexDraft.toUpperCase()
      : isValidHexColor(avatarColor)
      ? avatarColor.toUpperCase()
      : '#CC0000';

    setSaving(true);
    setErrorMsg(null);

    const ok = await onSave({
      name: name.trim(),
      avatarUrl: avatarUrl.trim(),
      avatarColor: finalColor,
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
              avatarColor={avatarColor}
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

          {/* Avatar Photo Upload */}
          <div className="space-y-2.5">
            <div className="text-[12px] font-semibold text-[#111827]">
              Profile Photo
            </div>
            <div className="flex items-center justify-between gap-3 p-3.5 bg-[#FAFAFA] border border-[#EFEFEF] rounded-xl">
              <div className="flex items-center gap-3 min-w-0">
                <MemberAvatar
                  name={name || initialName}
                  avatarUrl={avatarUrl}
                  avatarColor={avatarColor}
                  sizeClass="w-12 h-12"
                  textSizeClass="text-[16px]"
                />
                <div className="min-w-0">
                  <div className="text-[13px] font-medium text-[#111827]">
                    {avatarUrl ? 'Custom photo set' : 'Initial monogram'}
                  </div>
                  <div className="text-[11px] text-[#6B7280]">
                    Resized cleanly to 200×200px
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageSelect}
                  className="hidden"
                  aria-label="Upload avatar image"
                />
                <button
                  type="button"
                  disabled={processingImage || saving}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9 px-3.5 rounded-full bg-white hover:bg-[#FFF5F5] border border-[#EFEFEF] hover:border-[#CC0000]/30 text-[12px] font-semibold text-[#111827] hover:text-[#CC0000] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{processingImage ? 'Processing...' : 'Upload Image'}</span>
                </button>

                {avatarUrl && (
                  <button
                    type="button"
                    disabled={processingImage || saving}
                    onClick={() => setAvatarUrl('')}
                    className="h-9 px-2.5 rounded-full text-[12px] font-medium text-[#6B7280] hover:text-[#CC0000] hover:bg-[#FFF5F5] inline-flex items-center gap-1 transition-colors cursor-pointer"
                    title="Remove uploaded photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Photo</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Profile Accent Color Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="profile-accent-color-picker"
                className="text-[12px] font-semibold text-[#111827] flex items-center gap-1.5"
              >
                <Palette className="w-3.5 h-3.5 text-[#CC0000]" />
                <span>Profile Accent Color</span>
              </label>
              {avatarColor !== '#CC0000' && (
                <button
                  type="button"
                  onClick={() => handleColorPickerChange('#CC0000')}
                  className="text-[11px] font-medium text-[#6B7280] hover:text-[#CC0000] cursor-pointer"
                >
                  Reset to #CC0000
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 p-3 bg-[#FAFAFA] border border-[#EFEFEF] rounded-xl">
              <label
                htmlFor="profile-accent-color-picker"
                className="relative w-10 h-10 rounded-xl border border-[#EFEFEF] cursor-pointer shrink-0 overflow-hidden shadow-xs"
                style={{ backgroundColor: avatarColor }}
                title="Choose profile accent color"
              >
                <input
                  id="profile-accent-color-picker"
                  type="color"
                  value={avatarColor}
                  onChange={(e) => handleColorPickerChange(e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </label>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={7}
                    value={hexDraft}
                    onChange={(e) => handleHexInputChange(e.target.value)}
                    onBlur={handleHexInputBlur}
                    aria-label="Profile accent hex color"
                    className="w-24 h-8 bg-white border border-[#EFEFEF] focus:border-[#CC0000]/40 rounded-lg px-2.5 text-[12px] font-mono font-semibold text-[#111827] uppercase focus:outline-none"
                  />
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#EFEFEF] text-[11px] font-medium text-[#111827]">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: avatarColor }}
                    />
                    <span className="truncate">Status Accent</span>
                  </span>
                </div>
                <p className="text-[11px] text-[#6B7280] mt-1">
                  Sets your monogram badge background and custom status dot accent.
                </p>
              </div>
            </div>
          </div>

          {/* Custom Status */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-[#111827] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#CC0000]" />
                <span>Custom Status</span>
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

            <div className="flex items-center gap-2">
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
              disabled={saving || processingImage}
              onClick={onClose}
              className="h-10 px-4 rounded-full text-[13px] font-medium text-[#6B7280] hover:text-[#111827] hover:bg-[#F8F9FA] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || processingImage}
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
