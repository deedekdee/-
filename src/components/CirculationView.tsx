import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  BookOpen,
  CheckCircle2,
  Image,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Star,
  UserCheck,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEFAULT_CIRCULATION_BG, resolveLibraryAssetUrl } from '../data/defaultAssets';
import { formatCurrency, formatThaiDate, getOverdueDays, getTodayISO } from '../utils/dateUtils';
import { HeaderBgModal } from './HeaderBgModal';
import { PrintPayload } from './PrintSheetModal';

interface CirculationViewProps {
  onOpenPrint: (payload: PrintPayload) => void;
}

export const CirculationView: React.FC<CirculationViewProps> = ({ onOpenPrint }) => {
  const { db, checkoutBook, returnBook, renewLoan, payFine, notify } = useLibrary();

  const [mode, setMode] = useState<'checkout' | 'return'>('checkout');
  const [memberInput, setMemberInput] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [bookBarcodeInput, setBookBarcodeInput] = useState('');
  const [returnBarcodeInput, setReturnBarcodeInput] = useState('');
  const [loanFilter, setLoanFilter] = useState<'all' | 'overdue' | 'due_today'>('all');
  const [loanSearch, setLoanSearch] = useState('');
  const [bgModalOpen, setBgModalOpen] = useState(false);

  const [lastTransaction, setLastTransaction] = useState<{
    action: 'checkout' | 'return';
    memberName: string;
    memberCode: string;
    classroom: string;
    bookTitle: string;
    barcode: string;
    date: string;
    dueDate?: string;
    fineId?: string;
    fineAmount?: number;
    holdAlert?: string;
    stampsEarned?: number;
    stampsPerCard?: number;
  } | null>(null);

  const bookInputRef = useRef<HTMLInputElement>(null);
  const returnInputRef = useRef<HTMLInputElement>(null);
  const today = getTodayISO();

  const selectedMember = useMemo(
    () => db.members.find((m) => m.id === selectedMemberId) ?? null,
    [db.members, selectedMemberId],
  );

  const memberMatches = useMemo(() => {
    const q = memberInput.trim().toLowerCase();
    if (!q || selectedMember) return [];
    return db.members
      .filter(
        (m) =>
          m.memberCode.toLowerCase().includes(q) ||
          m.firstName.toLowerCase().includes(q) ||
          m.lastName.toLowerCase().includes(q) ||
          m.classroom.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [db.members, memberInput, selectedMember]);

  const sampleAvailableCopies = useMemo(() => {
    const bookMap = new Map(db.books.map((b) => [b.id, b]));
    return db.copies
      .filter((c) => c.status === 'available')
      .slice(0, 4)
      .map((c) => ({ copy: c, book: bookMap.get(c.bookId) }));
  }, [db.copies, db.books]);

  const sampleBorrowedCopies = useMemo(() => {
    const bookMap = new Map(db.books.map((b) => [b.id, b]));
    return db.copies
      .filter((c) => c.status === 'borrowed')
      .slice(0, 4)
      .map((c) => ({ copy: c, book: bookMap.get(c.bookId) }));
  }, [db.copies, db.books]);

  const memberDetails = useMemo(() => {
    if (!selectedMember) return null;
    const activeLoans = db.loans.filter(
      (l) => l.memberId === selectedMember.id && l.status === 'active',
    );
    const unpaidFines = db.fines.filter(
      (f) => f.memberId === selectedMember.id && f.status === 'unpaid',
    );
    const readyHolds = db.reservations.filter(
      (r) => r.memberId === selectedMember.id && r.status === 'ready',
    );
    const maxBooks =
      selectedMember.role === 'teacher' ? db.settings.teacherMaxBooks : db.settings.studentMaxBooks;
    const unpaidTotal = unpaidFines.reduce((sum, f) => sum + (f.amount - f.paidAmount), 0);
    const totalLoansCount = db.loans.filter((l) => l.memberId === selectedMember.id).length;
    const totalStampsEarned = Math.max(selectedMember.stampsEarned ?? 0, totalLoansCount);
    const stampsRedeemed = selectedMember.stampsRedeemed ?? 0;
    const availableStamps = Math.max(0, totalStampsEarned - stampsRedeemed);
    const stampsPerCard = Math.max(1, db.settings.stampsPerCard ?? 10);
    const cardStamps =
      availableStamps === 0 ? 0 : availableStamps % stampsPerCard || stampsPerCard;

    return {
      activeLoans,
      unpaidFines,
      readyHolds,
      maxBooks,
      unpaidTotal,
      totalStampsEarned,
      availableStamps,
      stampsPerCard,
      cardStamps,
    };
  }, [selectedMember, db]);

  const handleSelectMemberByInput = (e: React.FormEvent) => {
    e.preventDefault();
    const q = memberInput.trim().toLowerCase();
    if (!q) return;
    const exact = db.members.find((m) => m.memberCode.toLowerCase() === q);
    const target = exact ?? memberMatches[0];
    if (target) {
      setSelectedMemberId(target.id);
      setMemberInput(`${target.memberCode} — ${target.prefix}${target.firstName} ${target.lastName}`);
      window.setTimeout(() => bookInputRef.current?.focus(), 40);
    } else {
      notify('error', 'ไม่พบสมาชิก', `ไม่พบรหัสหรือชื่อ "${memberInput}" ในทะเบียน`);
    }
  };

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember) {
      notify('warning', 'กรุณาเลือกสมาชิกก่อนสแกนหนังสือ');
      return;
    }
    if (!bookBarcodeInput.trim()) return;

    const res = checkoutBook(selectedMember.id, bookBarcodeInput.trim());
    if (res.ok && res.loan && res.book && res.copy) {
      const stampsPerCard = Math.max(1, db.settings.stampsPerCard ?? 10);
      const earnedNow = res.newStampsTotal;
      notify(
        'success',
        res.message,
        `กำหนดส่งคืน ${formatThaiDate(res.loan.dueDate)}${
          earnedNow !== undefined ? ` · แสตมป์สะสมรวม ${earnedNow} ดวง` : ''
        }`,
      );
      setLastTransaction({
        action: 'checkout',
        memberName: `${selectedMember.prefix}${selectedMember.firstName} ${selectedMember.lastName}`,
        memberCode: selectedMember.memberCode,
        classroom: selectedMember.classroom,
        bookTitle: res.book.title,
        barcode: res.copy.barcode,
        date: today,
        dueDate: res.loan.dueDate,
        stampsEarned: earnedNow,
        stampsPerCard,
      });
      setBookBarcodeInput('');
      bookInputRef.current?.focus();
    } else {
      notify('error', 'ไม่สามารถทำรายการยืมได้', res.message);
    }
  };

  const handleReturnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = returnBarcodeInput.trim();
    if (!code) return;

    const res = returnBook(code);
    if (res.ok && res.loan) {
      const member = db.members.find((m) => m.id === res.loan!.memberId);
      const book = db.books.find((b) => b.id === res.loan!.bookId);
      const copy = db.copies.find((c) => c.id === res.loan!.copyId);

      const holdAlert = res.readyReservation
        ? `หนังสือติดจองสำหรับ ${res.readyReservation.member.prefix}${res.readyReservation.member.firstName} ${res.readyReservation.member.lastName} (${res.readyReservation.member.classroom})`
        : undefined;

      if (holdAlert) {
        notify('warning', 'รับคืนสำเร็จ — พบคิวจองหนังสือ', holdAlert);
      } else if (res.fine) {
        notify(
          'warning',
          'รับคืนสำเร็จ — มีค่าปรับค้างส่ง',
          `${formatCurrency(res.fine.amount)} (${res.fine.overdueDays} วัน)`,
        );
      } else {
        notify('success', res.message);
      }

      setLastTransaction({
        action: 'return',
        memberName: member ? `${member.prefix}${member.firstName} ${member.lastName}` : '-',
        memberCode: member?.memberCode ?? '-',
        classroom: member?.classroom ?? '-',
        bookTitle: book?.title ?? code,
        barcode: copy?.barcode ?? code,
        date: today,
        fineId: res.fine?.id,
        fineAmount: res.fine?.amount,
        holdAlert,
      });
      setReturnBarcodeInput('');
      returnInputRef.current?.focus();
    } else {
      notify('error', 'ไม่สามารถรับคืนได้', res.message);
    }
  };

  const handleRenew = (loanId: string) => {
    const res = renewLoan(loanId);
    if (res.ok) notify('success', 'ต่ออายุการยืมสำเร็จ', res.message);
    else notify('error', 'ไม่สามารถต่ออายุได้', res.message);
  };

  const handlePayImmediateFine = (fineId: string) => {
    const res = payFine(fineId);
    if (res.ok) {
      notify('success', 'รับชำระค่าปรับเรียบร้อย');
      setLastTransaction((prev) => (prev ? { ...prev, fineId: undefined, fineAmount: 0 } : prev));
    } else {
      notify('error', res.message);
    }
  };

  const filteredActiveLoans = useMemo(() => {
    const q = loanSearch.trim().toLowerCase();
    const memberMap = new Map(db.members.map((m) => [m.id, m]));
    const bookMap = new Map(db.books.map((b) => [b.id, b]));
    const copyMap = new Map(db.copies.map((c) => [c.id, c]));

    return db.loans
      .filter((l) => l.status === 'active')
      .filter((l) => {
        if (loanFilter === 'overdue') return getOverdueDays(l.dueDate) > 0;
        if (loanFilter === 'due_today') return l.dueDate === today;
        return true;
      })
      .map((loan) => ({
        loan,
        member: memberMap.get(loan.memberId),
        book: bookMap.get(loan.bookId),
        copy: copyMap.get(loan.copyId),
        overdueDays: getOverdueDays(loan.dueDate),
      }))
      .filter(({ member, book, copy }) => {
        if (!q) return true;
        return (
          book?.title.toLowerCase().includes(q) ||
          copy?.barcode.toLowerCase().includes(q) ||
          member?.memberCode.toLowerCase().includes(q) ||
          `${member?.firstName} ${member?.lastName}`.toLowerCase().includes(q) ||
          member?.classroom.toLowerCase().includes(q)
        );
      });
  }, [db, loanFilter, loanSearch, today]);

  const bgImageUrl = resolveLibraryAssetUrl(
    db.settings.circulationBgDataUrl,
    DEFAULT_CIRCULATION_BG,
  );

  return (
    <div className="space-y-6">
      {/* Scenic Modern Circulation Stage with Backdrop Image */}
      <section className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-[#EFF6FF] p-4 sm:p-6 space-y-5 shadow-md">
        <img
          src={bgImageUrl}
          alt="ภาพพื้นหลังเคาน์เตอร์ยืม-คืนห้องสมุดสมัยใหม่"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-900/25 via-sky-950/15 to-slate-900/35" />

        {/* Bright, Modern Frosted Header & Mode Switcher */}
        <div className="relative z-10 rounded-2xl border border-white/90 bg-white/92 backdrop-blur-md p-4 sm:p-5 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-slate-900">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              เคาน์เตอร์ยืม-คืนด่วน (สแกนบาร์โค้ด)
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              รองรับเครื่องยิงบาร์โค้ด USB กด Enter เพื่อประมวลผลทันที · สะสมแสตมป์อัตโนมัติทุกการยืม
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            <div className="inline-flex p-1.5 rounded-xl bg-sky-50/90 border border-sky-200 shadow-xs gap-1">
              <button
                type="button"
                onClick={() => {
                  setMode('checkout');
                  setLastTransaction(null);
                }}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'checkout'
                    ? 'bg-[#0284C7] text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#0284C7] hover:bg-white'
                }`}
              >
                โหมดยืมหนังสือ
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('return');
                  setLastTransaction(null);
                  window.setTimeout(() => returnInputRef.current?.focus(), 40);
                }}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'return'
                    ? 'bg-[#059669] text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#059669] hover:bg-white'
                }`}
              >
                โหมดรับคืนหนังสือ
              </button>
            </div>

            <button
              type="button"
              onClick={() => setBgModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-white hover:bg-sky-50 border border-slate-300 text-slate-800 shadow-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Image className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>เปลี่ยนภาพพื้นหลัง</span>
            </button>
          </div>
        </div>

        <div className="relative z-10">
          {mode === 'checkout' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Box 1: Bright Sky Member Scanner Box */}
              <div className="lg:col-span-5 rounded-2xl border-2 border-white/90 bg-gradient-to-b from-[#EFF6FF]/95 via-[#F8FAFC]/95 to-white/95 backdrop-blur-md p-6 space-y-4 shadow-xl text-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-[#0284C7] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  1
                </span>
                <h2 className="text-base font-extrabold text-slate-900">
                  สแกนบัตรหรือเลือกสมาชิก
                </h2>
              </div>
              {selectedMember && (
                <button
                  onClick={() => {
                    setSelectedMemberId(null);
                    setMemberInput('');
                  }}
                  className="text-xs font-semibold text-[#0284C7] hover:underline cursor-pointer whitespace-nowrap"
                >
                  เปลี่ยนผู้ยืม
                </button>
              )}
            </div>

            <form onSubmit={handleSelectMemberByInput} className="relative">
              <div className="bg-white rounded-xl border-2 border-[#0284C7]/45 focus-within:border-[#0284C7] shadow-sm p-1 flex gap-2 transition-colors">
                <div className="relative flex-1 flex items-center">
                  <Search className="w-4 h-4 text-[#0284C7] ml-2.5 shrink-0" />
                  <input
                    type="text"
                    value={memberInput}
                    onChange={(e) => {
                      setMemberInput(e.target.value);
                      if (selectedMemberId) setSelectedMemberId(null);
                    }}
                    placeholder="สแกนบาร์โค้ดสมาชิก (เช่น BWS-69001) หรือพิมพ์ชื่อ..."
                    className="w-full px-2.5 py-2 text-sm bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs sm:text-sm font-bold bg-[#0284C7] hover:bg-[#0369A1] text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  เลือก
                </button>
              </div>

              {memberMatches.length > 0 && (
                <div className="absolute z-20 left-0 right-0 mt-1.5 bg-white border border-sky-200 rounded-xl divide-y divide-slate-100 shadow-xl overflow-hidden">
                  {memberMatches.map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => {
                        setSelectedMemberId(m.id);
                        setMemberInput(`${m.memberCode} — ${m.prefix}${m.firstName} ${m.lastName}`);
                        window.setTimeout(() => bookInputRef.current?.focus(), 40);
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-sky-50 flex items-center justify-between text-sm cursor-pointer"
                    >
                      <span className="text-slate-900 font-medium">
                        {m.prefix}
                        {m.firstName} {m.lastName}{' '}
                        <span className="text-xs text-slate-500 ml-1">{m.classroom}</span>
                      </span>
                      <span className="font-mono-tabular text-xs font-bold text-[#0284C7]">
                        {m.memberCode}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </form>

            {!selectedMember && (
              <div className="pt-1">
                <div className="text-xs font-medium text-slate-500 mb-2">
                  เลือกด่วนเพื่อทดสอบเคาน์เตอร์:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {db.members.slice(0, 4).map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => {
                        setSelectedMemberId(m.id);
                        setMemberInput(`${m.memberCode} — ${m.prefix}${m.firstName} ${m.lastName}`);
                        window.setTimeout(() => bookInputRef.current?.focus(), 40);
                      }}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-sky-200 text-slate-700 hover:border-[#0284C7] hover:text-[#0284C7] hover:bg-sky-50 transition-colors cursor-pointer"
                    >
                      {m.memberCode} · {m.firstName} ({m.classroom})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedMember && memberDetails && (
              <div className="border-t border-sky-200 pt-4 space-y-3">
                <div className="bg-white rounded-xl border border-sky-200 p-3.5 flex items-start justify-between gap-3 shadow-xs">
                  <div>
                    <div className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-[#059669]" />
                      <span>
                        {selectedMember.prefix}
                        {selectedMember.firstName} {selectedMember.lastName}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1 font-mono-tabular">
                      {selectedMember.memberCode} · {selectedMember.classroom}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-medium text-slate-500">สิทธิ์ยืม</div>
                    <div className="text-base font-extrabold font-mono-tabular text-[#059669]">
                      {memberDetails.activeLoans.length} / {memberDetails.maxBooks} เล่ม
                    </div>
                  </div>
                </div>

                {/* Member Stamp Balance Bar */}
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-amber-700 font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
                    <span>แสตมป์สะสม (1 เล่ม = 1 ดวง)</span>
                  </div>
                  <div className="font-mono-tabular font-bold text-slate-900">
                    คงเหลือ {memberDetails.availableStamps} ดวง ({memberDetails.cardStamps}/
                    {memberDetails.stampsPerCard})
                  </div>
                </div>

                {memberDetails.unpaidTotal > 0 && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      สมาชิกมียอดค่าปรับค้างชำระ {formatCurrency(memberDetails.unpaidTotal)} กรุณาชำระก่อนยืม
                    </span>
                  </div>
                )}

                {memberDetails.readyHolds.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-800">
                    มีหนังสือที่จองไว้พร้อมรับ {memberDetails.readyHolds.length} รายการ
                  </div>
                )}

                <div>
                  <div className="text-xs font-semibold text-slate-600 mb-2">
                    รายการที่กำลังยืมอยู่ ({memberDetails.activeLoans.length})
                  </div>
                  {memberDetails.activeLoans.length === 0 ? (
                    <div className="text-xs text-slate-500 py-2">ยังไม่มีรายการค้างส่ง</div>
                  ) : (
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
                      {memberDetails.activeLoans.map((loan) => {
                        const book = db.books.find((b) => b.id === loan.bookId);
                        const copy = db.copies.find((c) => c.id === loan.copyId);
                        const overdue = getOverdueDays(loan.dueDate);
                        return (
                          <div key={loan.id} className="p-2.5 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">{book?.title}</div>
                              <div className="text-slate-500 font-mono-tabular">
                                {copy?.barcode} · ส่ง {formatThaiDate(loan.dueDate)}
                                {overdue > 0 && (
                                  <span className="text-rose-600 ml-1.5 font-semibold">
                                    (เกิน {overdue} วัน)
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRenew(loan.id)}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 hover:border-[#0284C7] hover:text-[#0284C7] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              ต่ออายุ
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Box 2: Bright Standout Book Checkout Scanner Box (OPAC Style) */}
          <div className="lg:col-span-7 relative overflow-hidden rounded-2xl border-2 border-white/90 bg-gradient-to-br from-[#EFF6FF]/95 via-[#F8FAFC]/95 to-[#ECFDF5]/95 backdrop-blur-md p-6 space-y-5 shadow-xl text-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-[#0284C7] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    สแกนบาร์โค้ดตัวเล่มเพื่อยืมออก
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    ยิงบาร์โค้ดจากปกในหรือสันปกหนังสือ ระบบจะกำหนดวันส่งคืนและเพิ่มแสตมป์ให้อัตโนมัติ
                  </p>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleCheckoutSubmit}
              className="bg-white rounded-2xl border-2 border-[#0284C7]/50 focus-within:border-[#0284C7] shadow-lg shadow-sky-900/5 p-1.5 sm:p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 transition-colors"
            >
              <div className="relative flex-1 flex items-center">
                <Barcode className="w-5 h-5 text-[#0284C7] ml-3 shrink-0" />
                <input
                  ref={bookInputRef}
                  type="text"
                  value={bookBarcodeInput}
                  onChange={(e) => setBookBarcodeInput(e.target.value)}
                  disabled={!selectedMember}
                  placeholder={
                    selectedMember
                      ? 'สแกนบาร์โค้ดหนังสือ (เช่น BK-2569-0002) แล้วกด Enter...'
                      : 'กรุณาเลือกสมาชิกในขั้นตอนที่ 1 ก่อน'
                  }
                  className="w-full px-3 py-2.5 text-sm sm:text-base font-mono-tabular bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-50"
                />
              </div>
              <button
                type="submit"
                disabled={!selectedMember || !bookBarcodeInput.trim()}
                className="px-6 py-3 rounded-xl text-sm font-bold bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-sm disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                ยืนยันการยืม
              </button>
            </form>

            <div>
              <div className="text-xs font-semibold text-slate-600 mb-2">
                บาร์โค้ดหนังสือพร้อมให้ยืม (คลิกเพื่อเลือก):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {sampleAvailableCopies.map(({ copy, book }) => (
                  <button
                    type="button"
                    key={copy.id}
                    disabled={!selectedMember}
                    onClick={() => {
                      setBookBarcodeInput(copy.barcode);
                      bookInputRef.current?.focus();
                    }}
                    className="p-3 rounded-xl text-left border border-slate-200 bg-white hover:border-[#0284C7] hover:shadow-xs disabled:opacity-45 transition-all cursor-pointer"
                  >
                    <div className="text-xs font-mono-tabular font-bold text-[#0284C7]">
                      {copy.barcode}
                    </div>
                    <div className="text-xs font-semibold text-slate-800 truncate mt-0.5">
                      {book?.title}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {lastTransaction && lastTransaction.action === 'checkout' && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <div className="font-bold text-slate-900">
                      ยืมสำเร็จ: {lastTransaction.bookTitle}
                    </div>
                    <div className="text-xs text-slate-600 font-mono-tabular mt-0.5">
                      {lastTransaction.barcode} · ผู้ยืม {lastTransaction.memberName} · กำหนดส่ง{' '}
                      <span className="text-slate-900 font-bold">
                        {formatThaiDate(lastTransaction.dueDate)}
                      </span>
                    </div>
                    {lastTransaction.stampsEarned !== undefined && (
                      <div className="inline-flex items-center gap-1.5 mt-1.5 px-2.5 py-0.5 rounded-lg bg-amber-100 border border-amber-300 text-xs font-bold text-amber-800">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-600" />
                        <span>
                          ได้รับแสตมป์สะสม +1 ดวง (สะสมรวม {lastTransaction.stampsEarned} ดวง)
                        </span>
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onOpenPrint({
                      type: 'circulation-slip',
                      slip: {
                        action: 'checkout',
                        memberName: lastTransaction.memberName,
                        memberCode: lastTransaction.memberCode,
                        classroom: lastTransaction.classroom,
                        bookTitle: lastTransaction.bookTitle,
                        barcode: lastTransaction.barcode,
                        date: lastTransaction.date,
                        dueDate: lastTransaction.dueDate,
                        stampsEarned: lastTransaction.stampsEarned,
                        stampsPerCard: lastTransaction.stampsPerCard,
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:border-[#0284C7] hover:text-[#0284C7] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์สลิป</span>
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border-2 border-white/90 bg-gradient-to-br from-[#ECFDF5]/95 via-[#F0F9FF]/95 to-white/95 backdrop-blur-md p-6 sm:p-7 space-y-5 shadow-xl text-slate-900">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              สแกนบาร์โค้ดหนังสือเพื่อรับคืน
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              ระบบจะตรวจสอบชื่อผู้ยืม คำนวณค่าปรับค้างส่ง และแจ้งเตือนคิวจองให้อัตโนมัติ
            </p>
          </div>

          <form
            onSubmit={handleReturnSubmit}
            className="max-w-2xl bg-white rounded-2xl border-2 border-[#10B981]/50 focus-within:border-[#059669] shadow-lg shadow-emerald-900/5 p-1.5 sm:p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 transition-colors"
          >
            <div className="relative flex-1 flex items-center">
              <Barcode className="w-5 h-5 text-[#059669] ml-3 shrink-0" />
              <input
                ref={returnInputRef}
                type="text"
                value={returnBarcodeInput}
                onChange={(e) => setReturnBarcodeInput(e.target.value)}
                placeholder="ยิงบาร์โค้ดหนังสือที่นำมาคืน (เช่น BK-2569-0003) แล้วกด Enter..."
                className="w-full px-3 py-2.5 text-sm sm:text-base font-mono-tabular bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!returnBarcodeInput.trim()}
              className="px-6 py-3 rounded-xl text-sm font-bold bg-[#059669] hover:bg-[#047857] text-white shadow-sm disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              รับคืนหนังสือ
            </button>
          </form>

          {sampleBorrowedCopies.length > 0 && (
            <div>
              <div className="text-xs font-semibold text-slate-600 mb-2">
                เล่มที่กำลังถูกยืมในระบบ (คลิกเพื่อเลือก):
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {sampleBorrowedCopies.map(({ copy, book }) => (
                  <button
                    type="button"
                    key={copy.id}
                    onClick={() => {
                      setReturnBarcodeInput(copy.barcode);
                      returnInputRef.current?.focus();
                    }}
                    className="p-3 rounded-xl text-left border border-slate-200 bg-white hover:border-[#059669] hover:shadow-xs transition-all cursor-pointer"
                  >
                    <div className="text-xs font-mono-tabular font-bold text-[#059669]">
                      {copy.barcode}
                    </div>
                    <div className="text-xs font-semibold text-slate-800 truncate mt-0.5">
                      {book?.title}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {lastTransaction && lastTransaction.action === 'return' && (
            <div className="rounded-xl border border-emerald-300 bg-white p-4 space-y-3 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      รับคืนเรียบร้อย: {lastTransaction.bookTitle}
                    </div>
                    <div className="text-xs text-slate-600 font-mono-tabular mt-0.5">
                      {lastTransaction.barcode} · ผู้ส่งคืน {lastTransaction.memberName} (
                      {lastTransaction.classroom})
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {lastTransaction.fineId && lastTransaction.fineAmount && lastTransaction.fineAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => handlePayImmediateFine(lastTransaction.fineId!)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#EF4444] text-white hover:bg-[#DC2626] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      รับชำระค่าปรับทันที ({formatCurrency(lastTransaction.fineAmount)})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPrint({
                        type: 'circulation-slip',
                        slip: {
                          action: 'return',
                          memberName: lastTransaction.memberName,
                          memberCode: lastTransaction.memberCode,
                          classroom: lastTransaction.classroom,
                          bookTitle: lastTransaction.bookTitle,
                          barcode: lastTransaction.barcode,
                          date: lastTransaction.date,
                          fineAmount: lastTransaction.fineAmount,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-50 border border-slate-300 text-slate-800 hover:border-[#0284C7] hover:text-[#0284C7] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>พิมพ์ใบรับคืน</span>
                  </button>
                </div>
              </div>

              {lastTransaction.holdAlert && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                  แจ้งเตือนคิวจอง: {lastTransaction.holdAlert} — กรุณาแยกเล่มนี้ไว้ที่ชั้นรอรับ
                </div>
              )}
            </div>
          )}
        </div>
      )}
        </div>
      </section>

      {/* Active Loans Directory */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold text-[var(--ink)]">
              รายการหนังสือที่กำลังถูกยืมทั้งหมด ({filteredActiveLoans.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex p-0.5 bg-[var(--background)] border border-[var(--border)]">
              <button
                onClick={() => setLoanFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  loanFilter === 'all'
                    ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                ทั้งหมด
              </button>
              <button
                onClick={() => setLoanFilter('due_today')}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  loanFilter === 'due_today'
                    ? 'bg-[var(--surface-elevated)] text-[#F59E0B]'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                ครบกำหนดวันนี้
              </button>
              <button
                onClick={() => setLoanFilter('overdue')}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  loanFilter === 'overdue'
                    ? 'bg-[var(--surface-elevated)] text-[#EF4444]'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                เกินกำหนด
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={loanSearch}
                onChange={(e) => setLoanSearch(e.target.value)}
                placeholder="ค้นหาผู้ยืม, ห้อง, บาร์โค้ด..."
                className="pl-8 pr-3 py-1.5 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)] w-52"
              />
            </div>
          </div>
        </div>

        {filteredActiveLoans.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--ink-muted)]">
            ไม่พบรายการที่ตรงตามเงื่อนไข
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--background)]/60 text-xs text-[var(--ink-muted)]">
                  <th className="py-2.5 px-4 text-left font-medium">บาร์โค้ด</th>
                  <th className="py-2.5 px-4 text-left font-medium">ชื่อหนังสือ</th>
                  <th className="py-2.5 px-4 text-left font-medium">ผู้ยืม · ชั้น/สังกัด</th>
                  <th className="py-2.5 px-4 text-left font-medium">วันที่ยืม</th>
                  <th className="py-2.5 px-4 text-left font-medium">กำหนดส่งคืน</th>
                  <th className="py-2.5 px-4 text-right font-medium">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filteredActiveLoans.map(({ loan, member, book, copy, overdueDays }) => (
                  <tr key={loan.id} className="hover:bg-[var(--surface-elevated)]/60">
                    <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-[var(--primary)]">
                      {copy?.barcode}
                    </td>
                    <td className="py-3 px-4 font-medium text-[var(--ink)] max-w-[260px] truncate">
                      {book?.title}
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[var(--ink)]">
                        {member ? `${member.prefix}${member.firstName} ${member.lastName}` : '-'}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                        {member?.memberCode} · {member?.classroom}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--ink-muted)] font-mono-tabular">
                      {formatThaiDate(loan.borrowedAt)}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-tabular">
                      <span
                        className={
                          overdueDays > 0
                            ? 'text-[#EF4444] font-semibold'
                            : loan.dueDate === today
                              ? 'text-[#F59E0B] font-semibold'
                              : 'text-[var(--ink-secondary)]'
                        }
                      >
                        {formatThaiDate(loan.dueDate)}
                        {overdueDays > 0 && ` (เกิน ${overdueDays} วัน)`}
                        {overdueDays === 0 && loan.dueDate === today && ' (วันนี้)'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleRenew(loan.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>ต่ออายุ</span>
                        </button>
                        {copy && (
                          <button
                            onClick={() => {
                              const res = returnBook(copy.barcode);
                              if (res.ok) notify('success', res.message);
                              else notify('error', res.message);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>รับคืน</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <HeaderBgModal
        isOpen={bgModalOpen}
        onClose={() => setBgModalOpen(false)}
        target="circulation"
      />
    </div>
  );
};
