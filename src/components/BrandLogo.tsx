import React from 'react';

export const SoldOutShieldLogo: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M12 2.5L4.5 5.75V11.5C4.5 16.45 7.7 20.95 12 22.25C16.3 20.95 19.5 16.45 19.5 11.5V5.75L12 2.5Z"
      fill="#CC0000"
    />
    <path
      d="M9.5 12.25L11.25 14L15 10.25"
      stroke="#FFFFFF"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
