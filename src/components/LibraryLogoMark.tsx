import React from 'react';

interface LibraryLogoMarkProps {
  logoDataUrl?: string;
  sizeClass?: string;
  accentColor?: string;
}

export const LibraryLogoMark: React.FC<LibraryLogoMarkProps> = ({
  logoDataUrl,
  sizeClass = 'w-11 h-11',
  accentColor = '#1E3A8A',
}) => {
  if (logoDataUrl) {
    return (
      <img
        src={logoDataUrl}
        alt="โลโก้ห้องสมุด"
        className={`${sizeClass} object-contain shrink-0`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${sizeClass} shrink-0`}
      aria-label="ตราห้องสมุดโรงเรียนบุญวาทย์วิทยาลัย"
    >
      <path
        d="M32 6L54 14V31C54 44.5 44.6 54.4 32 58C19.4 54.4 10 44.5 10 31V14L32 6Z"
        fill="#FFFFFF"
        stroke={accentColor}
        strokeWidth="3.5"
      />
      <path
        d="M32 11L49 17.5V30.8C49 41.8 41.6 49.8 32 52.8C22.4 49.8 15 41.8 15 30.8V17.5L32 11Z"
        fill={accentColor}
        fillOpacity="0.1"
      />
      <path
        d="M20 26C24 24.5 28.5 25 32 27.5C35.5 25 40 24.5 44 26V40C40 38.6 35.5 39 32 41.5C28.5 39 24 38.6 20 40V26Z"
        fill="#FFFFFF"
        stroke={accentColor}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <line x1="32" y1="27.5" x2="32" y2="41.5" stroke={accentColor} strokeWidth="2.2" />
      <circle cx="32" cy="18.5" r="3" fill="#D97706" />
    </svg>
  );
};
