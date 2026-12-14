import React, { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import {
  BibliographyEntry,
  BookCopy,
  BookTitle,
  LibrarySettings,
  MEMBER_CARD_BACKGROUNDS,
  MEMBER_CARD_STYLES,
  Member,
  MemberCardBgId,
  MemberCardStyleId,
  RoomBooking,
  StampRewardTier,
} from '../types/library';
import { useLibrary } from '../context/LibraryContext';
import { DEFAULT_HERO_BG, DEFAULT_OPAC_LOUNGE_BG } from '../data/defaultAssets';
import { DEVELOPER_CREDIT } from '../data/seedData';
import { BarcodeSVG } from './BarcodeSVG';
import { LibraryLogoMark } from './LibraryLogoMark';
import { StudentCardPreview } from './StudentCardPreview';
import { formatCurrency, formatThaiDate, getTodayISO } from '../utils/dateUtils';

export interface CustomBookLabelItem {
  id: string;
  callNumber: string;
  title: string;
  subtitle: string;
  shelfZone: string;
  colorHex: string;
  barcode?: string;
}

export type ReportPrintSectionKey =
  | 'overview'
  | 'circulation'
  | 'visitorsMonthly'
  | 'dewey'
  | 'classrooms'
  | 'topBooks'
  | 'topReaders'
  | 'signature';

export const REPORT_PRINT_SECTIONS: { key: ReportPrintSectionKey; label: string }[] = [
  { key: 'overview', label: 'ภาพรวมตัวเลขสำคัญ' },
  { key: 'circulation', label: 'สถิติการยืม-คืนหนังสือ' },
  { key: 'visitorsMonthly', label: 'สถิติผู้เข้าใช้บริการรายเดือน' },
  { key: 'dewey', label: 'การยืมแยกตามหมวดหมู่ดิวอี้' },
  { key: 'classrooms', label: 'ระดับชั้น / ห้องเรียนที่ยืมสูงสุด' },
  { key: 'topBooks', label: 'อันดับหนังสือยอดนิยม' },
  { key: 'topReaders', label: 'ยอดนักอ่านดีเด่น' },
  { key: 'signature', label: 'ช่องลงชื่อผู้รายงาน' },
];

export const DEFAULT_REPORT_SECTIONS: ReportPrintSectionKey[] = REPORT_PRINT_SECTIONS.map(
  (s) => s.key,
);

export type PrintPayload =
  | {
      type: 'spine-labels';
      items: { book: BookTitle; copy: BookCopy }[];
    }
  | {
      type: 'custom-barcodes';
      items: { barcode: string; caption?: string }[];
    }
  | {
      type: 'custom-book-labels';
      items: CustomBookLabelItem[];
      size?: 'sm' | 'md' | 'lg';
    }
  | {
      type: 'member-cards';
      members: Member[];
    }
  | {
      type: 'overdue-notice';
      notices: {
        member: Member;
        items: { bookTitle: string; barcode: string; dueDate: string; overdueDays: number; estimatedFine: number }[];
      }[];
    }
  | {
      type: 'circulation-slip';
      slip: {
        action: 'checkout' | 'return';
        memberName: string;
        memberCode: string;
        classroom: string;
        bookTitle: string;
        barcode: string;
        date: string;
        dueDate?: string;
        fineAmount?: number;
        stampsEarned?: number;
        stampsPerCard?: number;
      };
    }
  | {
      type: 'stamp-card';
      member: Member;
      totalEarned: number;
      redeemed: number;
      stampsPerCard: number;
      rewardTitle: string;
      rewardTiers?: StampRewardTier[];
    }
  | {
      type: 'reports-summary';
      selectedSections?: ReportPrintSectionKey[];
      report: {
        periodLabel: string;
        totalTitles: number;
        totalCopies: number;
        totalMembers: number;
        totalVisitors: number;
        totalBorrowed: number;
        totalReturned: number;
        finesCollected: number;
        circulationSummary?: {
          activeCount: number;
          overdueCount: number;
          onTimeRate: number;
          studentLoans: number;
          teacherLoans: number;
        };
        monthlyBreakdown?: {
          label: string;
          visitors: number;
          borrowed: number;
          returned: number;
        }[];
        deweyStats: { label: string; count: number }[];
        topClassrooms: { classroom: string; count: number }[];
        topBooks: { title: string; author: string; callNumber: string; count: number }[];
        topReaders: { name: string; memberCode: string; classroom: string; count: number }[];
      };
    }
  | {
      type: 'room-bookings';
      dateLabel: string;
      bookings: RoomBooking[];
    }
  | {
      type: 'bibliography-list';
      entries: BibliographyEntry[];
    };

interface PrintSheetModalProps {
  payload: PrintPayload | null;
  settings: LibrarySettings;
  onClose: () => void;
}

export const PrintSheetModal: React.FC<PrintSheetModalProps> = ({
  payload,
  settings,
  onClose,
}) => {
  const { currentUser, updateSettings } = useLibrary();
  const [cardStyle, setCardStyle] = useState<MemberCardStyleId>(
    settings.memberCardStyle || 'classic-royal',
  );
  const [cardBg, setCardBg] = useState<MemberCardBgId>(
    settings.memberCardBg || 'clean-ivory',
  );
  const [cardShowPhoto, setCardShowPhoto] = useState<boolean>(
    settings.memberCardShowPhoto ?? true,
  );
  const [reportSections, setReportSections] = useState<Set<ReportPrintSectionKey>>(
    () => new Set(DEFAULT_REPORT_SECTIONS),
  );

  useEffect(() => {
    setCardStyle(settings.memberCardStyle || 'classic-royal');
    setCardBg(settings.memberCardBg || 'clean-ivory');
    setCardShowPhoto(settings.memberCardShowPhoto ?? true);
    if (payload?.type === 'reports-summary') {
      setReportSections(
        new Set(
          payload.selectedSections && payload.selectedSections.length > 0
            ? payload.selectedSections
            : DEFAULT_REPORT_SECTIONS,
        ),
      );
    }
  }, [settings.memberCardStyle, settings.memberCardBg, settings.memberCardShowPhoto, payload]);

  if (!payload) return null;

  const toggleReportSection = (key: ReportPrintSectionKey) => {
    setReportSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const canSaveCardPreference =
    currentUser?.role === 'superadmin' || currentUser?.role === 'admin';

  const handleSelectStyle = (styleId: MemberCardStyleId) => {
    setCardStyle(styleId);
    if (canSaveCardPreference) {
      updateSettings({ memberCardStyle: styleId });
    }
  };

  const handleSelectBg = (bgId: MemberCardBgId) => {
    setCardBg(bgId);
    if (canSaveCardPreference) {
      updateSettings({ memberCardBg: bgId });
    }
  };

  const handleToggleShowPhoto = (show: boolean) => {
    setCardShowPhoto(show);
    if (canSaveCardPreference) {
      updateSettings({ memberCardShowPhoto: show });
    }
  };

  const triggerPrint = () => {
    window.print();
  };

  // Printable paper area always uses crisp light paper + dark ink
  const renderPaperContent = () => {
    if (payload.type === 'spine-labels') {
      return (
        <div>
          <div className="mb-3 pb-2 border-b border-neutral-300 flex items-center justify-between text-xs text-neutral-700">
            <div className="flex items-center gap-2">
              <LibraryLogoMark logoDataUrl={settings.logoDataUrl} sizeClass="w-7 h-7" />
              <span className="font-bold text-neutral-900">{settings.libraryName}</span>
            </div>
            <span>
              ป้ายสันปกและบาร์โค้ดหนังสือ ({payload.items.length} รายการ)
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 print:grid-cols-3 print:gap-2.5">
            {payload.items.map(({ book, copy }) => {
              const callParts = book.callNumber.split(' ');
              return (
                <div
                  key={copy.id}
                  className="print-break-inside-avoid border border-neutral-400 bg-white text-neutral-900 p-3 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-stretch gap-2.5 border-b border-neutral-200 pb-2">
                    <div className="w-16 shrink-0 border border-neutral-900 p-1.5 text-center flex flex-col justify-center bg-neutral-50">
                      <div className="text-[9px] font-semibold text-neutral-600 truncate">
                        {settings.schoolName}
                      </div>
                      <div className="font-mono-tabular text-xs font-bold text-neutral-900 leading-tight mt-0.5">
                        {callParts[0]}
                      </div>
                      {callParts.slice(1).map((p, idx) => (
                        <div
                          key={idx}
                          className="font-mono-tabular text-[11px] font-semibold text-neutral-900 leading-tight"
                        >
                          {p}
                        </div>
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-neutral-900 line-clamp-2 leading-snug">
                        {book.title}
                      </div>
                      <div className="text-[11px] text-neutral-600 mt-1 font-mono-tabular">
                        ทะเบียน: {copy.accessionNo}
                      </div>
                    </div>
                  </div>
                  <div className="pt-0.5">
                    <BarcodeSVG value={copy.barcode} height={32} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (payload.type === 'custom-barcodes') {
      return (
        <div>
          <div className="mb-3 pb-2 border-b border-neutral-300 flex items-center justify-between text-xs text-neutral-700">
            <div className="flex items-center gap-2">
              <LibraryLogoMark logoDataUrl={settings.logoDataUrl} sizeClass="w-7 h-7" />
              <span className="font-bold text-neutral-900">{settings.libraryName}</span>
            </div>
            <span>สติกเกอร์บาร์โค้ดกำหนดเลขเอง ({payload.items.length} ดวง)</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 print:grid-cols-3 print:gap-2.5">
            {payload.items.map((item) => (
              <div
                key={item.barcode}
                className="print-break-inside-avoid border border-neutral-400 bg-white text-neutral-900 p-3 flex flex-col items-center text-center gap-1.5"
              >
                <div className="text-[10px] font-semibold text-neutral-700 truncate w-full">
                  {item.caption || settings.libraryName}
                </div>
                <div className="w-full">
                  <BarcodeSVG value={item.barcode} height={34} />
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (payload.type === 'custom-book-labels') {
      const cols =
        payload.size === 'lg'
          ? 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
          : payload.size === 'sm'
            ? 'grid-cols-2 sm:grid-cols-4 print:grid-cols-4'
            : 'grid-cols-2 sm:grid-cols-3 print:grid-cols-3';

      return (
        <div>
          <div className="mb-3 pb-2 border-b border-neutral-300 flex items-center justify-between text-xs text-neutral-700">
            <div className="flex items-center gap-2">
              <LibraryLogoMark logoDataUrl={settings.logoDataUrl} sizeClass="w-7 h-7" />
              <span className="font-bold text-neutral-900">{settings.libraryName}</span>
            </div>
            <span>ชุดลาเบลหนังสือสำเร็จรูป ({payload.items.length} ดวง)</span>
          </div>
          <div className={`grid gap-3 print:gap-2.5 ${cols}`}>
            {payload.items.map((lbl) => (
              <div
                key={lbl.id}
                className="print-break-inside-avoid border border-neutral-400 bg-white text-neutral-900 overflow-hidden flex flex-col justify-between"
              >
                <div
                  className="px-2.5 py-1 text-[10px] font-bold text-white flex items-center justify-between"
                  style={{ backgroundColor: lbl.colorHex }}
                >
                  <span className="truncate">{lbl.shelfZone || settings.schoolName}</span>
                  <span className="font-mono-tabular shrink-0">{lbl.callNumber}</span>
                </div>
                <div className="p-2.5 space-y-1">
                  <div className="text-xs font-bold text-neutral-900 line-clamp-2 leading-snug">
                    {lbl.title}
                  </div>
                  {lbl.subtitle && (
                    <div className="text-[10px] text-neutral-600 truncate">{lbl.subtitle}</div>
                  )}
                </div>
                {lbl.barcode && (
                  <div className="px-2.5 pb-2">
                    <BarcodeSVG value={lbl.barcode} height={24} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (payload.type === 'member-cards') {
      return (
        <div>
          <div className="mb-4 bg-white border border-neutral-300 rounded-xl p-4 space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-neutral-800">
                ปรับแต่งบัตรประจำตัวสมาชิก ({payload.members.length} ใบ) · มีโลโก้โรงเรียนอยู่ในบัตร
              </div>
              <div className="text-[11px] text-neutral-500">
                เลือกสไตล์และภาพพื้นหลังได้ทันทีก่อนสั่งพิมพ์
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] font-semibold text-neutral-600 mb-1.5">
                  เลือกสไตล์บัตร (5 สไตล์)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MEMBER_CARD_STYLES.map((st) => {
                    const active = cardStyle === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleSelectStyle(st.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border rounded-lg cursor-pointer transition-colors ${
                          active
                            ? 'bg-neutral-900 text-white border-neutral-900'
                            : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:border-neutral-500'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: st.accentHex }}
                        />
                        <span>{st.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-neutral-600 mb-1.5">
                  เลือกภาพพื้นหลังบัตร (5 แบบ)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MEMBER_CARD_BACKGROUNDS.map((bg) => {
                    const active = cardBg === bg.id;
                    const photoThumb =
                      bg.id === 'lounge-photo'
                        ? DEFAULT_OPAC_LOUNGE_BG
                        : bg.id === 'classic-library'
                          ? DEFAULT_HERO_BG
                          : null;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => handleSelectBg(bg.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border rounded-lg cursor-pointer transition-colors ${
                          active
                            ? 'bg-neutral-900 text-white border-neutral-900'
                            : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:border-neutral-500'
                        }`}
                      >
                        {photoThumb ? (
                          <img
                            src={photoThumb}
                            alt=""
                            className="w-3.5 h-3.5 rounded-sm object-cover border border-neutral-300 shrink-0"
                          />
                        ) : (
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-neutral-300 shrink-0"
                            style={{ background: bg.previewCss }}
                          />
                        )}
                        <span>{bg.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-200">
                <div className="text-[11px] font-semibold text-neutral-600">
                  รูปถ่ายนักเรียน/สมาชิกบนบัตร (วันออกบัตร · วันหมดอายุ 1 ปี):
                </div>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleShowPhoto(true)}
                    className={`px-2.5 py-1 text-[11px] font-medium border rounded-lg cursor-pointer ${
                      cardShowPhoto
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-neutral-50 text-neutral-700 border-neutral-300'
                    }`}
                  >
                    แสดงรูปถ่ายในบัตร
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleShowPhoto(false)}
                    className={`px-2.5 py-1 text-[11px] font-medium border rounded-lg cursor-pointer ${
                      !cardShowPhoto
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-neutral-50 text-neutral-700 border-neutral-300'
                    }`}
                  >
                    ไม่แสดงรูปถ่าย
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 print:grid-cols-2 print:gap-3.5">
            {payload.members.map((m) => (
              <StudentCardPreview
                key={m.id}
                member={m}
                settings={settings}
                styleId={cardStyle}
                bgId={cardBg}
                showPhoto={cardShowPhoto}
              />
            ))}
          </div>
        </div>
      );
    }

    if (payload.type === 'overdue-notice') {
      return (
        <div className="space-y-6">
          {payload.notices.map(({ member, items }) => {
            const totalFine = items.reduce((s, i) => s + i.estimatedFine, 0);
            return (
              <div
                key={member.id}
                className="print-break-inside-avoid border border-neutral-400 bg-white text-neutral-900 p-6 space-y-4"
              >
                <div className="flex items-start justify-between border-b-2 border-neutral-800 pb-3">
                  <div className="flex items-center gap-3">
                    <LibraryLogoMark logoDataUrl={settings.logoDataUrl} sizeClass="w-11 h-11" />
                    <div>
                      <div className="text-base font-bold text-neutral-900">
                        หนังสือทวงถามการส่งคืนหนังสือห้องสมุด (เกินกำหนด)
                      </div>
                      <div className="text-xs text-neutral-700 mt-0.5">
                        {settings.libraryName} · {settings.schoolName}
                      </div>
                    </div>
                  </div>
                  <div className="text-right text-xs text-neutral-600 font-mono-tabular">
                    <div>วันที่ออกหนังสือทวงถาม</div>
                    <div className="font-semibold text-neutral-900">
                      {formatThaiDate(new Date().toISOString().slice(0, 10))}
                    </div>
                  </div>
                </div>

                <div className="text-sm text-neutral-900 space-y-1.5 bg-neutral-50 border border-neutral-200 p-3">
                  <p>
                    เรียน <span className="font-bold">{member.prefix}{member.firstName} {member.lastName}</span>
                    {' · '}ชั้น/สังกัด: <span className="font-semibold">{member.classroom}</span>
                    {' · '}รหัสสมาชิก: <span className="font-mono-tabular font-semibold">{member.memberCode}</span>
                  </p>
                  <p className="text-xs text-neutral-700">
                    ห้องสมุดขอแจ้งเตือนว่าท่านมีหนังสือที่ยืมไปเกินกำหนดส่งคืนตามรายการด้านล่าง กรุณานำหนังสือมาส่งคืนที่เคาน์เตอร์ห้องสมุดโดยเร็ว
                  </p>
                </div>

                <table className="w-full text-xs border-collapse border border-neutral-300">
                  <thead>
                    <tr className="bg-neutral-100 text-neutral-900">
                      <th className="border border-neutral-300 px-3 py-2 text-left">ชื่อหนังสือ</th>
                      <th className="border border-neutral-300 px-3 py-2 text-left">บาร์โค้ด</th>
                      <th className="border border-neutral-300 px-3 py-2 text-left">กำหนดส่ง</th>
                      <th className="border border-neutral-300 px-3 py-2 text-right">เกิน (วัน)</th>
                      <th className="border border-neutral-300 px-3 py-2 text-right">ค่าปรับโดยประมาณ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.barcode}>
                        <td className="border border-neutral-300 px-3 py-2 font-medium">{item.bookTitle}</td>
                        <td className="border border-neutral-300 px-3 py-2 font-mono-tabular">{item.barcode}</td>
                        <td className="border border-neutral-300 px-3 py-2 font-mono-tabular">
                          {formatThaiDate(item.dueDate)}
                        </td>
                        <td className="border border-neutral-300 px-3 py-2 text-right font-mono-tabular text-red-700 font-semibold">
                          {item.overdueDays}
                        </td>
                        <td className="border border-neutral-300 px-3 py-2 text-right font-mono-tabular font-semibold">
                          {formatCurrency(item.estimatedFine)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="text-neutral-600">
                    อัตราค่าปรับตามระเบียบห้องสมุด {formatCurrency(settings.finePerDay)} / วัน / เล่ม
                  </span>
                  <span className="font-bold text-neutral-900 font-mono-tabular text-sm">
                    ยอดค่าปรับรวมโดยประมาณ: {formatCurrency(totalFine)}
                  </span>
                </div>

                <div className="pt-5 border-t border-neutral-200 flex items-end justify-between text-xs text-neutral-700">
                  <div className="text-[11px] text-neutral-500 space-y-0.5">
                    <div>{DEVELOPER_CREDIT.line1}</div>
                    <div>{DEVELOPER_CREDIT.line2}</div>
                  </div>
                  <div className="text-center space-y-1">
                    <div className="pb-4">ลงชื่อ ............................................................ ผู้รายงาน</div>
                    <div className="font-semibold">( {DEVELOPER_CREDIT.name} )</div>
                    <div className="text-[11px] text-neutral-600">{DEVELOPER_CREDIT.role}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (payload.type === 'circulation-slip') {
      const { slip } = payload;
      return (
        <div className="max-w-sm mx-auto border border-neutral-400 bg-white text-neutral-900 p-5 space-y-3 print-break-inside-avoid">
          <div className="text-center border-b border-dashed border-neutral-300 pb-3">
            <div className="flex justify-center mb-1.5">
              <LibraryLogoMark logoDataUrl={settings.logoDataUrl} sizeClass="w-10 h-10" />
            </div>
            <div className="text-sm font-bold text-neutral-900">{settings.libraryName}</div>
            <div className="text-xs text-neutral-600 mt-0.5">
              {slip.action === 'checkout' ? 'ใบบันทึกการยืมหนังสือ' : 'ใบบันทึกการรับคืนหนังสือ'}
            </div>
          </div>
          <div className="text-xs space-y-1.5 text-neutral-900">
            <div className="flex justify-between">
              <span className="text-neutral-600">ผู้ทำรายการ:</span>
              <span className="font-medium">{slip.memberName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600">รหัส / ชั้น:</span>
              <span className="font-mono-tabular">
                {slip.memberCode} · {slip.classroom}
              </span>
            </div>
            <div className="border-t border-dashed border-neutral-300 my-2" />
            <div>
              <div className="text-neutral-600">ชื่อหนังสือ:</div>
              <div className="font-semibold mt-0.5">{slip.bookTitle}</div>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600">รหัสบาร์โค้ด:</span>
              <span className="font-mono-tabular">{slip.barcode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600">วันที่ทำรายการ:</span>
              <span className="font-mono-tabular">{formatThaiDate(slip.date)}</span>
            </div>
            {slip.dueDate && (
              <div className="flex justify-between font-semibold text-neutral-900">
                <span>กำหนดส่งคืน:</span>
                <span className="font-mono-tabular">{formatThaiDate(slip.dueDate)}</span>
              </div>
            )}
            {slip.fineAmount !== undefined && slip.fineAmount > 0 && (
              <div className="flex justify-between font-semibold text-red-600">
                <span>ค่าปรับค้างส่ง:</span>
                <span className="font-mono-tabular">{formatCurrency(slip.fineAmount)}</span>
              </div>
            )}
            {slip.action === 'checkout' && slip.stampsEarned !== undefined && (
              <div className="mt-2 p-2 bg-amber-50 border border-amber-300 text-amber-900 rounded text-center space-y-0.5">
                <div className="font-bold">★ ได้รับแสตมป์สะสม +1 ดวง (ยืม 1 เล่ม = 1 ดวง)</div>
                <div className="font-mono-tabular text-[11px]">
                  สะสมรวม {slip.stampsEarned} ดวง
                  {slip.stampsPerCard
                    ? ` (บัตรใบปัจจุบัน ${(slip.stampsEarned % slip.stampsPerCard) || (slip.stampsEarned > 0 ? slip.stampsPerCard : 0)}/${slip.stampsPerCard} ดวง)`
                    : ''}
                </div>
              </div>
            )}
          </div>
          <div className="pt-2 border-t border-dashed border-neutral-300 text-center text-[11px] text-neutral-600">
            กรุณาส่งคืนหนังสือตรงเวลา เพื่อสิทธิ์การยืมของเพื่อนสมาชิก
          </div>
        </div>
      );
    }

    if (payload.type === 'stamp-card') {
      const { member, totalEarned, redeemed, stampsPerCard, rewardTitle } = payload;
      const available = Math.max(0, totalEarned - redeemed);
      const currentCardProgress = available === 0 ? 0 : available % stampsPerCard || stampsPerCard;
      const readyRewards = Math.floor(available / stampsPerCard);

      return (
        <div className="max-w-xl mx-auto bg-white text-neutral-900 border-2 border-neutral-800 p-6 space-y-5 print-break-inside-avoid">
          <div className="flex items-center justify-between border-b-2 border-neutral-800 pb-3">
            <div className="flex items-center gap-3">
              <LibraryLogoMark logoDataUrl={settings.logoDataUrl} sizeClass="w-11 h-11" />
              <div>
                <div className="text-base font-bold text-neutral-900">
                  บัตรสะสมแสตมป์ยอดนักอ่าน (1 เล่ม = 1 ดวง)
                </div>
                <div className="text-xs text-neutral-600">
                  {settings.libraryName} · {settings.schoolName}
                </div>
              </div>
            </div>
            <div className="text-right text-[11px] font-mono-tabular text-neutral-600">
              <div>วันที่พิมพ์บัตร</div>
              <div className="font-semibold text-neutral-900">{formatThaiDate(getTodayISO())}</div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 bg-neutral-50 border border-neutral-300 p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              {member.photoDataUrl ? (
                <img
                  src={member.photoDataUrl}
                  alt={member.firstName}
                  className="w-12 h-14 object-cover border border-neutral-300 shrink-0"
                />
              ) : (
                <div className="w-12 h-14 border border-neutral-300 bg-white flex items-center justify-center font-bold text-sm text-neutral-700 shrink-0">
                  {member.firstName.slice(0, 2)}
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-bold text-neutral-900 truncate">
                  {member.prefix}
                  {member.firstName} {member.lastName}
                </div>
                <div className="text-xs text-neutral-600 font-mono-tabular">
                  รหัส: {member.memberCode} · ชั้น/สังกัด: {member.classroom}
                </div>
                <div className="text-[11px] text-amber-800 font-semibold mt-0.5">
                  แสตมป์คงเหลือ {available} ดวง · สะสมทั้งหมด {totalEarned} ดวง · แลกแล้ว {redeemed} ดวง
                </div>
              </div>
            </div>
            <div className="w-32 shrink-0">
              <BarcodeSVG value={member.memberCode} height={28} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-neutral-800 mb-2">
              <span>ตารางประทับตราแสตมป์ (ครบ {stampsPerCard} ดวง แลก {rewardTitle})</span>
              <span className="font-mono-tabular">
                {readyRewards > 0 ? `พร้อมแลกรางวัล ${readyRewards} สิทธิ์` : `${currentCardProgress}/${stampsPerCard} ดวง`}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2.5">
              {Array.from({ length: stampsPerCard }).map((_, idx) => {
                const filled = idx < currentCardProgress;
                return (
                  <div
                    key={idx}
                    className={`aspect-square border-2 flex flex-col items-center justify-center p-1 text-center ${
                      filled
                        ? 'border-amber-600 bg-amber-50 text-amber-800'
                        : 'border-dashed border-neutral-300 bg-white text-neutral-400'
                    }`}
                  >
                    <div className="text-lg font-bold leading-none">{filled ? '★' : idx + 1}</div>
                    <div className="text-[9px] font-semibold mt-1">
                      {filled ? 'ประทับแล้ว' : `ดวงที่ ${idx + 1}`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {payload.rewardTiers && payload.rewardTiers.length > 0 && (
            <div className="border border-neutral-300 bg-neutral-50 p-3 space-y-1.5">
              <div className="text-xs font-bold text-neutral-900">
                เกณฑ์แลกรางวัลสะสมแสตมป์
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                {payload.rewardTiers.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 bg-white border border-neutral-200 px-2.5 py-1">
                    <span className="font-bold font-mono-tabular text-amber-800">{t.stampsRequired} ดวง</span>
                    <span className="truncate text-neutral-700">{t.rewardTitle}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-neutral-300 flex items-end justify-between text-xs text-neutral-700">
            <div className="text-[11px] text-neutral-500 space-y-0.5">
              <div>{DEVELOPER_CREDIT.line1}</div>
              <div>{DEVELOPER_CREDIT.line2}</div>
            </div>
            <div className="text-center space-y-1">
              <div className="pb-4">ลงชื่อ ....................................................... บรรณารักษ์</div>
              <div className="font-semibold">( {DEVELOPER_CREDIT.name} )</div>
              <div className="text-[11px] text-neutral-600">{DEVELOPER_CREDIT.role}</div>
            </div>
          </div>
        </div>
      );
    }

    if (payload.type === 'reports-summary') {
      const { report } = payload;
      const hasSection = (key: ReportPrintSectionKey) => reportSections.has(key);
      return (
        <div className="space-y-4">
          {/* Interactive Topic Selector Toolbar (Hidden when printing) */}
          <div className="bg-white border border-neutral-300 rounded-xl p-4 space-y-2.5 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-neutral-800">
                เลือกหัวข้อที่ต้องการพิมพ์ในรายงาน ({reportSections.size}/{REPORT_PRINT_SECTIONS.length} หัวข้อ)
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setReportSections(new Set(DEFAULT_REPORT_SECTIONS))}
                  className="px-2.5 py-1 border border-neutral-300 rounded bg-neutral-50 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  เลือกทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => setReportSections(new Set(['overview', 'signature']))}
                  className="px-2.5 py-1 border border-neutral-300 rounded bg-neutral-50 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  เฉพาะสรุปย่อ
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {REPORT_PRINT_SECTIONS.map((sec) => {
                const checked = hasSection(sec.key);
                return (
                  <label
                    key={sec.key}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border cursor-pointer transition-colors ${
                      checked
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-neutral-50 text-neutral-700 border-neutral-300 hover:border-neutral-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleReportSection(sec.key)}
                      className="w-3.5 h-3.5 accent-emerald-500"
                    />
                    <span>{sec.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="bg-white text-neutral-900 border border-neutral-400 p-8 space-y-6">
            <div className="flex items-center justify-between border-b-2 border-neutral-900 pb-4">
              <div className="flex items-center gap-3">
                <LibraryLogoMark logoDataUrl={settings.logoDataUrl} sizeClass="w-12 h-12" />
                <div>
                  <h1 className="text-lg font-bold text-neutral-900">{settings.libraryName}</h1>
                  <div className="text-xs text-neutral-700">{settings.schoolName}</div>
                </div>
              </div>
              <div className="text-right text-xs text-neutral-700">
                <div className="font-bold text-sm text-neutral-900">รายงานสถิติการให้บริการห้องสมุด</div>
                <div>ช่วงเวลา: {report.periodLabel}</div>
                <div className="font-mono-tabular">วันที่พิมพ์: {formatThaiDate(getTodayISO())}</div>
              </div>
            </div>

            {hasSection('overview') && (
              <>
                <div className="grid grid-cols-4 gap-3 text-center">
                  <div className="border border-neutral-400 p-3">
                    <div className="text-[11px] text-neutral-600">ผู้เข้าใช้บริการ</div>
                    <div className="text-xl font-bold font-mono-tabular mt-1">
                      {report.totalVisitors.toLocaleString('th-TH')} คน
                    </div>
                  </div>
                  <div className="border border-neutral-400 p-3">
                    <div className="text-[11px] text-neutral-600">ยอดการยืมออก</div>
                    <div className="text-xl font-bold font-mono-tabular mt-1">
                      {report.totalBorrowed.toLocaleString('th-TH')} ครั้ง
                    </div>
                  </div>
                  <div className="border border-neutral-400 p-3">
                    <div className="text-[11px] text-neutral-600">ยอดส่งคืนเรียบร้อย</div>
                    <div className="text-xl font-bold font-mono-tabular mt-1">
                      {report.totalReturned.toLocaleString('th-TH')} ครั้ง
                    </div>
                  </div>
                  <div className="border border-neutral-400 p-3">
                    <div className="text-[11px] text-neutral-600">ค่าปรับที่จัดเก็บได้</div>
                    <div className="text-xl font-bold font-mono-tabular mt-1">
                      {formatCurrency(report.finesCollected)}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-neutral-700 border border-neutral-300 bg-neutral-50 px-4 py-2 flex justify-between font-mono-tabular">
                  <span>
                    ทรัพยากรหนังสือ: {report.totalTitles.toLocaleString('th-TH')} เรื่อง (
                    {report.totalCopies.toLocaleString('th-TH')} เล่ม)
                  </span>
                  <span>สมาชิกทั้งหมด: {report.totalMembers.toLocaleString('th-TH')} คน</span>
                </div>
              </>
            )}

            {hasSection('circulation') && report.circulationSummary && (
              <div className="space-y-2.5 print-break-inside-avoid">
                <h3 className="text-xs font-bold uppercase border-b border-neutral-400 pb-1.5">
                  สถิติการยืม-คืนหนังสือ (Circulation Summary)
                </h3>
                <div className="grid grid-cols-5 gap-2 text-center text-xs">
                  <div className="border border-neutral-300 p-2 bg-neutral-50">
                    <div className="text-[10px] text-neutral-600">กำลังยืมอยู่</div>
                    <div className="font-bold font-mono-tabular mt-0.5">
                      {report.circulationSummary.activeCount.toLocaleString('th-TH')} เล่ม
                    </div>
                  </div>
                  <div className="border border-neutral-300 p-2 bg-neutral-50">
                    <div className="text-[10px] text-neutral-600">เกินกำหนดส่ง</div>
                    <div className="font-bold font-mono-tabular text-red-700 mt-0.5">
                      {report.circulationSummary.overdueCount.toLocaleString('th-TH')} เล่ม
                    </div>
                  </div>
                  <div className="border border-neutral-300 p-2 bg-neutral-50">
                    <div className="text-[10px] text-neutral-600">คืนตรงเวลา</div>
                    <div className="font-bold font-mono-tabular text-emerald-700 mt-0.5">
                      {report.circulationSummary.onTimeRate}%
                    </div>
                  </div>
                  <div className="border border-neutral-300 p-2 bg-neutral-50">
                    <div className="text-[10px] text-neutral-600">นักเรียนยืม</div>
                    <div className="font-bold font-mono-tabular mt-0.5">
                      {report.circulationSummary.studentLoans.toLocaleString('th-TH')} ครั้ง
                    </div>
                  </div>
                  <div className="border border-neutral-300 p-2 bg-neutral-50">
                    <div className="text-[10px] text-neutral-600">ครู/บุคลากรยืม</div>
                    <div className="font-bold font-mono-tabular mt-0.5">
                      {report.circulationSummary.teacherLoans.toLocaleString('th-TH')} ครั้ง
                    </div>
                  </div>
                </div>
              </div>
            )}

            {hasSection('visitorsMonthly') &&
              report.monthlyBreakdown &&
              report.monthlyBreakdown.length > 0 && (
                <div className="space-y-2 print-break-inside-avoid">
                  <h3 className="text-xs font-bold uppercase border-b border-neutral-400 pb-1.5">
                    สถิติผู้เข้าใช้บริการและยืม-คืนรายเดือน
                  </h3>
                  <table className="w-full text-xs border border-neutral-300">
                    <thead>
                      <tr className="bg-neutral-100 border-b border-neutral-300">
                        <th className="py-1.5 px-2.5 text-left">เดือน</th>
                        <th className="py-1.5 px-2.5 text-right">ผู้เข้าใช้บริการ (คน)</th>
                        <th className="py-1.5 px-2.5 text-right">ยอดยืมออก (เล่ม)</th>
                        <th className="py-1.5 px-2.5 text-right">ยอดรับคืน (เล่ม)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {report.monthlyBreakdown.map((m) => (
                        <tr key={m.label}>
                          <td className="py-1.5 px-2.5">{m.label}</td>
                          <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                            {m.visitors.toLocaleString('th-TH')}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                            {m.borrowed.toLocaleString('th-TH')}
                          </td>
                          <td className="py-1.5 px-2.5 text-right font-mono-tabular">
                            {m.returned.toLocaleString('th-TH')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

            {(hasSection('dewey') ||
              hasSection('classrooms') ||
              hasSection('topBooks') ||
              hasSection('topReaders')) && (
              <div className="grid grid-cols-2 gap-6">
                {hasSection('dewey') && (
                  <div>
                    <h3 className="text-xs font-bold uppercase border-b border-neutral-400 pb-1.5 mb-2">
                      สถิติการยืมแยกตามหมวดหมู่ดิวอี้
                    </h3>
                    <table className="w-full text-xs border border-neutral-300">
                      <thead>
                        <tr className="bg-neutral-100 border-b border-neutral-300">
                          <th className="py-1.5 px-2.5 text-left">หมวดหมู่</th>
                          <th className="py-1.5 px-2.5 text-right">จำนวนครั้ง</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {report.deweyStats.length === 0 ? (
                          <tr>
                            <td colSpan={2} className="p-3 text-center text-neutral-500">
                              ไม่มีข้อมูล
                            </td>
                          </tr>
                        ) : (
                          report.deweyStats.map((d) => (
                            <tr key={d.label}>
                              <td className="py-1.5 px-2.5">{d.label}</td>
                              <td className="py-1.5 px-2.5 text-right font-mono-tabular">{d.count}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {hasSection('classrooms') && (
                  <div>
                    <h3 className="text-xs font-bold uppercase border-b border-neutral-400 pb-1.5 mb-2">
                      ระดับชั้น / ห้องเรียนที่ยืมสูงสุด
                    </h3>
                    <table className="w-full text-xs border border-neutral-300">
                      <thead>
                        <tr className="bg-neutral-100 border-b border-neutral-300">
                          <th className="py-1.5 px-2.5 text-left">ชั้นเรียน</th>
                          <th className="py-1.5 px-2.5 text-right">จำนวนครั้ง</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {report.topClassrooms.length === 0 ? (
                          <tr>
                            <td colSpan={2} className="p-3 text-center text-neutral-500">
                              ไม่มีข้อมูล
                            </td>
                          </tr>
                        ) : (
                          report.topClassrooms.map((c) => (
                            <tr key={c.classroom}>
                              <td className="py-1.5 px-2.5">{c.classroom}</td>
                              <td className="py-1.5 px-2.5 text-right font-mono-tabular">{c.count}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {hasSection('topBooks') && (
                  <div>
                    <h3 className="text-xs font-bold uppercase border-b border-neutral-400 pb-1.5 mb-2">
                      อันดับหนังสือยอดนิยม
                    </h3>
                    <table className="w-full text-xs border border-neutral-300">
                      <thead>
                        <tr className="bg-neutral-100 border-b border-neutral-300">
                          <th className="py-1.5 px-2.5 text-left">ชื่อหนังสือ</th>
                          <th className="py-1.5 px-2.5 text-right">ครั้ง</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {report.topBooks.map((b, i) => (
                          <tr key={i}>
                            <td className="py-1.5 px-2.5">
                              {i + 1}. {b.title}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular">{b.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {hasSection('topReaders') && (
                  <div>
                    <h3 className="text-xs font-bold uppercase border-b border-neutral-400 pb-1.5 mb-2">
                      ยอดนักอ่านดีเด่น (Top Readers)
                    </h3>
                    <table className="w-full text-xs border border-neutral-300">
                      <thead>
                        <tr className="bg-neutral-100 border-b border-neutral-300">
                          <th className="py-1.5 px-2.5 text-left">ชื่อ-สกุล (ชั้น)</th>
                          <th className="py-1.5 px-2.5 text-right">เล่ม</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {report.topReaders.map((r, i) => (
                          <tr key={i}>
                            <td className="py-1.5 px-2.5">
                              {i + 1}. {r.name} ({r.classroom})
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono-tabular">{r.count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {hasSection('signature') && (
              <div className="pt-6 border-t border-neutral-300 flex items-end justify-between text-xs text-neutral-700">
                <div className="text-[11px] text-neutral-500 space-y-0.5">
                  <div>{DEVELOPER_CREDIT.line1}</div>
                  <div>{DEVELOPER_CREDIT.line2}</div>
                </div>
                <div className="text-center space-y-1">
                  <div className="pb-5">ลงชื่อ ............................................................ ผู้รายงาน</div>
                  <div className="font-semibold">( {DEVELOPER_CREDIT.name} )</div>
                  <div className="text-[11px] text-neutral-600">{DEVELOPER_CREDIT.role}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    if (payload.type === 'bibliography-list') {
      return (
        <div className="bg-white text-neutral-900 border border-neutral-400 p-8 space-y-6">
          <div className="flex items-center justify-between border-b-2 border-neutral-900 pb-4">
            <div className="flex items-center gap-3">
              <LibraryLogoMark logoDataUrl={settings.logoDataUrl} sizeClass="w-12 h-12" />
              <div>
                <h1 className="text-lg font-bold text-neutral-900">{settings.libraryName}</h1>
                <div className="text-xs text-neutral-700">{settings.schoolName}</div>
              </div>
            </div>
            <div className="text-right text-xs text-neutral-700">
              <div className="font-bold text-sm text-neutral-900">รายการบรรณานุกรม (APA 7th Edition)</div>
              <div>จำนวนทั้งหมด {payload.entries.length} รายการ</div>
              <div className="font-mono-tabular">วันที่พิมพ์: {formatThaiDate(getTodayISO())}</div>
            </div>
          </div>

          <div className="space-y-3 text-sm leading-relaxed">
            {payload.entries.map((item) => (
              <div
                key={item.id}
                className="pl-8 -indent-8 border-b border-neutral-200 pb-2.5 text-neutral-900"
              >
                <div>
                  {item.referenceParts.map((part, idx) =>
                    part.italic ? (
                      <em key={idx} className="italic">
                        {part.text}
                      </em>
                    ) : (
                      <span key={idx}>{part.text}</span>
                    ),
                  )}
                </div>
                <div className="text-[11px] text-neutral-600 mt-1 pl-0 indent-0">
                  อ้างอิงในเนื้อหา: {item.inTextParenthetical} · แบบแทรกในประโยค: {item.inTextNarrative}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-6 border-t border-neutral-300 flex items-end justify-between text-xs text-neutral-700">
            <div className="text-[11px] text-neutral-500 space-y-0.5">
              <div>{DEVELOPER_CREDIT.line1}</div>
              <div>{DEVELOPER_CREDIT.line2}</div>
            </div>
            <div className="text-center space-y-1">
              <div className="pb-5">ลงชื่อ ............................................................ ผู้จัดทำบรรณานุกรม</div>
              <div className="font-semibold">( {DEVELOPER_CREDIT.name} )</div>
              <div className="text-[11px] text-neutral-600">{DEVELOPER_CREDIT.role}</div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="bg-white text-neutral-900 border border-neutral-400 p-8 space-y-5">
        <div className="flex items-center justify-between border-b-2 border-neutral-900 pb-3">
          <div className="flex items-center gap-3">
            <LibraryLogoMark logoDataUrl={settings.logoDataUrl} sizeClass="w-11 h-11" />
            <div>
              <h1 className="text-base font-bold">{settings.libraryName}</h1>
              <div className="text-xs text-neutral-600">{settings.schoolName}</div>
            </div>
          </div>
          <div className="text-right text-xs">
            <div className="font-bold text-sm">ตารางการใช้และจองห้องเรียนห้องสมุด</div>
            <div>ช่วงข้อมูล: {payload.dateLabel}</div>
          </div>
        </div>

        <table className="w-full text-xs border border-neutral-400">
          <thead>
            <tr className="bg-neutral-100 border-b border-neutral-400">
              <th className="py-2 px-2.5 text-left">วันที่</th>
              <th className="py-2 px-2.5 text-left">คาบเรียน</th>
              <th className="py-2 px-2.5 text-left">ห้อง / พื้นที่</th>
              <th className="py-2 px-2.5 text-left">ครูผู้จอง</th>
              <th className="py-2 px-2.5 text-left">ชั้น / วิชา</th>
              <th className="py-2 px-2.5 text-right">คน</th>
              <th className="py-2 px-2.5 text-center">สถานะ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-300">
            {payload.bookings.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-center text-neutral-500">
                  ไม่มีรายการจอง
                </td>
              </tr>
            ) : (
              payload.bookings.map((b) => (
                <tr key={b.id}>
                  <td className="py-2 px-2.5 font-mono-tabular">{formatThaiDate(b.bookingDate)}</td>
                  <td className="py-2 px-2.5">{b.periodLabel}</td>
                  <td className="py-2 px-2.5 font-medium">{b.roomName}</td>
                  <td className="py-2 px-2.5">{b.teacherName}</td>
                  <td className="py-2 px-2.5">
                    {b.classroom} · {b.subject}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono-tabular">{b.studentCount}</td>
                  <td className="py-2 px-2.5 text-center">
                    {b.status === 'confirmed'
                      ? 'ยืนยันแล้ว'
                      : b.status === 'completed'
                        ? 'เสร็จสิ้น'
                        : 'ยกเลิก'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="pt-5 border-t border-neutral-300 flex items-end justify-between text-xs text-neutral-700">
          <div className="text-[11px] text-neutral-500 space-y-0.5">
            <div>{DEVELOPER_CREDIT.line1}</div>
            <div>{DEVELOPER_CREDIT.line2}</div>
          </div>
          <div className="text-center space-y-1">
            <div className="pb-4">ลงชื่อ ............................................................ ผู้รายงาน</div>
            <div className="font-semibold">( {DEVELOPER_CREDIT.name} )</div>
            <div className="text-[11px] text-neutral-600">{DEVELOPER_CREDIT.role}</div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 no-print">
        <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-4xl max-h-[90vh] flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 bg-[var(--surface-elevated)] border-b border-[var(--border)]">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink)]">ตัวอย่างเอกสารก่อนสั่งพิมพ์ (A4)</h2>
              <p className="text-xs text-[var(--ink-muted)]">
                กดปุ่มสั่งพิมพ์หรือใช้ Ctrl+P / Cmd+P เพื่อพิมพ์ลงกระดาษขาวหรือบันทึกเป็น PDF
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={triggerPrint}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>สั่งพิมพ์เอกสาร</span>
              </button>
              <button
                onClick={onClose}
                className="p-2 text-[var(--ink-muted)] hover:text-[var(--ink)] border border-[var(--border)] bg-[var(--surface)] cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-6 overflow-y-auto flex-1 bg-neutral-200">{renderPaperContent()}</div>
        </div>
      </div>

      <div className="print-only">{renderPaperContent()}</div>
    </>
  );
};
