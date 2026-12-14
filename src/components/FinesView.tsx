import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle,
  ClockAlert,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  Printer,
  RotateCcw,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { FineRecord, Member } from '../types/library';
import { downloadCSV } from '../utils/csvExport';
import {
  formatCurrency,
  formatThaiDate,
  formatThaiMonthYear,
  getOverdueDays,
  getTodayISO,
} from '../utils/dateUtils';
import { PrintPayload } from './PrintSheetModal';

interface FinesViewProps {
  onOpenPrint: (payload: PrintPayload) => void;
}

type FinePeriodMode = 'all' | 'daily' | 'monthly' | 'yearly';

interface LineReminderTarget {
  member: Member;
  message: string;
  bookCount: number;
  totalEstimatedFine: number;
}

export const FinesView: React.FC<FinesViewProps> = ({ onOpenPrint }) => {
  const { db, payFine, waiveFine, returnBook, recordOverdueReminder, notify } = useLibrary();
  const today = getTodayISO();

  const [tab, setTab] = useState<'overdue' | 'fines'>('overdue');
  const [fineFilter, setFineFilter] = useState<'all' | 'unpaid' | 'paid' | 'waived'>('all');

  // Period filter states for Fines (All / Daily / Monthly / Yearly)
  const [periodMode, setPeriodMode] = useState<FinePeriodMode>('all');
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [selectedMonth, setSelectedMonth] = useState<string>(today.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState<string>(today.slice(0, 4));

  // LINE reminder modal state
  const [lineModal, setLineModal] = useState<LineReminderTarget | null>(null);
  const [copiedLine, setCopiedLine] = useState(false);

  // Flexible fine payment modal state
  const [paymentModal, setPaymentModal] = useState<{
    fine: FineRecord;
    member?: Member;
  } | null>(null);
  const [actualPayInput, setActualPayInput] = useState<string>('');
  const [payNoteInput, setPayNoteInput] = useState<string>('');
  const [settleFullDiscount, setSettleFullDiscount] = useState<boolean>(true);

  const availableYears = useMemo(() => {
    const years = new Set<string>([today.slice(0, 4)]);
    for (const f of db.fines) {
      if (f.createdAt) years.add(f.createdAt.slice(0, 4));
      if (f.resolvedAt) years.add(f.resolvedAt.slice(0, 4));
    }
    return Array.from(years).sort().reverse();
  }, [db.fines, today]);

  const overdueItems = useMemo(() => {
    const memberMap = new Map(db.members.map((m) => [m.id, m]));
    const bookMap = new Map(db.books.map((b) => [b.id, b]));
    const copyMap = new Map(db.copies.map((c) => [c.id, c]));

    return db.loans
      .filter((l) => l.status === 'active' && getOverdueDays(l.dueDate) > 0)
      .map((loan) => {
        const overdueDays = getOverdueDays(loan.dueDate);
        const estimatedFine =
          Math.max(0, overdueDays - db.settings.graceDays) * db.settings.finePerDay;
        return {
          loan,
          member: memberMap.get(loan.memberId),
          book: bookMap.get(loan.bookId),
          copy: copyMap.get(loan.copyId),
          overdueDays,
          estimatedFine,
        };
      })
      .sort((a, b) => b.overdueDays - a.overdueDays);
  }, [db]);

  const uniqueOverdueMemberCount = useMemo(() => {
    return new Set(overdueItems.map((i) => i.loan.memberId)).size;
  }, [overdueItems]);

  // Fines filtered by active daily / monthly / yearly / all period
  const periodFines = useMemo(() => {
    if (periodMode === 'all') return db.fines;
    return db.fines.filter((f) => {
      const targetDate = (f.status === 'paid' && f.resolvedAt ? f.resolvedAt : f.createdAt).slice(0, 10);
      if (periodMode === 'daily') return targetDate === selectedDate;
      if (periodMode === 'monthly') return targetDate.startsWith(selectedMonth);
      return targetDate.startsWith(selectedYear);
    });
  }, [db.fines, periodMode, selectedDate, selectedMonth, selectedYear]);

  const periodLabel = useMemo(() => {
    if (periodMode === 'all') return 'ทั้งหมดสะสม';
    if (periodMode === 'daily') return `รายวัน (${formatThaiDate(selectedDate)})`;
    if (periodMode === 'monthly') return `รายเดือน (${formatThaiMonthYear(selectedMonth)})`;
    return `รายปี (พ.ศ. ${Number(selectedYear) + 543})`;
  }, [periodMode, selectedDate, selectedMonth, selectedYear]);

  const fineSummary = useMemo(() => {
    const unpaid = periodFines
      .filter((f) => f.status === 'unpaid')
      .reduce((s, f) => s + (f.amount - f.paidAmount), 0);
    const paid = periodFines
      .filter((f) => f.status === 'paid')
      .reduce((s, f) => s + f.paidAmount, 0);
    const waived = periodFines
      .filter((f) => f.status === 'waived')
      .reduce((s, f) => s + f.amount, 0);
    return { unpaid, paid, waived };
  }, [periodFines]);

  const filteredFines = useMemo(() => {
    const memberMap = new Map(db.members.map((m) => [m.id, m]));
    return periodFines
      .filter((f) => (fineFilter === 'all' ? true : f.status === fineFilter))
      .map((f) => ({ fine: f, member: memberMap.get(f.memberId) }));
  }, [periodFines, db.members, fineFilter]);

  const handlePrintMemberNotice = (memberId: string) => {
    const member = db.members.find((m) => m.id === memberId);
    if (!member) return;
    const items = overdueItems
      .filter((i) => i.loan.memberId === memberId)
      .map((i) => ({
        bookTitle: i.book?.title ?? '-',
        barcode: i.copy?.barcode ?? '-',
        dueDate: i.loan.dueDate,
        overdueDays: i.overdueDays,
        estimatedFine: i.estimatedFine,
      }));
    if (items.length === 0) return;
    recordOverdueReminder(member.id);
    onOpenPrint({ type: 'overdue-notice', notices: [{ member, items }] });
  };

  const handlePrintAllOverdueNotices = () => {
    if (overdueItems.length === 0) return;
    const byMember = new Map<
      string,
      { bookTitle: string; barcode: string; dueDate: string; overdueDays: number; estimatedFine: number }[]
    >();

    for (const item of overdueItems) {
      const list = byMember.get(item.loan.memberId) ?? [];
      list.push({
        bookTitle: item.book?.title ?? '-',
        barcode: item.copy?.barcode ?? '-',
        dueDate: item.loan.dueDate,
        overdueDays: item.overdueDays,
        estimatedFine: item.estimatedFine,
      });
      byMember.set(item.loan.memberId, list);
    }

    const notices = Array.from(byMember.entries())
      .map(([memberId, items]) => {
        const member = db.members.find((m) => m.id === memberId);
        if (member) {
          recordOverdueReminder(member.id);
        }
        return member ? { member, items } : null;
      })
      .filter((n): n is NonNullable<typeof n> => n !== null);

    if (notices.length > 0) {
      onOpenPrint({ type: 'overdue-notice', notices });
    }
  };

  const handleOpenLineReminder = (member: Member) => {
    const memberOverdue = overdueItems.filter((i) => i.loan.memberId === member.id);
    if (memberOverdue.length === 0) return;
    const totalFine = memberOverdue.reduce((s, i) => s + i.estimatedFine, 0);

    const bookLines = memberOverdue
      .map(
        (item, idx) =>
          `${idx + 1}. ${item.book?.title ?? '-'} (บาร์โค้ด ${item.copy?.barcode ?? '-'})\n   กำหนดส่ง ${formatThaiDate(item.loan.dueDate)} · เกิน ${item.overdueDays} วัน · ค่าปรับประมาณ ${formatCurrency(item.estimatedFine)}`,
      )
      .join('\n');

    const msg = [
      `📚 แจ้งเตือนการส่งคืนหนังสือห้องสมุด (${db.settings.libraryName})`,
      `เรียน ${member.prefix}${member.firstName} ${member.lastName} (${member.classroom} · รหัส ${member.memberCode})`,
      `ท่านมีหนังสือที่เกินกำหนดส่งคืน จำนวน ${memberOverdue.length} เล่ม ดังนี้:`,
      bookLines,
      `รวมค่าปรับโดยประมาณ: ${formatCurrency(totalFine)}`,
      `กรุณานำหนังสือมาส่งคืนที่เคาน์เตอร์${db.settings.libraryName}โดยเร็ว ขอบคุณครับ/ค่ะ`,
    ].join('\n\n');

    setCopiedLine(false);
    setLineModal({
      member,
      message: msg,
      bookCount: memberOverdue.length,
      totalEstimatedFine: totalFine,
    });
  };

  const handleCopyLineMessage = async () => {
    if (!lineModal) return;
    try {
      await navigator.clipboard.writeText(lineModal.message);
      setCopiedLine(true);
      recordOverdueReminder(lineModal.member.id);
      notify('success', 'คัดลอกข้อความส่ง LINE แล้ว', 'นำไปวางส่งในกลุ่มหรือแชท LINE ได้ทันที');
    } catch {
      notify('info', 'กรุณาคัดลอกข้อความจากกล่องด้านบนด้วยตนเอง');
    }
  };

  const handleExportFinesCSV = () => {
    const headers = [
      'รหัสสมาชิก',
      'ชื่อ-นามสกุล',
      'ห้องเรียน',
      'ชื่อหนังสือ',
      'เกินกำหนด(วัน)',
      'ยอดค่าปรับ',
      'ชำระแล้ว',
      'สถานะ',
      'วันที่บันทึก',
      'วันที่ชำระ/จัดการ',
      'หมายเหตุ',
    ];
    const rows = periodFines.map((f) => {
      const m = db.members.find((mem) => mem.id === f.memberId);
      return [
        m?.memberCode ?? '',
        m ? `${m.prefix}${m.firstName} ${m.lastName}` : '',
        m?.classroom ?? '',
        f.bookTitle,
        f.overdueDays,
        f.amount,
        f.paidAmount,
        f.status === 'unpaid' ? 'ค้างชำระ' : f.status === 'paid' ? 'ชำระแล้ว' : 'ยกเว้น',
        formatThaiDate(f.createdAt),
        f.resolvedAt ? formatThaiDate(f.resolvedAt) : '-',
        f.note ?? '',
      ];
    });
    downloadCSV(`รายการค่าปรับห้องสมุด_${periodMode}.csv`, headers, rows);
    notify('success', `ส่งออกบัญชีค่าปรับ (${periodLabel}) เป็น CSV เรียบร้อย`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
            ระบบทวงถามหนังสือค้างส่งและจัดการค่าปรับ
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            อัตราค่าปรับปัจจุบัน {formatCurrency(db.settings.finePerDay)} / วัน / เล่ม (ระยะผ่อนผัน{' '}
            {db.settings.graceDays} วัน) · เลือกดูค่าปรับรายวัน รายเดือน รายปี พร้อมส่งทวงถามผ่านใบพิมพ์หรือ LINE
          </p>
        </div>

        <button
          onClick={handleExportFinesCSV}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] theme-control whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>ส่งออก CSV ค่าปรับ</span>
        </button>
      </div>

      {/* Period Filter Bar (All / Daily / Monthly / Yearly) */}
      <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] mr-1">
            <Calendar className="w-4 h-4 text-[var(--primary)]" />
            <span>ช่วงเวลาดูค่าปรับ:</span>
          </span>
          {(
            [
              { id: 'all', label: 'ทั้งหมด' },
              { id: 'daily', label: 'รายวัน' },
              { id: 'monthly', label: 'รายเดือน' },
              { id: 'yearly', label: 'รายปี' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setPeriodMode(mode.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold border theme-control cursor-pointer transition-colors ${
                periodMode === mode.id
                  ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                  : 'bg-[var(--background)] text-[var(--ink-muted)] border-[var(--border)] hover:text-[var(--ink)]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {periodMode === 'daily' && (
            <>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-1.5 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control font-mono-tabular"
              />
              <button
                type="button"
                onClick={() => setSelectedDate(today)}
                className="px-2.5 py-1.5 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] theme-control cursor-pointer"
              >
                วันนี้
              </button>
            </>
          )}
          {periodMode === 'monthly' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-1.5 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control font-mono-tabular"
            />
          )}
          {periodMode === 'yearly' && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="px-3 py-1.5 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control font-mono-tabular"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  พ.ศ. {Number(yr) + 543}
                </option>
              ))}
            </select>
          )}
          <span className="text-xs font-medium text-[var(--primary)] bg-[var(--primary)]/10 px-2.5 py-1 theme-control">
            กำลังแสดง: {periodLabel} ({periodFines.length} รายการ)
          </span>
        </div>
      </div>

      {/* 3 KPI Summary Cards (Scoped by Period) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
          <div className="text-xs text-[var(--ink-muted)]">ค่าปรับค้างชำระ ({periodLabel})</div>
          <div className="text-2xl font-bold text-[#EF4444] font-mono-tabular mt-1">
            {formatCurrency(fineSummary.unpaid)}
          </div>
        </div>
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
          <div className="text-xs text-[var(--ink-muted)]">รับชำระแล้ว ({periodLabel})</div>
          <div className="text-2xl font-bold text-[#10B981] font-mono-tabular mt-1">
            {formatCurrency(fineSummary.paid)}
          </div>
        </div>
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
          <div className="text-xs text-[var(--ink-muted)]">ยอดยกเว้นค่าปรับ ({periodLabel})</div>
          <div className="text-2xl font-bold text-[var(--ink)] font-mono-tabular mt-1">
            {formatCurrency(fineSummary.waived)}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex p-1 bg-[var(--surface)] border border-[var(--border)] theme-control">
        <button
          onClick={() => setTab('overdue')}
          className={`px-4 py-2 text-sm font-medium theme-control cursor-pointer ${
            tab === 'overdue'
              ? 'bg-[var(--primary)] text-white'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          ทวงถามหนังสือค้างส่ง ({overdueItems.length})
        </button>
        <button
          onClick={() => setTab('fines')}
          className={`px-4 py-2 text-sm font-medium theme-control cursor-pointer ${
            tab === 'fines'
              ? 'bg-[var(--primary)] text-white'
              : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          บัญชีค่าปรับ ({periodFines.length})
        </button>
      </div>

      {tab === 'overdue' ? (
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-elevated)]/50">
            <div className="text-xs sm:text-sm font-medium text-[var(--ink-secondary)]">
              รายการเกินกำหนดส่งคืนทั้งหมด{' '}
              <span className="font-bold text-[#EF4444] font-mono-tabular">{overdueItems.length}</span> เล่ม ·{' '}
              ผู้ยืม <span className="font-bold text-[var(--ink)] font-mono-tabular">{uniqueOverdueMemberCount}</span> คน
            </div>
            {overdueItems.length > 0 && (
              <button
                type="button"
                onClick={handlePrintAllOverdueNotices}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control cursor-pointer whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์ใบทวงถามทั้งหมด ({uniqueOverdueMemberCount} คน)</span>
              </button>
            )}
          </div>

          {overdueItems.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--ink-muted)]">
              ไม่มีรายการหนังสือเกินกำหนดส่งในขณะนี้
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--background)]/60 text-xs text-[var(--ink-muted)]">
                    <th className="py-2.5 px-4 text-left font-medium">ผู้ยืม · ชั้นเรียน</th>
                    <th className="py-2.5 px-4 text-left font-medium">หนังสือ · บาร์โค้ด</th>
                    <th className="py-2.5 px-4 text-left font-medium">กำหนดส่ง / ประวัติทวงถาม</th>
                    <th className="py-2.5 px-4 text-right font-medium">เกินกำหนด</th>
                    <th className="py-2.5 px-4 text-right font-medium">ค่าปรับประมาณ</th>
                    <th className="py-2.5 px-4 text-right font-medium">ทวงถาม / รับคืน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {overdueItems.map(({ loan, member, book, copy, overdueDays, estimatedFine }) => (
                    <tr key={loan.id} className="hover:bg-[var(--surface-elevated)]/60">
                      <td className="py-3 px-4">
                        <div className="font-medium text-[var(--ink)]">
                          {member ? `${member.prefix}${member.firstName} ${member.lastName}` : '-'}
                        </div>
                        <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                          {member?.memberCode} · {member?.classroom}
                          {member?.phone ? ` · โทร ${member.phone}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[var(--ink)] max-w-[240px] truncate">{book?.title}</div>
                        <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                          {copy?.barcode}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-mono-tabular text-[var(--ink-secondary)]">
                          {formatThaiDate(loan.dueDate)}
                        </div>
                        {loan.reminderCount ? (
                          <div className="text-[11px] text-[#059669] font-medium mt-0.5">
                            ทวงถามแล้ว {loan.reminderCount} ครั้ง ({formatThaiDate(loan.lastRemindedAt)})
                          </div>
                        ) : (
                          <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">ยังไม่เคยทวงถาม</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-xs text-[#EF4444] font-semibold">
                        <span className="inline-flex items-center gap-1">
                          <ClockAlert className="w-3.5 h-3.5" />
                          {overdueDays} วัน
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-xs font-semibold text-[var(--ink)]">
                        {formatCurrency(estimatedFine)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                          {member && (
                            <>
                              <button
                                type="button"
                                onClick={() => handlePrintMemberNotice(member.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] theme-control cursor-pointer whitespace-nowrap"
                              >
                                <Printer className="w-3 h-3" />
                                <span>พิมพ์ใบทวงถาม</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenLineReminder(member)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#06C755] hover:bg-[#05B34C] text-white theme-control cursor-pointer whitespace-nowrap"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>ส่ง LINE</span>
                              </button>
                            </>
                          )}
                          {copy && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = returnBook(copy.barcode);
                                if (res.ok) notify('success', res.message);
                                else notify('error', res.message);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control cursor-pointer whitespace-nowrap"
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
      ) : (
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {(['all', 'unpaid', 'paid', 'waived'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setFineFilter(st)}
                  className={`px-3 py-1.5 text-xs font-medium border theme-control cursor-pointer ${
                    fineFilter === st
                      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                      : 'bg-[var(--input-bg)] text-[var(--ink-muted)] border-[var(--border)]'
                  }`}
                >
                  {st === 'all'
                    ? 'ทั้งหมด'
                    : st === 'unpaid'
                      ? 'ค้างชำระ'
                      : st === 'paid'
                        ? 'ชำระแล้ว'
                        : 'ยกเว้น'}
                </button>
              ))}
            </div>
            <div className="text-xs text-[var(--ink-muted)]">
              ช่วงข้อมูล: <span className="font-semibold text-[var(--ink)]">{periodLabel}</span>
            </div>
          </div>

          {filteredFines.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--ink-muted)]">
              ไม่พบรายการค่าปรับในช่วงเวลาและสถานะที่เลือก
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--background)]/60 text-xs text-[var(--ink-muted)]">
                    <th className="py-2.5 px-4 text-left font-medium">สมาชิก</th>
                    <th className="py-2.5 px-4 text-left font-medium">ชื่อหนังสือ · วันที่บันทึก</th>
                    <th className="py-2.5 px-4 text-right font-medium">ยอดค่าปรับ</th>
                    <th className="py-2.5 px-4 text-left font-medium">สถานะ</th>
                    <th className="py-2.5 px-4 text-right font-medium">ดำเนินการ / วันที่ชำระ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredFines.map(({ fine, member }) => (
                    <tr key={fine.id} className="hover:bg-[var(--surface-elevated)]/60">
                      <td className="py-3 px-4">
                        <div className="font-medium text-[var(--ink)]">
                          {member ? `${member.prefix}${member.firstName} ${member.lastName}` : '-'}
                        </div>
                        <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                          {member?.memberCode} · {member?.classroom}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[var(--ink)] max-w-[260px] truncate">{fine.bookTitle}</div>
                        <div className="text-xs text-[var(--ink-muted)]">
                          {fine.note} · {formatThaiDate(fine.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[var(--ink)]">
                        <div>{formatCurrency(fine.amount)}</div>
                        {fine.status === 'paid' && fine.paidAmount < fine.amount && (
                          <div className="text-[11px] font-medium text-[#10B981]">
                            รับจริง {formatCurrency(fine.paidAmount)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {fine.status === 'unpaid' && (
                          <span className="text-[#EF4444] font-medium">ค้างชำระ</span>
                        )}
                        {fine.status === 'paid' && (
                          <span className="inline-flex items-center gap-1 text-[#10B981] font-medium">
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>ชำระแล้ว</span>
                          </span>
                        )}
                        {fine.status === 'waived' && (
                          <span className="text-[var(--ink-muted)]">ยกเว้นค่าปรับ</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {fine.status === 'unpaid' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const remaining = Math.max(0, fine.amount - fine.paidAmount);
                                setPaymentModal({ fine, member });
                                setActualPayInput(String(remaining));
                                setPayNoteInput('');
                                setSettleFullDiscount(true);
                              }}
                              className="px-3 py-1.5 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control cursor-pointer"
                            >
                              รับชำระ
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const res = waiveFine(fine.id, 'ยกเว้นโดยบรรณารักษ์');
                                if (res.ok) notify('info', res.message);
                                else notify('error', res.message);
                              }}
                              className="px-2.5 py-1.5 text-xs border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink)] theme-control cursor-pointer"
                            >
                              ยกเว้น
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                            {formatThaiDate(fine.resolvedAt)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* LINE Overdue Reminder Modal */}
      {lineModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="bg-[var(--surface)] border border-[var(--border)] theme-card w-full max-w-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#06C755] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <MessageCircle className="w-5 h-5" />
                <div>
                  <h2 className="text-base font-bold">ส่งข้อความทวงถามหนังสือเกินกำหนดผ่าน LINE</h2>
                  <p className="text-xs text-white/90">
                    {lineModal.member.prefix}
                    {lineModal.member.firstName} {lineModal.member.lastName} ({lineModal.member.classroom}) · ค้างส่ง{' '}
                    {lineModal.bookCount} เล่ม
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLineModal(null)}
                className="p-1.5 hover:bg-white/20 rounded-lg cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--ink-secondary)]">
                  ข้อความทวงถาม (แก้ไขเพิ่มเติมได้ก่อนส่ง):
                </label>
                <textarea
                  rows={8}
                  value={lineModal.message}
                  onChange={(e) =>
                    setLineModal((prev) => (prev ? { ...prev, message: e.target.value } : null))
                  }
                  className="w-full p-3 text-xs sm:text-sm leading-relaxed bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control focus:outline-none focus:border-[#06C755]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => {
                    const m = lineModal.member;
                    setLineModal(null);
                    handlePrintMemberNotice(m.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] theme-control cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์ใบทวงถาม (A4)</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLineMessage}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-[var(--border)] bg-[var(--background)] text-[var(--ink)] hover:border-[#06C755] theme-control cursor-pointer"
                  >
                    {copiedLine ? (
                      <Check className="w-3.5 h-3.5 text-[#06C755]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedLine ? 'คัดลอกแล้ว' : 'คัดลอกข้อความส่ง LINE'}</span>
                  </button>

                  <a
                    href={`https://line.me/R/share?text=${encodeURIComponent(lineModal.message)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      recordOverdueReminder(lineModal.member.id);
                      notify('success', 'บันทึกประวัติการทวงถามผ่าน LINE เรียบร้อย');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[#06C755] hover:bg-[#05B34C] text-white theme-control cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>เปิด LINE เพื่อส่ง</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Flexible Fine Payment Modal */}
      {paymentModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const remaining = Math.max(0, paymentModal.fine.amount - paymentModal.fine.paidAmount);
              const parsed = Number(actualPayInput);
              if (Number.isNaN(parsed) || parsed < 0) {
                notify('error', 'กรุณากรอกจำนวนเงินให้ถูกต้อง');
                return;
              }
              const payVal = Math.min(remaining, parsed);
              const isPartial = payVal < remaining;
              if (isPartial && !payNoteInput.trim()) {
                notify('warning', 'กรุณากรอกหมายเหตุเหตุผลกรณีปรับไม่เต็มจำนวน');
                return;
              }
              const res = payFine(
                paymentModal.fine.id,
                payVal,
                payNoteInput.trim() || undefined,
                settleFullDiscount,
              );
              if (res.ok) {
                notify(
                  'success',
                  `รับชำระค่าปรับจริง ${formatCurrency(payVal)} เรียบร้อย`,
                  isPartial ? payNoteInput.trim() : undefined,
                );
                setPaymentModal(null);
              } else {
                notify('error', res.message);
              }
            }}
            className="bg-[var(--surface)] border border-[var(--border)] theme-card w-full max-w-md shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface-elevated)]">
              <div>
                <h2 className="text-base font-bold text-[var(--ink)]">บันทึกรับชำระค่าปรับ</h2>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                  สามารถปรับลดหรือกรอกยอดที่ปรับจริงพร้อมหมายเหตุได้
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                aria-label="ปิด"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <div className="bg-[var(--background)] border border-[var(--border)] p-3.5 space-y-1 text-xs">
                <div className="font-semibold text-[var(--ink)]">
                  {paymentModal.member
                    ? `${paymentModal.member.prefix}${paymentModal.member.firstName} ${paymentModal.member.lastName} (${paymentModal.member.memberCode})`
                    : '-'}
                </div>
                <div className="text-[var(--ink-secondary)]">{paymentModal.fine.bookTitle}</div>
                <div className="flex justify-between pt-1 border-t border-[var(--border)] mt-1.5">
                  <span className="text-[var(--ink-muted)]">ยอดค่าปรับคำนวณเต็มจำนวน:</span>
                  <span className="font-bold font-mono-tabular text-[#EF4444]">
                    {formatCurrency(paymentModal.fine.amount - paymentModal.fine.paidAmount)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                  จำนวนเงินที่ปรับ / รับชำระจริง (บาท)
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  max={Math.max(0, paymentModal.fine.amount - paymentModal.fine.paidAmount)}
                  step="any"
                  value={actualPayInput}
                  onChange={(e) => setActualPayInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-lg font-bold font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              {Number(actualPayInput || 0) <
                Math.max(0, paymentModal.fine.amount - paymentModal.fine.paidAmount) && (
                <div className="p-3 bg-[#F59E0B]/10 border border-[#F59E0B]/40 text-xs text-[var(--ink)] space-y-2">
                  <div className="font-semibold text-[#D97706]">
                    ยอดที่รับชำระน้อยกว่าค่าปรับเต็มจำนวน (กรุณาระบุหมายเหตุด้านล่าง)
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settleFullDiscount}
                      onChange={(e) => setSettleFullDiscount(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      ปิดยอดค่าปรับรายการนี้เป็น "ชำระแล้ว" (ไม่เรียกเก็บส่วนต่างที่ลดหย่อนให้)
                    </span>
                  </label>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                  หมายเหตุ{' '}
                  {Number(actualPayInput || 0) <
                  Math.max(0, paymentModal.fine.amount - paymentModal.fine.paidAmount)
                    ? '(จำเป็นกรณีปรับไม่เต็มจำนวน)'
                    : '(ไม่บังคับ)'}
                </label>
                <textarea
                  rows={2}
                  value={payNoteInput}
                  onChange={(e) => setPayNoteInput(e.target.value)}
                  placeholder="เช่น ลดหย่อนค่าปรับโดยบรรณารักษ์ / นักเรียนขอผ่อนผัน"
                  className="w-full px-3 py-2 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setPaymentModal(null)}
                  className="px-4 py-2 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] theme-control cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control cursor-pointer"
                >
                  ยืนยันรับชำระจริง
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
