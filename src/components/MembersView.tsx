import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Award,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  Gift,
  ImagePlus,
  Palette,
  Printer,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEFAULT_HERO_BG, DEFAULT_OPAC_LOUNGE_BG } from '../data/defaultAssets';
import {
  DEFAULT_STAMP_REWARD_TIERS,
  MEMBER_CARD_BACKGROUNDS,
  MEMBER_CARD_STYLES,
  Member,
  MemberCardBgId,
  MemberCardStyleId,
  MemberRole,
  MemberStatus,
  StampRewardTier,
} from '../types/library';
import { downloadCSV } from '../utils/csvExport';
import { formatCurrency, formatThaiDate } from '../utils/dateUtils';
import {
  convertRowsToMembers,
  downloadMemberTemplateXLSX,
  parseAnySpreadsheetFile,
  parsePastedMembersText,
} from '../utils/fileImportParser';
import { captureVideoFrameToDataUrl, resizeImageFileToDataUrl } from '../utils/imageUtils';
import { BarcodeSVG } from './BarcodeSVG';
import { DatabaseConverterModal } from './DatabaseConverterModal';
import { PrintPayload } from './PrintSheetModal';
import { StampRewardTiersSection } from './StampRewardTiersSection';
import { StudentCardPreview } from './StudentCardPreview';

interface MembersViewProps {
  onOpenPrint: (payload: PrintPayload) => void;
}

const PAGE_SIZE = 50;

export const MembersView: React.FC<MembersViewProps> = ({ onOpenPrint }) => {
  const {
    db,
    addMember,
    updateMember,
    deleteMember,
    importMembersBatch,
    redeemMemberStamps,
    updateSettings,
    notify,
  } = useLibrary();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | MemberRole>('all');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [detailMemberId, setDetailMemberId] = useState<string | null>(null);

  // Add/Edit modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formPrefix, setFormPrefix] = useState('เด็กหญิง');
  const [formFirst, setFormFirst] = useState('');
  const [formLast, setFormLast] = useState('');
  const [formRole, setFormRole] = useState<MemberRole>('student');
  const [formClassroom, setFormClassroom] = useState('ม.1/1');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formStatus, setFormStatus] = useState<MemberStatus>('active');
  const [formPhoto, setFormPhoto] = useState<string | undefined>(undefined);

  // Webcam photo capture state
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const photoFileRef = useRef<HTMLInputElement>(null);

  // Batch Import Modal (Files + Text)
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isConverterOpen, setIsConverterOpen] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [updateExistingOnImport, setUpdateExistingOnImport] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [fileImportFeedback, setFileImportFeedback] = useState<{
    type: 'error' | 'warning';
    fileName: string;
    message: string;
    detail?: string;
    pendingMembers?: Omit<Member, 'id' | 'joinedAt'>[];
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stampTiers: StampRewardTier[] = useMemo(() => {
    const raw =
      db.settings.stampRewardTiers && db.settings.stampRewardTiers.length > 0
        ? db.settings.stampRewardTiers
        : DEFAULT_STAMP_REWARD_TIERS;
    return [...raw].sort((a, b) => a.stampsRequired - b.stampsRequired);
  }, [db.settings.stampRewardTiers]);

  const stampsPerCard = Math.max(1, stampTiers[0]?.stampsRequired ?? db.settings.stampsPerCard ?? 10);
  const stampRewardTitle =
    stampTiers[0]?.rewardTitle?.trim() ||
    db.settings.stampRewardTitle?.trim() ||
    'ของที่ระลึก / เกียรติบัตรยอดนักอ่าน';

  const [isStampTiersModalOpen, setIsStampTiersModalOpen] = useState(false);

  const parsedPastedResult = useMemo(() => parsePastedMembersText(batchText), [batchText]);

  const getMemberStamps = (m: Member) => {
    const loanCount = db.loans.filter((l) => l.memberId === m.id).length;
    const earned = Math.max(m.stampsEarned ?? 0, loanCount);
    const redeemed = m.stampsRedeemed ?? 0;
    const available = Math.max(0, earned - redeemed);
    const currentCardCount =
      available === 0 ? 0 : available % stampsPerCard || stampsPerCard;
    const readyRewards = stampTiers.filter((t) => available >= t.stampsRequired).length;
    return { earned, redeemed, available, currentCardCount, readyRewards };
  };

  // Student ID Card Studio Modal (5 Styles x 5 Backgrounds + Show/Hide Photo)
  const [isCardStudioOpen, setIsCardStudioOpen] = useState(false);
  const [studioStyle, setStudioStyle] = useState<MemberCardStyleId>(
    db.settings.memberCardStyle || 'classic-royal',
  );
  const [studioBg, setStudioBg] = useState<MemberCardBgId>(
    db.settings.memberCardBg || 'clean-ivory',
  );
  const [studioShowPhoto, setStudioShowPhoto] = useState<boolean>(
    db.settings.memberCardShowPhoto ?? true,
  );
  const [studioPreviewMemberId, setStudioPreviewMemberId] = useState<string>('');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
    setCameraError('');
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const startCamera = async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('เบราว์เซอร์หรืออุปกรณ์นี้ไม่รองรับการเปิดกล้อง');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 40);
    } catch {
      setCameraError('ไม่สามารถเข้าถึงกล้องได้ กรุณาอนุญาตสิทธิ์กล้องในเบราว์เซอร์ หรือเลือกแนบรูปจากเครื่อง');
    }
  };

  const handleCaptureSnapshot = () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrameToDataUrl(videoRef.current, 280, 320);
    if (dataUrl) {
      setFormPhoto(dataUrl);
      stopCamera();
      notify('success', 'ถ่ายรูปสมาชิกเรียบร้อย');
    }
  };

  const handleAttachPhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 280, 320, 0.86, false);
      setFormPhoto(dataUrl);
      stopCamera();
      notify('success', 'แนบรูปภาพสมาชิกเรียบร้อย');
    } catch {
      notify('error', 'ไม่สามารถอ่านไฟล์รูปภาพได้');
    }
  };

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.members.filter((m) => {
      if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      if (!q) return true;
      return (
        m.memberCode.toLowerCase().includes(q) ||
        `${m.prefix}${m.firstName} ${m.lastName}`.toLowerCase().includes(q) ||
        m.classroom.toLowerCase().includes(q)
      );
    });
  }, [db.members, search, roleFilter]);

  const openCardStudio = () => {
    setStudioStyle(db.settings.memberCardStyle || 'classic-royal');
    setStudioBg(db.settings.memberCardBg || 'clean-ivory');
    setStudioShowPhoto(db.settings.memberCardShowPhoto ?? true);
    const firstSelected =
      selectedIds.size > 0
        ? db.members.find((m) => selectedIds.has(m.id))?.id
        : filteredMembers[0]?.id || db.members[0]?.id || '';
    setStudioPreviewMemberId(firstSelected || '');
    setIsCardStudioOpen(true);
  };

  const studioSampleMember = useMemo(
    () =>
      db.members.find((m) => m.id === studioPreviewMemberId) ||
      filteredMembers[0] ||
      db.members[0] ||
      null,
    [db.members, filteredMembers, studioPreviewMemberId],
  );

  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedMembers = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredMembers.slice(start, start + PAGE_SIZE);
  }, [filteredMembers, safePage]);

  const detailMember = useMemo(
    () => db.members.find((m) => m.id === detailMemberId) ?? null,
    [db.members, detailMemberId],
  );

  const openAddModal = () => {
    stopCamera();
    setEditingMember(null);
    const nextNum = String(69000 + db.members.length + 1);
    setFormCode(`BWS-${nextNum}`);
    setFormPrefix('เด็กหญิง');
    setFormFirst('');
    setFormLast('');
    setFormRole('student');
    setFormClassroom('ม.1/1');
    setFormPhone('');
    setFormEmail('');
    setFormStatus('active');
    setFormPhoto(undefined);
    setIsModalOpen(true);
  };

  const openEditModal = (m: Member) => {
    stopCamera();
    setEditingMember(m);
    setFormCode(m.memberCode);
    setFormPrefix(m.prefix);
    setFormFirst(m.firstName);
    setFormLast(m.lastName);
    setFormRole(m.role);
    setFormClassroom(m.classroom);
    setFormPhone(m.phone);
    setFormEmail(m.email);
    setFormStatus(m.status);
    setFormPhoto(m.photoDataUrl);
    setIsModalOpen(true);
  };

  const closeMemberModal = () => {
    stopCamera();
    setIsModalOpen(false);
  };

  const handleSaveMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingMember) {
      const res = updateMember(editingMember.id, {
        memberCode: formCode.trim(),
        prefix: formPrefix,
        firstName: formFirst.trim(),
        lastName: formLast.trim(),
        role: formRole,
        classroom: formClassroom.trim(),
        phone: formPhone.trim(),
        email: formEmail.trim(),
        status: formStatus,
        photoDataUrl: formPhoto,
      });
      if (res.ok) {
        notify('success', res.message);
        closeMemberModal();
      } else {
        notify('error', res.message);
      }
      return;
    }

    const res = addMember({
      memberCode: formCode.trim(),
      prefix: formPrefix,
      firstName: formFirst.trim(),
      lastName: formLast.trim(),
      role: formRole,
      classroom: formClassroom.trim(),
      phone: formPhone.trim(),
      email: formEmail.trim(),
      status: formStatus,
      photoDataUrl: formPhoto,
    });
    if (res.ok) {
      notify('success', res.message);
      closeMemberModal();
    } else {
      notify('error', 'ไม่สามารถเพิ่มสมาชิกได้', res.message);
    }
  };

  const processImportFile = async (file: File) => {
    setFileImportFeedback(null);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      const rows = await parseAnySpreadsheetFile(file);
      let parsedMembers = convertRowsToMembers(rows);

      // For text-based files (.csv/.tsv/.txt), also fall back to the same parser used by copy-paste
      if (parsedMembers.length === 0 && (ext === 'csv' || ext === 'tsv' || ext === 'txt')) {
        const rawText = await file.text();
        const fallback = parsePastedMembersText(rawText);
        if (fallback.members.length > 0) {
          parsedMembers = fallback.members;
        }
      }

      if (parsedMembers.length === 0) {
        const sampleKeys = rows[0] ? Object.keys(rows[0]).filter((k) => !k.startsWith('__col_')) : [];
        const detailMsg =
          rows.length === 0
            ? `ไม่พบข้อมูลตารางภายในไฟล์ "${file.name}"`
            : sampleKeys.length > 0
              ? `พบ ${rows.length} แถว (หัวคอลัมน์ที่พบ: ${sampleKeys.slice(0, 6).join(', ')}) แต่ไม่พบคอลัมน์รหัสสมาชิกและชื่อ`
              : `พบ ${rows.length} แถว แต่รูปแบบคอลัมน์ยังไม่ตรง (ต้องมี รหัสสมาชิก และ ชื่อ)`;
        setFileImportFeedback({
          type: 'error',
          fileName: file.name,
          message: 'ไม่พบข้อมูลสมาชิกที่ถูกต้องในไฟล์',
          detail: detailMsg,
        });
        notify('error', 'ไม่พบข้อมูลสมาชิกที่ถูกต้องในไฟล์', detailMsg);
        return;
      }

      const res = importMembersBatch(parsedMembers, {
        updateExisting: updateExistingOnImport,
      });
      if (res.ok) {
        notify('success', 'นำเข้าสมาชิกจากไฟล์สำเร็จ', res.message);
        setFileImportFeedback(null);
        setIsImportOpen(false);
        setPage(1);
      } else {
        setFileImportFeedback({
          type: 'warning',
          fileName: file.name,
          message: 'ไม่สามารถนำเข้าสมาชิกจากไฟล์ได้',
          detail: res.message,
          pendingMembers: parsedMembers,
        });
        notify('error', 'ไม่สามารถนำเข้าสมาชิกได้', res.message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'รองรับไฟล์ .xlsx, .xls, .csv, .tsv, .txt, .json';
      setFileImportFeedback({
        type: 'error',
        fileName: file.name,
        message: 'ไม่สามารถอ่านไฟล์ที่แนบได้',
        detail: msg,
      });
      notify('error', 'ไม่สามารถอ่านไฟล์ได้', 'รองรับไฟล์ .xlsx, .xls, .csv, .tsv, .txt, .json');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processImportFile(file);
  };

  const handleBatchTextImport = () => {
    if (parsedPastedResult.members.length === 0) {
      notify(
        'error',
        'ไม่พบข้อมูลสมาชิกที่นำเข้าได้',
        'กรุณาวางข้อมูลจาก Excel/Google Sheets หรือระบุ รหัสสมาชิก,คำนำหน้า,ชื่อ,นามสกุล,ห้องเรียน',
      );
      return;
    }
    const res = importMembersBatch(parsedPastedResult.members, {
      updateExisting: updateExistingOnImport,
    });
    if (res.ok) {
      notify('success', 'นำเข้าสมาชิกจากการวางข้อความสำเร็จ', res.message);
      setBatchText('');
      setIsImportOpen(false);
      setPage(1);
    } else {
      notify('error', 'ไม่สามารถนำเข้าสมาชิกได้', res.message);
    }
  };

  const handleFillSamplePaste = () => {
    const existing = new Set(db.members.map((m) => m.memberCode.toUpperCase()));
    let num = 69501;
    while (existing.has(`BWS-${num}`)) num++;
    const code1 = `BWS-${num}`;
    let num2 = num + 1;
    while (existing.has(`BWS-${num2}`)) num2++;
    const code2 = `BWS-${num2}`;
    setBatchText(
      `${code1}\tเด็กชาย\tธนดล\tใจดี\tนักเรียน\tม.2/3\t081-000-1122\n${code2}\tนางสาว\tกมลวรรณ\tสุขใส\tนักเรียน\tม.5/2\t082-000-3344`,
    );
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePrintCards = () => {
    const list =
      selectedIds.size > 0
        ? db.members.filter((m) => selectedIds.has(m.id))
        : filteredMembers.slice(0, 40);
    if (list.length === 0) {
      notify('warning', 'ไม่พบรายชื่อสมาชิกสำหรับพิมพ์บัตร');
      return;
    }
    onOpenPrint({ type: 'member-cards', members: list });
  };

  const handleExportMembersCSV = () => {
    const headers = ['รหัสสมาชิก', 'คำนำหน้า', 'ชื่อ', 'นามสกุล', 'ประเภท', 'ห้องเรียน/สังกัด', 'เบอร์โทร', 'สถานะ'];
    const rows = db.members.map((m) => [
      m.memberCode,
      m.prefix,
      m.firstName,
      m.lastName,
      m.role === 'teacher' ? 'ครู/บุคลากร' : 'นักเรียน',
      m.classroom,
      m.phone,
      m.status === 'active' ? 'ปกติ' : 'ระงับสิทธิ์',
    ]);
    downloadCSV('ทะเบียนสมาชิกห้องสมุด.csv', headers, rows);
    notify('success', 'ส่งออกรายชื่อสมาชิกเป็น CSV เรียบร้อย');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
            ทะเบียนสมาชิกและพิมพ์บัตรประจำตัว
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1 font-mono-tabular">
            สมาชิกทั้งหมด {db.members.length.toLocaleString('th-TH')} คน · ถ่ายรูป/แนบรูปสมาชิก นำเข้าไฟล์ และพิมพ์บัตร A4
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsStampTiersModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[var(--surface-elevated)] border border-amber-500/40 text-[var(--ink)] hover:border-amber-500 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Gift className="w-4 h-4 text-amber-500" />
            <span>ตั้งค่ารางวัลแสตมป์ ({stampTiers.length})</span>
          </button>
          <button
            onClick={openCardStudio}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Palette className="w-4 h-4 text-[var(--primary)]" />
            <span>ออกแบบบัตร (5 สไตล์ / 5 พื้นหลัง)</span>
          </button>
          <button
            onClick={handlePrintCards}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[var(--primary)]" />
            <span>
              {selectedIds.size > 0
                ? `พิมพ์บัตรที่เลือก (${selectedIds.size} ใบ)`
                : 'พิมพ์บัตรสมาชิกทั้งหมด'}
            </span>
          </button>
          <button
            onClick={() => setIsConverterOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowRightLeft className="w-4 h-4 text-[var(--primary)]" />
            <span>แปลงไฟล์ฐานข้อมูลเก่า</span>
          </button>
          <button
            onClick={() => {
              setFileImportFeedback(null);
              setIsImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>นำเข้าไฟล์สมาชิก</span>
          </button>
          <button
            onClick={handleExportMembersCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>ส่งออก CSV</span>
          </button>
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>เพิ่มสมาชิกใหม่</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[var(--surface)] border border-[var(--border)] p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="ค้นหารหัสสมาชิก, ชื่อ-นามสกุล, ห้องเรียน..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--primary)]"
          />
        </div>

        <div className="inline-flex p-0.5 bg-[var(--background)] border border-[var(--border)] self-start sm:self-auto">
          <button
            onClick={() => {
              setRoleFilter('all');
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
              roleFilter === 'all' ? 'bg-[var(--surface-elevated)] text-[var(--ink)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            ทั้งหมด ({db.members.length})
          </button>
          <button
            onClick={() => {
              setRoleFilter('student');
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
              roleFilter === 'student' ? 'bg-[var(--surface-elevated)] text-[var(--ink)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            นักเรียน
          </button>
          <button
            onClick={() => {
              setRoleFilter('teacher');
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
              roleFilter === 'teacher' ? 'bg-[var(--surface-elevated)] text-[var(--ink)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            ครู/บุคลากร
          </button>
        </div>
      </div>

      {/* Member Table */}
      <div className="bg-[var(--surface)] border border-[var(--border)] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--background)]/60 text-xs text-[var(--ink-muted)]">
              <th className="py-2.5 px-4 text-left w-10">
                <input
                  type="checkbox"
                  checked={
                    pagedMembers.length > 0 &&
                    pagedMembers.every((m) => selectedIds.has(m.id))
                  }
                  onChange={() => {
                    const allSelected =
                      pagedMembers.length > 0 &&
                      pagedMembers.every((m) => selectedIds.has(m.id));
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      for (const m of pagedMembers) {
                        if (allSelected) next.delete(m.id);
                        else next.add(m.id);
                      }
                      return next;
                    });
                  }}
                  className="w-4 h-4 accent-[var(--primary)] cursor-pointer"
                />
              </th>
              <th className="py-2.5 px-3 text-left font-medium w-12">รูป</th>
              <th className="py-2.5 px-4 text-left font-medium">รหัสสมาชิก</th>
              <th className="py-2.5 px-4 text-left font-medium">ชื่อ-นามสกุล</th>
              <th className="py-2.5 px-4 text-left font-medium">ประเภท · ชั้น/สังกัด</th>
              <th className="py-2.5 px-4 text-center font-medium">แสตมป์สะสม</th>
              <th className="py-2.5 px-4 text-right font-medium">กำลังยืม</th>
              <th className="py-2.5 px-4 text-right font-medium">ค่าปรับค้าง</th>
              <th className="py-2.5 px-4 text-left font-medium">สถานะ</th>
              <th className="py-2.5 px-4 text-right font-medium">จัดการ / พิมพ์บัตร</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {pagedMembers.map((m) => {
              const activeCount = db.loans.filter(
                (l) => l.memberId === m.id && l.status === 'active',
              ).length;
              const unpaidFine = db.fines
                .filter((f) => f.memberId === m.id && f.status === 'unpaid')
                .reduce((s, f) => s + (f.amount - f.paidAmount), 0);
              const stamps = getMemberStamps(m);

              return (
                <tr key={m.id} className="hover:bg-[var(--surface-elevated)]/60">
                  <td className="py-3 px-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(m.id)}
                      onChange={() => toggleSelect(m.id)}
                      className="w-4 h-4 accent-[var(--primary)] cursor-pointer"
                    />
                  </td>
                  <td className="py-2 px-3">
                    {m.photoDataUrl ? (
                      <img
                        src={m.photoDataUrl}
                        alt={m.firstName}
                        className="w-9 h-10 object-cover border border-[var(--border)]"
                      />
                    ) : (
                      <div className="w-9 h-10 border border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-center text-xs font-bold text-[var(--primary)]">
                        {m.firstName.slice(0, 2)}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-[var(--primary)]">
                    {m.memberCode}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      onClick={() => setDetailMemberId(m.id)}
                      className="font-medium text-[var(--ink)] hover:text-[var(--primary)] hover:underline text-left cursor-pointer"
                    >
                      {m.prefix}
                      {m.firstName} {m.lastName}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-xs text-[var(--ink-muted)]">
                    {m.role === 'teacher' ? 'ครู/บุคลากร' : 'นักเรียน'} ·{' '}
                    <span className="text-[var(--ink)] font-medium">{m.classroom}</span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      type="button"
                      onClick={() => setDetailMemberId(m.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-mono-tabular border border-amber-500/40 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 cursor-pointer"
                      title="คลิกดูบัตรสะสมแสตมป์และแลกรางวัล"
                    >
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      <span className="font-bold">{stamps.available}</span>
                      <span className="text-[10px] opacity-80">
                        ({stamps.currentCardCount}/{stampsPerCard})
                      </span>
                    </button>
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-xs text-[var(--ink-secondary)]">
                    {activeCount} เล่ม
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-xs">
                    <span className={unpaidFine > 0 ? 'text-[#EF4444] font-semibold' : 'text-[var(--ink-muted)]'}>
                      {formatCurrency(unpaidFine)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <span className={m.status === 'active' ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                      {m.status === 'active' ? 'ใช้งานปกติ' : 'ระงับสิทธิ์'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => onOpenPrint({ type: 'member-cards', members: [m] })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                        title="พิมพ์บัตรสมาชิก"
                      >
                        <Printer className="w-3 h-3 text-[var(--primary)]" />
                        <span>พิมพ์บัตร</span>
                      </button>
                      <button
                        onClick={() => openEditModal(m)}
                        className="p-1.5 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                        title="แก้ไขข้อมูลและรูปถ่าย"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          const res = deleteMember(m.id);
                          if (res.ok) notify('success', res.message);
                          else notify('error', res.message);
                        }}
                        className="p-1.5 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[#EF4444] cursor-pointer"
                        title="ลบสมาชิก"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredMembers.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <div className="font-mono-tabular">
              หน้า {safePage} / {totalPages} ({filteredMembers.length.toLocaleString('th-TH')} คน)
            </div>
            <div className="flex items-center gap-1.5">
              <button
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Member Detail Modal */}
      {detailMember && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-xl max-h-[85vh] flex flex-col text-[var(--ink)]">
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {detailMember.photoDataUrl ? (
                  <img
                    src={detailMember.photoDataUrl}
                    alt={detailMember.firstName}
                    className="w-12 h-14 object-cover border border-[var(--border)] shrink-0"
                  />
                ) : (
                  <div className="w-12 h-14 border border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-center font-bold text-[var(--primary)] shrink-0">
                    {detailMember.firstName.slice(0, 2)}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-base font-semibold truncate">
                    {detailMember.prefix}
                    {detailMember.firstName} {detailMember.lastName}
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                    {detailMember.memberCode} · {detailMember.classroom} · สมัครเมื่อ{' '}
                    {formatThaiDate(detailMember.joinedAt)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onOpenPrint({ type: 'member-cards', members: [detailMember] })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--primary)] text-white cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>พิมพ์บัตร</span>
                </button>
                <button
                  onClick={() => setDetailMemberId(null)}
                  className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto space-y-5">
              <div className="max-w-[240px] bg-white p-2">
                <BarcodeSVG value={detailMember.memberCode} height={32} />
              </div>

              {/* Member Stamp Card Section (1 Book = 1 Stamp) */}
              {(() => {
                const st = getMemberStamps(detailMember);
                return (
                  <div className="border border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Award className="w-4 h-4 text-amber-500 shrink-0" />
                        <div>
                          <div className="text-sm font-bold text-[var(--ink)]">
                            สมุดสะสมแสตมป์นักอ่าน (ยืม 1 เล่ม = 1 ดวง)
                          </div>
                          <div className="text-[11px] text-[var(--ink-muted)]">
                            สะสมครบ {stampsPerCard} ดวง แลก: {stampRewardTitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsStampTiersModalOpen(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-amber-500/40 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Gift className="w-3.5 h-3.5" />
                          <span>เพิ่มรางวัลแสตมป์</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPrint({
                              type: 'stamp-card',
                              member: detailMember,
                              totalEarned: st.earned,
                              redeemed: st.redeemed,
                              stampsPerCard,
                              rewardTitle: stampRewardTitle,
                              rewardTiers: stampTiers,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Printer className="w-3.5 h-3.5 text-[var(--primary)]" />
                          <span>พิมพ์บัตรแสตมป์</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 bg-[var(--surface)] border border-[var(--border)]">
                        <div className="text-[11px] text-[var(--ink-muted)]">แสตมป์คงเหลือ</div>
                        <div className="text-lg font-bold font-mono-tabular text-amber-500">
                          {st.available} ดวง
                        </div>
                      </div>
                      <div className="p-2 bg-[var(--surface)] border border-[var(--border)]">
                        <div className="text-[11px] text-[var(--ink-muted)]">สะสมทั้งหมด</div>
                        <div className="text-lg font-bold font-mono-tabular text-[var(--ink)]">
                          {st.earned} ดวง
                        </div>
                      </div>
                      <div className="p-2 bg-[var(--surface)] border border-[var(--border)]">
                        <div className="text-[11px] text-[var(--ink-muted)]">แลกรางวัลแล้ว</div>
                        <div className="text-lg font-bold font-mono-tabular text-[#10B981]">
                          {st.redeemed} ดวง
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-2">
                      {Array.from({ length: stampsPerCard }).map((_, idx) => {
                        const filled = idx < st.currentCardCount;
                        return (
                          <div
                            key={idx}
                            className={`py-2 px-1 border flex flex-col items-center justify-center text-center transition-colors ${
                              filled
                                ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                                : 'border-dashed border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]'
                            }`}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                filled ? 'fill-amber-500 text-amber-500' : 'opacity-35'
                              }`}
                            />
                            <span className="text-[10px] font-mono-tabular mt-1">
                              {filled ? 'ได้แล้ว' : `#${idx + 1}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Multi-Tier Reward Redemption List */}
                    <div className="space-y-1.5 pt-1">
                      <div className="text-xs font-semibold text-[var(--ink-secondary)]">
                        รายการของรางวัลตามจำนวนแสตมป์ที่สะสม:
                      </div>
                      <div className="border border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--surface)]">
                        {stampTiers.map((tier) => {
                          const unlocked = st.available >= tier.stampsRequired;
                          const remaining = Math.max(0, tier.stampsRequired - st.available);
                          return (
                            <div
                              key={tier.id}
                              className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono-tabular font-bold text-amber-500 shrink-0">
                                    {tier.stampsRequired} ดวง
                                  </span>
                                  <span className="font-medium text-[var(--ink)] truncate">
                                    {tier.rewardTitle}
                                  </span>
                                </div>
                                {!unlocked && (
                                  <div className="text-[11px] text-[var(--ink-muted)]">
                                    ขาดอีก {remaining} ดวง
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={!unlocked}
                                onClick={() => {
                                  const res = redeemMemberStamps(
                                    detailMember.id,
                                    tier.stampsRequired,
                                    tier.rewardTitle,
                                  );
                                  if (res.ok) notify('success', res.message);
                                  else notify('error', res.message);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Gift className="w-3 h-3" />
                                <span>แลก ({tier.stampsRequired} ดวง)</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {detailMember.stampRedemptions && detailMember.stampRedemptions.length > 0 && (
                      <div className="pt-2 border-t border-[var(--border)] space-y-1">
                        <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                          ประวัติการแลกรางวัล
                        </div>
                        {detailMember.stampRedemptions.slice(0, 5).map((rec) => (
                          <div
                            key={rec.id}
                            className="text-[11px] flex items-center justify-between text-[var(--ink-secondary)]"
                          >
                            <span className="truncate pr-2">
                              • {rec.rewardName} (-{rec.stampsUsed} ดวง)
                            </span>
                            <span className="font-mono-tabular text-[var(--ink-muted)] shrink-0">
                              {formatThaiDate(rec.redeemedAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div>
                <h3 className="text-xs font-semibold text-[var(--ink-muted)] mb-2">
                  ประวัติการยืม-คืนทั้งหมด
                </h3>
                <div className="border border-[var(--border)] divide-y divide-[var(--border)]">
                  {db.loans.filter((l) => l.memberId === detailMember.id).length === 0 ? (
                    <div className="p-4 text-xs text-[var(--ink-muted)]">ยังไม่มีประวัติการยืมหนังสือ</div>
                  ) : (
                    db.loans
                      .filter((l) => l.memberId === detailMember.id)
                      .map((l) => {
                        const book = db.books.find((b) => b.id === l.bookId);
                        return (
                          <div key={l.id} className="p-3 flex items-center justify-between text-xs">
                            <div className="min-w-0 pr-3">
                              <div className="font-medium text-[var(--ink)] truncate">{book?.title}</div>
                              <div className="text-[var(--ink-muted)] font-mono-tabular">
                                ยืม {formatThaiDate(l.borrowedAt)} · กำหนดส่ง {formatThaiDate(l.dueDate)}
                              </div>
                            </div>
                            <span
                              className={
                                l.status === 'returned'
                                  ? 'text-[#10B981] shrink-0'
                                  : 'text-[#F59E0B] font-medium shrink-0'
                              }
                            >
                              {l.status === 'returned' ? 'คืนแล้ว' : 'กำลังยืม'}
                            </span>
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Member Modal with Camera Capture & Photo Upload */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-xl max-h-[92vh] flex flex-col text-[var(--ink)]">
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {editingMember ? 'แก้ไขข้อมูลและรูปถ่ายสมาชิก' : 'ลงทะเบียนสมาชิกห้องสมุด'}
              </h2>
              <button
                onClick={closeMemberModal}
                className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveMember} className="p-6 overflow-y-auto space-y-4 text-sm">
              {/* Photo Capture / Upload Section */}
              <div className="p-4 bg-[var(--background)] border border-[var(--border)] space-y-3">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="w-24 h-28 shrink-0 border border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-center overflow-hidden">
                    {formPhoto ? (
                      <img src={formPhoto} alt="รูปสมาชิก" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-xs text-[var(--ink-muted)] text-center px-2">
                        ยังไม่มีรูปถ่าย
                      </span>
                    )}
                  </div>

                  <div className="flex-1 space-y-2 text-center sm:text-left">
                    <div className="text-xs font-semibold text-[var(--ink)]">
                      รูปถ่ายประจำตัวสมาชิก (แสดงบนบัตรสมาชิก)
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      ถ่ายรูปจากกล้องคอมพิวเตอร์หรือแนบไฟล์รูปภาพจากเครื่องได้ทันที
                    </p>
                    <input
                      ref={photoFileRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAttachPhotoFile}
                      className="hidden"
                    />
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                      <button
                        type="button"
                        onClick={isCameraOpen ? stopCamera : startCamera}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{isCameraOpen ? 'ปิดกล้อง' : 'ถ่ายรูปจากกล้อง'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => photoFileRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span>แนบรูปจากเครื่อง</span>
                      </button>
                      {formPhoto && (
                        <button
                          type="button"
                          onClick={() => setFormPhoto(undefined)}
                          className="px-2.5 py-1.5 text-xs text-[#EF4444] border border-[#EF4444]/40 cursor-pointer"
                        >
                          ลบรูป
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {cameraError && (
                  <div className="text-xs text-[#EF4444] bg-[#EF4444]/10 border border-[#EF4444]/30 px-3 py-2">
                    {cameraError}
                  </div>
                )}

                {isCameraOpen && (
                  <div className="space-y-2.5 pt-2 border-t border-[var(--border)]">
                    <div className="relative bg-black overflow-hidden max-w-xs mx-auto aspect-[4/3]">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleCaptureSnapshot}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#10B981] text-white cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>กดถ่ายภาพตอนนี้</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="px-3 py-2 text-xs border border-[var(--border)] text-[var(--ink-muted)] cursor-pointer"
                      >
                        ยกเลิกกล้อง
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    รหัสสมาชิก/บาร์โค้ด *
                  </label>
                  <input
                    required
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">ประเภทสมาชิก</label>
                  <select
                    value={formRole}
                    onChange={(e) => {
                      const role = e.target.value as MemberRole;
                      setFormRole(role);
                      if (!editingMember) {
                        setFormPrefix(role === 'teacher' ? 'ครู' : 'เด็กหญิง');
                      }
                    }}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  >
                    <option value="student">นักเรียน</option>
                    <option value="teacher">ครู / บุคลากร</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">คำนำหน้า</label>
                  <select
                    value={formPrefix}
                    onChange={(e) => setFormPrefix(e.target.value)}
                    className="w-full px-2 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  >
                    <option value="เด็กหญิง">เด็กหญิง</option>
                    <option value="เด็กชาย">เด็กชาย</option>
                    <option value="นางสาว">นางสาว</option>
                    <option value="นาย">นาย</option>
                    <option value="ครู">ครู</option>
                    <option value="นาง">นาง</option>
                  </select>
                </div>
                <div className="col-span-3 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">ชื่อ *</label>
                    <input
                      required
                      type="text"
                      value={formFirst}
                      onChange={(e) => setFormFirst(e.target.value)}
                      className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">นามสกุล *</label>
                    <input
                      required
                      type="text"
                      value={formLast}
                      onChange={(e) => setFormLast(e.target.value)}
                      className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    ระดับชั้น / กลุ่มสาระ *
                  </label>
                  <input
                    required
                    type="text"
                    value={formClassroom}
                    onChange={(e) => setFormClassroom(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">เบอร์โทร</label>
                  <input
                    type="text"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
              </div>

              {editingMember && (
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">สถานะสิทธิ์</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as MemberStatus)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  >
                    <option value="active">ใช้งานปกติ</option>
                    <option value="suspended">ระงับสิทธิ์ชั่วคราว</option>
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={closeMemberModal}
                  className="px-4 py-2 text-sm border border-[var(--border)] text-[var(--ink-secondary)] cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                >
                  บันทึกข้อมูล
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multi-Format File + Batch Paste Import Modal */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-2xl max-h-[92vh] flex flex-col text-[var(--ink)]">
            <div className="px-6 py-4 flex items-center justify-between border-b border-[var(--border)] shrink-0">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-[var(--primary)]" />
                <h2 className="text-base font-semibold">นำเข้ารายชื่อสมาชิก (ไฟล์ &amp; ก๊อปวาง)</h2>
              </div>
              <button
                onClick={() => setIsImportOpen(false)}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[var(--ink-muted)]">
                    รองรับไฟล์ Excel (.xlsx, .xls), .csv (ไทย/UTF-8/Windows-874), .tsv, .txt, .json
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsImportOpen(false);
                        setIsConverterOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--primary)]/40 text-[var(--primary)] hover:bg-[var(--primary)]/10 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>แปลงฐานข้อมูลสมาชิกเก่า</span>
                    </button>
                    <button
                      type="button"
                      onClick={downloadMemberTemplateXLSX}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#10B981]" />
                      <span>ดาวน์โหลดไฟล์แม่แบบ (.xlsx)</span>
                    </button>
                  </div>
                </div>

                <input
                  id="member-file-upload-input"
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.tsv,.txt,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                  onChange={handleImportFile}
                  className="sr-only"
                />
                <label
                  htmlFor="member-file-upload-input"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={async (e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) await processImportFile(file);
                  }}
                  className={`w-full py-5 px-4 border-2 border-dashed transition-colors flex flex-col items-center justify-center gap-1.5 cursor-pointer rounded-xl ${
                    isDraggingFile
                      ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                      : 'border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]'
                  }`}
                >
                  <Upload className="w-6 h-6 text-[var(--primary)]" />
                  <span className="text-sm font-medium text-[var(--ink)] text-center">
                    คลิกเลือกไฟล์ หรือลากไฟล์สมาชิกมาวางที่นี่ (.xlsx / .csv / .txt / .json)
                  </span>
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    รองรับไฟล์ที่ส่งออกจาก Excel / ระบบทะเบียนนักเรียน (ทั้งมีหัวตารางและไม่มีหัวตาราง)
                  </span>
                </label>

                {fileImportFeedback && (
                  <div
                    className={`p-3 border text-xs space-y-2 ${
                      fileImportFeedback.type === 'error'
                        ? 'border-[#EF4444]/50 bg-[#EF4444]/10 text-[#EF4444]'
                        : 'border-[#F59E0B]/50 bg-[#F59E0B]/10 text-[#F59E0B]'
                    }`}
                  >
                    <div className="font-semibold">
                      ไฟล์ {fileImportFeedback.fileName}: {fileImportFeedback.message}
                    </div>
                    {fileImportFeedback.detail && (
                      <div className="text-[var(--ink-secondary)] leading-relaxed">
                        {fileImportFeedback.detail}
                      </div>
                    )}
                    {fileImportFeedback.pendingMembers &&
                      fileImportFeedback.pendingMembers.length > 0 && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const res = importMembersBatch(fileImportFeedback.pendingMembers!, {
                                updateExisting: true,
                              });
                              if (res.ok) {
                                notify('success', 'อัปเดตและนำเข้าสมาชิกสำเร็จ', res.message);
                                setFileImportFeedback(null);
                                setIsImportOpen(false);
                                setPage(1);
                              } else {
                                notify('error', 'ไม่สามารถนำเข้าสมาชิกได้', res.message);
                              }
                            }}
                            className="px-3 py-1.5 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                          >
                            อัปเดตข้อมูลทับรหัสเดิมและนำเข้าทันที ({fileImportFeedback.pendingMembers.length}{' '}
                            รายการ)
                          </button>
                        </div>
                      )}
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)] bg-[var(--background)] border border-[var(--border)] px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateExistingOnImport}
                  onChange={(e) => setUpdateExistingOnImport(e.target.checked)}
                  className="w-4 h-4 accent-[var(--primary)]"
                />
                <span>
                  อัปเดตข้อมูลสมาชิกเดิมอัตโนมัติ หากพบรหัสสมาชิกซ้ำในระบบ (ทั้งไฟล์และก๊อปวาง)
                </span>
              </label>

              <div className="border-t border-[var(--border)] pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[var(--ink)]">
                      หรือก๊อปวางข้อมูลจาก Excel / Google Sheets / CSV โดยตรง
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                      ก๊อปปี้คอลัมน์จาก Excel มาวางได้ทันที (รองรับ Tab, จุลภาค , หรือ ; ทั้งมีหัวตารางและไม่มีหัวตาราง)
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleFillSamplePaste}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3 text-[var(--primary)]" />
                      <span>ใส่ตัวอย่าง</span>
                    </button>
                    {batchText && (
                      <button
                        type="button"
                        onClick={() => setBatchText('')}
                        className="px-2.5 py-1 text-[11px] border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        ล้างข้อความ
                      </button>
                    )}
                  </div>
                </div>

                <textarea
                  rows={5}
                  value={batchText}
                  onChange={(e) => setBatchText(e.target.value)}
                  placeholder={
                    'วางข้อมูลที่คัดลอกจาก Excel / Google Sheets หรือพิมพ์รายบรรทัด เช่น:\nBWS-69101\tเด็กชาย\tธนดล\tใจดี\tม.2/3\nหรือ: BWS-69102, นางสาวกมลวรรณ สุขใส, ม.5/2'
                  }
                  className="w-full p-3 text-xs font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--primary)]"
                />

                {batchText.trim().length > 0 && (
                  <div className="border border-[var(--border)] bg-[var(--background)] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#10B981]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          ตรวจสอบพบข้อมูลที่พร้อมนำเข้า {parsedPastedResult.members.length.toLocaleString('th-TH')} รายการ
                        </span>
                      </span>
                      {parsedPastedResult.skippedRows > 0 && (
                        <span className="text-[11px] text-[#F59E0B]">
                          ข้ามแถวที่ไม่สมบูรณ์ {parsedPastedResult.skippedRows} แถว
                        </span>
                      )}
                    </div>

                    {parsedPastedResult.members.length > 0 && (
                      <div className="overflow-x-auto border border-[var(--border)]">
                        <table className="w-full text-[11px]">
                          <thead>
                            <tr className="bg-[var(--surface-elevated)] text-[var(--ink-muted)] border-b border-[var(--border)]">
                              <th className="py-1 px-2 text-left">รหัส</th>
                              <th className="py-1 px-2 text-left">ชื่อ-สกุล</th>
                              <th className="py-1 px-2 text-left">ประเภท</th>
                              <th className="py-1 px-2 text-left">ชั้น/สังกัด</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]">
                            {parsedPastedResult.members.slice(0, 5).map((m, idx) => (
                              <tr key={`${m.memberCode}-${idx}`}>
                                <td className="py-1 px-2 font-mono-tabular font-semibold text-[var(--primary)]">
                                  {m.memberCode}
                                </td>
                                <td className="py-1 px-2">
                                  {m.prefix}
                                  {m.firstName} {m.lastName}
                                </td>
                                <td className="py-1 px-2">
                                  {m.role === 'teacher' ? 'ครู/บุคลากร' : 'นักเรียน'}
                                </td>
                                <td className="py-1 px-2">{m.classroom}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsImportOpen(false)}
                    className="px-4 py-2 text-xs border border-[var(--border)] text-[var(--ink-secondary)] cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    disabled={parsedPastedResult.members.length === 0}
                    onClick={handleBatchTextImport}
                    className="px-4 py-2 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    นำเข้าจากข้อความ ({parsedPastedResult.members.length} รายการ)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Student Card Studio Modal (Logo + 5 Styles + 5 Backgrounds) */}
      {isCardStudioOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-4xl max-h-[92vh] flex flex-col text-[var(--ink)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Palette className="w-5 h-5 text-[var(--primary)]" />
                <div>
                  <h2 className="text-base font-semibold">
                    ออกแบบบัตรนักเรียน / บัตรสมาชิกห้องสมุด
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    แสดงโลโก้โรงเรียนภายในบัตร พร้อมเลือกสไตล์ 5 แบบ และภาพพื้นหลัง 5 แบบ
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCardStudioOpen(false)}
                className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Live Card Preview */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                    ตัวอย่างบัตรจริง
                  </label>
                  {db.members.length > 0 && (
                    <select
                      value={studioPreviewMemberId}
                      onChange={(e) => setStudioPreviewMemberId(e.target.value)}
                      className="text-xs px-2.5 py-1.5 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] max-w-[220px]"
                    >
                      {db.members.slice(0, 50).map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.memberCode} · {m.prefix}
                          {m.firstName} {m.lastName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="p-4 sm:p-5 bg-neutral-200 border border-[var(--border)] rounded-xl">
                  {studioSampleMember ? (
                    <StudentCardPreview
                      member={studioSampleMember}
                      settings={db.settings}
                      styleId={studioStyle}
                      bgId={studioBg}
                      showPhoto={studioShowPhoto}
                    />
                  ) : (
                    <div className="py-12 text-center text-xs text-neutral-600">
                      ยังไม่มีรายชื่อสมาชิกในระบบ กรุณาเพิ่มสมาชิกก่อนดูตัวอย่างบัตร
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                  บัตรแสดงโลโก้โรงเรียนบริเวณส่วนหัว พร้อมวันออกบัตรและวันหมดอายุอัตโนมัติ (อายุบัตร 1 ปี) สามารถเลือกเปิดหรือปิดการแสดงรูปถ่ายนักเรียนได้
                </p>
              </div>

              {/* Right: 5 Styles & 5 Backgrounds & Photo Visibility */}
              <div className="lg:col-span-6 space-y-5">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    1. เลือกสไตล์กรอบบัตร (5 สไตล์)
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {MEMBER_CARD_STYLES.map((st) => {
                      const active = studioStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setStudioStyle(st.id)}
                          className={`p-3 border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                            active
                              ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                              : 'border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--ink)]">
                              {st.name}
                            </div>
                            <div className="text-[11px] text-[var(--ink-muted)] truncate">
                              {st.description}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className="w-4 h-4 rounded-full border border-white/40"
                              style={{ backgroundColor: st.accentHex }}
                            />
                            <span
                              className="w-4 h-4 rounded-full border border-white/40"
                              style={{ backgroundColor: st.secondaryHex }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    2. เลือกภาพพื้นหลังบัตร (5 แบบ)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {MEMBER_CARD_BACKGROUNDS.map((bg) => {
                      const active = studioBg === bg.id;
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
                          onClick={() => setStudioBg(bg.id)}
                          className={`p-2.5 border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                            active
                              ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                              : 'border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]/60'
                          }`}
                        >
                          {photoThumb ? (
                            <img
                              src={photoThumb}
                              alt=""
                              className="w-9 h-7 rounded object-cover border border-neutral-300 shrink-0"
                            />
                          ) : (
                            <span
                              className="w-9 h-7 rounded border border-neutral-300 shrink-0"
                              style={{ background: bg.previewCss }}
                            />
                          )}
                          <span className="text-xs font-medium text-[var(--ink)] truncate">
                            {bg.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    3. การแสดงรูปถ่ายนักเรียน / สมาชิกในบัตร
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStudioShowPhoto(true)}
                      className={`p-2.5 border text-xs font-medium text-center cursor-pointer transition-colors ${
                        studioShowPhoto
                          ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--ink)] font-semibold'
                          : 'border-[var(--border)] bg-[var(--background)] text-[var(--ink-muted)]'
                      }`}
                    >
                      แสดงรูปนักเรียนในบัตร
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudioShowPhoto(false)}
                      className={`p-2.5 border text-xs font-medium text-center cursor-pointer transition-colors ${
                        !studioShowPhoto
                          ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--ink)] font-semibold'
                          : 'border-[var(--border)] bg-[var(--background)] text-[var(--ink-muted)]'
                      }`}
                    >
                      ไม่แสดงรูปถ่าย (เฉพาะข้อมูล)
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[var(--border)] bg-[var(--surface-elevated)] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCardStudioOpen(false)}
                className="px-4 py-2 text-xs border border-[var(--border)] text-[var(--ink-secondary)] cursor-pointer"
              >
                ปิดหน้าต่าง
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = updateSettings({
                    memberCardStyle: studioStyle,
                    memberCardBg: studioBg,
                    memberCardShowPhoto: studioShowPhoto,
                  });
                  if (res.ok) {
                    notify('success', 'บันทึกรูปแบบบัตรสมาชิกเรียบร้อยแล้ว');
                  }
                  setIsCardStudioOpen(false);
                }}
                className="px-4 py-2 text-xs font-semibold border border-[var(--primary)] text-[var(--primary)] bg-[var(--surface)] cursor-pointer"
              >
                บันทึกเป็นค่าเริ่มต้น
              </button>
              <button
                type="button"
                onClick={() => {
                  updateSettings({
                    memberCardStyle: studioStyle,
                    memberCardBg: studioBg,
                    memberCardShowPhoto: studioShowPhoto,
                  });
                  setIsCardStudioOpen(false);
                  handlePrintCards();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>บันทึกและพิมพ์บัตรทันที</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stamp Reward Tiers Manager Modal */}
      {isStampTiersModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-2xl max-h-[90vh] flex flex-col text-[var(--ink)]">
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-amber-500" />
                <h2 className="text-base font-semibold">
                  จัดการข้อมูลรางวัลสะสมแสตมป์ (เพิ่มได้หลายระดับ)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsStampTiersModalOpen(false)}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              <StampRewardTiersSection />
            </div>
            <div className="px-6 py-3 border-t border-[var(--border)] bg-[var(--surface-elevated)] flex justify-end">
              <button
                type="button"
                onClick={() => setIsStampTiersModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold bg-[var(--primary)] text-white cursor-pointer"
              >
                เสร็จสิ้น
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Legacy Member Database Converter Modal */}
      <DatabaseConverterModal
        isOpen={isConverterOpen}
        initialMode="members"
        onClose={() => setIsConverterOpen(false)}
      />
    </div>
  );
};
