import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookCheck,
  BookmarkCheck,
  Clock,
  ClockAlert,
  Image,
  Printer,
  RotateCcw,
  UserCheck,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEFAULT_HERO_BG, resolveLibraryAssetUrl } from '../data/defaultAssets';
import { NavSection } from '../types/library';
import {
  formatCurrency,
  formatThaiDate,
  formatThaiMonthYear,
  getOverdueDays,
  getTodayISO,
} from '../utils/dateUtils';
import { PrintPayload } from './PrintSheetModal';

interface DashboardViewProps {
  onNavigate: (section: NavSection) => void;
  onOpenPrint: (payload: PrintPayload) => void;
  onOpenHeaderBgModal?: () => void;
}



export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onOpenPrint,
  onOpenHeaderBgModal,
}) => {
  const { db, currentUser, returnBook, notify } = useLibrary();
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const today = getTodayISO();
  const canManageAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'admin';

  const liveClockText = useMemo(() => {
    return now.toLocaleTimeString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  }, [now]);

  const liveThaiFullDate = useMemo(() => {
    return now.toLocaleDateString('th-TH', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }, [now]);

  const stats = useMemo(() => {
    const totalTitles = db.books.length;
    const totalCopies = db.copies.length;
    const availableCopies = db.copies.filter((c) => c.status === 'available').length;
    const activeLoans = db.loans.filter((l) => l.status === 'active');
    const overdueLoans = activeLoans.filter((l) => getOverdueDays(l.dueDate) > 0);
    const dueTodayLoans = activeLoans.filter((l) => l.dueDate === today);
    const unpaidFinesTotal = db.fines
      .filter((f) => f.status === 'unpaid')
      .reduce((sum, f) => sum + (f.amount - f.paidAmount), 0);
    const readyHolds = db.reservations.filter((r) => r.status === 'ready');
    const todayVisitors = db.visitors
      .filter((v) => v.date === today)
      .reduce((sum, v) => sum + v.count, 0);
    const totalVisitors = db.visitors.reduce((sum, v) => sum + v.count, 0);

    return {
      totalTitles,
      totalCopies,
      availableCopies,
      activeLoans,
      overdueLoans,
      dueTodayLoans,
      unpaidFinesTotal,
      readyHolds,
      todayVisitors,
      totalVisitors,
    };
  }, [db, today]);

  const posterShelf = useMemo(() => {
    const prioritized = [
      ...db.books.filter((b) => b.spotlightTag === 'recommended'),
      ...db.books.filter((b) => b.spotlightTag === 'new'),
      ...db.books.filter((b) => !b.spotlightTag),
    ];
    return prioritized.slice(0, 8).map((book) => {
      const copies = db.copies.filter((c) => c.bookId === book.id);
      const available = copies.filter((c) => c.status === 'available').length;
      return { book, total: copies.length, available };
    });
  }, [db.books, db.copies]);

  const monthlySeries = useMemo(() => {
    const months: string[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months.push(ym);
    }

    return months.map((ym) => {
      const borrowed = db.loans.filter((l) => l.borrowedAt.startsWith(ym)).length;
      const returned = db.loans.filter((l) => l.returnedAt && l.returnedAt.startsWith(ym)).length;
      const visitors = db.visitors
        .filter((v) => v.date.startsWith(ym))
        .reduce((s, v) => s + v.count, 0);
      return {
        ym,
        label: formatThaiMonthYear(ym),
        borrowed,
        returned,
        visitors,
      };
    });
  }, [db.loans, db.visitors]);

  const maxMonthlyValue = Math.max(
    1,
    ...monthlySeries.map((m) => Math.max(m.borrowed, m.returned)),
  );

  const priorityWatchlist = useMemo(() => {
    return [...stats.overdueLoans, ...stats.dueTodayLoans]
      .slice(0, 6)
      .map((loan) => {
        const member = db.members.find((m) => m.id === loan.memberId);
        const book = db.books.find((b) => b.id === loan.bookId);
        const copy = db.copies.find((c) => c.id === loan.copyId);
        const overdueDays = getOverdueDays(loan.dueDate);
        const estimatedFine =
          Math.max(0, overdueDays - db.settings.graceDays) * db.settings.finePerDay;
        return { loan, member, book, copy, overdueDays, estimatedFine };
      });
  }, [stats.overdueLoans, stats.dueTodayLoans, db]);

  const handleQuickReturn = (barcode: string) => {
    const res = returnBook(barcode);
    if (res.ok) {
      if (res.readyReservation) {
        notify(
          'warning',
          res.message,
          `มีผู้จองคิว: ${res.readyReservation.member.prefix}${res.readyReservation.member.firstName}`,
        );
      } else if (res.fine) {
        notify('warning', res.message, `มีค่าปรับ ${formatCurrency(res.fine.amount)}`);
      } else {
        notify('success', res.message);
      }
    } else {
      notify('error', 'ไม่สามารถรับคืนได้', res.message);
    }
  };

  const handlePrintAllOverdue = () => {
    if (stats.overdueLoans.length === 0) return;
    const byMember = new Map<
      string,
      { bookTitle: string; barcode: string; dueDate: string; overdueDays: number; estimatedFine: number }[]
    >();

    for (const loan of stats.overdueLoans) {
      const book = db.books.find((b) => b.id === loan.bookId);
      const copy = db.copies.find((c) => c.id === loan.copyId);
      const overdueDays = getOverdueDays(loan.dueDate);
      const estimatedFine =
        Math.max(0, overdueDays - db.settings.graceDays) * db.settings.finePerDay;
      const list = byMember.get(loan.memberId) ?? [];
      list.push({
        bookTitle: book?.title ?? '-',
        barcode: copy?.barcode ?? '-',
        dueDate: loan.dueDate,
        overdueDays,
        estimatedFine,
      });
      byMember.set(loan.memberId, list);
    }

    const notices = Array.from(byMember.entries())
      .map(([memberId, items]) => {
        const member = db.members.find((m) => m.id === memberId);
        return member ? { member, items } : null;
      })
      .filter((n): n is NonNullable<typeof n> => n !== null);

    onOpenPrint({ type: 'overdue-notice', notices });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <section className="relative overflow-hidden border border-[var(--border)] bg-[#0F172A] theme-card min-h-[300px] sm:min-h-[336px] flex flex-col justify-between p-6 sm:px-8 sm:py-7">
          <img
            src={resolveLibraryAssetUrl(db.settings.headerBgDataUrl, DEFAULT_HERO_BG)}
            alt="บรรยากาศห้องสมุดโรงเรียน"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/40 to-black/15" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/25" />

          {/* Top Row: Unboxed Crisp White Library Title + BG Button */}
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {db.settings.logoDataUrl && (
                  <img
                    src={db.settings.logoDataUrl}
                    alt="โลโก้ห้องสมุด"
                    className="w-10 h-10 object-contain bg-white/95 border border-white/80 rounded-xl p-0.5 shrink-0 shadow-md"
                  />
                )}
                <div className="text-xs sm:text-sm font-bold text-[#f3f5fa] tracking-wide truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]">
                  {db.settings.schoolName}
                </div>
              </div>
              <h1
                className="text-2xl sm:text-4xl lg:text-[46px] font-black text-white tracking-tight leading-tight whitespace-nowrap truncate drop-shadow-[0_3px_12px_rgba(0,0,0,0.85)]"
                title={db.settings.libraryName}
              >
                {db.settings.libraryName}
              </h1>
              <p className="text-xs sm:text-sm text-[#e5e9f3] font-medium truncate drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
                ศูนย์บริหารทรัพยากรสารสนเทศครบวงจร นำเข้าหนังสือไม่จำกัดจำนวน พร้อมระบบจองห้องเรียนและยืม-คืนด้วยตนเอง
              </p>
            </div>

            {canManageAdmin && onOpenHeaderBgModal && (
              <button
                type="button"
                onClick={onOpenHeaderBgModal}
                className="self-start inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-white/95 hover:bg-white border border-[#CBD5E1] text-[#0F172A] theme-control shadow-md backdrop-blur-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Image className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span className="text-[#0F172A]">เปลี่ยนภาพพื้นหลัง Header</span>
              </button>
            )}
          </div>

          {/* Bottom Strip inside Hero: Left Action Buttons + Bottom-Right Real-time Clock & Date */}
          <div className="relative z-10 pt-6 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                onClick={() => onNavigate('circulation')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white theme-control shadow-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookCheck className="w-4 h-4" />
                <span>เริ่มยืม-คืนด่วน</span>
              </button>
              <button
                onClick={() => onNavigate('visitors')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold bg-white/95 hover:bg-white border border-[#CBD5E1] text-[#0F172A] theme-control shadow-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-[var(--primary)]" />
                <span className="text-[#0F172A]">นับผู้เข้าใช้ ({stats.todayVisitors})</span>
              </button>
            </div>

            {/* Real-time Digital Clock + Live Full Thai Date pinned at Bottom-Right */}
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2.5 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              <div className="inline-flex items-center gap-2 bg-black/50 backdrop-blur-md border border-white/25 px-3.5 py-1.5 rounded-xl">
                <Clock className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="text-base sm:text-lg font-extrabold font-mono-tabular tracking-wider text-white">
                  {liveClockText} น.
                </span>
              </div>
              <span className="text-xs sm:text-sm font-semibold text-white bg-black/40 backdrop-blur-sm border border-white/20 px-3 py-1.5 rounded-xl whitespace-nowrap">
                {liveThaiFullDate}
              </span>
            </div>
          </div>
        </section>

        {/* Frozen 4-Column KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
            <div className="text-xs font-medium text-[var(--ink-muted)]">ทรัพยากรหนังสือทั้งหมด</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-[var(--ink)] font-mono-tabular">
                {stats.totalCopies.toLocaleString('th-TH')}
              </span>
              <span className="text-xs text-[var(--ink-muted)]">เล่ม</span>
            </div>
            <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums truncate">
              {stats.totalTitles.toLocaleString('th-TH')} ชื่อเรื่อง · พร้อมให้ยืม{' '}
              {stats.availableCopies.toLocaleString('th-TH')}
            </div>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
            <div className="text-xs font-medium text-[var(--ink-muted)]">ผู้เข้าใช้บริการวันนี้</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-[#10B981] font-mono-tabular">
                {stats.todayVisitors.toLocaleString('th-TH')}
              </span>
              <span className="text-xs text-[var(--ink-muted)]">คน</span>
            </div>
            <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums truncate">
              ยอดเข้าใช้สะสมทั้งหมด {stats.totalVisitors.toLocaleString('th-TH')} คน
            </div>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
            <div className="text-xs font-medium text-[var(--ink-muted)]">กำลังถูกยืม / ค้างส่ง</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold text-[var(--ink)] font-mono-tabular">
                {stats.activeLoans.length.toLocaleString('th-TH')}
              </span>
              <span className="text-xs text-[var(--ink-muted)]">เล่ม</span>
            </div>
            <div className="mt-1 text-xs tabular-nums truncate">
              <span className={stats.overdueLoans.length > 0 ? 'text-[#EF4444] font-medium' : 'text-[#10B981]'}>
                เกินกำหนด {stats.overdueLoans.length} เล่ม
              </span>
              <span className="text-[var(--ink-muted)]"> · ส่งวันนี้ {stats.dueTodayLoans.length} เล่ม</span>
            </div>
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
            <div className="text-xs font-medium text-[var(--ink-muted)]">ค่าปรับค้างชำระ</div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span
                className={`text-2xl sm:text-3xl font-bold font-mono-tabular ${
                  stats.unpaidFinesTotal > 0 ? 'text-[#F59E0B]' : 'text-[var(--ink)]'
                }`}
              >
                {formatCurrency(stats.unpaidFinesTotal)}
              </span>
            </div>
            <div className="mt-1 text-xs text-[var(--ink-muted)] tabular-nums truncate">
              รอรับจากคิวจอง {stats.readyHolds.length} รายการ
            </div>
          </div>
        </div>
      </div>

      {/* Lower Content Area */}
      <div className="space-y-6">
        {/* Streaming-Style Horizontal Poster Row: New & Featured Books */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[var(--ink)]">
                คอลเลกชันหนังสือแนะนำและมาใหม่
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                มุมมองโปสเตอร์สไตล์สตรีมมิง คลิกเพื่อดูรายละเอียดในทะเบียน
              </p>
            </div>
            <button
              onClick={() => onNavigate('catalog')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>ดูทั้งหมดในทะเบียน</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3.5">
            {posterShelf.map(({ book, total, available }) => (
              <button
                key={book.id}
                onClick={() => onNavigate('catalog')}
                className="group text-left bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] theme-card transition-all overflow-hidden flex flex-col cursor-pointer"
              >
                <div
                  className="aspect-[3/4] w-full p-3 flex flex-col justify-between relative overflow-hidden group-hover:scale-[1.03] transition-transform duration-200"
                  style={{
                    background: `linear-gradient(155deg, ${book.coverTone} 0%, #0B0D12 100%)`,
                  }}
                >
                  {book.coverDataUrl && (
                    <>
                      <img
                        src={book.coverDataUrl}
                        alt={book.title}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/35" />
                    </>
                  )}
                  <div className="relative z-10 flex items-center justify-between gap-1">
                    <span className="text-[10px] font-mono-tabular text-white/90 font-semibold drop-shadow">
                      {book.deweyCode}
                    </span>
                    {book.spotlightTag && (
                      <span
                        className={`px-1.5 py-0.5 text-[9px] font-bold text-white rounded-xs shadow-xs ${
                          book.spotlightTag === 'recommended' ? 'bg-amber-600' : 'bg-emerald-600'
                        }`}
                      >
                        {book.spotlightTag === 'recommended' ? 'หนังสือแนะนำ' : 'หนังสือใหม่'}
                      </span>
                    )}
                  </div>
                  <div className="relative z-10 space-y-1">
                    <div className="text-xs font-bold text-white line-clamp-3 leading-snug drop-shadow">
                      {book.title}
                    </div>
                    <div className="text-[10px] text-white/80 truncate drop-shadow">{book.author}</div>
                  </div>
                </div>
                <div className="p-2.5 bg-[var(--surface)] border-t border-[var(--border)] w-full">
                  <div className="text-[11px] font-mono-tabular text-[var(--ink-muted)] truncate">
                    {book.callNumber}
                  </div>
                  <div
                    className={`text-[11px] font-medium mt-0.5 tabular-nums ${
                      available > 0 ? 'text-[#10B981]' : 'text-[#F59E0B]'
                    }`}
                  >
                    ว่าง {available}/{total}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Analytics + Watchlist */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Monthly Bar Chart */}
          <div className="lg:col-span-2 bg-[var(--surface)] border border-[var(--border)] theme-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-semibold text-[var(--ink)]">สถิติการยืม-คืนย้อนหลัง 6 เดือน</h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  ปริมาณรายการยืมออกและรับคืนรายเดือน
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-[var(--primary)] inline-block" />
                  <span>ยืมออก</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-[var(--ink-muted)] inline-block" />
                  <span>รับคืน</span>
                </span>
              </div>
            </div>

            <div className="h-44 flex items-end gap-3 sm:gap-5 pt-4 border-b border-[var(--border)]">
              {monthlySeries.map((m) => {
                const borrowPct = Math.round((m.borrowed / maxMonthlyValue) * 100);
                const returnPct = Math.round((m.returned / maxMonthlyValue) * 100);
                return (
                  <div key={m.ym} className="flex-1 flex flex-col items-center h-full justify-end">
                    <div className="w-full flex items-end justify-center gap-1.5 h-32">
                      <div className="flex flex-col items-center justify-end h-full w-4 sm:w-6">
                        <span className="text-[11px] font-mono-tabular text-[var(--ink)] mb-1">
                          {m.borrowed}
                        </span>
                        <div
                          className="w-full bg-[var(--primary)]"
                          style={{ height: `${Math.max(4, borrowPct)}%` }}
                        />
                      </div>
                      <div className="flex flex-col items-center justify-end h-full w-4 sm:w-6">
                        <span className="text-[11px] font-mono-tabular text-[var(--ink-muted)] mb-1">
                          {m.returned}
                        </span>
                        <div
                          className="w-full bg-[var(--ink-muted)] opacity-60"
                          style={{ height: `${Math.max(4, returnPct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex gap-3 sm:gap-5 pt-2.5">
              {monthlySeries.map((m) => (
                <div
                  key={m.ym}
                  className="flex-1 text-center text-xs text-[var(--ink-muted)] font-mono-tabular truncate"
                >
                  {m.label}
                </div>
              ))}
            </div>
          </div>

          {/* Ready Holds */}
          <div className="bg-[var(--surface)] border border-[var(--border)] theme-card flex flex-col justify-between">
            <div>
              <div className="px-6 py-4 border-b border-[var(--border)]">
                <h2 className="text-base font-semibold text-[var(--ink)]">คิวหนังสือจองพร้อมรับ</h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  รายการที่คืนแล้วและรอมอบให้ผู้จอง
                </p>
              </div>
              {stats.readyHolds.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--ink-muted)]">
                  ไม่มีหนังสือจองที่รอรับในขณะนี้
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {stats.readyHolds.map((hold) => {
                    const book = db.books.find((b) => b.id === hold.bookId);
                    const member = db.members.find((m) => m.id === hold.memberId);
                    const copy = db.copies.find((c) => c.id === hold.copyId);
                    return (
                      <div key={hold.id} className="p-4 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-medium text-[var(--ink)] line-clamp-1">
                            {book?.title}
                          </span>
                          <BookmarkCheck className="w-4 h-4 text-[#F59E0B] shrink-0" />
                        </div>
                        <div className="text-xs text-[var(--ink-muted)]">
                          ผู้จอง: {member ? `${member.prefix}${member.firstName}` : '-'} ({member?.classroom})
                        </div>
                        <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                          เล่ม: {copy?.barcode ?? '-'} · รับภายใน {formatThaiDate(hold.expiresAt)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="p-4 border-t border-[var(--border)]">
              <button
                onClick={() => onNavigate('reservations')}
                className="w-full py-2 px-4 text-xs font-medium text-[var(--ink)] bg-[var(--surface-elevated)] border border-[var(--border)] hover:border-[var(--primary)] theme-control transition-colors cursor-pointer"
              >
                จัดการคิวจองทั้งหมด
              </button>
            </div>
          </div>
        </div>

        {/* Overdue Watchlist */}
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card">
          <div className="px-6 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--ink)]">
                รายการติดตามส่งคืนเร่งด่วน (เกินกำหนด & ครบกำหนดวันนี้)
              </h2>
            </div>
            {stats.overdueLoans.length > 0 && (
              <button
                onClick={handlePrintAllOverdue}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] theme-control whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์ใบแจ้งเตือนทั้งหมด</span>
              </button>
            )}
          </div>

          {priorityWatchlist.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--ink-muted)]">
              ไม่มีรายการค้างส่งเกินกำหนดในวันนี้
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--background)]/60 text-xs text-[var(--ink-muted)]">
                    <th className="py-2.5 px-4 text-left font-medium">ผู้ยืม · ชั้นเรียน</th>
                    <th className="py-2.5 px-4 text-left font-medium">หนังสือ · บาร์โค้ด</th>
                    <th className="py-2.5 px-4 text-left font-medium">กำหนดส่ง</th>
                    <th className="py-2.5 px-4 text-right font-medium">สถานะ / ค่าปรับ</th>
                    <th className="py-2.5 px-4 text-right font-medium">ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {priorityWatchlist.map(({ loan, member, book, copy, overdueDays, estimatedFine }) => (
                    <tr key={loan.id} className="hover:bg-[var(--surface-elevated)]/60">
                      <td className="py-3 px-4">
                        <div className="font-medium text-[var(--ink)]">
                          {member ? `${member.prefix}${member.firstName} ${member.lastName}` : '-'}
                        </div>
                        <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                          {member?.classroom} · {member?.memberCode}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[var(--ink)] max-w-[260px] truncate">{book?.title}</div>
                        <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                          {copy?.barcode}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[var(--ink-secondary)]">
                        {formatThaiDate(loan.dueDate)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {overdueDays > 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#EF4444] font-mono-tabular">
                            <ClockAlert className="w-3.5 h-3.5" />
                            <span>เกิน {overdueDays} วัน ({formatCurrency(estimatedFine)})</span>
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-[#F59E0B]">ครบกำหนดวันนี้</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {copy && (
                          <button
                            onClick={() => handleQuickReturn(copy.barcode)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>รับคืน</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
