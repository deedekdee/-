import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Barcode,
  BookCheck,
  BookOpen,
  CheckCircle2,
  Image,
  Printer,
  RotateCcw,
  ScanBarcode,
  Star,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEFAULT_SELF_SERVICE_BG, resolveLibraryAssetUrl } from '../data/defaultAssets';
import { DEVELOPER_CREDIT } from '../data/seedData';
import { formatCurrency, formatThaiDate, getTodayISO } from '../utils/dateUtils';
import { HeaderBgModal } from './HeaderBgModal';
import { PrintPayload } from './PrintSheetModal';
import { ThemePicker } from './ThemePicker';

interface SelfServiceKioskViewProps {
  onOpenPrint: (payload: PrintPayload) => void;
  onExitKiosk?: () => void;
  exitLabel?: string;
}

interface KioskReceipt {
  ok: boolean;
  action: 'checkout' | 'return';
  headline: string;
  detail: string;
  slip?: {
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

export const SelfServiceKioskView: React.FC<SelfServiceKioskViewProps> = ({
  onOpenPrint,
  onExitKiosk,
  exitLabel = 'กลับหน้าหลัก',
}) => {
  const { db, selfCheckoutBook, selfReturnBook, notify } = useLibrary();

  const [mode, setMode] = useState<'checkout' | 'return'>('checkout');
  const [memberInput, setMemberInput] = useState('');
  const [bookBarcodeInput, setBookBarcodeInput] = useState('');
  const [receipt, setReceipt] = useState<KioskReceipt | null>(null);
  const [bgModalOpen, setBgModalOpen] = useState(false);

  const memberRef = useRef<HTMLInputElement>(null);
  const bookRef = useRef<HTMLInputElement>(null);

  const matchedMember = useMemo(() => {
    const key = memberInput.trim().toUpperCase();
    if (!key) return null;
    return db.members.find((m) => m.id === memberInput.trim() || m.memberCode.toUpperCase() === key) ?? null;
  }, [db.members, memberInput]);

  const memberStats = useMemo(() => {
    if (!matchedMember) return null;
    const activeLoans = db.loans.filter((l) => l.memberId === matchedMember.id && l.status === 'active');
    const maxBooks =
      matchedMember.role === 'teacher' ? db.settings.teacherMaxBooks : db.settings.studentMaxBooks;
    const unpaidFine = db.fines
      .filter((f) => f.memberId === matchedMember.id && f.status === 'unpaid')
      .reduce((sum, f) => sum + (f.amount - f.paidAmount), 0);
    const totalLoansCount = db.loans.filter((l) => l.memberId === matchedMember.id).length;
    const totalStampsEarned = Math.max(matchedMember.stampsEarned ?? 0, totalLoansCount);
    const redeemed = matchedMember.stampsRedeemed ?? 0;
    const availableStamps = Math.max(0, totalStampsEarned - redeemed);
    const stampsPerCard = Math.max(1, db.settings.stampsPerCard ?? 10);
    const cardStamps =
      availableStamps === 0 ? 0 : availableStamps % stampsPerCard || stampsPerCard;
    return { activeLoans, maxBooks, unpaidFine, availableStamps, stampsPerCard, cardStamps };
  }, [db.loans, db.fines, db.settings, matchedMember]);

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberInput.trim()) {
      memberRef.current?.focus();
      notify('warning', 'กรุณาสแกนหรือกรอกรหัสสมาชิกก่อน');
      return;
    }
    if (!bookBarcodeInput.trim()) {
      bookRef.current?.focus();
      return;
    }

    const res = selfCheckoutBook(memberInput.trim(), bookBarcodeInput.trim());
    if (res.ok && res.loan && res.book && res.copy && matchedMember) {
      const mName = `${matchedMember.prefix}${matchedMember.firstName} ${matchedMember.lastName}`;
      const stampsPerCard = Math.max(1, db.settings.stampsPerCard ?? 10);
      const earnedNow = res.newStampsTotal;
      setReceipt({
        ok: true,
        action: 'checkout',
        headline: `ยืมหนังสือสำเร็จ: ${res.book.title}`,
        detail: `กำหนดส่งคืนวันที่ ${formatThaiDate(res.loan.dueDate)} · บาร์โค้ด ${res.copy.barcode}${
          earnedNow !== undefined
            ? ` · ได้รับแสตมป์สะสม +1 ดวง (รวม ${earnedNow} ดวง)`
            : ''
        }`,
        slip: {
          action: 'checkout',
          memberName: mName,
          memberCode: matchedMember.memberCode,
          classroom: matchedMember.classroom,
          bookTitle: res.book.title,
          barcode: res.copy.barcode,
          date: getTodayISO(),
          dueDate: res.loan.dueDate,
          stampsEarned: earnedNow,
          stampsPerCard,
        },
      });
      notify(
        'success',
        'ยืมหนังสือด้วยตนเองสำเร็จ (+1 แสตมป์)',
        `${res.book.title}${earnedNow !== undefined ? ` · สะสม ${earnedNow} ดวง` : ''}`,
      );
      setBookBarcodeInput('');
      bookRef.current?.focus();
    } else {
      setReceipt({
        ok: false,
        action: 'checkout',
        headline: 'ไม่สามารถทำรายการยืมได้',
        detail: res.message,
      });
      notify('error', 'ไม่สามารถยืมได้', res.message);
    }
  };

  const handleReturnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = bookBarcodeInput.trim();
    if (!code) return;

    const copy = db.copies.find(
      (c) => c.barcode.toUpperCase() === code.toUpperCase() || c.accessionNo.toUpperCase() === code.toUpperCase(),
    );
    const activeLoan = copy ? db.loans.find((l) => l.copyId === copy.id && l.status === 'active') : undefined;
    const borrower = activeLoan ? db.members.find((m) => m.id === activeLoan.memberId) : undefined;
    const book = copy ? db.books.find((b) => b.id === copy.bookId) : undefined;

    const res = selfReturnBook(code);
    if (res.ok) {
      let detail = 'นำหนังสือวางที่ชั้นรับคืนหน้าเคาน์เตอร์เรียบร้อย';
      if (res.fine) {
        detail = `ส่งคืนเกินกำหนด · มีค่าปรับ ${formatCurrency(res.fine.amount)} (ติดต่อบรรณารักษ์เพื่อชำระ)`;
      } else if (res.readyReservation) {
        detail = `หนังสือเล่มนี้มีผู้จองคิวต่อ (${res.readyReservation.member.prefix}${res.readyReservation.member.firstName}) กรุณาวางที่ช่องหนังสือจอง`;
      }
      setReceipt({
        ok: true,
        action: 'return',
        headline: res.message,
        detail,
        slip:
          copy && book && borrower
            ? {
                action: 'return',
                memberName: `${borrower.prefix}${borrower.firstName} ${borrower.lastName}`,
                memberCode: borrower.memberCode,
                classroom: borrower.classroom,
                bookTitle: book.title,
                barcode: copy.barcode,
                date: getTodayISO(),
                fineAmount: res.fine?.amount,
              }
            : undefined,
      });
      notify('success', res.message);
      setBookBarcodeInput('');
      bookRef.current?.focus();
    } else {
      setReceipt({
        ok: false,
        action: 'return',
        headline: 'ไม่สามารถรับคืนได้',
        detail: res.message,
      });
      notify('error', 'ไม่สามารถคืนหนังสือได้', res.message);
    }
  };

  const handleResetNextUser = () => {
    setMemberInput('');
    setBookBarcodeInput('');
    setReceipt(null);
    if (mode === 'checkout') {
      setTimeout(() => memberRef.current?.focus(), 40);
    } else {
      setTimeout(() => bookRef.current?.focus(), 40);
    }
  };

  const bgImageUrl = resolveLibraryAssetUrl(
    db.settings.selfServiceBgDataUrl,
    DEFAULT_SELF_SERVICE_BG,
  );

  const innerContent = (
    <div className="relative z-10 space-y-6 max-w-5xl mx-auto">
      {!onExitKiosk && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="bg-white/92 backdrop-blur-md border border-white/95 rounded-2xl px-5 py-3 shadow-md">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
              ตู้บริการยืม-คืนหนังสือด้วยตนเอง (Self-Service Kiosk)
            </h1>
            <p className="text-xs sm:text-sm text-[#334155] mt-0.5 font-medium">
              นักเรียนและครูสามารถสแกนรหัสสมาชิกและบาร์โค้ดหนังสือเพื่อยืมหรือคืนด้วยตนเองได้ทันที
            </p>
          </div>

          <button
            type="button"
            onClick={() => setBgModalOpen(true)}
            className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white/95 hover:bg-white border border-[#CBD5E1] text-[#0F172A] theme-control shadow-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Image className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>เปลี่ยนภาพพื้นหลัง</span>
          </button>
        </div>
      )}

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            setMode('checkout');
            setReceipt(null);
            setBookBarcodeInput('');
            setTimeout(() => memberRef.current?.focus(), 40);
          }}
          className={`py-4 px-5 border-2 theme-card flex items-center justify-center gap-3 text-base sm:text-lg font-bold shadow-md transition-colors cursor-pointer ${
            mode === 'checkout'
              ? 'bg-[var(--primary)] border-[var(--primary)] text-white'
              : 'bg-[var(--surface)]/95 backdrop-blur-md border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)]'
          }`}
        >
          <BookCheck className="w-6 h-6" />
          <span>ยืมหนังสือด้วยตนเอง</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('return');
            setReceipt(null);
            setBookBarcodeInput('');
            setTimeout(() => bookRef.current?.focus(), 40);
          }}
          className={`py-4 px-5 border-2 theme-card flex items-center justify-center gap-3 text-base sm:text-lg font-bold shadow-md transition-colors cursor-pointer ${
            mode === 'return'
              ? 'bg-[#10B981] border-[#10B981] text-white'
              : 'bg-[var(--surface)]/95 backdrop-blur-md border-[var(--border)] text-[var(--ink)] hover:border-[#10B981]'
          }`}
        >
          <RotateCcw className="w-6 h-6" />
          <span>คืนหนังสือด้วยตนเอง</span>
        </button>
      </div>

      {/* Main Kiosk Workspace */}
      {mode === 'checkout' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Step 1: Member Card */}
          <div className="lg:col-span-5 bg-[var(--surface)]/95 backdrop-blur-md border border-[var(--border)] theme-card p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
                <UserCheck className="w-4 h-4 text-[var(--primary)]" />
                <span>ขั้นที่ 1: รหัสสมาชิกผู้ยืม</span>
              </div>
              {memberInput && (
                <button
                  type="button"
                  onClick={handleResetNextUser}
                  className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] underline cursor-pointer"
                >
                  เปลี่ยนคน
                </button>
              )}
            </div>

            <div className="relative">
              <Barcode className="w-5 h-5 text-[var(--primary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={memberRef}
                type="text"
                autoFocus
                value={memberInput}
                onChange={(e) => setMemberInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matchedMember) {
                    e.preventDefault();
                    bookRef.current?.focus();
                  }
                }}
                placeholder="สแกน/พิมพ์รหัสสมาชิก เช่น BWS-69001"
                className="w-full pl-11 pr-3 py-3.5 text-lg font-bold font-mono-tabular bg-[var(--input-bg)] border-2 border-[var(--border)] text-[var(--ink)] theme-control focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            {matchedMember && memberStats ? (
              <div className="p-4 bg-[var(--background)] border border-[var(--border)] theme-control flex items-center gap-3.5">
                {matchedMember.photoDataUrl ? (
                  <img
                    src={matchedMember.photoDataUrl}
                    alt={matchedMember.firstName}
                    className="w-14 h-14 object-cover border border-[var(--border)] shrink-0"
                  />
                ) : (
                  <div className="w-14 h-14 bg-[var(--primary)]/15 text-[var(--primary)] font-bold flex items-center justify-center shrink-0">
                    {matchedMember.firstName.slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-sm font-bold text-[var(--ink)] truncate">
                    {matchedMember.prefix}
                    {matchedMember.firstName} {matchedMember.lastName}
                  </div>
                  <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                    {matchedMember.memberCode} · {matchedMember.classroom}
                  </div>
                  <div className="text-xs tabular-nums">
                    ยืมอยู่{' '}
                    <span className="font-semibold text-[var(--primary)]">
                      {memberStats.activeLoans.length}/{memberStats.maxBooks}
                    </span>{' '}
                    เล่ม
                    {memberStats.unpaidFine > 0 && (
                      <span className="text-[#EF4444] font-semibold ml-2">
                        · ค้างค่าปรับ {formatCurrency(memberStats.unpaidFine)}
                      </span>
                    )}
                  </div>
                  <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 bg-amber-500/15 border border-amber-500/35 text-[11px] font-semibold text-amber-500 font-mono-tabular">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                    <span>
                      แสตมป์สะสม: {memberStats.availableStamps} ดวง ({memberStats.cardStamps}/
                      {memberStats.stampsPerCard})
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-[var(--background)] border border-[var(--border)] theme-control text-xs text-[var(--ink-muted)] text-center">
                {memberInput.trim()
                  ? 'ไม่พบข้อมูลสมาชิก กรุณาตรวจสอบรหัสอีกครั้ง'
                  : 'กรุณาสแกนบัตรประจำตัวนักเรียน / ครู เพื่อตรวจสอบสิทธิ์'}
              </div>
            )}
          </div>

          {/* Step 2: Book Barcode */}
          <form
            onSubmit={handleCheckoutSubmit}
            className="lg:col-span-7 bg-[var(--surface)]/95 backdrop-blur-md border border-[var(--border)] theme-card p-5 shadow-lg flex flex-col justify-between space-y-4"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3 font-semibold text-[var(--ink)]">
                <ScanBarcode className="w-4 h-4 text-[var(--primary)]" />
                <span>ขั้นที่ 2: สแกนบาร์โค้ดหนังสือที่ต้องการยืม</span>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Barcode className="w-6 h-6 text-[var(--primary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    ref={bookRef}
                    type="text"
                    value={bookBarcodeInput}
                    onChange={(e) => setBookBarcodeInput(e.target.value)}
                    placeholder="สแกน/พิมพ์บาร์โค้ดหนังสือ เช่น BK-500-001"
                    className="w-full pl-12 pr-4 py-4 text-xl font-bold font-mono-tabular bg-[var(--input-bg)] border-2 border-[var(--border)] text-[var(--ink)] theme-control focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!memberInput.trim() || !bookBarcodeInput.trim()}
                  className="px-7 py-4 text-base font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white theme-control disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ยืนยันยืมหนังสือ
                </button>
              </div>
            </div>

            {receipt && receipt.action === 'checkout' && (
              <div
                className={`p-4 border-2 theme-control space-y-2 ${
                  receipt.ok
                    ? 'border-[#10B981] bg-[#10B981]/10'
                    : 'border-[#EF4444] bg-[#EF4444]/10'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {receipt.ok ? (
                    <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-[#EF4444] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[var(--ink)]">{receipt.headline}</div>
                    <div className="text-xs text-[var(--ink-secondary)] mt-0.5">{receipt.detail}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  {receipt.slip && (
                    <button
                      type="button"
                      onClick={() => onOpenPrint({ type: 'circulation-slip', slip: receipt.slip! })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] theme-control cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>พิมพ์สลิปยืมหนังสือ</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetNextUser}
                    className="px-3 py-1.5 text-xs font-medium bg-[var(--primary)] text-white theme-control cursor-pointer"
                  >
                    เสร็จสิ้น / ผู้ใช้คนถัดไป
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>
      ) : (
        /* Self-Return Tab */
        <form
          onSubmit={handleReturnSubmit}
          className="bg-[var(--surface)]/95 backdrop-blur-md border border-[var(--border)] theme-card p-6 shadow-lg space-y-5"
        >
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3 font-semibold text-[var(--ink)]">
            <RotateCcw className="w-5 h-5 text-[#10B981]" />
            <span>สแกนบาร์โค้ดหนังสือเพื่อส่งคืนด้วยตนเอง (ไม่ต้องกรอกรหัสสมาชิก)</span>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Barcode className="w-7 h-7 text-[#10B981] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                ref={bookRef}
                type="text"
                autoFocus
                value={bookBarcodeInput}
                onChange={(e) => setBookBarcodeInput(e.target.value)}
                placeholder="สแกนบาร์โค้ดหนังสือที่ต้องการคืน เช่น BK-500-001"
                className="w-full pl-14 pr-4 py-4 text-xl sm:text-2xl font-bold font-mono-tabular bg-[var(--input-bg)] border-2 border-[var(--border)] text-[var(--ink)] theme-control focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <button
              type="submit"
              disabled={!bookBarcodeInput.trim()}
              className="px-8 py-4 text-base font-bold bg-[#10B981] hover:bg-[#059669] text-white theme-control disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              ยืนยันคืนหนังสือ
            </button>
          </div>

          {receipt && receipt.action === 'return' && (
            <div
              className={`p-4 border-2 theme-control space-y-2 ${
                receipt.ok
                  ? 'border-[#10B981] bg-[#10B981]/10'
                  : 'border-[#EF4444] bg-[#EF4444]/10'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {receipt.ok ? (
                  <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-5 h-5 text-[#EF4444] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-[var(--ink)]">{receipt.headline}</div>
                  <div className="text-xs text-[var(--ink-secondary)] mt-0.5">{receipt.detail}</div>
                </div>
              </div>
              {receipt.slip && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenPrint({ type: 'circulation-slip', slip: receipt.slip! })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--ink)] hover:border-[#10B981] theme-control cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>พิมพ์ใบรับคืนหนังสือ</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </form>
      )}
    </div>
  );

  if (!onExitKiosk) {
    return (
      <>
        <div className="relative overflow-hidden border border-[var(--border)] bg-[#EFF6FF] theme-card p-5 sm:p-8 min-h-[540px]">
          <img
            src={bgImageUrl}
            alt="บรรยากาศตู้บริการยืม-คืนหนังสือด้วยตนเอง"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/15 to-black/30" />
          {innerContent}
        </div>
        <HeaderBgModal
          isOpen={bgModalOpen}
          onClose={() => setBgModalOpen(false)}
          target="self-service"
        />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--background)] text-[var(--ink)]">
      <header className="shrink-0 bg-[var(--surface)] border-b border-[var(--border)] px-5 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {db.settings.logoDataUrl ? (
            <img
              src={db.settings.logoDataUrl}
              alt="โลโก้ห้องสมุด"
              className="w-8 h-8 object-contain shrink-0"
            />
          ) : (
            <div className="w-8 h-8 bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
          )}
          <div className="text-sm sm:text-base font-extrabold text-[var(--ink)] whitespace-nowrap truncate">
            {db.settings.libraryName} · ระบบยืม-คืนด้วยตนเอง
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setBgModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] theme-control whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Image className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span className="hidden sm:inline">เปลี่ยนภาพพื้นหลัง</span>
          </button>
          <ThemePicker compact />
          <button
            onClick={onExitKiosk}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] theme-control whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{exitLabel}</span>
          </button>
        </div>
      </header>

      <main className="relative flex-1 p-5 sm:p-8 overflow-y-auto bg-[#EFF6FF]">
        <img
          src={bgImageUrl}
          alt="บรรยากาศตู้บริการยืม-คืนหนังสือด้วยตนเอง"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/15 to-black/30" />
        {innerContent}
      </main>

      <footer className="px-5 py-3 border-t border-[var(--border)] bg-[var(--surface)] text-center text-xs text-[var(--ink-muted)] space-y-0.5">
        <div>{DEVELOPER_CREDIT.line1}</div>
        <div>{DEVELOPER_CREDIT.line2}</div>
      </footer>

      <HeaderBgModal
        isOpen={bgModalOpen}
        onClose={() => setBgModalOpen(false)}
        target="self-service"
      />
    </div>
  );
};
