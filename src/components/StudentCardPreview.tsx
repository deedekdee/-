import React from 'react';
import {
  LibrarySettings,
  Member,
  MemberCardBgId,
  MemberCardStyleId,
} from '../types/library';
import { DEFAULT_HERO_BG, DEFAULT_OPAC_LOUNGE_BG } from '../data/defaultAssets';
import { addYearsISO, formatThaiDate, getTodayISO } from '../utils/dateUtils';
import { BarcodeSVG } from './BarcodeSVG';

interface StudentCardPreviewProps {
  member: Member;
  settings: LibrarySettings;
  styleId?: MemberCardStyleId;
  bgId?: MemberCardBgId;
  showPhoto?: boolean;
}

const SchoolCrestFallbackSVG: React.FC<{ className?: string; color?: string }> = ({
  className = 'w-7 h-7',
  color = '#1E3A8A',
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="ตราโรงเรียน"
  >
    <path
      d="M32 6L54 14V31C54 44.5 44.6 54.4 32 58C19.4 54.4 10 44.5 10 31V14L32 6Z"
      fill="#FFFFFF"
      stroke={color}
      strokeWidth="3.5"
    />
    <path
      d="M32 11L49 17.5V30.8C49 41.8 41.6 49.8 32 52.8C22.4 49.8 15 41.8 15 30.8V17.5L32 11Z"
      fill={color}
      fillOpacity="0.1"
    />
    <path
      d="M20 26C24 24.5 28.5 25 32 27.5C35.5 25 40 24.5 44 26V40C40 38.6 35.5 39 32 41.5C28.5 39 24 38.6 20 40V26Z"
      fill="#FFFFFF"
      stroke={color}
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <line x1="32" y1="27.5" x2="32" y2="41.5" stroke={color} strokeWidth="2.2" />
    <circle cx="32" cy="18.5" r="3" fill="#D97706" />
  </svg>
);

export const StudentCardPreview: React.FC<StudentCardPreviewProps> = ({
  member,
  settings,
  styleId,
  bgId,
  showPhoto,
}) => {
  const activeStyle: MemberCardStyleId =
    styleId || settings.memberCardStyle || 'classic-royal';
  const activeBg: MemberCardBgId = bgId || settings.memberCardBg || 'clean-ivory';
  const displayPhoto = showPhoto ?? settings.memberCardShowPhoto ?? true;

  const issueDate = member.joinedAt || getTodayISO();
  const expiryDate = addYearsISO(issueDate, 1);

  const roleLabel = member.role === 'teacher' ? 'บัตรครู / บุคลากร' : 'บัตรสมาชิกนักเรียน';
  const fullName = `${member.prefix}${member.firstName} ${member.lastName}`;
  const initials = member.firstName.slice(0, 2) || 'ส';

  const stylePalette: Record<
    MemberCardStyleId,
    {
      headerBg: string;
      headerText: string;
      borderColor: string;
      accentColor: string;
      photoBorder: string;
      badgeBg: string;
      badgeText: string;
      crestStroke: string;
    }
  > = {
    'classic-royal': {
      headerBg: 'bg-[#1E3A8A]',
      headerText: 'text-white',
      borderColor: '#1E3A8A',
      accentColor: '#D97706',
      photoBorder: 'border-2 border-[#D97706]',
      badgeBg: 'bg-[#D97706] text-white',
      badgeText: 'text-[#1E3A8A]',
      crestStroke: '#1E3A8A',
    },
    'modern-wave': {
      headerBg: 'bg-[#0284C7]',
      headerText: 'text-white',
      borderColor: '#0284C7',
      accentColor: '#38BDF8',
      photoBorder: 'border-2 border-[#0284C7]',
      badgeBg: 'bg-white/20 text-white border border-white/40',
      badgeText: 'text-[#0369A1]',
      crestStroke: '#0284C7',
    },
    'minimal-ivory': {
      headerBg: 'bg-white',
      headerText: 'text-[#0F172A]',
      borderColor: '#334155',
      accentColor: '#E11D48',
      photoBorder: 'border border-[#334155]',
      badgeBg: 'bg-[#0F172A] text-white',
      badgeText: 'text-[#0F172A]',
      crestStroke: '#0F172A',
    },
    'sport-diagonal': {
      headerBg: 'bg-[#1E293B]',
      headerText: 'text-white',
      borderColor: '#B91C1C',
      accentColor: '#B91C1C',
      photoBorder: 'border-2 border-[#B91C1C]',
      badgeBg: 'bg-[#B91C1C] text-white',
      badgeText: 'text-[#B91C1C]',
      crestStroke: '#B91C1C',
    },
    'emerald-emblem': {
      headerBg: 'bg-[#047857]',
      headerText: 'text-white',
      borderColor: '#047857',
      accentColor: '#F59E0B',
      photoBorder: 'border-2 border-[#047857]',
      badgeBg: 'bg-[#F59E0B] text-[#064E3B] font-bold',
      badgeText: 'text-[#047857]',
      crestStroke: '#047857',
    },
  };

  const palette = stylePalette[activeStyle];

  const renderCardBackground = () => {
    if (activeBg === 'clean-ivory') {
      return (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(145deg, #FFFFFF 0%, #F8FAFC 100%)' }}
        />
      );
    }
    if (activeBg === 'sky-pastel') {
      return (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 92% 18%, rgba(56, 189, 248, 0.22), transparent 46%), linear-gradient(135deg, #F0F9FF 0%, #E0F2FE 55%, #FFFFFF 100%)',
          }}
        />
      );
    }
    if (activeBg === 'geo-grid') {
      return (
        <div className="absolute inset-0 pointer-events-none bg-[#F8FAFC]">
          <svg
            className="w-full h-full opacity-55"
            xmlns="http://www.w3.org/2000/svg"
            width="100%"
            height="100%"
          >
            <defs>
              <pattern
                id={`card-grid-${member.id}`}
                width="18"
                height="18"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 18 0 L 0 0 0 18"
                  fill="none"
                  stroke="#CBD5E1"
                  strokeWidth="0.7"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#card-grid-${member.id})`} />
          </svg>
        </div>
      );
    }
    if (activeBg === 'lounge-photo') {
      return (
        <div className="absolute inset-0 pointer-events-none">
          <img
            src={DEFAULT_OPAC_LOUNGE_BG}
            alt=""
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-white/82" />
        </div>
      );
    }
    return (
      <div className="absolute inset-0 pointer-events-none">
        <img
          src={DEFAULT_HERO_BG}
          alt=""
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-[#FFFDF7]/85" />
      </div>
    );
  };

  const renderLogoBadge = (sizeClass = 'w-9 h-9') => (
    <div
      className={`${sizeClass} rounded-lg bg-white border border-neutral-200 shadow-xs flex items-center justify-center p-1 shrink-0 overflow-hidden`}
    >
      {settings.logoDataUrl ? (
        <img
          src={settings.logoDataUrl}
          alt="โลโก้โรงเรียน"
          className="w-full h-full object-contain"
        />
      ) : (
        <SchoolCrestFallbackSVG className="w-full h-full" color={palette.crestStroke} />
      )}
    </div>
  );

  const renderHeader = () => {
    if (activeStyle === 'minimal-ivory') {
      return (
        <div className="relative z-10 px-4 pt-3 pb-2.5 border-b border-neutral-200 bg-white/90">
          <div
            className="absolute top-0 left-0 right-0 h-1.5"
            style={{ backgroundColor: palette.borderColor }}
          />
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2.5 min-w-0">
              {renderLogoBadge('w-9 h-9')}
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-neutral-500 truncate">
                  {settings.schoolName}
                </div>
                <div className="text-xs font-extrabold text-neutral-900 truncate">
                  {settings.libraryName}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#0F172A] text-white whitespace-nowrap shrink-0">
              {roleLabel}
            </span>
          </div>
        </div>
      );
    }

    if (activeStyle === 'sport-diagonal') {
      return (
        <div className="relative z-10 overflow-hidden bg-[#1E293B] text-white px-4 py-2.5 border-b-2 border-[#B91C1C]">
          <svg
            viewBox="0 0 400 80"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <polygon points="0,0 260,0 220,80 0,80" fill="#B91C1C" />
            <polygon points="268,0 284,0 244,80 228,80" fill="#F59E0B" />
          </svg>
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {renderLogoBadge('w-9 h-9')}
              <div className="min-w-0">
                <div className="text-[10px] text-white/90 truncate">{settings.schoolName}</div>
                <div className="text-xs font-extrabold tracking-tight truncate">
                  {settings.libraryName}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white text-[#1E293B] whitespace-nowrap shrink-0">
              {roleLabel}
            </span>
          </div>
        </div>
      );
    }

    if (activeStyle === 'modern-wave') {
      return (
        <div className="relative z-10 overflow-hidden bg-gradient-to-r from-[#0284C7] to-[#0369A1] text-white px-4 pt-2.5 pb-4">
          <svg
            viewBox="0 0 400 24"
            preserveAspectRatio="none"
            className="absolute bottom-0 left-0 right-0 w-full h-3 pointer-events-none"
          >
            <path
              d="M0,16 C110,28 260,0 400,14 L400,24 L0,24 Z"
              fill="#FFFFFF"
              fillOpacity="0.92"
            />
          </svg>
          <div className="relative z-10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {renderLogoBadge('w-9 h-9 rounded-full')}
              <div className="min-w-0">
                <div className="text-[10px] text-sky-100 truncate">{settings.schoolName}</div>
                <div className="text-xs font-extrabold truncate">{settings.libraryName}</div>
              </div>
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/20 border border-white/40 text-white whitespace-nowrap shrink-0">
              {roleLabel}
            </span>
          </div>
        </div>
      );
    }

    if (activeStyle === 'emerald-emblem') {
      return (
        <div
          className="relative z-10 bg-gradient-to-r from-[#065F46] to-[#047857] text-white px-4 py-2.5"
          style={{ borderBottom: '3px solid #F59E0B' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {renderLogoBadge('w-9 h-9 rounded-full')}
              <div className="min-w-0">
                <div className="text-[10px] text-emerald-100 truncate">{settings.schoolName}</div>
                <div className="text-xs font-extrabold truncate">{settings.libraryName}</div>
              </div>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#F59E0B] text-[#064E3B] whitespace-nowrap shrink-0">
              {roleLabel}
            </span>
          </div>
        </div>
      );
    }

    // Default: classic-royal
    return (
      <div
        className="relative z-10 bg-[#1E3A8A] text-white px-4 py-2.5"
        style={{ borderBottom: '3px solid #D97706' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {renderLogoBadge('w-9 h-9')}
            <div className="min-w-0">
              <div className="text-[10px] text-blue-100 truncate">{settings.schoolName}</div>
              <div className="text-xs font-extrabold truncate">{settings.libraryName}</div>
            </div>
          </div>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#D97706] text-white whitespace-nowrap shrink-0">
            {roleLabel}
          </span>
        </div>
      </div>
    );
  };

  return (
    <div
      className="print-break-inside-avoid relative rounded-xl overflow-hidden bg-white text-neutral-900 flex flex-col justify-between shadow-sm"
      style={{ border: `1.5px solid ${palette.borderColor}` }}
    >
      {renderCardBackground()}
      {renderHeader()}

      {/* Main Member Body (Balanced layout with tight aligned label-value spacing) */}
      <div className="relative z-10 px-3.5 py-2.5">
        {displayPhoto ? (
          <div className="flex items-center gap-3">
            {member.photoDataUrl ? (
              <img
                src={member.photoDataUrl}
                alt={member.firstName}
                className={`w-[64px] h-[82px] rounded-lg shrink-0 object-cover bg-white ${palette.photoBorder}`}
              />
            ) : (
              <div
                className={`w-[64px] h-[82px] rounded-lg shrink-0 bg-white/95 flex flex-col items-center justify-center gap-0.5 ${palette.photoBorder}`}
              >
                <span className={`text-base font-extrabold ${palette.badgeText}`}>{initials}</span>
                <span className="text-[9px] text-neutral-400">รูปสมาชิก</span>
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-[13.5px] font-extrabold text-neutral-900 truncate leading-tight">
                {fullName}
              </div>

              <div className="grid grid-cols-[72px_1fr] gap-x-2 gap-y-0.5 text-[11px] leading-snug items-baseline">
                <span className="text-neutral-500 whitespace-nowrap">รหัสสมาชิก</span>
                <span className={`font-mono-tabular font-bold truncate ${palette.badgeText}`}>
                  {member.memberCode}
                </span>

                <span className="text-neutral-500 whitespace-nowrap">ชั้น / สังกัด</span>
                <span className="font-semibold text-neutral-900 truncate">{member.classroom}</span>

                <span className="text-neutral-500 whitespace-nowrap">วันออกบัตร</span>
                <span className="font-mono-tabular font-medium text-neutral-800 whitespace-nowrap">
                  {formatThaiDate(issueDate)}
                </span>

                <span className="text-neutral-500 whitespace-nowrap">วันหมดอายุ</span>
                <span className="font-mono-tabular font-bold text-rose-700 whitespace-nowrap">
                  {formatThaiDate(expiryDate)} <span className="font-normal text-neutral-500">(1 ปี)</span>
                </span>

                <span className="text-neutral-500 whitespace-nowrap">สถานะบัตร</span>
                <span
                  className={`font-semibold whitespace-nowrap ${
                    member.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {member.status === 'active' ? 'ใช้งานได้ปกติ' : 'ระงับสิทธิ์ชั่วคราว'}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2 border-b border-neutral-200/80 pb-1">
              <div className="text-[13.5px] font-extrabold text-neutral-900 truncate">
                {fullName}
              </div>
              <span
                className={`text-[10.5px] font-bold whitespace-nowrap shrink-0 ${
                  member.status === 'active' ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {member.status === 'active' ? 'ใช้งานได้ปกติ' : 'ระงับสิทธิ์ชั่วคราว'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] leading-snug bg-white/65 border border-neutral-200/75 rounded-lg px-2.5 py-2">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-neutral-500 shrink-0">รหัส:</span>
                <span className={`font-mono-tabular font-bold truncate ${palette.badgeText}`}>
                  {member.memberCode}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-neutral-500 shrink-0">ชั้น:</span>
                <span className="font-semibold text-neutral-900 truncate">{member.classroom}</span>
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-neutral-500 shrink-0">ออกบัตร:</span>
                <span className="font-mono-tabular font-medium text-neutral-800 whitespace-nowrap">
                  {formatThaiDate(issueDate)}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-neutral-500 shrink-0">หมดอายุ:</span>
                <span className="font-mono-tabular font-bold text-rose-700 whitespace-nowrap">
                  {formatThaiDate(expiryDate)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Barcode Strip (always high-contrast white strip for barcode scanners) */}
      <div className="relative z-10 px-3.5 pb-2.5 pt-0.5">
        <div className="bg-white/95 rounded-lg border border-neutral-200 px-2.5 py-1">
          <BarcodeSVG value={member.memberCode} height={24} />
        </div>
        {activeStyle === 'minimal-ivory' && (
          <div
            className="mt-1.5 h-1 rounded-full"
            style={{ backgroundColor: palette.accentColor }}
          />
        )}
      </div>
    </div>
  );
};
