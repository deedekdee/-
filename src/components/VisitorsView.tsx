import React, { useMemo, useRef, useState } from 'react';
import {
  Barcode,
  Download,
  Image,
  Plus,
  UserCheck,
  Users,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEFAULT_VISITORS_BG, resolveLibraryAssetUrl } from '../data/defaultAssets';
import { VisitPurpose } from '../types/library';
import { downloadCSV } from '../utils/csvExport';
import { formatThaiDate, getTodayISO } from '../utils/dateUtils';
import { HeaderBgModal } from './HeaderBgModal';

const PURPOSE_LABELS: Record<VisitPurpose, string> = {
  reading: 'อ่านหนังสือ/นิตยสาร',
  borrow_return: 'ยืม-คืนหนังสือ',
  research: 'สืบค้นข้อมูล/ทำรายงาน',
  study_group: 'คาบเรียนห้องสมุด',
};

export const VisitorsView: React.FC = () => {
  const { db, logVisitor, notify } = useLibrary();
  const today = getTodayISO();
  const thisMonth = today.slice(0, 7);

  const [barcodeInput, setBarcodeInput] = useState('');
  const [purpose, setPurpose] = useState<VisitPurpose>('reading');
  const [groupClassroom, setGroupClassroom] = useState('ม.1/1');
  const [groupCount, setGroupCount] = useState(35);
  const [groupPurpose, setGroupPurpose] = useState<VisitPurpose>('study_group');
  const [bgModalOpen, setBgModalOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(() => {
    const todayTotal = db.visitors
      .filter((v) => v.date === today)
      .reduce((s, v) => s + v.count, 0);
    const monthTotal = db.visitors
      .filter((v) => v.date.startsWith(thisMonth))
      .reduce((s, v) => s + v.count, 0);
    const allTotal = db.visitors.reduce((s, v) => s + v.count, 0);

    const byRoleToday = {
      student: db.visitors
        .filter((v) => v.date === today && v.role === 'student')
        .reduce((s, v) => s + v.count, 0),
      teacher: db.visitors
        .filter((v) => v.date === today && v.role === 'teacher')
        .reduce((s, v) => s + v.count, 0),
      guest: db.visitors
        .filter((v) => v.date === today && v.role === 'guest')
        .reduce((s, v) => s + v.count, 0),
    };

    return { todayTotal, monthTotal, allTotal, byRoleToday };
  }, [db.visitors, today, thisMonth]);

  const handleMemberCheckin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!barcodeInput.trim()) return;
    const res = logVisitor({
      memberCodeOrId: barcodeInput.trim(),
      purpose,
      count: 1,
    });
    if (res.ok) {
      notify('success', res.message);
      setBarcodeInput('');
      inputRef.current?.focus();
    } else {
      notify('error', res.message);
    }
  };

  const handleQuickTap = (role: 'student' | 'teacher' | 'guest', label: string) => {
    const res = logVisitor({
      visitorName: label,
      role,
      classroom: role === 'teacher' ? 'ครู/บุคลากร' : role === 'guest' ? 'บุคคลภายนอก' : 'ทั่วไป',
      purpose,
      count: 1,
    });
    if (res.ok) {
      notify('success', `+1 ${label}`);
    }
  };

  const handleGroupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = logVisitor({
      visitorName: `คาบเรียน/กลุ่มห้อง ${groupClassroom.trim()}`,
      role: 'student',
      classroom: groupClassroom.trim() || 'กลุ่มเรียน',
      purpose: groupPurpose,
      count: Math.max(1, Number(groupCount) || 1),
    });
    if (res.ok) {
      notify('success', res.message);
    }
  };

  const handleExportVisitorsCSV = () => {
    const headers = [
      'วันที่',
      'เวลา',
      'รหัสสมาชิก',
      'ชื่อ/กลุ่มผู้เข้าใช้',
      'ประเภท',
      'ชั้น/สังกัด',
      'วัตถุประสงค์',
      'จำนวน(คน)',
    ];
    const rows = db.visitors.map((v) => [
      formatThaiDate(v.date),
      new Date(v.timestamp).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
      v.memberCode ?? '-',
      v.visitorName,
      v.role === 'teacher' ? 'ครู/บุคลากร' : v.role === 'guest' ? 'บุคคลทั่วไป' : 'นักเรียน',
      v.classroom,
      PURPOSE_LABELS[v.purpose],
      v.count,
    ]);
    downloadCSV('สถิติผู้เข้าใช้บริการห้องสมุด.csv', headers, rows);
    notify('success', 'ส่งออกสถิติผู้เข้าใช้บริการเป็น CSV เรียบร้อย');
  };

  const bgImageUrl = resolveLibraryAssetUrl(db.settings.visitorsBgDataUrl, DEFAULT_VISITORS_BG);

  return (
    <div className="space-y-5">
      {/* Top Scenic Check-In Stage with Member Input Card Placed at the Very Top */}
      <section className="relative overflow-hidden border border-[var(--border)] bg-[#EFF6FF] theme-card p-5 sm:p-6 space-y-5">
        <img
          src={bgImageUrl}
          alt="บรรยากาศจุดเช็กอินผู้เข้าใช้ห้องสมุด"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/15 to-black/35" />

        {/* Header Row + Background Switcher & CSV Export */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="bg-white/92 backdrop-blur-md border border-white/95 rounded-2xl px-4 py-3 shadow-md max-w-2xl">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
              ระบบนับผู้เข้าใช้บริการห้องสมุด
            </h1>
            <p className="text-xs sm:text-sm text-[#334155] mt-0.5 font-medium">
              สแกนบัตรสมาชิก กดนับรายคน หรือบันทึกการเข้าใช้เป็นกลุ่มคาบเรียนได้ทันที
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBgModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white/95 hover:bg-white border border-[#CBD5E1] text-[#0F172A] theme-control shadow-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Image className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>เปลี่ยนภาพพื้นหลัง</span>
            </button>
            <button
              type="button"
              onClick={handleExportVisitorsCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white/95 hover:bg-white border border-[#CBD5E1] text-[#0F172A] theme-control shadow-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>ส่งออก CSV สถิติเข้าใช้</span>
            </button>
          </div>
        </div>

        {/* TOP PROMINENT MEMBER CHECK-IN CARD */}
        <div className="relative z-10 bg-[var(--surface)]/95 backdrop-blur-md border-2 border-[var(--primary)] theme-card p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--ink-secondary)] mr-1">
                วัตถุประสงค์การเข้าใช้:
              </span>
              {(Object.keys(PURPOSE_LABELS) as VisitPurpose[]).map((pKey) => (
                <button
                  key={pKey}
                  type="button"
                  onClick={() => setPurpose(pKey)}
                  className={`px-3 py-1.5 text-xs font-semibold border theme-control cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    purpose === pKey
                      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                      : 'bg-[var(--background)] text-[var(--ink-muted)] border-[var(--border)] hover:text-[var(--ink)]'
                  }`}
                >
                  {PURPOSE_LABELS[pKey]}
                </button>
              ))}
            </div>
            <span className="text-xs text-[var(--ink-muted)] font-mono-tabular hidden md:inline">
              ตัวอย่างรหัส: BWS-69001
            </span>
          </div>

          <form onSubmit={handleMemberCheckin} className="space-y-3">
            <label
              htmlFor="kiosk-visitor-code"
              className="text-sm sm:text-base font-bold text-[var(--ink)] flex items-center gap-2"
            >
              <UserCheck className="w-5 h-5 text-[var(--primary)]" />
              <span>สแกนหรือกรอกรหัสสมาชิกผู้เข้าใช้บริการ</span>
            </label>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Barcode className="w-7 h-7 text-[var(--primary)] absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  id="kiosk-visitor-code"
                  ref={inputRef}
                  type="text"
                  autoFocus
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  placeholder="กรอกรหัสสมาชิก / สแกนบัตรสมาชิก..."
                  className="w-full pl-14 pr-4 py-4 text-xl sm:text-2xl font-bold tracking-wider font-mono-tabular bg-[var(--background)] border-2 border-[var(--border)] text-[var(--ink)] placeholder:text-[var(--ink-muted)]/60 theme-control focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
              <button
                type="submit"
                disabled={!barcodeInput.trim()}
                className="px-8 py-4 text-base font-bold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] disabled:opacity-40 theme-control cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
              >
                เช็กอินเข้าใช้
              </button>
            </div>
          </form>

          {/* Quick Walk-in +1 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <button
              type="button"
              onClick={() => handleQuickTap('student', 'นักเรียน (Walk-in)')}
              className="py-2.5 px-4 bg-[var(--surface-elevated)] border border-[var(--border)] hover:border-[#10B981] text-[var(--ink)] text-sm font-semibold flex items-center justify-center gap-2 theme-control cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4 text-[#10B981]" />
              <span>+1 นักเรียน</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickTap('teacher', 'ครู / บุคลากร')}
              className="py-2.5 px-4 bg-[var(--surface-elevated)] border border-[var(--border)] hover:border-[#60A5FA] text-[var(--ink)] text-sm font-semibold flex items-center justify-center gap-2 theme-control cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4 text-[#60A5FA]" />
              <span>+1 ครู/บุคลากร</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickTap('guest', 'บุคคลทั่วไป')}
              className="py-2.5 px-4 bg-[var(--surface-elevated)] border border-[var(--border)] hover:border-[#F59E0B] text-[var(--ink)] text-sm font-semibold flex items-center justify-center gap-2 theme-control cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4 text-[#F59E0B]" />
              <span>+1 บุคคลทั่วไป</span>
            </button>
          </div>
        </div>
      </section>

      {/* Compact 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card px-3.5 py-2.5">
          <div className="text-[11px] text-[var(--ink-muted)]">ผู้เข้าใช้บริการวันนี้</div>
          <div className="text-xl font-bold text-[#10B981] font-mono-tabular mt-0.5 flex items-baseline gap-1.5">
            <span>{stats.todayTotal.toLocaleString('th-TH')}</span>
            <span className="text-[11px] text-[var(--ink-muted)] font-normal">คน</span>
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] mt-0.5 tabular-nums truncate">
            นร. {stats.byRoleToday.student} · ครู {stats.byRoleToday.teacher} · ทั่วไป {stats.byRoleToday.guest}
          </div>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card px-3.5 py-2.5">
          <div className="text-[11px] text-[var(--ink-muted)]">ยอดเข้าใช้เดือนนี้</div>
          <div className="text-xl font-bold text-[var(--ink)] font-mono-tabular mt-0.5 flex items-baseline gap-1.5">
            <span>{stats.monthTotal.toLocaleString('th-TH')}</span>
            <span className="text-[11px] text-[var(--ink-muted)] font-normal">คน</span>
          </div>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card px-3.5 py-2.5">
          <div className="text-[11px] text-[var(--ink-muted)]">ยอดเข้าใช้สะสมทั้งหมด</div>
          <div className="text-xl font-bold text-[var(--ink)] font-mono-tabular mt-0.5 flex items-baseline gap-1.5">
            <span>{stats.allTotal.toLocaleString('th-TH')}</span>
            <span className="text-[11px] text-[var(--ink-muted)] font-normal">คน</span>
          </div>
        </div>

        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card px-3.5 py-2.5">
          <div className="text-[11px] text-[var(--ink-muted)]">จำนวนรายการเช็กอิน</div>
          <div className="text-xl font-bold text-[var(--primary)] font-mono-tabular mt-0.5 flex items-baseline gap-1.5">
            <span>{db.visitors.length.toLocaleString('th-TH')}</span>
            <span className="text-[11px] text-[var(--ink-muted)] font-normal">ครั้ง</span>
          </div>
        </div>
      </div>

      {/* Group / Whole Class Entry Card */}
      <form
        onSubmit={handleGroupSubmit}
        className="bg-[var(--surface)] border border-[var(--border)] theme-card p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold text-[var(--ink)]">
              บันทึกการเข้าใช้เป็นกลุ่ม / ทั้งห้องเรียน
            </h2>
          </div>
          <span className="text-xs text-[var(--ink-muted)]">
            บวกยอดรวมเข้าสถิติรายวันและรายเดือนทันที
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end text-sm">
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ระดับชั้น / ห้อง
            </label>
            <input
              required
              type="text"
              value={groupClassroom}
              onChange={(e) => setGroupClassroom(e.target.value)}
              placeholder="เช่น ม.2/1"
              className="w-full px-3 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              จำนวนนักเรียน (คน)
            </label>
            <input
              required
              type="number"
              min={1}
              max={500}
              value={groupCount}
              onChange={(e) => setGroupCount(Number(e.target.value))}
              className="w-full px-3 py-2.5 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              กิจกรรม / วัตถุประสงค์
            </label>
            <select
              value={groupPurpose}
              onChange={(e) => setGroupPurpose(e.target.value as VisitPurpose)}
              className="w-full px-3 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
            >
              {(Object.keys(PURPOSE_LABELS) as VisitPurpose[]).map((pKey) => (
                <option key={pKey} value={pKey}>
                  {PURPOSE_LABELS[pKey]}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 px-5 text-sm font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control cursor-pointer whitespace-nowrap"
          >
            บันทึกกลุ่มเข้าใช้ (+{groupCount} คน)
          </button>
        </div>
      </form>

      <HeaderBgModal
        isOpen={bgModalOpen}
        onClose={() => setBgModalOpen(false)}
        target="visitors"
      />
    </div>
  );
};
