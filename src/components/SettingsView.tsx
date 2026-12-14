import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  BookOpen,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Image,
  ImagePlus,
  Lock,
  Palette,
  Phone,
  RotateCcw,
  Save,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEFAULT_HERO_BG, resolveLibraryAssetUrl } from '../data/defaultAssets';
import { DEVELOPER_CREDIT } from '../data/seedData';
import {
  BACKUP_DATASETS,
  BackupDatasetKey,
  exportAllImportantCSVs,
  exportDatasetCSV,
  exportDatasetExcel,
  exportFullDatabaseExcel,
  exportStandaloneArchiveHTML,
} from '../utils/backupExport';
import { downloadJSON } from '../utils/csvExport';
import { ConverterMode, DatabaseConverterModal } from './DatabaseConverterModal';
import { FontSizePicker } from './FontSizePicker';
import { StampRewardTiersSection } from './StampRewardTiersSection';
import { ThemePicker } from './ThemePicker';

interface SettingsViewProps {
  onOpenLogoModal?: () => void;
  onOpenHeaderBgModal?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onOpenLogoModal,
  onOpenHeaderBgModal,
}) => {
  const {
    db,
    currentUser,
    updateSettings,
    exportDatabaseJSON,
    importDatabaseJSON,
    resetToSampleData,
    notify,
  } = useLibrary();

  const [form, setForm] = useState(db.settings);
  const [confirmReset, setConfirmReset] = useState(false);
  const [converterOpen, setConverterOpen] = useState(false);
  const [converterMode, setConverterMode] = useState<ConverterMode>('books');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isSuperadmin = currentUser?.role === 'superadmin';

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      themeId: db.settings.themeId,
      logoDataUrl: db.settings.logoDataUrl,
    }));
  }, [db.settings.themeId, db.settings.logoDataUrl]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateSettings({
      libraryName: form.libraryName,
      schoolName: form.schoolName,
      studentMaxBooks: Math.max(1, Number(form.studentMaxBooks)),
      studentLoanDays: Math.max(1, Number(form.studentLoanDays)),
      teacherMaxBooks: Math.max(1, Number(form.teacherMaxBooks)),
      teacherLoanDays: Math.max(1, Number(form.teacherLoanDays)),
      finePerDay: Math.max(0, Number(form.finePerDay)),
      graceDays: Math.max(0, Number(form.graceDays)),
      holdExpiryDays: Math.max(1, Number(form.holdExpiryDays)),
      maxRenewals: Math.max(0, Number(form.maxRenewals)),
      stampsPerCard: Math.max(1, Number(form.stampsPerCard ?? 10)),
      stampRewardTitle: form.stampRewardTitle?.trim() || 'ของที่ระลึก / เกียรติบัตรยอดนักอ่าน',
    });
    if (res.ok) notify('success', 'บันทึกระเบียบห้องสมุดเรียบร้อย');
    else notify('error', res.message);
  };

  const handleBackup = () => {
    const content = exportDatabaseJSON();
    downloadJSON(`backup-library-${new Date().toISOString().slice(0, 10)}.json`, content);
    notify('success', 'ดาวน์โหลดไฟล์สำรองข้อมูล (.json) เรียบร้อย');
  };

  const handleBackupExcelAll = () => {
    exportFullDatabaseExcel(db);
    notify('success', 'ดาวน์โหลดไฟล์สำรองข้อมูล Excel ครบทุกตาราง (.xlsx) เรียบร้อย');
  };

  const handleBackupAllCSVs = () => {
    const count = exportAllImportantCSVs(db);
    notify('success', `กำลังดาวน์โหลดไฟล์สำรองข้อมูล CSV สำคัญทั้งหมด (${count} ไฟล์)`);
  };

  const handleBackupArchiveHTML = () => {
    exportStandaloneArchiveHTML(db);
    notify('success', 'ดาวน์โหลดเอกสารสำรองฐานข้อมูลแบบเปิดอ่านออฟไลน์ (.html) เรียบร้อย');
  };

  const getDatasetRecordCount = (key: BackupDatasetKey): number => {
    switch (key) {
      case 'books_copies':
        return db.copies.length;
      case 'members':
        return db.members.length;
      case 'loans':
        return db.loans.length;
      case 'fines':
        return db.fines.length;
      case 'visitors':
        return db.visitors.length;
      case 'bookings_holds':
        return db.roomBookings.length + db.reservations.length;
      case 'bibliographies':
        return (db.bibliographies ?? []).length;
    }
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      const res = importDatabaseJSON(text);
      if (res.ok) notify('success', res.message);
      else notify('error', res.message);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
          ตั้งค่าระเบียบห้องสมุด โทนสี โลโก้ และสำรองข้อมูล
        </h1>
        <p className="text-sm text-[var(--ink-muted)] mt-1">
          ปรับเปลี่ยนโทนสีของโปรแกรม แก้ไขโลโก้โรงเรียน กำหนดสิทธิ์การยืม-คืน และสำรองฐานข้อมูล IndexedDB
        </p>
      </div>

      {/* Theme, Logo & Header Background Customization */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-[var(--surface)] border border-[var(--border)] theme-card p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
            <Palette className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold text-[var(--ink)]">
              ธีมสีและรูปแบบหน้าจอโปรแกรม (โทนเย็น / สบายตา)
            </h2>
          </div>
          <p className="text-xs text-[var(--ink-muted)]">
            คลิกเลือกธีมที่ต้องการ แต่ละธีมมีทั้งโทนสีและโครงสร้างหน้าจอ (แถบเมนูบน / แถบข้างลอย / แถบข้างมาตรฐาน) ที่แตกต่างกัน
          </p>
          <ThemePicker />

          <div className="pt-4 border-t border-[var(--border)] space-y-2.5">
            <div className="text-xs font-semibold text-[var(--ink)]">
              ปรับขนาดตัวอักษรและเมนู (3 ขนาด)
            </div>
            <FontSizePicker />
          </div>
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-5 flex flex-col justify-between space-y-3">
            <h2 className="text-sm font-semibold text-[var(--ink)] border-b border-[var(--border)] pb-2.5">
              โลโก้ห้องสมุด / ตราโรงเรียน
            </h2>
            <div className="flex items-center justify-center p-3 bg-[var(--background)] border border-[var(--border)] theme-control">
              {db.settings.logoDataUrl ? (
                <img
                  src={db.settings.logoDataUrl}
                  alt="โลโก้โรงเรียน"
                  className="w-16 h-16 object-contain"
                />
              ) : (
                <div className="w-14 h-14 bg-[var(--primary)] text-white flex items-center justify-center">
                  <BookOpen className="w-7 h-7" />
                </div>
              )}
            </div>
            {onOpenLogoModal && (
              <button
                type="button"
                onClick={onOpenLogoModal}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white theme-control cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>แก้ไขโลโก้</span>
              </button>
            )}
          </div>

          <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-5 flex flex-col justify-between space-y-3">
            <h2 className="text-sm font-semibold text-[var(--ink)] border-b border-[var(--border)] pb-2.5">
              ภาพพื้นหลังส่วนหัว (Header)
            </h2>
            <div className="h-20 bg-[#0B0D12] border border-[var(--border)] overflow-hidden theme-control">
              <img
                src={resolveLibraryAssetUrl(db.settings.headerBgDataUrl, DEFAULT_HERO_BG)}
                alt="ภาพพื้นหลัง Header"
                className="w-full h-full object-cover opacity-80"
              />
            </div>
            {onOpenHeaderBgModal && (
              <button
                type="button"
                onClick={onOpenHeaderBgModal}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold bg-[var(--surface-elevated)] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--ink)] theme-control cursor-pointer"
              >
                <Image className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>เปลี่ยนภาพพื้นหลัง Header</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Library Policies Form */}
      <form
        onSubmit={handleSave}
        className="bg-[var(--surface)] border border-[var(--border)] p-6 space-y-5"
      >
        <h2 className="text-base font-semibold text-[var(--ink)] border-b border-[var(--border)] pb-3">
          ข้อมูลห้องสมุดและเงื่อนไขการยืม-คืน
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ชื่อห้องสมุด
            </label>
            <input
              type="text"
              value={form.libraryName}
              onChange={(e) => setForm({ ...form, libraryName: e.target.value })}
              className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ชื่อโรงเรียน / สถานศึกษา
            </label>
            <input
              type="text"
              value={form.schoolName}
              onChange={(e) => setForm({ ...form, schoolName: e.target.value })}
              className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              นักเรียน: สูงสุด (เล่ม)
            </label>
            <input
              type="number"
              min={1}
              value={form.studentMaxBooks}
              onChange={(e) => setForm({ ...form, studentMaxBooks: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              นักเรียน: นาน (วัน)
            </label>
            <input
              type="number"
              min={1}
              value={form.studentLoanDays}
              onChange={(e) => setForm({ ...form, studentLoanDays: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ครู/บุคลากร: สูงสุด (เล่ม)
            </label>
            <input
              type="number"
              min={1}
              value={form.teacherMaxBooks}
              onChange={(e) => setForm({ ...form, teacherMaxBooks: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ครู/บุคลากร: นาน (วัน)
            </label>
            <input
              type="number"
              min={1}
              value={form.teacherLoanDays}
              onChange={(e) => setForm({ ...form, teacherLoanDays: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ค่าปรับเกินกำหนด (บาท/วัน)
            </label>
            <input
              type="number"
              min={0}
              value={form.finePerDay}
              onChange={(e) => setForm({ ...form, finePerDay: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ระยะผ่อนผัน (วัน)
            </label>
            <input
              type="number"
              min={0}
              value={form.graceDays}
              onChange={(e) => setForm({ ...form, graceDays: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              เก็บคิวจองรอรับ (วัน)
            </label>
            <input
              type="number"
              min={1}
              value={form.holdExpiryDays}
              onChange={(e) => setForm({ ...form, holdExpiryDays: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ต่ออายุสูงสุด (ครั้ง)
            </label>
            <input
              type="number"
              min={0}
              value={form.maxRenewals}
              onChange={(e) => setForm({ ...form, maxRenewals: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm pt-2 border-t border-[var(--border)]">
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              แสตมป์สะสมต่อบัตร 1 ใบ (ยืม 1 เล่ม = 1 ดวง)
            </label>
            <input
              type="number"
              min={1}
              max={50}
              value={form.stampsPerCard ?? 10}
              onChange={(e) => setForm({ ...form, stampsPerCard: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ชื่อของรางวัลเมื่อสะสมแสตมป์ครบ
            </label>
            <input
              type="text"
              value={form.stampRewardTitle ?? 'ของที่ระลึก / เกียรติบัตรยอดนักอ่าน'}
              onChange={(e) => setForm({ ...form, stampRewardTitle: e.target.value })}
              className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>บันทึกการตั้งค่า</span>
          </button>
        </div>
      </form>

      {/* Multi-Tier Stamp Rewards Manager */}
      <div className="bg-[var(--surface)] border border-[var(--border)] p-6">
        <StampRewardTiersSection />
      </div>

      {/* Legacy Database File Converter */}
      <div className="bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-5 h-5 text-[var(--primary)]" />
            <h2 className="text-base font-semibold text-[var(--ink)]">
              ระบบแปลงไฟล์ฐานข้อมูลห้องสมุดเก่า (หนังสือ &amp; สมาชิก)
            </h2>
          </div>
        </div>

        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
          รองรับการนำไฟล์ฐานข้อมูลจากโปรแกรมห้องสมุดเดิม (.xlsx, .xls, .csv รหัสภาษาไทย Windows-874/UTF-8, .tsv, .txt, .json)
          มาจับคู่คอลัมน์เพื่อแปลงเป็นไฟล์มาตรฐานสำหรับใช้งานกับโปรแกรมของเรา หรือกดนำเข้าสู่ระบบได้ทันที
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setConverterMode('books');
              setConverterOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[var(--primary)]" />
            <span>แปลงฐานข้อมูลหนังสือเก่า</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setConverterMode('members');
              setConverterOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#10B981]" />
            <span>แปลงฐานข้อมูลสมาชิกเก่า</span>
          </button>
        </div>
      </div>

      {/* Backup & Restore Center (Excel, CSV, HTML Archive & JSON) */}
      <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-[var(--primary)]" />
            <h2 className="text-base font-semibold text-[var(--ink)]">
              ศูนย์สำรองและกู้คืนข้อมูลสำคัญ (Excel / CSV / JSON / เอกสารออฟไลน์)
            </h2>
          </div>
          {!isSuperadmin && (
            <span className="inline-flex items-center gap-1 text-xs text-[#F59E0B]">
              <Lock className="w-3.5 h-3.5" />
              <span>การกู้คืนและล้างข้อมูลสงวนสิทธิ์ระดับ Superadmin</span>
            </span>
          )}
        </div>

        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
          สามารถส่งออกไฟล์สำรองข้อมูลสำคัญได้หลายรูปแบบ ทั้งไฟล์ Microsoft Excel (.xlsx) รวมทุกตารางในไฟล์เดียว,
          ไฟล์ CSV ภาษาไทยพร้อมใช้งาน, เอกสารสำรองเปิดดูออฟไลน์ (.html) และไฟล์ระบบเต็มรูปแบบ (.json) เพื่อใช้กู้คืนฐานข้อมูลทั้งหมด
        </p>

        {/* Primary Master Backup Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={handleBackupExcelAll}
            className="flex flex-col items-start gap-1.5 p-3.5 rounded-xl bg-[#ECFDF5] border border-[#10B981]/40 text-left hover:border-[#059669] hover:shadow-sm transition-all cursor-pointer"
          >
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#047857]">
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>สำรองเป็น Excel (.xlsx)</span>
            </div>
            <span className="text-[11px] text-[#065F46]">
              รวมครบ 9 ตารางสำคัญในไฟล์เดียว เปิดแก้หรือพิมพ์ส่งผู้บริหารได้ทันที
            </span>
          </button>

          <button
            type="button"
            onClick={handleBackupAllCSVs}
            className="flex flex-col items-start gap-1.5 p-3.5 rounded-xl bg-[#EFF6FF] border border-[#0284C7]/35 text-left hover:border-[#0284C7] hover:shadow-sm transition-all cursor-pointer"
          >
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#0369A1]">
              <Download className="w-4 h-4 shrink-0" />
              <span>สำรองชุด CSV ทั้งหมด</span>
            </div>
            <span className="text-[11px] text-[#0C4A6E]">
              ดาวน์โหลดไฟล์ CSV สำคัญ 7 ชุด (UTF-8 BOM อ่านไทยชัดเจนใน Excel)
            </span>
          </button>

          <button
            type="button"
            onClick={handleBackupArchiveHTML}
            className="flex flex-col items-start gap-1.5 p-3.5 rounded-xl bg-[#FEFCE8] border border-[#CA8A04]/35 text-left hover:border-[#CA8A04] hover:shadow-sm transition-all cursor-pointer"
          >
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#A16207]">
              <FileText className="w-4 h-4 shrink-0" />
              <span>เอกสารสำรอง (.html)</span>
            </div>
            <span className="text-[11px] text-[#713F12]">
              เปิดดูรายงานและสั่งพิมพ์ได้ทุกเครื่องแม้ไม่มีโปรแกรม Excel
            </span>
          </button>

          <button
            type="button"
            onClick={handleBackup}
            className="flex flex-col items-start gap-1.5 p-3.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border)] text-left hover:border-[var(--primary)] hover:shadow-sm transition-all cursor-pointer"
          >
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <Database className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <span>สำรองระบบเต็ม (.json)</span>
            </div>
            <span className="text-[11px] text-[var(--ink-muted)]">
              เก็บครบ 100% ทั้งภาพปก บัตร ตั้งค่า และบัญชีผู้ใช้สำหรับกู้คืน
            </span>
          </button>
        </div>

        {/* Per-Dataset Important CSV & Excel Table */}
        <div className="border border-[var(--border)] rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-[var(--background)]/70 border-b border-[var(--border)] flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink)]">
              เลือกสำรองเฉพาะหมวดข้อมูลสำคัญ (CSV / Excel แยกไฟล์)
            </span>
            <span className="text-[11px] text-[var(--ink-muted)] font-mono-tabular">
              {BACKUP_DATASETS.length} หมวดหลัก
            </span>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {BACKUP_DATASETS.map((dataset) => {
              const count = getDatasetRecordCount(dataset.key);
              return (
                <div
                  key={dataset.key}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--surface-elevated)]/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-[var(--ink)]">
                        {dataset.label}
                      </span>
                      <span className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                        · {count.toLocaleString()} รายการ
                      </span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)] mt-0.5 truncate">
                      {dataset.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        exportDatasetCSV(db, dataset.key);
                        notify('success', `ส่งออกไฟล์ ${dataset.label} (.csv) เรียบร้อย`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border)] bg-[var(--background)] text-[var(--ink)] hover:border-[#0284C7] hover:text-[#0284C7] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportDatasetExcel(db, dataset.key);
                        notify('success', `ส่งออกไฟล์ ${dataset.label} (.xlsx) เรียบร้อย`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#10B981]/40 bg-[#ECFDF5] text-[#047857] hover:border-[#059669] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>Excel</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Superadmin Restore & Reset Controls */}
        {isSuperadmin && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--border)]">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[var(--background)] border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>นำเข้าไฟล์สำรองเพื่อกู้คืน (.json)</span>
            </button>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[var(--background)] border border-[#EF4444]/40 text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>รีเซ็ตเป็นข้อมูลตัวอย่าง</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 p-1.5 border border-[#EF4444]/40 bg-[#EF4444]/10">
                <span className="text-xs text-[#EF4444] px-2">ยืนยันการล้างข้อมูลปัจจุบัน?</span>
                <button
                  type="button"
                  onClick={() => {
                    const res = resetToSampleData();
                    setConfirmReset(false);
                    if (res.ok) notify('info', res.message);
                    else notify('error', res.message);
                  }}
                  className="px-3 py-1 text-xs font-medium bg-[#EF4444] text-white cursor-pointer"
                >
                  ยืนยัน
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2.5 py-1 text-xs border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] cursor-pointer"
                >
                  ยกเลิก
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Program Developer Credit */}
      <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-semibold text-[var(--primary)]">ผู้จัดทำโปรแกรม</div>
            <div className="text-base font-bold text-[var(--ink)]">{DEVELOPER_CREDIT.name}</div>
            <div className="text-xs text-[var(--ink-secondary)]">{DEVELOPER_CREDIT.role}</div>
          </div>
        </div>
        <div className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--background)] border border-[var(--border)] theme-control text-xs font-mono-tabular text-[var(--ink)] shrink-0">
          <Phone className="w-3.5 h-3.5 text-[#10B981]" />
          <span>โทร {DEVELOPER_CREDIT.phone}</span>
        </div>
      </div>
      <DatabaseConverterModal
        isOpen={converterOpen}
        initialMode={converterMode}
        onClose={() => setConverterOpen(false)}
      />
    </div>
  );
};
