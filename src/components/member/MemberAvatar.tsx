import React, { useState, useEffect } from 'react';
import { AvatarTheme } from '../../types/attendance';

export const AVATAR_THEME_STYLES: Record<
  AvatarTheme,
  { label: string; bgClass: string; textClass: string; ringClass: string }
> = {
  crimson: {
    label: 'Sold Out Red',
    bgClass: 'bg-[#CC0000]',
    textClass: 'text-white',
    ringClass: 'ring-[#CC0000]/25'
  },
  charcoal: {
    label: 'Deep Charcoal',
    bgClass: 'bg-[#111827]',
    textClass: 'text-white',
    ringClass: 'ring-[#111827]/20'
  },
  tint: {
    label: 'Crimson Tint',
    bgClass: 'bg-[#FFF5F5] border border-[#CC0000]/30',
    textClass: 'text-[#CC0000]',
    ringClass: 'ring-[#CC0000]/20'
  },
  slate: {
    label: 'Slate',
    bgClass: 'bg-[#374151]',
    textClass: 'text-white',
    ringClass: 'ring-[#374151]/20'
  }
};

interface MemberAvatarProps {
  name: string;
  avatarUrl?: string;
  avatarTheme?: AvatarTheme;
  sizeClass?: string;
  textSizeClass?: string;
  showLiveDot?: boolean;
  showOfflineDot?: boolean;
}

export const MemberAvatar: React.FC<MemberAvatarProps> = ({
  name,
  avatarUrl,
  avatarTheme = 'crimson',
  sizeClass = 'w-9 h-9',
  textSizeClass = 'text-[13px]',
  showLiveDot = false,
  showOfflineDot = false
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const theme = AVATAR_THEME_STYLES[avatarTheme] || AVATAR_THEME_STYLES.crimson;
  const initial = (name || 'M').trim().charAt(0).toUpperCase() || 'M';
  const showImage = Boolean(avatarUrl && avatarUrl.trim() && !imgFailed);

  return (
    <div className={`relative inline-flex shrink-0 ${sizeClass}`}>
      {showImage ? (
        <img
          src={avatarUrl}
          alt={name}
          onError={() => setImgFailed(true)}
          className={`${sizeClass} rounded-full object-cover border border-[#EFEFEF]`}
          referrerPolicy="no-referrer"
        />
      ) : (
        <div
          className={`${sizeClass} rounded-full ${theme.bgClass} ${theme.textClass} ${textSizeClass} font-bold flex items-center justify-center select-none`}
        >
          {initial}
        </div>
      )}

      {showLiveDot ? (
        <span
          className="w-2.5 h-2.5 rounded-full bg-[#10B981] border-2 border-white absolute -bottom-0.5 -right-0.5"
          aria-hidden="true"
        />
      ) : showOfflineDot ? (
        <span
          className="w-2.5 h-2.5 rounded-full bg-[#9CA3AF] border-2 border-white absolute -bottom-0.5 -right-0.5"
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
};
