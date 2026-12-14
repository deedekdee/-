import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Barcode,
  BookPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Edit3,
  FileSpreadsheet,
  ImagePlus,
  Plus,
  Printer,
  Search,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import {
  BookCopy,
  BookCopyStatus,
  BookSpotlightTag,
  BookTitle,
  DEWEY_CATEGORIES,
  DeweyGroupCode,
} from '../types/library';
import { downloadCSV } from '../utils/csvExport';
import { formatCurrency } from '../utils/dateUtils';
import {
  convertRowsToBooksChunked,
  downloadBookTemplateXLSX,
  parseAnySpreadsheetFile,
} from '../utils/fileImportParser';
import { resizeImageFileToDataUrl } from '../utils/imageUtils';
import { BarcodeSVG } from './BarcodeSVG';
import { DatabaseConverterModal } from './DatabaseConverterModal';
import { CustomBookLabelItem, PrintPayload } from './PrintSheetModal';

interface CatalogViewProps {
  onOpenPrint: (payload: PrintPayload) => void;
}

const COVER_TONES = ['#991B1B', '#1E3A5F', '#065F46', '#78350F', '#3730A3', '#155E75'];
const LABEL_COLOR_SWATCHES = [
  { name: 'แดงเข้ม', hex: '#B91C1C' },
  { name: 'น้ำเงิน', hex: '#1D4ED8' },
  { name: 'เขียวมรกต', hex: '#047857' },
  { name: 'ส้มอำพัน', hex: '#B45309' },
  { name: 'ม่วง', hex: '#6D28D9' },
  { name: 'เทาเข้ม', hex: '#334155' },
];
const PAGE_SIZE = 40;

const COPY_STATUS_LABEL: Record<BookCopyStatus, { text: string; color: string }> = {
  available: { text: 'พร้อมให้บริการ', color: 'text-[#10B981]' },
  borrowed: { text: 'กำลังถูกยืม', color: 'text-[#60A5FA]' },
  reserved: { text: 'ติดจองรอรับ', color: 'text-[#F59E0B]' },
  damaged: { text: 'ชำรุด/รอซ่อม', color: 'text-[#EF4444]' },
  lost: { text: 'สูญหาย', color: 'text-[#EF4444]' },
};

export const CatalogView: React.FC<CatalogViewProps> = ({ onOpenPrint }) => {
  const {
    db,
    currentUser,
    addBookWithCopies,
    bulkImportBooks,
    updateBook,
    deleteBook,
    addCopyToBook,
    addCopiesBatchToBook,
    updateCopyStatus,
    deleteCopy,
    notify,
  } = useLibrary();

  const canManageCatalog =
    currentUser?.role === 'superadmin' || currentUser?.role === 'admin';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'out'>('all');
  const [spotlightFilter, setSpotlightFilter] = useState<'all' | 'recommended' | 'new'>('all');
  const [page, setPage] = useState(1);
  const [expandedBookId, setExpandedBookId] = useState<string | null>(null);
  const [selectedCopyIds, setSelectedCopyIds] = useState<Set<string>>(new Set());

  // Add/Edit Book Modal state
  const [isBookModalOpen, setIsBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<BookTitle | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formAuthor, setFormAuthor] = useState('');
  const [formIsbn, setFormIsbn] = useState('');
  const [formPublisher, setFormPublisher] = useState('');
  const [formYear, setFormYear] = useState(2568);
  const [formCategory, setFormCategory] = useState<DeweyGroupCode>('500');
  const [formDeweyCode, setFormDeweyCode] = useState('500');
  const [formCallNumber, setFormCallNumber] = useState('');
  const [formShelf, setFormShelf] = useState('ชั้น 2 · ตู้ B2 วิทยาศาสตร์และคณิตฯ');
  const [formPages, setFormPages] = useState(220);
  const [formPrice, setFormPrice] = useState(250);
  const [formDesc, setFormDesc] = useState('');
  const [formCopyCount, setFormCopyCount] = useState(2);
  const [formCoverTone, setFormCoverTone] = useState<string>(COVER_TONES[0]);
  const [formCoverDataUrl, setFormCoverDataUrl] = useState<string | undefined>(undefined);
  const [formSpotlightTag, setFormSpotlightTag] = useState<BookSpotlightTag | undefined>(undefined);
  const coverFileInputRef = useRef<HTMLInputElement>(null);

  // Batch File Import Modal (Up to 30,000 rows)
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isConverterOpen, setIsConverterOpen] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    active: boolean;
    pct: number;
    processed: number;
    total: number;
    statusText: string;
  }>({ active: false, pct: 0, processed: 0, total: 0, statusText: '' });
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Custom Barcode Generator Modal
  const [isBarcodeGenOpen, setIsBarcodeGenOpen] = useState(false);
  const [bcPrefix, setBcPrefix] = useState('BK-2569-');
  const [bcStartNum, setBcStartNum] = useState(100);
  const [bcDigits, setBcDigits] = useState(4);
  const [bcCount, setBcCount] = useState(12);
  const [bcCaption, setBcCaption] = useState('');
  const [bcTargetBookId, setBcTargetBookId] = useState<string>('');

  // Teacher / Librarian Book Label Builder Modal
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [lblSourceBookId, setLblSourceBookId] = useState<string>('');
  const [lblTitle, setLblTitle] = useState('สื่อการเรียนรู้ห้องสมุด / มุมรักการอ่าน');
  const [lblCallNumber, setLblCallNumber] = useState('500 ว241ส');
  const [lblSubtitle, setLblSubtitle] = useState('ครูผู้รับผิดชอบ: กลุ่มสาระวิทยาศาสตร์');
  const [lblShelfZone, setLblShelfZone] = useState('ชั้น 2 · มุมวิทยาศาสตร์');
  const [lblColorHex, setLblColorHex] = useState('#1D4ED8');
  const [lblBarcode, setLblBarcode] = useState('');
  const [lblCopies, setLblCopies] = useState(6);
  const [lblSize, setLblSize] = useState<'sm' | 'md' | 'lg'>('md');

  // Add single copy inline
  const [newCopyBarcode, setNewCopyBarcode] = useState('');
  const [newCopyAccession, setNewCopyAccession] = useState('');

  const copiesByBook = useMemo(() => {
    const map = new Map<string, BookCopy[]>();
    for (const c of db.copies) {
      const arr = map.get(c.bookId);
      if (arr) arr.push(c);
      else map.set(c.bookId, [c]);
    }
    return map;
  }, [db.copies]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out: { book: BookTitle; copies: BookCopy[]; availableCount: number }[] = [];

    for (const book of db.books) {
      if (categoryFilter !== 'ALL' && book.categoryGroup !== categoryFilter) continue;
      if (spotlightFilter === 'recommended' && book.spotlightTag !== 'recommended') continue;
      if (spotlightFilter === 'new' && book.spotlightTag !== 'new') continue;
      const copies = copiesByBook.get(book.id) ?? [];
      let availableCount = 0;
      for (const c of copies) {
        if (c.status === 'available') availableCount++;
      }
      if (availabilityFilter === 'available' && availableCount === 0) continue;
      if (availabilityFilter === 'out' && availableCount > 0) continue;

      if (q) {
        const hitBook =
          book.title.toLowerCase().includes(q) ||
          book.author.toLowerCase().includes(q) ||
          book.isbn.toLowerCase().includes(q) ||
          book.callNumber.toLowerCase().includes(q);
        if (!hitBook) {
          const hitCopy = copies.some(
            (c) =>
              c.barcode.toLowerCase().includes(q) || c.accessionNo.toLowerCase().includes(q),
          );
          if (!hitCopy) continue;
        }
      }
      out.push({ book, copies, availableCount });
    }
    return out;
  }, [db.books, copiesByBook, search, categoryFilter, availabilityFilter, spotlightFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedBooks = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredBooks.slice(start, start + PAGE_SIZE);
  }, [filteredBooks, safePage]);

  const generatedBarcodes = useMemo(() => {
    const count = Math.max(1, Math.min(200, Number(bcCount) || 1));
    const start = Math.max(0, Number(bcStartNum) || 0);
    const pad = Math.max(1, Math.min(10, Number(bcDigits) || 4));
    return Array.from({ length: count }).map((_, i) => {
      const numStr = String(start + i).padStart(pad, '0');
      return {
        barcode: `${bcPrefix}${numStr}`,
        accessionNo: `ท.${numStr}/2569`,
        caption: bcCaption.trim() || db.settings.libraryName,
      };
    });
  }, [bcPrefix, bcStartNum, bcDigits, bcCount, bcCaption, db.settings.libraryName]);

  const openAddModal = () => {
    setEditingBook(null);
    setFormTitle('');
    setFormAuthor('');
    setFormIsbn('');
    setFormPublisher('');
    setFormYear(2568);
    setFormCategory('500');
    setFormDeweyCode('500');
    setFormCallNumber('');
    setFormShelf('ชั้น 2 · ตู้ B2 วิทยาศาสตร์และคณิตฯ');
    setFormPages(200);
    setFormPrice(240);
    setFormDesc('');
    setFormCopyCount(1);
    setFormCoverTone(COVER_TONES[db.books.length % COVER_TONES.length]);
    setFormCoverDataUrl(undefined);
    setFormSpotlightTag(undefined);
    setIsBookModalOpen(true);
  };

  const openEditModal = (book: BookTitle) => {
    setEditingBook(book);
    setFormTitle(book.title);
    setFormAuthor(book.author);
    setFormIsbn(book.isbn);
    setFormPublisher(book.publisher);
    setFormYear(book.publishYear);
    setFormCategory(book.categoryGroup);
    setFormDeweyCode(book.deweyCode);
    setFormCallNumber(book.callNumber);
    setFormShelf(book.shelfLocation);
    setFormPages(book.pages);
    setFormPrice(book.price);
    setFormDesc(book.description);
    setFormCoverTone(book.coverTone || COVER_TONES[0]);
    setFormCoverDataUrl(book.coverDataUrl);
    setFormSpotlightTag(book.spotlightTag);
    setIsBookModalOpen(true);
  };

  const handleSetBookSpotlight = (book: BookTitle, tag: BookSpotlightTag | undefined) => {
    const res = updateBook(book.id, { spotlightTag: tag });
    if (res.ok) {
      if (tag === 'recommended') {
        notify('success', `ตั้งค่า "${book.title}" เป็นหนังสือแนะนำเรียบร้อย`);
      } else if (tag === 'new') {
        notify('success', `ตั้งค่า "${book.title}" เป็นหน้าปกหนังสือใหม่เรียบร้อย`);
      } else {
        notify('info', `นำป้ายปกออกจาก "${book.title}" แล้ว`);
      }
    } else {
      notify('error', res.message);
    }
  };

  const handleBookCoverFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 360, 480, 0.85, false);
      setFormCoverDataUrl(dataUrl);
      notify('success', 'แนบรูปปกหนังสือเรียบร้อย');
    } catch {
      notify('error', 'ไม่สามารถอ่านไฟล์รูปปกหนังสือได้', 'กรุณาเลือกไฟล์ JPG, PNG หรือ WEBP');
    }
  };

  const handleCategorySelect = (code: DeweyGroupCode) => {
    setFormCategory(code);
    const info = DEWEY_CATEGORIES.find((c) => c.code === code);
    if (info) {
      setFormShelf(info.shelfZone);
      if (!editingBook) {
        setFormDeweyCode(code === 'FIC' ? 'น' : code);
      }
    }
  };

  const handleSaveBook = (e: React.FormEvent) => {
    e.preventDefault();
    const callNum =
      formCallNumber.trim() ||
      `${formDeweyCode.trim()} ${formAuthor.trim().slice(0, 2) || 'ก'}001`;

    if (editingBook) {
      const res = updateBook(editingBook.id, {
        title: formTitle.trim(),
        author: formAuthor.trim(),
        isbn: formIsbn.trim(),
        publisher: formPublisher.trim(),
        publishYear: Number(formYear) || 2568,
        categoryGroup: formCategory,
        deweyCode: formDeweyCode.trim(),
        callNumber: callNum,
        shelfLocation: formShelf.trim(),
        pages: Number(formPages) || 0,
        price: Number(formPrice) || 0,
        description: formDesc.trim(),
        coverTone: formCoverTone,
        coverDataUrl: formCoverDataUrl,
        spotlightTag: formSpotlightTag,
      });
      if (res.ok) {
        notify('success', res.message);
        setIsBookModalOpen(false);
      } else {
        notify('error', res.message);
      }
      return;
    }

    const nextIdxBase = db.copies.length + 101;
    const copiesToCreate = Array.from({ length: Math.max(1, Math.min(20, formCopyCount)) }).map(
      (_, i) => {
        const num = String(nextIdxBase + i).padStart(4, '0');
        return {
          barcode: `BK-2569-${num}`,
          accessionNo: `ท.${num}/2569`,
        };
      },
    );

    const res = addBookWithCopies(
      {
        title: formTitle.trim(),
        author: formAuthor.trim() || 'ไม่ระบุผู้แต่ง',
        isbn: formIsbn.trim() || '-',
        publisher: formPublisher.trim() || '-',
        publishYear: Number(formYear) || 2568,
        deweyCode: formDeweyCode.trim() || formCategory,
        categoryGroup: formCategory,
        callNumber: callNum,
        shelfLocation: formShelf.trim(),
        pages: Number(formPages) || 0,
        price: Number(formPrice) || 0,
        description: formDesc.trim(),
        coverTone: formCoverTone || COVER_TONES[db.books.length % COVER_TONES.length],
        coverDataUrl: formCoverDataUrl,
        spotlightTag: formSpotlightTag,
      },
      copiesToCreate,
    );
    if (res.ok) {
      notify('success', res.message);
      setIsBookModalOpen(false);
    } else {
      notify('error', 'ไม่สามารถเพิ่มหนังสือได้', res.message);
    }
  };

  const handleImportFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setImportProgress({
        active: true,
        pct: 5,
        processed: 0,
        total: 0,
        statusText: `กำลังอ่านไฟล์ ${file.name}...`,
      });

      const rawRows = await parseAnySpreadsheetFile(file);
      if (rawRows.length === 0) {
        setImportProgress({ active: false, pct: 0, processed: 0, total: 0, statusText: '' });
        notify('error', 'ไม่พบข้อมูลในไฟล์ที่เลือก');
        return;
      }

      const existingBarcodes = new Set(db.copies.map((c) => c.barcode.toUpperCase()));
      const result = await convertRowsToBooksChunked(
        rawRows,
        existingBarcodes,
        (pct, processed, total) => {
          setImportProgress({
            active: true,
            pct,
            processed,
            total,
            statusText: `กำลังประมวลผล ${processed.toLocaleString('th-TH')} / ${total.toLocaleString('th-TH')} รายการ`,
          });
        },
      );

      if (result.books.length === 0) {
        setImportProgress({ active: false, pct: 0, processed: 0, total: 0, statusText: '' });
        notify('error', 'ไม่พบคอลัมน์ชื่อหนังสือในไฟล์', 'กรุณาตรวจสอบหัวตารางหรือใช้ไฟล์แม่แบบ');
        return;
      }

      bulkImportBooks(result.books, result.copies);
      setImportProgress({ active: false, pct: 100, processed: 0, total: 0, statusText: '' });
      setIsImportOpen(false);
      setPage(1);

      notify(
        'success',
        `นำเข้าหนังสือสำเร็จ ${result.books.length.toLocaleString('th-TH')} เรื่อง (${result.copies.length.toLocaleString('th-TH')} เล่ม)`,
        result.skipped > 0 ? `ข้ามแถวที่ไม่มีชื่อเรื่อง ${result.skipped} แถว` : undefined,
      );
    } catch {
      setImportProgress({ active: false, pct: 0, processed: 0, total: 0, statusText: '' });
      notify('error', 'ไม่สามารถอ่านไฟล์ได้', 'รองรับเฉพาะไฟล์ .xlsx, .xls, .csv, .tsv, .txt, .json');
    }
  };

  const toggleSelectBookCopies = (copies: BookCopy[]) => {
    setSelectedCopyIds((prev) => {
      const next = new Set(prev);
      const allSelected = copies.length > 0 && copies.every((c) => next.has(c.id));
      for (const c of copies) {
        if (allSelected) next.delete(c.id);
        else next.add(c.id);
      }
      return next;
    });
  };

  const toggleSelectCopy = (copyId: string) => {
    setSelectedCopyIds((prev) => {
      const next = new Set(prev);
      if (next.has(copyId)) next.delete(copyId);
      else next.add(copyId);
      return next;
    });
  };

  const handlePrintSpineLabels = () => {
    const bookMap = new Map(db.books.map((b) => [b.id, b]));
    const items = db.copies
      .filter((c) => selectedCopyIds.has(c.id))
      .map((copy) => {
        const book = bookMap.get(copy.bookId);
        return book ? { book, copy } : null;
      })
      .filter((x): x is { book: BookTitle; copy: BookCopy } => x !== null);

    if (items.length === 0) {
      notify('warning', 'กรุณาเลือกหนังสือที่ต้องการพิมพ์สันปกและบาร์โค้ด');
      return;
    }
    onOpenPrint({ type: 'spine-labels', items });
  };

  const handlePrintGeneratedBarcodes = () => {
    onOpenPrint({
      type: 'custom-barcodes',
      items: generatedBarcodes.map((b) => ({ barcode: b.barcode, caption: b.caption })),
    });
  };

  const handleSaveBarcodesToBook = () => {
    if (!bcTargetBookId) {
      notify('warning', 'กรุณาเลือกหนังสือที่ต้องการเพิ่มตัวเล่มบาร์โค้ด');
      return;
    }
    const res = addCopiesBatchToBook(
      bcTargetBookId,
      generatedBarcodes.map((b) => ({ barcode: b.barcode, accessionNo: b.accessionNo })),
    );
    if (res.ok) {
      notify('success', res.message);
    } else {
      notify('error', res.message);
    }
  };

  const handlePickBookForLabel = (bookId: string) => {
    setLblSourceBookId(bookId);
    const found = db.books.find((b) => b.id === bookId);
    if (!found) return;
    const firstCopy = (copiesByBook.get(found.id) ?? [])[0];
    setLblTitle(found.title);
    setLblCallNumber(found.callNumber);
    setLblSubtitle(`${found.author} (${found.publishYear})`);
    setLblShelfZone(found.shelfLocation);
    setLblBarcode(firstCopy?.barcode ?? '');
  };

  const handlePrintCustomLabels = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.max(1, Math.min(60, Number(lblCopies) || 1));
    const items: CustomBookLabelItem[] = Array.from({ length: qty }).map((_, i) => ({
      id: `lbl-${i}`,
      title: lblTitle.trim() || 'ชื่อหนังสือ',
      callNumber: lblCallNumber.trim() || '-',
      subtitle: lblSubtitle.trim(),
      shelfZone: lblShelfZone.trim() || db.settings.schoolName,
      colorHex: lblColorHex,
      barcode: lblBarcode.trim() || undefined,
    }));
    onOpenPrint({ type: 'custom-book-labels', items, size: lblSize });
  };

  const handleExportCatalogCSV = () => {
    const bookMap = new Map(db.books.map((b) => [b.id, b]));
    const headers = [
      'ลำดับ',
      'บาร์โค้ดตัวเล่ม',
      'เลขทะเบียน',
      'ชื่อหนังสือ',
      'ผู้แต่ง',
      'หมวดหมู่ดิวอี้',
      'เลขเรียกหนังสือ',
      'ชั้นวาง',
      'ISBN',
      'สำนักพิมพ์',
      'ปีพิมพ์',
      'ราคา(บาท)',
      'สถานะตัวเล่ม',
    ];
    const rows = db.copies.map((copy, idx) => {
      const book = bookMap.get(copy.bookId);
      return [
        idx + 1,
        copy.barcode,
        copy.accessionNo,
        book?.title ?? '',
        book?.author ?? '',
        book?.categoryGroup ?? '',
        book?.callNumber ?? '',
        book?.shelfLocation ?? '',
        book?.isbn ?? '',
        book?.publisher ?? '',
        book?.publishYear ?? '',
        book?.price ?? 0,
        COPY_STATUS_LABEL[copy.status].text,
      ];
    });
    downloadCSV('ทะเบียนหนังสือห้องสมุด.csv', headers, rows);
    notify('success', 'ส่งออกไฟล์ CSV ทะเบียนหนังสือเรียบร้อย');
  };

  return (
    <div className="h-full overflow-hidden flex flex-col gap-4">
      {/* Frozen Header & Action Buttons */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--ink)] tracking-tight">
            ทะเบียนทรัพยากรสารสนเทศ (นำเข้าได้ไม่จำกัดจำนวน)
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-muted)] mt-0.5 font-mono-tabular">
            ทั้งหมด {db.books.length.toLocaleString('th-TH')} ชื่อเรื่อง ·{' '}
            {db.copies.length.toLocaleString('th-TH')} ตัวเล่ม
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedCopyIds.size > 0 && (
            <button
              onClick={handlePrintSpineLabels}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์สันปก ({selectedCopyIds.size})</span>
            </button>
          )}
          <button
            onClick={() => setIsLabelModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Tag className="w-3.5 h-3.5 text-[#10B981]" />
            <span>สร้าง Label หนังสือ</span>
          </button>
          {canManageCatalog && (
            <>
              <button
                onClick={() => {
                  setBcStartNum(db.copies.length + 101);
                  setIsBarcodeGenOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Barcode className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>สร้างบาร์โค้ด</span>
              </button>
              <button
                onClick={() => setIsConverterOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>แปลงไฟล์ฐานข้อมูลเก่า</span>
              </button>
              <button
                onClick={() => setIsImportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>นำเข้าไฟล์ (ไม่จำกัด)</span>
              </button>
            </>
          )}
          <button
            onClick={handleExportCatalogCSV}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ส่งออก CSV</span>
          </button>
          {canManageCatalog && (
            <button
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookPlus className="w-3.5 h-3.5" />
              <span>เพิ่มหนังสือใหม่</span>
            </button>
          )}
        </div>
      </div>

      {/* Frozen Filter Bar */}
      <div className="shrink-0 bg-[var(--surface)] border border-[var(--border)] p-3 flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="ค้นหาชื่อหนังสือ, ผู้แต่ง, เลขเรียก, ISBN, บาร์โค้ด..."
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--primary)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-1.5 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
          >
            <option value="ALL">ทุกหมวดหมู่ทศนิยมดิวอี้</option>
            {DEWEY_CATEGORIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.shortLabel}
              </option>
            ))}
          </select>

          <div className="inline-flex p-0.5 bg-[var(--background)] border border-[var(--border)]">
            <button
              onClick={() => {
                setAvailabilityFilter('all');
                setPage(1);
              }}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer ${
                availabilityFilter === 'all' ? 'bg-[var(--surface-elevated)] text-[var(--ink)]' : 'text-[var(--ink-muted)]'
              }`}
            >
              ทั้งหมด
            </button>
            <button
              onClick={() => {
                setAvailabilityFilter('available');
                setPage(1);
              }}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer ${
                availabilityFilter === 'available' ? 'bg-[var(--surface-elevated)] text-[#10B981]' : 'text-[var(--ink-muted)]'
              }`}
            >
              มีเล่มว่าง
            </button>
            <button
              onClick={() => {
                setAvailabilityFilter('out');
                setPage(1);
              }}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer ${
                availabilityFilter === 'out' ? 'bg-[var(--surface-elevated)] text-[#F59E0B]' : 'text-[var(--ink-muted)]'
              }`}
            >
              ถูกยืมหมด
            </button>
          </div>

          <div className="inline-flex p-0.5 bg-[var(--background)] border border-[var(--border)]">
            <button
              onClick={() => {
                setSpotlightFilter('all');
                setPage(1);
              }}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                spotlightFilter === 'all' ? 'bg-[var(--surface-elevated)] text-[var(--ink)]' : 'text-[var(--ink-muted)]'
              }`}
            >
              ทุกป้ายปก
            </button>
            <button
              onClick={() => {
                setSpotlightFilter('recommended');
                setPage(1);
              }}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                spotlightFilter === 'recommended' ? 'bg-[var(--surface-elevated)] text-amber-500 font-semibold' : 'text-[var(--ink-muted)]'
              }`}
            >
              หนังสือแนะนำ
            </button>
            <button
              onClick={() => {
                setSpotlightFilter('new');
                setPage(1);
              }}
              className={`px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                spotlightFilter === 'new' ? 'bg-[var(--surface-elevated)] text-[#10B981] font-semibold' : 'text-[var(--ink-muted)]'
              }`}
            >
              หนังสือใหม่
            </button>
          </div>
        </div>
      </div>

      {/* Catalog Table Box: Frozen Header + Scrollable Book List ONLY */}
      <div className="flex-1 min-h-0 flex flex-col bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
        {/* Frozen Column Header */}
        <div className="shrink-0 hidden md:grid grid-cols-12 gap-3 px-4 py-2.5 border-b border-[var(--border)] bg-[var(--background)]/80 text-xs font-medium text-[var(--ink-muted)]">
          <div className="col-span-1 flex items-center gap-2">
            <span>เลือก</span>
            <span>· ลำดับ</span>
          </div>
          <div className="col-span-5">รายการหนังสือ / ผู้แต่ง / ชั้นวาง</div>
          <div className="col-span-2 text-right">สถานะตัวเล่ม</div>
          <div className="col-span-4 text-right">หนังสือแนะนำ · ป้ายปก · จัดการ</div>
        </div>

        {/* Independently Scrollable Book List */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--border)]">
          {pagedBooks.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="text-sm text-[var(--ink-muted)]">ไม่พบหนังสือที่ตรงกับเงื่อนไขการค้นหา</div>
              {canManageCatalog && (
                <button
                  onClick={openAddModal}
                  className="px-4 py-2 text-xs font-medium bg-[var(--primary)] text-white cursor-pointer"
                >
                  เพิ่มหนังสือเล่มแรก
                </button>
              )}
            </div>
          ) : (
            pagedBooks.map(({ book, copies, availableCount }, idx) => {
              const rowNumber = (safePage - 1) * PAGE_SIZE + idx + 1;
              const isExpanded = expandedBookId === book.id;
              const allCopiesSelected =
                copies.length > 0 && copies.every((c) => selectedCopyIds.has(c.id));
              return (
                <div key={book.id}>
                  <div className="p-3.5 md:px-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center hover:bg-[var(--surface-elevated)]/60 transition-colors">
                    {/* Checkbox + Sequential Row Number */}
                    <div className="md:col-span-1 flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={allCopiesSelected}
                        onChange={() => toggleSelectBookCopies(copies)}
                        className="w-4 h-4 accent-[var(--primary)] cursor-pointer shrink-0"
                      />
                      <span className="font-mono-tabular text-xs font-bold text-[var(--ink-muted)]">
                        #{rowNumber.toLocaleString('th-TH')}
                      </span>
                    </div>

                    {/* Cover Thumbnail + Bibliographic Data */}
                    <div className="md:col-span-5 flex items-start gap-3 min-w-0">
                      {book.coverDataUrl ? (
                        <button
                          type="button"
                          onClick={() => canManageCatalog && openEditModal(book)}
                          className="w-12 h-16 shrink-0 border border-[var(--border)] overflow-hidden rounded-sm shadow-sm bg-[var(--background)] cursor-pointer group relative"
                          title={canManageCatalog ? 'คลิกเพื่อเปลี่ยนรูปปกหนังสือ' : book.title}
                        >
                          <img
                            src={book.coverDataUrl}
                            alt={`ปกหนังสือ ${book.title}`}
                            className="w-full h-full object-cover"
                          />
                          {book.spotlightTag && (
                            <span
                              className={`absolute top-0 inset-x-0 text-[8px] font-bold text-white text-center py-0.5 leading-none shadow-xs ${
                                book.spotlightTag === 'recommended' ? 'bg-amber-600' : 'bg-emerald-600'
                              }`}
                            >
                              {book.spotlightTag === 'recommended' ? 'แนะนำ' : 'ปกใหม่'}
                            </span>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => canManageCatalog && openEditModal(book)}
                          className="relative w-12 h-16 shrink-0 flex flex-col items-center justify-between py-1.5 px-1 text-center leading-tight border border-white/15 rounded-sm shadow-sm cursor-pointer overflow-hidden"
                          style={{
                            background: `linear-gradient(155deg, ${book.coverTone} 0%, #0B0D12 100%)`,
                          }}
                          title={canManageCatalog ? 'คลิกเพื่อแนบรูปปกหนังสือ' : book.title}
                        >
                          {book.spotlightTag && (
                            <span
                              className={`w-full text-[8px] font-bold text-white text-center py-0.5 rounded-xs leading-none ${
                                book.spotlightTag === 'recommended' ? 'bg-amber-600' : 'bg-emerald-600'
                              }`}
                            >
                              {book.spotlightTag === 'recommended' ? 'แนะนำ' : 'ปกใหม่'}
                            </span>
                          )}
                          <span className="text-[9px] font-mono-tabular font-bold text-white/90">
                            {book.deweyCode}
                          </span>
                          <span className="text-[8px] text-white/75 line-clamp-2 leading-tight">
                            {book.title}
                          </span>
                        </button>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <h3 className="text-sm font-semibold text-[var(--ink)]">{book.title}</h3>
                          <span className="text-xs font-mono-tabular text-[var(--primary)] font-medium">
                            {book.callNumber}
                          </span>
                          {book.spotlightTag && (
                            <span
                              className={`text-[11px] font-semibold ${
                                book.spotlightTag === 'recommended' ? 'text-amber-500' : 'text-[#10B981]'
                              }`}
                            >
                              · {book.spotlightTag === 'recommended' ? 'หนังสือแนะนำ' : 'หนังสือใหม่'}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--ink-muted)] mt-0.5 truncate">
                          {book.author} · {book.publisher} ({book.publishYear}) · ISBN{' '}
                          <span className="font-mono-tabular">{book.isbn}</span>
                        </div>
                        <div className="text-xs text-[var(--ink-muted)] mt-0.5 truncate">
                          ตำแหน่ง: {book.shelfLocation} · ราคา{' '}
                          <span className="font-mono-tabular">{formatCurrency(book.price)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Availability */}
                    <div className="md:col-span-2 md:text-right">
                      <div
                        className={`text-xs font-semibold tabular-nums ${
                          availableCount > 0 ? 'text-[#10B981]' : 'text-[#F59E0B]'
                        }`}
                      >
                        พร้อมให้ยืม {availableCount}/{copies.length} เล่ม
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)] font-mono-tabular">
                        {copies[0]?.barcode ?? '-'}
                        {copies.length > 1 ? ` (+${copies.length - 1})` : ''}
                      </div>
                    </div>

                    {/* Actions + Spotlight Toggle */}
                    <div className="md:col-span-4 flex flex-col items-start md:items-end gap-1.5">
                      {canManageCatalog && (
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          {!book.spotlightTag ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSetBookSpotlight(book, 'recommended')}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold border border-amber-500/40 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 cursor-pointer whitespace-nowrap shrink-0"
                                title="เพิ่มเล่มนี้เป็นหนังสือแนะนำและแสดงบนหน้าปก"
                              >
                                <Star className="w-3 h-3" />
                                <span>เพิ่มเป็นหนังสือแนะนำ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetBookSpotlight(book, 'new')}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium border border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981] hover:bg-[#10B981]/20 cursor-pointer whitespace-nowrap shrink-0"
                                title="ตั้งหน้าปกเป็นหนังสือใหม่"
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>ปกหนังสือใหม่</span>
                              </button>
                            </>
                          ) : (
                            <div className="inline-flex items-center border border-[var(--border)] bg-[var(--background)] p-0.5">
                              <button
                                type="button"
                                onClick={() => handleSetBookSpotlight(book, 'recommended')}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                                  book.spotlightTag === 'recommended'
                                    ? 'bg-amber-600 text-white'
                                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                                }`}
                              >
                                <Star className="w-3 h-3" />
                                <span>ปกแนะนำ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetBookSpotlight(book, 'new')}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                                  book.spotlightTag === 'new'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                                }`}
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>ปกหนังสือใหม่</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetBookSpotlight(book, undefined)}
                                className="px-1.5 py-0.5 text-[11px] text-[var(--ink-muted)] hover:text-[#EF4444] cursor-pointer"
                                title="นำป้ายปกออก"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex items-center md:justify-end gap-1.5">
                        <button
                          onClick={() => {
                            handlePickBookForLabel(book.id);
                            setIsLabelModalOpen(true);
                          }}
                          className="px-2.5 py-1.5 text-xs border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[#10B981] cursor-pointer whitespace-nowrap shrink-0"
                          title="สร้าง Label หนังสือเล่มนี้"
                        >
                          Label
                        </button>
                        {canManageCatalog && (
                          <>
                            <button
                              onClick={() => openEditModal(book)}
                              className="p-1.5 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                              title="แก้ไขข้อมูลหนังสือ"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                const res = deleteBook(book.id);
                                if (res.ok) notify('success', res.message);
                                else notify('error', res.message);
                              }}
                              className="p-1.5 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[#EF4444] cursor-pointer"
                              title="ลบหนังสือ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => setExpandedBookId(isExpanded ? null : book.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <span>ตัวเล่ม ({copies.length})</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="bg-[var(--background)] border-t border-[var(--border)] px-6 py-4 space-y-4">
                      {book.description && (
                        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{book.description}</p>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {copies.map((copy) => {
                          const statusMeta = COPY_STATUS_LABEL[copy.status];
                          return (
                            <div
                              key={copy.id}
                              className="bg-[var(--surface)] border border-[var(--border)] p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <label className="inline-flex items-center gap-2 text-xs font-mono-tabular font-semibold text-[var(--ink)] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={selectedCopyIds.has(copy.id)}
                                    onChange={() => toggleSelectCopy(copy.id)}
                                    className="w-3.5 h-3.5 accent-[var(--primary)]"
                                  />
                                  <span>{copy.barcode}</span>
                                </label>
                                <span className={`text-xs font-medium ${statusMeta.color}`}>
                                  {statusMeta.text}
                                </span>
                              </div>

                              <div className="text-[11px] text-[var(--ink-muted)] font-mono-tabular">
                                เลขทะเบียน: {copy.accessionNo}
                              </div>

                              <div className="p-1.5 bg-white">
                                <BarcodeSVG value={copy.barcode} height={26} />
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1">
                                <select
                                  value={copy.status}
                                  disabled={copy.status === 'borrowed' || !canManageCatalog}
                                  onChange={(e) => {
                                    const res = updateCopyStatus(
                                      copy.id,
                                      e.target.value as BookCopyStatus,
                                    );
                                    if (res.ok) notify('success', res.message);
                                    else notify('error', res.message);
                                  }}
                                  className="text-xs border border-[var(--border)] px-2 py-1 bg-[var(--input-bg)] text-[var(--ink)] disabled:opacity-60"
                                >
                                  <option value="available">พร้อมให้บริการ</option>
                                  <option value="borrowed" disabled>
                                    กำลังถูกยืม
                                  </option>
                                  <option value="reserved">ติดจอง</option>
                                  <option value="damaged">ชำรุด/รอซ่อม</option>
                                  <option value="lost">สูญหาย</option>
                                </select>

                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() =>
                                      onOpenPrint({
                                        type: 'spine-labels',
                                        items: [{ book, copy }],
                                      })
                                    }
                                    className="px-2 py-1 text-xs border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                                  >
                                    พิมพ์สันปก
                                  </button>
                                  {canManageCatalog && (
                                    <button
                                      onClick={() => {
                                        const res = deleteCopy(copy.id);
                                        if (res.ok) notify('success', res.message);
                                        else notify('error', res.message);
                                      }}
                                      className="p-1 text-[var(--ink-muted)] hover:text-[#EF4444] cursor-pointer"
                                      title="ลบตัวเล่ม"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {canManageCatalog && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]">
                          <span className="text-xs font-medium text-[var(--ink)]">เพิ่มตัวเล่มใหม่:</span>
                          <input
                            type="text"
                            value={newCopyBarcode}
                            onChange={(e) => setNewCopyBarcode(e.target.value)}
                            placeholder={`เช่น BK-2569-${String(db.copies.length + 101).padStart(4, '0')}`}
                            className="px-2.5 py-1.5 text-xs font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] w-44"
                          />
                          <input
                            type="text"
                            value={newCopyAccession}
                            onChange={(e) => setNewCopyAccession(e.target.value)}
                            placeholder="เลขทะเบียน (เช่น ท.0201/2569)"
                            className="px-2.5 py-1.5 text-xs font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] w-44"
                          />
                          <button
                            onClick={() => {
                              const fallbackNum = String(db.copies.length + 101).padStart(4, '0');
                              const bc = newCopyBarcode.trim() || `BK-2569-${fallbackNum}`;
                              const acc = newCopyAccession.trim() || `ท.${fallbackNum}/2569`;
                              const res = addCopyToBook(book.id, bc, acc);
                              if (res.ok) {
                                notify('success', res.message);
                                setNewCopyBarcode('');
                                setNewCopyAccession('');
                              } else {
                                notify('error', res.message);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>เพิ่มตัวเล่ม</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Frozen Pagination Footer */}
        <div className="shrink-0 px-4 py-2.5 border-t border-[var(--border)] bg-[var(--background)]/60 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
          <div className="font-mono-tabular">
            แสดงลำดับ {filteredBooks.length === 0 ? 0 : ((safePage - 1) * PAGE_SIZE + 1).toLocaleString('th-TH')}–
            {Math.min(safePage * PAGE_SIZE, filteredBooks.length).toLocaleString('th-TH')} จาก{' '}
            {filteredBooks.length.toLocaleString('th-TH')} เรื่อง
          </div>
          {filteredBooks.length > PAGE_SIZE && (
            <div className="flex items-center gap-1.5">
              <button
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 font-mono-tabular text-[var(--ink)]">
                หน้า {safePage.toLocaleString('th-TH')} / {totalPages.toLocaleString('th-TH')}
              </span>
              <button
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Custom Barcode Generator Modal */}
      {isBarcodeGenOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-2xl max-h-[90vh] flex flex-col text-[var(--ink)]">
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Barcode className="w-5 h-5 text-[var(--primary)]" />
                <h2 className="text-base font-semibold">สร้างชุดบาร์โค้ดหนังสือ (กำหนดเลขเริ่มต้นเองได้)</h2>
              </div>
              <button
                onClick={() => setIsBarcodeGenOpen(false)}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    คำนำหน้ารหัส (Prefix)
                  </label>
                  <input
                    type="text"
                    value={bcPrefix}
                    onChange={(e) => setBcPrefix(e.target.value)}
                    placeholder="BK-2569-"
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    เลขเริ่มต้น
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={bcStartNum}
                    onChange={(e) => setBcStartNum(Number(e.target.value))}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    จำนวนหลักเลข
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={bcDigits}
                    onChange={(e) => setBcDigits(Number(e.target.value))}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    จำนวน (ดวง)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={bcCount}
                    onChange={(e) => setBcCount(Number(e.target.value))}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    ข้อความกำกับบนสติกเกอร์ (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    value={bcCaption}
                    onChange={(e) => setBcCaption(e.target.value)}
                    placeholder={db.settings.libraryName}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    ผูกเพิ่มเป็นตัวเล่มเข้าหนังสือ (ตัวเลือก)
                  </label>
                  <select
                    value={bcTargetBookId}
                    onChange={(e) => setBcTargetBookId(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  >
                    <option value="">-- ไม่ผูก (พิมพ์เฉพาะสติกเกอร์บาร์โค้ด) --</option>
                    {db.books.slice(0, 100).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Preview Box */}
              <div className="space-y-2">
                <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                  ตัวอย่างบาร์โค้ดที่สร้าง: {generatedBarcodes[0]?.barcode} ถึง{' '}
                  {generatedBarcodes[generatedBarcodes.length - 1]?.barcode} ({generatedBarcodes.length} ดวง)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-48 overflow-y-auto p-3 bg-[var(--background)] border border-[var(--border)]">
                  {generatedBarcodes.slice(0, 6).map((b) => (
                    <div key={b.barcode} className="bg-white text-neutral-900 p-2 text-center border border-neutral-300">
                      <div className="text-[9px] truncate text-neutral-600">{b.caption}</div>
                      <BarcodeSVG value={b.barcode} height={24} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
                {bcTargetBookId && (
                  <button
                    type="button"
                    onClick={handleSaveBarcodesToBook}
                    className="px-4 py-2 text-xs font-semibold bg-[#10B981] text-white cursor-pointer"
                  >
                    บันทึกเป็นตัวเล่มเข้าทะเบียน ({generatedBarcodes.length} เล่ม)
                  </button>
                )}
                <button
                  type="button"
                  onClick={handlePrintGeneratedBarcodes}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>สั่งพิมพ์สติกเกอร์บาร์โค้ด (A4)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Teacher & Librarian Book Label Builder Modal */}
      {isLabelModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handlePrintCustomLabels}
            className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-2xl max-h-[90vh] flex flex-col text-[var(--ink)]"
          >
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-[#10B981]" />
                <h2 className="text-base font-semibold">สร้าง Label หนังสือ / สติกเกอร์ชั้นวาง (สำหรับครูและบรรณารักษ์)</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsLabelModalOpen(false)}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  ดึงข้อมูลจากหนังสือในทะเบียน (หรือกรอกเองด้านล่าง)
                </label>
                <select
                  value={lblSourceBookId}
                  onChange={(e) => handlePickBookForLabel(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                >
                  <option value="">-- กำหนดข้อความลาเบลด้วยตนเอง --</option>
                  {db.books.slice(0, 100).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.callNumber} — {b.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    หัวข้อ / ชื่อหนังสือบนลาเบล *
                  </label>
                  <input
                    required
                    type="text"
                    value={lblTitle}
                    onChange={(e) => setLblTitle(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    เลขเรียกหนังสือ / รหัสวิชา *
                  </label>
                  <input
                    required
                    type="text"
                    value={lblCallNumber}
                    onChange={(e) => setLblCallNumber(e.target.value)}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    รายละเอียดรอง / ชื่อครูผู้รับผิดชอบ
                  </label>
                  <input
                    type="text"
                    value={lblSubtitle}
                    onChange={(e) => setLblSubtitle(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    หมวด / มุมหนังสือ / ชั้นวาง
                  </label>
                  <input
                    type="text"
                    value={lblShelfZone}
                    onChange={(e) => setLblShelfZone(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    บาร์โค้ดบนลาเบล (ถ้าต้องการ)
                  </label>
                  <input
                    type="text"
                    value={lblBarcode}
                    onChange={(e) => setLblBarcode(e.target.value)}
                    placeholder="เช่น BK-2569-0001"
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    ขนาดลาเบล
                  </label>
                  <select
                    value={lblSize}
                    onChange={(e) => setLblSize(e.target.value as 'sm' | 'md' | 'lg')}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  >
                    <option value="sm">เล็ก (4 ดวง/แถว)</option>
                    <option value="md">กลาง (3 ดวง/แถว)</option>
                    <option value="lg">ใหญ่ (2 ดวง/แถว)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                    จำนวนที่จะพิมพ์ (ดวง)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={lblCopies}
                    onChange={(e) => setLblCopies(Number(e.target.value))}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--ink-secondary)]">สีแถบหัวลาเบล:</span>
                  {LABEL_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => setLblColorHex(sw.hex)}
                      className={`w-6 h-6 border-2 cursor-pointer ${
                        lblColorHex === sw.hex ? 'border-white scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                      title={sw.name}
                    />
                  ))}
                </div>

                {/* Mini Live Preview */}
                <div className="w-56 border border-neutral-400 bg-white text-neutral-900 overflow-hidden">
                  <div
                    className="px-2 py-1 text-[10px] font-bold text-white flex justify-between"
                    style={{ backgroundColor: lblColorHex }}
                  >
                    <span className="truncate">{lblShelfZone}</span>
                    <span className="font-mono-tabular shrink-0">{lblCallNumber}</span>
                  </div>
                  <div className="p-2">
                    <div className="text-xs font-bold truncate">{lblTitle}</div>
                    <div className="text-[10px] text-neutral-600 truncate">{lblSubtitle}</div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setIsLabelModalOpen(false)}
                  className="px-4 py-2 text-xs border border-[var(--border)] text-[var(--ink-secondary)] cursor-pointer"
                >
                  ปิด
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>สั่งพิมพ์ Label หนังสือ ({lblCopies} ดวง)</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Batch Import Books Modal (Unlimited rows from Excel/CSV/TXT/JSON) */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-xl text-[var(--ink)]">
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-[var(--primary)]" />
                <h2 className="text-base font-semibold">นำเข้าทะเบียนหนังสือจากไฟล์ (ไม่จำกัดจำนวนรายการ)</h2>
              </div>
              <button
                disabled={importProgress.active}
                onClick={() => setIsImportOpen(false)}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-sm">
              <div className="bg-[var(--surface-elevated)] border border-[var(--border)] p-4 space-y-2 text-xs text-[var(--ink-secondary)]">
                <div className="font-semibold text-[var(--ink)]">รองรับไฟล์หลากหลายรูปแบบ:</div>
                <div>• Microsoft Excel (<span className="font-mono-tabular text-[var(--ink)]">.xlsx, .xls</span>)</div>
                <div>• ไฟล์ข้อความและตาราง (<span className="font-mono-tabular text-[var(--ink)]">.csv, .tsv, .txt</span> UTF-8)</div>
                <div>• ไฟล์โครงสร้างข้อมูล (<span className="font-mono-tabular text-[var(--ink)]">.json</span>)</div>
                <div className="pt-1 text-[var(--ink-muted)]">
                  คอลัมน์ที่แนะนำ: ชื่อหนังสือ, ผู้แต่ง, หมวดหมู่, เลขเรียกหนังสือ, บาร์โค้ด, เลขทะเบียน, ชั้นวาง, ISBN, สำนักพิมพ์, ปีพิมพ์, ราคา
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={downloadBookTemplateXLSX}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>ดาวน์โหลดไฟล์แม่แบบ Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsImportOpen(false);
                    setIsConverterOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--primary)]/40 text-[var(--primary)] hover:bg-[var(--primary)]/10 cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>เปิดเครื่องมือแปลงฐานข้อมูลเก่า</span>
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.txt,.json"
                onChange={handleImportFileSelect}
                className="hidden"
              />

              {importProgress.active ? (
                <div className="p-5 bg-[var(--background)] border border-[var(--border)] space-y-3">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--ink)] font-medium">{importProgress.statusText}</span>
                    <span className="font-mono-tabular text-[var(--primary)] font-semibold">
                      {importProgress.pct}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--primary)] transition-all duration-150"
                      style={{ width: `${importProgress.pct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-8 border border-dashed border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)] transition-colors flex flex-col items-center justify-center gap-2 cursor-pointer"
                >
                  <Upload className="w-7 h-7 text-[var(--primary)]" />
                  <span className="text-sm font-semibold text-[var(--ink)]">
                    คลิกเพื่อเลือกไฟล์ Excel / CSV / TXT / JSON
                  </span>
                  <span className="text-xs text-[var(--ink-muted)]">
                    ระบบประมวลผลแบบแบ่งชุดอัตโนมัติ รองรับนำเข้าได้ไม่จำกัดจำนวนรายการ
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Book Modal */}
      {isBookModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-2xl max-h-[90vh] flex flex-col text-[var(--ink)]">
            <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
              <h2 className="text-base font-semibold">
                {editingBook ? 'แก้ไขข้อมูลบรรณานุกรม' : 'ลงทะเบียนหนังสือใหม่เข้าห้องสมุด'}
              </h2>
              <button
                onClick={() => setIsBookModalOpen(false)}
                className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveBook} className="p-6 overflow-y-auto space-y-4 text-sm">
              {/* Book Cover Attachment & Spotlight Badge Section */}
              <div className="flex flex-col sm:flex-row items-start gap-4 p-4 bg-[var(--background)] border border-[var(--border)] theme-control">
                <div className="shrink-0 relative w-24 h-32 rounded-sm overflow-hidden shadow-sm border border-[var(--border)]">
                  {formCoverDataUrl ? (
                    <img
                      src={formCoverDataUrl}
                      alt="ตัวอย่างปกหนังสือ"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full p-2.5 flex flex-col justify-between text-white"
                      style={{
                        background: `linear-gradient(155deg, ${formCoverTone} 0%, #0B0D12 100%)`,
                      }}
                    >
                      <div className="text-[10px] font-mono-tabular font-bold opacity-85">
                        {formDeweyCode || formCategory}
                      </div>
                      <div className="space-y-1">
                        <div className="text-xs font-bold leading-snug line-clamp-3">
                          {formTitle || 'ชื่อหนังสือ'}
                        </div>
                        <div className="text-[9px] opacity-75 truncate">
                          {formAuthor || 'ผู้แต่ง'}
                        </div>
                      </div>
                    </div>
                  )}
                  {formSpotlightTag && (
                    <div
                      className={`absolute top-0 inset-x-0 text-[9px] font-bold text-white text-center py-0.5 shadow-sm ${
                        formSpotlightTag === 'recommended' ? 'bg-amber-600' : 'bg-emerald-600'
                      }`}
                    >
                      {formSpotlightTag === 'recommended' ? 'หนังสือแนะนำ' : 'หนังสือใหม่'}
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-2.5 min-w-0">
                  <div>
                    <div className="text-xs font-bold text-[var(--ink)]">รูปปกหนังสือและป้ายหน้าปก</div>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                      แนบไฟล์ภาพปกหนังสือ (JPG, PNG, WEBP) และเลือกติดป้ายหน้าปกเป็นหนังสือใหม่หรือหนังสือแนะนำได้
                    </p>
                  </div>

                  <input
                    ref={coverFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleBookCoverFileSelect}
                    className="hidden"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => coverFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{formCoverDataUrl ? 'เปลี่ยนรูปปกหนังสือ' : 'แนบรูปปกหนังสือ'}</span>
                    </button>
                    {formCoverDataUrl && (
                      <button
                        type="button"
                        onClick={() => setFormCoverDataUrl(undefined)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border)] bg-[var(--surface)] text-[#EF4444] hover:border-[#EF4444] theme-control cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ลบรูปปก</span>
                      </button>
                    )}
                  </div>

                  {/* Cover Spotlight Tag Selector (New / Recommended / Normal) */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)] mr-1">ป้ายหน้าปกหนังสือ:</span>
                    <button
                      type="button"
                      onClick={() => setFormSpotlightTag(undefined)}
                      className={`px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                        !formSpotlightTag
                          ? 'bg-[var(--surface-elevated)] border-[var(--primary)] text-[var(--ink)] font-semibold'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-muted)]'
                      }`}
                    >
                      ปกปกติ
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormSpotlightTag('new')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                        formSpotlightTag === 'new'
                          ? 'bg-emerald-600 border-emerald-600 text-white font-semibold'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-muted)] hover:border-emerald-500'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>หน้าปกหนังสือใหม่</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormSpotlightTag('recommended')}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border cursor-pointer ${
                        formSpotlightTag === 'recommended'
                          ? 'bg-amber-600 border-amber-600 text-white font-semibold'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink-muted)] hover:border-amber-500'
                      }`}
                    >
                      <Star className="w-3 h-3" />
                      <span>หน้าปกหนังสือแนะนำ</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] text-[var(--ink-muted)] mr-1">สีสันปกสำรอง:</span>
                    {COVER_TONES.map((tone) => (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => setFormCoverTone(tone)}
                        className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                          formCoverTone === tone ? 'border-white scale-110 ring-1 ring-[var(--primary)]' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: tone }}
                        title="เลือกโทนสีปก"
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  ชื่อหนังสือ <span className="text-[#EF4444]">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">ผู้แต่ง / ผู้เรียบเรียง</label>
                  <input
                    type="text"
                    value={formAuthor}
                    onChange={(e) => setFormAuthor(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">ISBN</label>
                  <input
                    type="text"
                    value={formIsbn}
                    onChange={(e) => setFormIsbn(e.target.value)}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">หมวดหมู่ดิวอี้</label>
                  <select
                    value={formCategory}
                    onChange={(e) => handleCategorySelect(e.target.value as DeweyGroupCode)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  >
                    {DEWEY_CATEGORIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">เลขหมู่ (Dewey)</label>
                  <input
                    type="text"
                    value={formDeweyCode}
                    onChange={(e) => setFormDeweyCode(e.target.value)}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">เลขเรียกหนังสือ</label>
                  <input
                    type="text"
                    value={formCallNumber}
                    onChange={(e) => setFormCallNumber(e.target.value)}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">สำนักพิมพ์</label>
                  <input
                    type="text"
                    value={formPublisher}
                    onChange={(e) => setFormPublisher(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">ตำแหน่งชั้นวาง</label>
                  <input
                    type="text"
                    value={formShelf}
                    onChange={(e) => setFormShelf(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">ปีที่พิมพ์ (พ.ศ.)</label>
                  <input
                    type="number"
                    value={formYear}
                    onChange={(e) => setFormYear(Number(e.target.value))}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">จำนวนหน้า</label>
                  <input
                    type="number"
                    value={formPages}
                    onChange={(e) => setFormPages(Number(e.target.value))}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">ราคา (บาท)</label>
                  <input
                    type="number"
                    value={formPrice}
                    onChange={(e) => setFormPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                  />
                </div>
                {!editingBook && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--primary)] mb-1">
                      จำนวนเล่มที่รับเข้า
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={formCopyCount}
                      onChange={(e) => setFormCopyCount(Number(e.target.value))}
                      className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--primary)] text-[var(--ink)]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">คำอธิบายย่อ</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => setIsBookModalOpen(false)}
                  className="px-4 py-2 text-sm border border-[var(--border)] text-[var(--ink-secondary)] cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
                >
                  {editingBook ? 'บันทึกการแก้ไข' : 'ลงทะเบียนหนังสือ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Legacy Book Database Converter Modal */}
      <DatabaseConverterModal
        isOpen={isConverterOpen}
        initialMode="books"
        onClose={() => setIsConverterOpen(false)}
      />
    </div>
  );
};
