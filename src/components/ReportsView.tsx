import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  CheckSquare,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEWEY_CATEGORIES } from '../types/library';
import { downloadCSV } from '../utils/csvExport';
import {
  addDays,
  formatCurrency,
  formatThaiDate,
  formatThaiMonthYear,
  getOverdueDays,
  getTodayISO,
} from '../utils/dateUtils';
import {
  DEFAULT_REPORT_SECTIONS,
  PrintPayload,
  REPORT_PRINT_SECTIONS,
  ReportPrintSectionKey,
} from './PrintSheetModal';

interface ReportsViewProps {
  onOpenPrint?: (payload: PrintPayload) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ onOpenPrint }) => {
  const { db, notify } = useLibrary();

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    for (const l of db.loans) set.add(l.borrowedAt.slice(0, 7));
    for (const v of db.visitors) set.add(v.date.slice(0, 7));
    return Array.from(set).sort().reverse();
  }, [db.loans, db.visitors]);

  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [chartGranularity, setChartGranularity] = useState<'daily' | 'monthly' | '1year' | '3years'>('daily');
  const [circulationGranularity, setCirculationGranularity] = useState<
    'daily' | 'monthly' | '1year' | '3years'
  >('monthly');
  const [circulation3YrMetric, setCirculation3YrMetric] = useState<'borrowed' | 'returned'>(
    'borrowed',
  );
  const [selectedPrintSections, setSelectedPrintSections] = useState<Set<ReportPrintSectionKey>>(
    () => new Set(DEFAULT_REPORT_SECTIONS),
  );
  const [showPrintTopicsPanel, setShowPrintTopicsPanel] = useState(false);

  const bookMap = useMemo(() => new Map(db.books.map((b) => [b.id, b])), [db.books]);
  const memberMap = useMemo(() => new Map(db.members.map((m) => [m.id, m])), [db.members]);
  const copyMap = useMemo(() => new Map(db.copies.map((c) => [c.id, c])), [db.copies]);

  const memberBreakdown = useMemo(() => {
    const students = db.members.filter((m) => m.role === 'student').length;
    const teachers = db.members.filter((m) => m.role === 'teacher').length;
    return {
      total: db.members.length,
      students,
      teachers,
    };
  }, [db.members]);

  const scopedLoans = useMemo(() => {
    if (selectedMonth === 'ALL') return db.loans;
    return db.loans.filter((l) => l.borrowedAt.startsWith(selectedMonth));
  }, [db.loans, selectedMonth]);

  const scopedVisitors = useMemo(() => {
    if (selectedMonth === 'ALL') return db.visitors;
    return db.visitors.filter((v) => v.date.startsWith(selectedMonth));
  }, [db.visitors, selectedMonth]);

  const scopedFines = useMemo(() => {
    if (selectedMonth === 'ALL') return db.fines;
    return db.fines.filter((f) => f.createdAt.startsWith(selectedMonth));
  }, [db.fines, selectedMonth]);

  const summary = useMemo(() => {
    const totalBorrowed = scopedLoans.length;
    const totalReturned = scopedLoans.filter((l) => l.status === 'returned').length;
    const totalVisitors = scopedVisitors.reduce((s, v) => s + v.count, 0);
    const finesCollected = scopedFines
      .filter((f) => f.status === 'paid')
      .reduce((s, f) => s + f.paidAmount, 0);

    return { totalBorrowed, totalReturned, totalVisitors, finesCollected };
  }, [scopedLoans, scopedVisitors, scopedFines]);

  const circulationStats = useMemo(() => {
    const activeLoans = scopedLoans.filter((l) => l.status === 'active');
    const returnedLoans = scopedLoans.filter((l) => l.status === 'returned');
    const overdueCount = activeLoans.filter((l) => getOverdueDays(l.dueDate) > 0).length;
    const onTimeReturnCount = returnedLoans.filter(
      (l) => !l.returnedAt || l.returnedAt <= l.dueDate,
    ).length;
    const onTimeRate =
      returnedLoans.length > 0 ? Math.round((onTimeReturnCount / returnedLoans.length) * 100) : 100;

    let studentLoans = 0;
    let teacherLoans = 0;
    let totalRenewals = 0;
    for (const loan of scopedLoans) {
      totalRenewals += loan.renewCount || 0;
      const role = memberMap.get(loan.memberId)?.role;
      if (role === 'teacher') teacherLoans++;
      else studentLoans++;
    }

    return {
      activeCount: activeLoans.length,
      returnedCount: returnedLoans.length,
      overdueCount,
      onTimeRate,
      studentLoans,
      teacherLoans,
      totalRenewals,
    };
  }, [scopedLoans, memberMap]);

  const monthlyCirculationSeries = useMemo(() => {
    const targetMonths = [...monthOptions].slice(0, 6).reverse();
    return targetMonths.map((ym) => {
      const visitors = db.visitors
        .filter((v) => v.date.startsWith(ym))
        .reduce((s, v) => s + v.count, 0);
      const borrowed = db.loans.filter((l) => l.borrowedAt.startsWith(ym)).length;
      const returned = db.loans.filter((l) => l.returnedAt?.startsWith(ym)).length;
      return {
        ym,
        label: formatThaiMonthYear(ym),
        visitors,
        borrowed,
        returned,
      };
    });
  }, [monthOptions, db.visitors, db.loans]);

  const maxMonthlyCirculation = Math.max(
    1,
    ...monthlyCirculationSeries.map((m) => Math.max(m.borrowed, m.returned)),
  );

  // Dynamic Borrow & Return Series (14 Days, 6 Months, or 1 Year / 12 Months)
  const circulationSeries = useMemo(() => {
    if (circulationGranularity === 'daily') {
      const today = getTodayISO();
      const anchorDate =
        selectedMonth === 'ALL' || selectedMonth === today.slice(0, 7)
          ? today
          : (() => {
              const [y, m] = selectedMonth.split('-').map(Number);
              const lastDay = new Date(y, m, 0).getDate();
              return `${selectedMonth}-${String(lastDay).padStart(2, '0')}`;
            })();
      const rows: {
        key: string;
        label: string;
        borrowed: number;
        returned: number;
        visitors: number;
      }[] = [];
      for (let i = 13; i >= 0; i--) {
        const iso = addDays(anchorDate, -i);
        const borrowed = db.loans.filter((l) => l.borrowedAt.startsWith(iso)).length;
        const returned = db.loans.filter((l) => l.returnedAt?.startsWith(iso)).length;
        const visitors = db.visitors
          .filter((v) => v.date === iso)
          .reduce((s, v) => s + v.count, 0);
        rows.push({
          key: iso,
          label: formatThaiDate(iso).replace(/\s\d{4}$/, ''),
          borrowed,
          returned,
          visitors,
        });
      }
      return rows;
    }

    const span = circulationGranularity === '1year' ? 12 : 6;
    const now = new Date();
    const months: string[] = [];
    for (let i = span - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return months.map((ym) => {
      const visitors = db.visitors
        .filter((v) => v.date.startsWith(ym))
        .reduce((s, v) => s + v.count, 0);
      const borrowed = db.loans.filter((l) => l.borrowedAt.startsWith(ym)).length;
      const returned = db.loans.filter((l) => l.returnedAt?.startsWith(ym)).length;
      return {
        key: ym,
        label: formatThaiMonthYear(ym),
        borrowed,
        returned,
        visitors,
      };
    });
  }, [circulationGranularity, selectedMonth, db.loans, db.visitors]);

  const maxCirculationBar = Math.max(
    1,
    ...circulationSeries.map((m) => Math.max(m.borrowed, m.returned)),
  );

  // 3-Year Borrow & Return Comparison (12 Months Jan-Dec across Current Year, Year-1, Year-2)
  const threeYearCirculationComparison = useMemo(() => {
    const THAI_MONTHS_SHORT = [
      'ม.ค.',
      'ก.พ.',
      'มี.ค.',
      'เม.ย.',
      'พ.ค.',
      'มิ.ย.',
      'ก.ค.',
      'ส.ค.',
      'ก.ย.',
      'ต.ค.',
      'พ.ย.',
      'ธ.ค.',
    ];
    const currentYear = new Date().getFullYear();
    const years = [
      { year: currentYear, label: `พ.ศ. ${currentYear + 543} (ปีปัจจุบัน)`, shortYear: `${currentYear + 543}`, color: '#0EA5E9' },
      { year: currentYear - 1, label: `พ.ศ. ${currentYear + 542}`, shortYear: `${currentYear + 542}`, color: '#10B981' },
      { year: currentYear - 2, label: `พ.ศ. ${currentYear + 541}`, shortYear: `${currentYear + 541}`, color: '#F59E0B' },
    ];

    const series = years.map((yr) => {
      const borrowedMonthly = Array.from({ length: 12 }, (_, mIdx) => {
        const ym = `${yr.year}-${String(mIdx + 1).padStart(2, '0')}`;
        return db.loans.filter((l) => l.borrowedAt.startsWith(ym)).length;
      });
      const returnedMonthly = Array.from({ length: 12 }, (_, mIdx) => {
        const ym = `${yr.year}-${String(mIdx + 1).padStart(2, '0')}`;
        return db.loans.filter((l) => l.returnedAt?.startsWith(ym)).length;
      });
      return {
        ...yr,
        borrowedMonthly,
        returnedMonthly,
        totalBorrowed: borrowedMonthly.reduce((s, v) => s + v, 0),
        totalReturned: returnedMonthly.reduce((s, v) => s + v, 0),
      };
    });

    const activeValues = series.flatMap((s) =>
      circulation3YrMetric === 'borrowed' ? s.borrowedMonthly : s.returnedMonthly,
    );
    const maxVal = Math.max(8, ...activeValues);
    const step = Math.max(1, Math.ceil(maxVal / 4 / 2) * 2);
    const yMax = step * 4;

    return { months: THAI_MONTHS_SHORT, series, step, yMax };
  }, [db.loans, circulation3YrMetric]);

  // Visitor Line Chart Series (14 Days, 6 Months, or 1 Year / 12 Months)
  const visitorChartSeries = useMemo(() => {
    if (chartGranularity === 'monthly' || chartGranularity === '1year') {
      const span = chartGranularity === '1year' ? 12 : 6;
      const now = new Date();
      const months: string[] = [];
      for (let i = span - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
      }
      return months.map((ym) => {
        const count = db.visitors
          .filter((v) => v.date.startsWith(ym))
          .reduce((s, v) => s + v.count, 0);
        return {
          key: ym,
          label: formatThaiMonthYear(ym),
          value: count,
        };
      });
    }

    const today = getTodayISO();
    const anchorDate =
      selectedMonth === 'ALL' || selectedMonth === today.slice(0, 7)
        ? today
        : (() => {
            const [y, m] = selectedMonth.split('-').map(Number);
            const lastDay = new Date(y, m, 0).getDate();
            return `${selectedMonth}-${String(lastDay).padStart(2, '0')}`;
          })();

    const points: { key: string; label: string; value: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const iso = addDays(anchorDate, -i);
      const count = db.visitors
        .filter((v) => v.date === iso)
        .reduce((s, v) => s + v.count, 0);
      const thaiShort = formatThaiDate(iso).replace(/\s\d{4}$/, '');
      points.push({
        key: iso,
        label: thaiShort,
        value: count,
      });
    }
    return points;
  }, [db.visitors, chartGranularity, selectedMonth]);

  // 3-Year Comparison Series (12 Months Jan-Dec for Year, Year-1, Year-2)
  const threeYearComparison = useMemo(() => {
    const THAI_MONTHS_SHORT = [
      'ม.ค.',
      'ก.พ.',
      'มี.ค.',
      'เม.ย.',
      'พ.ค.',
      'มิ.ย.',
      'ก.ค.',
      'ส.ค.',
      'ก.ย.',
      'ต.ค.',
      'พ.ย.',
      'ธ.ค.',
    ];
    const currentYear = new Date().getFullYear();
    const years = [
      { year: currentYear, label: `พ.ศ. ${currentYear + 543} (ปีปัจจุบัน)`, color: '#10B981' },
      { year: currentYear - 1, label: `พ.ศ. ${currentYear + 542}`, color: '#3B82F6' },
      { year: currentYear - 2, label: `พ.ศ. ${currentYear + 541}`, color: '#F59E0B' },
    ];

    const series = years.map((yr) => {
      const monthly = Array.from({ length: 12 }, (_, mIdx) => {
        const ym = `${yr.year}-${String(mIdx + 1).padStart(2, '0')}`;
        return db.visitors
          .filter((v) => v.date.startsWith(ym))
          .reduce((s, v) => s + v.count, 0);
      });
      const total = monthly.reduce((s, v) => s + v, 0);
      return { ...yr, monthly, total };
    });

    const maxVal = Math.max(10, ...series.flatMap((s) => s.monthly));
    const step = Math.max(1, Math.ceil(maxVal / 4 / 5) * 5);
    const yMax = step * 4;

    return { months: THAI_MONTHS_SHORT, series, step, yMax };
  }, [db.visitors]);

  const visitorLineMetrics = useMemo(() => {
    if (chartGranularity === '3years') {
      const allTotals = threeYearComparison.series.reduce((s, y) => s + y.total, 0);
      const peak = Math.max(0, ...threeYearComparison.series.flatMap((s) => s.monthly));
      return {
        total: allTotals,
        peak,
        avg: Math.round(allTotals / 36),
        yMax: threeYearComparison.yMax,
        step: threeYearComparison.step,
      };
    }
    const values = visitorChartSeries.map((p) => p.value);
    const total = values.reduce((s, v) => s + v, 0);
    const peak = Math.max(0, ...values);
    const avg = values.length > 0 ? Math.round(total / values.length) : 0;
    const rawMax = Math.max(10, peak);
    const step = Math.max(1, Math.ceil(rawMax / 4 / 5) * 5);
    const yMax = step * 4;
    return { total, peak, avg, yMax, step };
  }, [visitorChartSeries, chartGranularity, threeYearComparison]);

  const deweyStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const loan of scopedLoans) {
      const book = bookMap.get(loan.bookId);
      const grp = book?.categoryGroup ?? '000';
      counts.set(grp, (counts.get(grp) ?? 0) + 1);
    }
    return DEWEY_CATEGORIES.map((cat) => ({
      ...cat,
      borrowCount: counts.get(cat.code) ?? 0,
    }))
      .filter((c) => c.borrowCount > 0)
      .sort((a, b) => b.borrowCount - a.borrowCount);
  }, [scopedLoans, bookMap]);

  const maxDeweyBorrow = Math.max(1, ...deweyStats.map((d) => d.borrowCount));

  const topBooks = useMemo(() => {
    const map = new Map<string, number>();
    for (const loan of scopedLoans) {
      map.set(loan.bookId, (map.get(loan.bookId) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([bookId, count]) => ({ book: bookMap.get(bookId), count }))
      .filter((x) => x.book)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [scopedLoans, bookMap]);

  const topReaders = useMemo(() => {
    const map = new Map<string, number>();
    for (const loan of scopedLoans) {
      map.set(loan.memberId, (map.get(loan.memberId) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([memberId, count]) => ({ member: memberMap.get(memberId), count }))
      .filter((x) => x.member)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [scopedLoans, memberMap]);

  const topClassrooms = useMemo(() => {
    const map = new Map<string, number>();
    for (const loan of scopedLoans) {
      const m = memberMap.get(loan.memberId);
      if (m) map.set(m.classroom, (map.get(m.classroom) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([classroom, count]) => ({ classroom, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [scopedLoans, memberMap]);

  const exportCirculationCSV = () => {
    const headers = [
      'รหัสรายการ',
      'รหัสสมาชิก',
      'ชื่อผู้ยืม',
      'ชั้น/สังกัด',
      'บาร์โค้ดหนังสือ',
      'ชื่อหนังสือ',
      'หมวดดิวอี้',
      'วันที่ยืม',
      'กำหนดส่ง',
      'วันที่คืน',
      'สถานะ',
    ];
    const rows = scopedLoans.map((l) => {
      const m = memberMap.get(l.memberId);
      const b = bookMap.get(l.bookId);
      const c = copyMap.get(l.copyId);
      return [
        l.id,
        m?.memberCode ?? '',
        m ? `${m.prefix}${m.firstName} ${m.lastName}` : '',
        m?.classroom ?? '',
        c?.barcode ?? '',
        b?.title ?? '',
        b?.categoryGroup ?? '',
        formatThaiDate(l.borrowedAt),
        formatThaiDate(l.dueDate),
        l.returnedAt ? formatThaiDate(l.returnedAt) : '-',
        l.status === 'returned' ? 'คืนแล้ว' : 'กำลังยืม',
      ];
    });
    const suffix = selectedMonth === 'ALL' ? 'ทั้งหมด' : selectedMonth;
    downloadCSV(`ประวัติการยืมคืน_${suffix}.csv`, headers, rows);
    notify('success', 'ส่งออกประวัติการยืม-คืน CSV เรียบร้อย');
  };

  const exportMonthlySummaryCSV = () => {
    const headers = [
      'เดือน',
      'ผู้เข้าใช้บริการ(คน)',
      'จำนวนยืมออก(เล่ม)',
      'จำนวนรับคืน(เล่ม)',
      'ค่าปรับเก็บได้(บาท)',
    ];
    const rows = monthOptions.map((ym) => {
      const vCount = db.visitors
        .filter((v) => v.date.startsWith(ym))
        .reduce((s, v) => s + v.count, 0);
      const bCount = db.loans.filter((l) => l.borrowedAt.startsWith(ym)).length;
      const rCount = db.loans.filter((l) => l.returnedAt?.startsWith(ym)).length;
      const fSum = db.fines
        .filter((f) => f.status === 'paid' && f.resolvedAt?.startsWith(ym))
        .reduce((s, f) => s + f.paidAmount, 0);
      return [formatThaiMonthYear(ym), vCount, bCount, rCount, fSum];
    });
    downloadCSV('สรุปสถิติห้องสมุดรายเดือน.csv', headers, rows);
    notify('success', 'ส่งออกรายงานสถิติรายเดือน CSV เรียบร้อย');
  };

  const exportTopReadersCSV = () => {
    const headers = ['อันดับ', 'รหัสสมาชิก', 'ชื่อ-นามสกุล', 'ชั้น/สังกัด', 'จำนวนครั้งที่ยืม'];
    const rows = topReaders.map((r, i) => [
      i + 1,
      r.member?.memberCode ?? '',
      r.member ? `${r.member.prefix}${r.member.firstName} ${r.member.lastName}` : '',
      r.member?.classroom ?? '',
      r.count,
    ]);
    downloadCSV('สถิติยอดนักอ่านห้องสมุด.csv', headers, rows);
    notify('success', 'ส่งออกอันดับยอดนักอ่าน CSV เรียบร้อย');
  };

  const togglePrintSection = (key: ReportPrintSectionKey) => {
    setSelectedPrintSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handlePrintStatsReport = () => {
    if (!onOpenPrint) return;
    if (selectedPrintSections.size === 0) {
      notify('warning', 'กรุณาเลือกอย่างน้อย 1 หัวข้อที่จะพิมพ์รายงาน');
      return;
    }
    onOpenPrint({
      type: 'reports-summary',
      selectedSections: Array.from(selectedPrintSections),
      report: {
        periodLabel: selectedMonth === 'ALL' ? 'ข้อมูลสะสมทั้งหมด' : formatThaiMonthYear(selectedMonth),
        totalTitles: db.books.length,
        totalCopies: db.copies.length,
        totalMembers: db.members.length,
        totalVisitors: summary.totalVisitors,
        totalBorrowed: summary.totalBorrowed,
        totalReturned: summary.totalReturned,
        finesCollected: summary.finesCollected,
        circulationSummary: {
          activeCount: circulationStats.activeCount,
          overdueCount: circulationStats.overdueCount,
          onTimeRate: circulationStats.onTimeRate,
          studentLoans: circulationStats.studentLoans,
          teacherLoans: circulationStats.teacherLoans,
        },
        monthlyBreakdown: monthlyCirculationSeries.map((m) => ({
          label: m.label,
          visitors: m.visitors,
          borrowed: m.borrowed,
          returned: m.returned,
        })),
        deweyStats: deweyStats.map((d) => ({ label: d.shortLabel, count: d.borrowCount })),
        topClassrooms,
        topBooks: topBooks.map((b) => ({
          title: b.book!.title,
          author: b.book!.author,
          callNumber: b.book!.callNumber,
          count: b.count,
        })),
        topReaders: topReaders.map((r) => ({
          name: `${r.member!.prefix}${r.member!.firstName} ${r.member!.lastName}`,
          memberCode: r.member!.memberCode,
          classroom: r.member!.classroom,
          count: r.count,
        })),
      },
    });
  };

  // SVG Geometry Constants for Visitor Line Chart
  const svgW = 780;
  const svgH = 240;
  const padL = 46;
  const padR = 24;
  const padT = 26;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const chartCoords = visitorChartSeries.map((pt, idx) => {
    const x =
      visitorChartSeries.length <= 1
        ? padL + plotW / 2
        : padL + (idx / (visitorChartSeries.length - 1)) * plotW;
    const y = padT + plotH - (pt.value / visitorLineMetrics.yMax) * plotH;
    return { ...pt, x, y };
  });

  const polylinePoints = chartCoords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    chartCoords.length > 0
      ? `M ${chartCoords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} ` +
        chartCoords.map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
        ` L ${chartCoords[chartCoords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : '';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
            รายงานสถิติรายเดือนและส่งออก CSV / Excel
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            รวมจำนวนหนังสือ จำนวนสมาชิก สถิติผู้เข้าใช้บริการ การยืม-คืน และอันดับยอดนักอ่าน
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label className="text-xs font-medium text-[var(--ink-muted)]">ช่วงเวลา:</label>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 text-sm bg-[var(--surface)] border border-[var(--border)] text-[var(--ink)] theme-control"
          >
            <option value="ALL">ข้อมูลสะสมทั้งหมด</option>
            {monthOptions.map((ym) => (
              <option key={ym} value={ym}>
                {formatThaiMonthYear(ym)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink)]">
            <FileSpreadsheet className="w-4 h-4 text-[var(--primary)]" />
            <span>ศูนย์ส่งออกรายงานสำหรับผู้บริหาร:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {onOpenPrint && (
              <>
                <button
                  type="button"
                  onClick={() => setShowPrintTopicsPanel((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[#10B981] theme-control cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>เลือกหัวข้อที่จะพิมพ์ ({selectedPrintSections.size}/{REPORT_PRINT_SECTIONS.length})</span>
                </button>
                <button
                  onClick={handlePrintStatsReport}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#10B981] text-white hover:bg-[#059669] theme-control cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์รายงานสถิติ (A4)</span>
                </button>
              </>
            )}
            <button
              onClick={exportCirculationCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ประวัติยืม-คืน (CSV)</span>
            </button>
            <button
              onClick={exportMonthlySummaryCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] theme-control cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>สรุปรายเดือน + ผู้เข้าใช้ (CSV)</span>
            </button>
            <button
              onClick={exportTopReadersCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] theme-control cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>สถิติยอดนักอ่าน (CSV)</span>
            </button>
          </div>
        </div>

        {showPrintTopicsPanel && onOpenPrint && (
          <div className="pt-3 border-t border-[var(--border)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--ink-secondary)]">
                คลิกเลือกหัวข้อที่ต้องการให้แสดงในเอกสารพิมพ์ (A4):
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedPrintSections(new Set(DEFAULT_REPORT_SECTIONS))}
                  className="text-[var(--primary)] hover:underline cursor-pointer"
                >
                  เลือกทั้งหมด
                </button>
                <span className="text-[var(--border)]">|</span>
                <button
                  type="button"
                  onClick={() => setSelectedPrintSections(new Set(['overview', 'circulation', 'signature']))}
                  className="text-[var(--ink-muted)] hover:text-[var(--ink)] hover:underline cursor-pointer"
                >
                  เฉพาะสรุปยืม-คืน
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {REPORT_PRINT_SECTIONS.map((sec) => {
                const checked = selectedPrintSections.has(sec.key);
                return (
                  <label
                    key={sec.key}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border theme-control cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#10B981]/15 border-[#10B981] text-[var(--ink)] font-semibold'
                        : 'bg-[var(--background)] border-[var(--border)] text-[var(--ink-muted)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePrintSection(sec.key)}
                      className="w-3.5 h-3.5 accent-[#10B981]"
                    />
                    <span>{sec.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 6 KPI Summary Cards: Total Books, Total Members + Scoped Circulation/Visitors/Fines */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>จำนวนหนังสือทั้งหมด</span>
            <BookOpen className="w-3.5 h-3.5 text-[var(--primary)]" />
          </div>
          <div className="text-2xl font-bold text-[var(--ink)] font-mono-tabular mt-1.5">
            {db.copies.length.toLocaleString('th-TH')}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-1 font-mono-tabular truncate">
            {db.books.length.toLocaleString('th-TH')} เรื่อง · เล่มจริงในระบบ
          </div>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
          <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>จำนวนสมาชิกทั้งหมด</span>
            <Users className="w-3.5 h-3.5 text-[#3B82F6]" />
          </div>
          <div className="text-2xl font-bold text-[var(--ink)] font-mono-tabular mt-1.5">
            {memberBreakdown.total.toLocaleString('th-TH')}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-1 font-mono-tabular truncate">
            นร. {memberBreakdown.students} · ครู {memberBreakdown.teachers} คน
          </div>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
          <div className="text-xs text-[var(--ink-muted)]">ผู้เข้าใช้บริการในช่วง</div>
          <div className="text-2xl font-bold text-[#10B981] font-mono-tabular mt-1.5">
            {summary.totalVisitors.toLocaleString('th-TH')}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-1">คน</div>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
          <div className="text-xs text-[var(--ink-muted)]">ยอดการยืมในช่วง</div>
          <div className="text-2xl font-bold text-[var(--ink)] font-mono-tabular mt-1.5">
            {summary.totalBorrowed.toLocaleString('th-TH')}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-1">รายการยืม</div>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
          <div className="text-xs text-[var(--ink-muted)]">ยอดส่งคืนเรียบร้อย</div>
          <div className="text-2xl font-bold text-[var(--ink)] font-mono-tabular mt-1.5">
            {summary.totalReturned.toLocaleString('th-TH')}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-1">รายการคืน</div>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-4">
          <div className="text-xs text-[var(--ink-muted)]">ค่าปรับที่จัดเก็บได้</div>
          <div className="text-2xl font-bold text-[var(--ink)] font-mono-tabular mt-1.5">
            {formatCurrency(summary.finesCollected)}
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-1">ชำระแล้ว</div>
        </div>
      </div>

      {/* Visitor Statistics Line Chart */}
      <section className="bg-[var(--surface)] border border-[var(--border)] theme-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#10B981]" />
              <h2 className="text-base font-semibold text-[var(--ink)]">
                กราฟเส้นสถิติผู้เข้าใช้บริการห้องสมุด
              </h2>
            </div>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5 font-mono-tabular">
              รวมช่วงกราฟ {visitorLineMetrics.total.toLocaleString('th-TH')} คน · เฉลี่ย{' '}
              {visitorLineMetrics.avg.toLocaleString('th-TH')} คน/ช่วง · สูงสุด{' '}
              {visitorLineMetrics.peak.toLocaleString('th-TH')} คน
            </p>
          </div>

          <div className="inline-flex flex-wrap p-1 bg-[var(--background)] border border-[var(--border)] theme-control self-start sm:self-center gap-0.5">
            <button
              type="button"
              onClick={() => setChartGranularity('daily')}
              className={`px-3 py-1.5 text-xs font-semibold theme-control cursor-pointer ${
                chartGranularity === 'daily'
                  ? 'bg-[#10B981] text-white'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              รายวัน (14 วัน)
            </button>
            <button
              type="button"
              onClick={() => setChartGranularity('monthly')}
              className={`px-3 py-1.5 text-xs font-semibold theme-control cursor-pointer ${
                chartGranularity === 'monthly'
                  ? 'bg-[#10B981] text-white'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              6 เดือน
            </button>
            <button
              type="button"
              onClick={() => setChartGranularity('1year')}
              className={`px-3 py-1.5 text-xs font-semibold theme-control cursor-pointer ${
                chartGranularity === '1year'
                  ? 'bg-[#10B981] text-white'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              ราย 1 ปี (12 เดือน)
            </button>
            <button
              type="button"
              onClick={() => setChartGranularity('3years')}
              className={`px-3 py-1.5 text-xs font-semibold theme-control cursor-pointer ${
                chartGranularity === '3years'
                  ? 'bg-[#10B981] text-white'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              เปรียบเทียบ 3 ปีย้อนหลัง
            </button>
          </div>
        </div>

        {chartGranularity === '3years' && (
          <div className="flex flex-wrap items-center gap-4 text-xs bg-[var(--background)]/60 border border-[var(--border)] px-3.5 py-2 theme-control">
            <span className="font-semibold text-[var(--ink-secondary)]">เปรียบเทียบรายปี:</span>
            {threeYearComparison.series.map((yr) => (
              <span key={yr.year} className="inline-flex items-center gap-1.5 font-mono-tabular">
                <span
                  className="w-3 h-3 rounded-full inline-block shrink-0"
                  style={{ backgroundColor: yr.color }}
                />
                <span className="font-semibold text-[var(--ink)]">{yr.label}:</span>
                <span className="text-[var(--ink-muted)]">{yr.total.toLocaleString('th-TH')} คน</span>
              </span>
            ))}
          </div>
        )}

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full min-w-[560px] h-56 sm:h-64 select-none"
            role="img"
            aria-label="กราฟเส้นสถิติผู้เข้าใช้บริการห้องสมุด"
          >
            <defs>
              <linearGradient id="visitorAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid Lines & Y-Axis Labels */}
            {[0, 1, 2, 3, 4].map((tickIdx) => {
              const tickVal = tickIdx * visitorLineMetrics.step;
              const y = padT + plotH - (tickVal / visitorLineMetrics.yMax) * plotH;
              return (
                <g key={tickIdx}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke="var(--border)"
                    strokeDasharray={tickIdx === 0 ? undefined : '4 4'}
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10.5"
                    fill="var(--ink-muted)"
                    className="font-mono-tabular"
                  >
                    {tickVal}
                  </text>
                </g>
              );
            })}

            {chartGranularity === '3years' ? (
              <>
                {threeYearComparison.series.map((yr) => {
                  const pts = yr.monthly.map((val, mIdx) => {
                    const x = padL + (mIdx / 11) * plotW;
                    const y = padT + plotH - (val / visitorLineMetrics.yMax) * plotH;
                    return { x, y, val };
                  });
                  const linePts = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                  return (
                    <g key={yr.year}>
                      <polyline
                        fill="none"
                        stroke={yr.color}
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={linePts}
                      />
                      {pts.map((p, mIdx) => (
                        <g key={`${yr.year}-${mIdx}`}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r="4"
                            fill="#FFFFFF"
                            stroke={yr.color}
                            strokeWidth="2.2"
                          />
                          {p.val > 0 && (
                            <text
                              x={p.x}
                              y={Math.max(12, p.y - 8)}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill={yr.color}
                              className="font-mono-tabular"
                            >
                              {p.val}
                            </text>
                          )}
                        </g>
                      ))}
                    </g>
                  );
                })}
                {threeYearComparison.months.map((mLabel, mIdx) => {
                  const x = padL + (mIdx / 11) * plotW;
                  return (
                    <text
                      key={mLabel}
                      x={x}
                      y={svgH - 10}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="var(--ink-muted)"
                      className="font-mono-tabular"
                    >
                      {mLabel}
                    </text>
                  );
                })}
              </>
            ) : (
              <>
                {/* Translucent Area Under Line */}
                {areaPath && <path d={areaPath} fill="url(#visitorAreaGrad)" />}

                {/* Main Trend Line */}
                {chartCoords.length > 1 && (
                  <polyline
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polylinePoints}
                  />
                )}

                {/* Data Points, Numeric Values & X-Axis Labels */}
                {chartCoords.map((pt, idx) => (
                  <g key={pt.key}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="4.5"
                      fill="#FFFFFF"
                      stroke="#10B981"
                      strokeWidth="2.5"
                    />
                    <text
                      x={pt.x}
                      y={Math.max(12, pt.y - 10)}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill="var(--ink)"
                      className="font-mono-tabular"
                    >
                      {pt.value}
                    </text>
                    {(chartGranularity === 'monthly' ||
                      chartGranularity === '1year' ||
                      idx % 2 === 0 ||
                      idx === chartCoords.length - 1) && (
                      <text
                        x={pt.x}
                        y={svgH - 10}
                        textAnchor="middle"
                        fontSize="10"
                        fill="var(--ink-muted)"
                        className="font-mono-tabular"
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                ))}
              </>
            )}
          </svg>
        </div>
      </section>

      {/* Borrow & Return Circulation Statistics Section */}
      <section className="bg-[var(--surface)] border border-[var(--border)] theme-card p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-[var(--primary)]" />
              <h2 className="text-base font-semibold text-[var(--ink)]">
                สถิติการยืม-คืนหนังสือ (Borrow &amp; Return Statistics)
              </h2>
            </div>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              คลิกดูสถิติการยืม-คืนแบบรายวัน รายเดือน ราย 1 ปี หรือเปรียบเทียบ 3 ปีย้อนหลัง
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex flex-wrap p-1 bg-[var(--background)] border border-[var(--border)] theme-control gap-0.5">
              <button
                type="button"
                onClick={() => setCirculationGranularity('daily')}
                className={`px-3 py-1.5 text-xs font-semibold theme-control cursor-pointer ${
                  circulationGranularity === 'daily'
                    ? 'bg-[var(--primary)] text-white'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                รายวัน (14 วัน)
              </button>
              <button
                type="button"
                onClick={() => setCirculationGranularity('monthly')}
                className={`px-3 py-1.5 text-xs font-semibold theme-control cursor-pointer ${
                  circulationGranularity === 'monthly'
                    ? 'bg-[var(--primary)] text-white'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                รายเดือน (6 เดือน)
              </button>
              <button
                type="button"
                onClick={() => setCirculationGranularity('1year')}
                className={`px-3 py-1.5 text-xs font-semibold theme-control cursor-pointer ${
                  circulationGranularity === '1year'
                    ? 'bg-[var(--primary)] text-white'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                รายปี (12 เดือน)
              </button>
              <button
                type="button"
                onClick={() => setCirculationGranularity('3years')}
                className={`px-3 py-1.5 text-xs font-semibold theme-control cursor-pointer ${
                  circulationGranularity === '3years'
                    ? 'bg-[var(--primary)] text-white'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                เปรียบเทียบ 3 ปีย้อนหลัง
              </button>
            </div>
          </div>
        </div>

        {/* Circulation Status Breakdown Row */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-3.5 bg-[var(--background)] border border-[var(--border)] theme-control">
            <div className="text-[11px] text-[var(--ink-muted)]">กำลังยืมอยู่ปัจจุบัน</div>
            <div className="text-xl font-bold text-[#3B82F6] font-mono-tabular mt-1">
              {circulationStats.activeCount.toLocaleString('th-TH')} เล่ม
            </div>
          </div>
          <div className="p-3.5 bg-[var(--background)] border border-[var(--border)] theme-control">
            <div className="text-[11px] text-[var(--ink-muted)]">ส่งคืนแล้วในช่วง</div>
            <div className="text-xl font-bold text-[#10B981] font-mono-tabular mt-1">
              {circulationStats.returnedCount.toLocaleString('th-TH')} เล่ม
            </div>
          </div>
          <div className="p-3.5 bg-[var(--background)] border border-[var(--border)] theme-control">
            <div className="text-[11px] text-[var(--ink-muted)]">ค้างส่งเกินกำหนด</div>
            <div className="text-xl font-bold text-[#EF4444] font-mono-tabular mt-1">
              {circulationStats.overdueCount.toLocaleString('th-TH')} เล่ม
            </div>
          </div>
          <div className="p-3.5 bg-[var(--background)] border border-[var(--border)] theme-control">
            <div className="text-[11px] text-[var(--ink-muted)]">อัตราคืนตรงเวลา</div>
            <div className="text-xl font-bold text-[var(--ink)] font-mono-tabular mt-1">
              {circulationStats.onTimeRate}%
            </div>
          </div>
          <div className="p-3.5 bg-[var(--background)] border border-[var(--border)] theme-control col-span-2 sm:col-span-1">
            <div className="text-[11px] text-[var(--ink-muted)]">สัดส่วน นักเรียน / ครู</div>
            <div className="text-sm font-bold text-[var(--ink)] font-mono-tabular mt-1.5">
              นร. {circulationStats.studentLoans} · ครู {circulationStats.teacherLoans}
            </div>
          </div>
        </div>

        {circulationGranularity === '3years' ? (
          <div className="space-y-4">
            {/* 3-Year Metric Toggle & Legend */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--background)]/60 border border-[var(--border)] px-3.5 py-2.5 theme-control">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="font-semibold text-[var(--ink-secondary)]">เปรียบเทียบ 3 ปีย้อนหลัง:</span>
                {threeYearCirculationComparison.series.map((yr) => (
                  <span key={yr.year} className="inline-flex items-center gap-1.5 font-mono-tabular">
                    <span
                      className="w-3 h-3 rounded-full inline-block shrink-0"
                      style={{ backgroundColor: yr.color }}
                    />
                    <span className="font-semibold text-[var(--ink)]">{yr.label}:</span>
                    <span className="text-[var(--ink-muted)]">
                      ยืม {yr.totalBorrowed.toLocaleString('th-TH')} · คืน{' '}
                      {yr.totalReturned.toLocaleString('th-TH')} เล่ม
                    </span>
                  </span>
                ))}
              </div>

              <div className="inline-flex p-0.5 bg-[var(--surface)] border border-[var(--border)] theme-control">
                <button
                  type="button"
                  onClick={() => setCirculation3YrMetric('borrowed')}
                  className={`px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    circulation3YrMetric === 'borrowed'
                      ? 'bg-[var(--primary)] text-white'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  กราฟยอดยืมออก
                </button>
                <button
                  type="button"
                  onClick={() => setCirculation3YrMetric('returned')}
                  className={`px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    circulation3YrMetric === 'returned'
                      ? 'bg-[#10B981] text-white'
                      : 'text-[var(--ink-muted)]'
                  }`}
                >
                  กราฟยอดรับคืน
                </button>
              </div>
            </div>

            {/* 3-Year SVG Line Chart */}
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full min-w-[560px] h-56 sm:h-64 select-none"
                role="img"
                aria-label="กราฟเปรียบเทียบสถิติการยืม-คืน 3 ปีย้อนหลัง"
              >
                {[0, 1, 2, 3, 4].map((tickIdx) => {
                  const tickVal = tickIdx * threeYearCirculationComparison.step;
                  const y = padT + plotH - (tickVal / threeYearCirculationComparison.yMax) * plotH;
                  return (
                    <g key={tickIdx}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={svgW - padR}
                        y2={y}
                        stroke="var(--border)"
                        strokeDasharray={tickIdx === 0 ? undefined : '4 4'}
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        fontSize="10.5"
                        fill="var(--ink-muted)"
                        className="font-mono-tabular"
                      >
                        {tickVal}
                      </text>
                    </g>
                  );
                })}

                {threeYearCirculationComparison.series.map((yr) => {
                  const arr =
                    circulation3YrMetric === 'borrowed' ? yr.borrowedMonthly : yr.returnedMonthly;
                  const pts = arr.map((val, mIdx) => {
                    const x = padL + (mIdx / 11) * plotW;
                    const y = padT + plotH - (val / threeYearCirculationComparison.yMax) * plotH;
                    return { x, y, val };
                  });
                  const linePts = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
                  return (
                    <g key={yr.year}>
                      <polyline
                        fill="none"
                        stroke={yr.color}
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={linePts}
                      />
                      {pts.map((p, mIdx) => (
                        <g key={`${yr.year}-${mIdx}`}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r="4"
                            fill="#FFFFFF"
                            stroke={yr.color}
                            strokeWidth="2.2"
                          />
                          {p.val > 0 && (
                            <text
                              x={p.x}
                              y={Math.max(12, p.y - 8)}
                              textAnchor="middle"
                              fontSize="9.5"
                              fontWeight="700"
                              fill={yr.color}
                              className="font-mono-tabular"
                            >
                              {p.val}
                            </text>
                          )}
                        </g>
                      ))}
                    </g>
                  );
                })}

                {threeYearCirculationComparison.months.map((mLabel, mIdx) => {
                  const x = padL + (mIdx / 11) * plotW;
                  return (
                    <text
                      key={mLabel}
                      x={x}
                      y={svgH - 10}
                      textAnchor="middle"
                      fontSize="10.5"
                      fill="var(--ink-muted)"
                      className="font-mono-tabular"
                    >
                      {mLabel}
                    </text>
                  );
                })}
              </svg>
            </div>

            {/* 3-Year Monthly Comparison Table */}
            <div className="overflow-x-auto border border-[var(--border)] theme-control">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[var(--background)] border-b border-[var(--border)] text-[var(--ink-muted)]">
                    <th className="py-2 px-3 text-left font-medium">เดือน</th>
                    {threeYearCirculationComparison.series.map((yr) => (
                      <th key={yr.year} className="py-2 px-3 text-right font-medium font-mono-tabular">
                        พ.ศ. {yr.shortYear} (ยืม / คืน)
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {threeYearCirculationComparison.months.map((mLabel, mIdx) => (
                    <tr key={mLabel}>
                      <td className="py-2 px-3 font-medium text-[var(--ink)]">{mLabel}</td>
                      {threeYearCirculationComparison.series.map((yr) => (
                        <td key={yr.year} className="py-2 px-3 text-right font-mono-tabular">
                          <span className="font-semibold text-[var(--primary)]">
                            {yr.borrowedMonthly[mIdx]}
                          </span>
                          <span className="text-[var(--ink-muted)]"> / </span>
                          <span className="font-semibold text-[#10B981]">
                            {yr.returnedMonthly[mIdx]}
                          </span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Daily / Monthly (6 Months) / Yearly (12 Months) Dual Bar Chart + Table */
          <div className="space-y-3">
            <div className="flex items-center justify-end gap-4 text-xs text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[var(--primary)] inline-block rounded-xs" />
                <span>ยืมออก</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-[#10B981] inline-block rounded-xs" />
                <span>รับคืน</span>
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
              <div className="lg:col-span-7 overflow-x-auto">
                <div className="min-w-[460px]">
                  <div className="h-44 flex items-end gap-2 sm:gap-3 pt-4 border-b border-[var(--border)]">
                    {circulationSeries.map((m) => {
                      const borrowPct = Math.round((m.borrowed / maxCirculationBar) * 100);
                      const returnPct = Math.round((m.returned / maxCirculationBar) * 100);
                      return (
                        <div key={m.key} className="flex-1 flex flex-col items-center h-full justify-end">
                          <div className="w-full flex items-end justify-center gap-1 h-32">
                            <div className="flex flex-col items-center justify-end h-full w-3 sm:w-4">
                              <span className="text-[10px] font-mono-tabular text-[var(--ink)] mb-1">
                                {m.borrowed}
                              </span>
                              <div
                                className="w-full bg-[var(--primary)] rounded-t-xs"
                                style={{ height: `${Math.max(4, borrowPct)}%` }}
                              />
                            </div>
                            <div className="flex flex-col items-center justify-end h-full w-3 sm:w-4">
                              <span className="text-[10px] font-mono-tabular text-[#10B981] mb-1">
                                {m.returned}
                              </span>
                              <div
                                className="w-full bg-[#10B981] rounded-t-xs"
                                style={{ height: `${Math.max(4, returnPct)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex gap-2 sm:gap-3 pt-2">
                    {circulationSeries.map((m) => (
                      <div
                        key={m.key}
                        className="flex-1 text-center text-[10px] text-[var(--ink-muted)] font-mono-tabular truncate"
                        title={m.label}
                      >
                        {m.label}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 max-h-60 overflow-y-auto border border-[var(--border)] theme-control">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-[var(--background)]">
                    <tr className="border-b border-[var(--border)] text-[var(--ink-muted)]">
                      <th className="py-2 px-3 text-left font-medium">
                        {circulationGranularity === 'daily' ? 'วันที่' : 'เดือน'}
                      </th>
                      <th className="py-2 px-3 text-right font-medium">ยืมออก</th>
                      <th className="py-2 px-3 text-right font-medium">รับคืน</th>
                      <th className="py-2 px-3 text-right font-medium">ผู้เข้าใช้</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {circulationSeries.map((m) => (
                      <tr key={m.key}>
                        <td className="py-2 px-3 text-[var(--ink)] font-medium">{m.label}</td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-semibold text-[var(--primary)]">
                          {m.borrowed}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular font-semibold text-[#10B981]">
                          {m.returned}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-tabular text-[var(--ink-muted)]">
                          {m.visitors}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold text-[var(--ink)]">
              สถิติการยืมแยกตามหมวดหมู่ทศนิยมดิวอี้
            </h2>
          </div>

          {deweyStats.length === 0 ? (
            <div className="text-xs text-[var(--ink-muted)] py-6 text-center">
              ยังไม่มีข้อมูลการยืมในช่วงเวลาที่เลือก
            </div>
          ) : (
            <div className="space-y-3">
              {deweyStats.map((item) => (
                <div key={item.code} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--ink)] font-medium">{item.shortLabel}</span>
                    <span className="font-mono-tabular text-[var(--ink-muted)]">
                      {item.borrowCount} ครั้ง
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[var(--background)]">
                    <div
                      className="h-full bg-[var(--primary)]"
                      style={{ width: `${Math.round((item.borrowCount / maxDeweyBorrow) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold text-[var(--ink)]">
              สถิติการยืมแยกตามระดับชั้น / ห้องเรียน
            </h2>
          </div>

          {topClassrooms.length === 0 ? (
            <div className="text-xs text-[var(--ink-muted)] py-6 text-center">ยังไม่มีข้อมูลการยืม</div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {topClassrooms.map((row, idx) => (
                <div key={row.classroom} className="py-2.5 flex items-center justify-between text-sm">
                  <div className="flex items-center gap-3">
                    <span className="w-6 text-xs font-mono-tabular text-[var(--ink-muted)]">
                      0{idx + 1}.
                    </span>
                    <span className="font-medium text-[var(--ink)]">{row.classroom}</span>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold text-[#10B981]">
                    {row.count} ครั้ง
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-6">
          <h2 className="text-base font-semibold text-[var(--ink)] mb-4">
            อันดับหนังสือยอดนิยม (Most Borrowed)
          </h2>
          {topBooks.length === 0 ? (
            <div className="text-xs text-[var(--ink-muted)] py-6 text-center">ยังไม่มีข้อมูล</div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {topBooks.map(({ book, count }, idx) => (
                <div key={book!.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex items-baseline gap-2.5">
                    <span className="text-xs font-mono-tabular text-[var(--ink-muted)] shrink-0">
                      0{idx + 1}.
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--ink)] truncate">{book!.title}</div>
                      <div className="text-xs text-[var(--ink-muted)]">
                        {book!.author} · <span className="font-mono-tabular">{book!.callNumber}</span>
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-mono-tabular font-semibold text-[var(--primary)] shrink-0">
                    {count} ครั้ง
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-4 h-4 text-[#F59E0B]" />
            <h2 className="text-base font-semibold text-[var(--ink)]">ยอดนักอ่านดีเด่น (Top Readers)</h2>
          </div>
          {topReaders.length === 0 ? (
            <div className="text-xs text-[var(--ink-muted)] py-6 text-center">ยังไม่มีข้อมูล</div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {topReaders.map(({ member, count }, idx) => (
                <div key={member!.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex items-baseline gap-2.5">
                    <span className="text-xs font-mono-tabular text-[var(--ink-muted)] shrink-0">
                      0{idx + 1}.
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--ink)] truncate">
                        {member!.prefix}
                        {member!.firstName} {member!.lastName}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                        {member!.memberCode} · {member!.classroom}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-mono-tabular font-semibold text-[#10B981] shrink-0">
                    {count} เล่ม
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
