import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import {
  BookCopy,
  BookTitle,
  DEWEY_CATEGORIES,
  Member,
  MemberRole,
} from '../types/library';
import { downloadCSV } from '../utils/csvExport';
import { getTodayISO } from '../utils/dateUtils';
import {
  extractRawSpreadsheetForConverter,
  extractThaiPrefixAndName,
  inferDeweyGroup,
  inferRoleFromValues,
  normalizeImportKey,
  RawConverterSpreadsheet,
} from '../utils/fileImportParser';

export type ConverterMode = 'books' | 'members';

interface DatabaseConverterModalProps {
  isOpen: boolean;
  initialMode?: ConverterMode;
  onClose: () => void;
}

interface FieldDef {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
}

const BOOK_FIELDS: FieldDef[] = [
  {
    key: 'title',
    label: 'ชื่อหนังสือ / ชื่อเรื่อง',
    required: true,
    aliases: ['ชื่อหนังสือ', 'ชื่อเรื่อง', 'title', 'booktitle', 'bookname', 'name', 'ti', '245'],
  },
  {
    key: 'author',
    label: 'ผู้แต่ง / ผู้เขียน',
    aliases: ['ผู้แต่ง', 'ผู้เขียน', 'ผู้ประพันธ์', 'ผู้เรียบเรียง', 'author', 'writer', 'au', '100'],
  },
  {
    key: 'barcode',
    label: 'บาร์โค้ดตัวเล่ม',
    aliases: ['บาร์โค้ด', 'รหัสบาร์โค้ด', 'บาร์โค้ดตัวเล่ม', 'รหัสหนังสือ', 'barcode', 'itemcode', 'bc'],
  },
  {
    key: 'accessionNo',
    label: 'เลขทะเบียน',
    aliases: ['เลขทะเบียน', 'ทะเบียน', 'ทะเบียนหนังสือ', 'accession', 'accessionno', 'regno'],
  },
  {
    key: 'deweyCode',
    label: 'หมวดหมู่ / เลขหมู่ดิวอี้',
    aliases: ['หมวดหมู่', 'เลขหมู่', 'หมวด', 'หมวดดิวอี้', 'ดิวอี้', 'dewey', 'deweycode', 'category', 'class'],
  },
  {
    key: 'callNumber',
    label: 'เลขเรียกหนังสือ',
    aliases: ['เลขเรียกหนังสือ', 'เลขเรียก', 'callnumber', 'callno', 'call'],
  },
  {
    key: 'shelfLocation',
    label: 'ชั้นวาง / ตำแหน่ง',
    aliases: ['ชั้นวาง', 'ตำแหน่งชั้นวาง', 'ตู้', 'ชั้น', 'shelf', 'shelflocation', 'location'],
  },
  {
    key: 'isbn',
    label: 'ISBN',
    aliases: ['isbn', 'เลขisbn', 'isbncode', '020'],
  },
  {
    key: 'publisher',
    label: 'สำนักพิมพ์',
    aliases: ['สำนักพิมพ์', 'สนพ', 'publisher', 'pub', '260'],
  },
  {
    key: 'publishYear',
    label: 'ปีที่พิมพ์ (พ.ศ.)',
    aliases: ['ปีพิมพ์', 'ปีที่พิมพ์', 'พศ', 'year', 'publishyear', 'pubyear'],
  },
  {
    key: 'pages',
    label: 'จำนวนหน้า',
    aliases: ['จำนวนหน้า', 'หน้า', 'pages', 'page'],
  },
  {
    key: 'price',
    label: 'ราคา (บาท)',
    aliases: ['ราคา', 'ราคาบาท', 'price', 'cost'],
  },
  {
    key: 'description',
    label: 'คำอธิบาย / หมายเหตุ',
    aliases: ['คำอธิบาย', 'สาระสังเขป', 'หมายเหตุ', 'description', 'desc', 'note'],
  },
];

const MEMBER_FIELDS: FieldDef[] = [
  {
    key: 'memberCode',
    label: 'รหัสสมาชิก / เลขประจำตัว',
    required: true,
    aliases: [
      'รหัสสมาชิก',
      'รหัสนักเรียน',
      'เลขประจำตัว',
      'เลขประจำตัวนักเรียน',
      'รหัสประจำตัว',
      'รหัสผู้ใช้',
      'รหัสบัตร',
      'เลขบัตร',
      'membercode',
      'studentcode',
      'studentid',
      'memberid',
      'userid',
      'code',
      'id',
    ],
  },
  {
    key: 'prefix',
    label: 'คำนำหน้าชื่อ',
    aliases: ['คำนำหน้า', 'คำนำหน้าชื่อ', 'prefix', 'title'],
  },
  {
    key: 'firstName',
    label: 'ชื่อ (หรือ ชื่อ-นามสกุลรวม)',
    required: true,
    aliases: [
      'ชื่อ',
      'ชื่อจริง',
      'ชื่อนักเรียน',
      'ชื่อสมาชิก',
      'ชื่อครู',
      'ชื่อนามสกุล',
      'ชื่อสกุล',
      'firstname',
      'fullname',
      'name',
    ],
  },
  {
    key: 'lastName',
    label: 'นามสกุล (เว้นได้ถ้ารวมในชื่อ)',
    aliases: ['นามสกุล', 'สกุล', 'lastname', 'surname', 'lname'],
  },
  {
    key: 'role',
    label: 'ประเภท (นักเรียน / ครู)',
    aliases: ['ประเภท', 'ประเภทสมาชิก', 'กลุ่ม', 'ตำแหน่ง', 'บทบาท', 'role', 'type'],
  },
  {
    key: 'classroom',
    label: 'ห้องเรียน / ระดับชั้น / สังกัด',
    aliases: ['ห้องเรียน', 'ระดับชั้น', 'ชั้นเรียน', 'ชั้น', 'ห้อง', 'สังกัด', 'กลุ่มสาระ', 'classroom', 'class', 'grade', 'department'],
  },
  {
    key: 'phone',
    label: 'เบอร์โทรศัพท์',
    aliases: ['เบอร์โทร', 'โทรศัพท์', 'เบอร์โทรศัพท์', 'มือถือ', 'phone', 'tel', 'mobile'],
  },
  {
    key: 'email',
    label: 'อีเมล',
    aliases: ['อีเมล', 'email', 'mail'],
  },
];

const COVER_TONES = [
  '#991B1B',
  '#1E3A5F',
  '#065F46',
  '#78350F',
  '#3730A3',
  '#155E75',
  '#115E59',
  '#6D28D9',
  '#881337',
];

function autoMatchFields(fields: FieldDef[], headerRow: string[]): Record<string, number> {
  const mapping: Record<string, number> = {};
  const usedCols = new Set<number>();

  // Pass 1: exact normalized match
  for (const field of fields) {
    const aliasNorms = field.aliases.map(normalizeImportKey);
    const idx = headerRow.findIndex((h, colIdx) => {
      if (usedCols.has(colIdx)) return false;
      const hn = normalizeImportKey(h);
      return hn !== '' && aliasNorms.includes(hn);
    });
    if (idx >= 0) {
      mapping[field.key] = idx;
      usedCols.add(idx);
    }
  }

  // Pass 2: partial/contains match for remaining fields
  for (const field of fields) {
    if (mapping[field.key] !== undefined) continue;
    const aliasNorms = field.aliases.map(normalizeImportKey);
    const idx = headerRow.findIndex((h, colIdx) => {
      if (usedCols.has(colIdx)) return false;
      const hn = normalizeImportKey(h);
      if (!hn) return false;
      return aliasNorms.some((a) => a.length >= 2 && (hn.includes(a) || a.includes(hn)));
    });
    mapping[field.key] = idx >= 0 ? idx : -1;
    if (idx >= 0) usedCols.add(idx);
  }

  return mapping;
}

interface ConvertedBookRow {
  barcode: string;
  accessionNo: string;
  title: string;
  author: string;
  deweyCode: string;
  callNumber: string;
  shelfLocation: string;
  isbn: string;
  publisher: string;
  publishYear: number;
  pages: number;
  price: number;
  description: string;
}

export const DatabaseConverterModal: React.FC<DatabaseConverterModalProps> = ({
  isOpen,
  initialMode = 'books',
  onClose,
}) => {
  const { db, currentUser, bulkImportBooks, importMembersBatch, notify } = useLibrary();

  const [mode, setMode] = useState<ConverterMode>(initialMode);
  const [parsedFile, setParsedFile] = useState<RawConverterSpreadsheet | null>(null);
  const [selectedSheetIdx, setSelectedSheetIdx] = useState(0);
  const [headerRowIdx, setHeaderRowIdx] = useState(0);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [autoPrefixBWS, setAutoPrefixBWS] = useState(false);
  const [updateExistingMembers, setUpdateExistingMembers] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canDirectImport =
    currentUser?.role === 'superadmin' || currentUser?.role === 'admin';

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setFileError(null);
    }
  }, [isOpen, initialMode]);

  const activeFields = mode === 'books' ? BOOK_FIELDS : MEMBER_FIELDS;

  const activeSheet = parsedFile?.sheets[selectedSheetIdx] ?? null;

  const maxColumns = useMemo(() => {
    if (!activeSheet) return 0;
    return activeSheet.matrix.reduce((max, r) => Math.max(max, r.length), 0);
  }, [activeSheet]);

  const columnOptions = useMemo(() => {
    if (!activeSheet || maxColumns === 0) return [];
    const headerRow = headerRowIdx >= 0 ? activeSheet.matrix[headerRowIdx] ?? [] : [];
    const sampleRow =
      activeSheet.matrix[headerRowIdx >= 0 ? headerRowIdx + 1 : 0] ?? [];
    return Array.from({ length: maxColumns }).map((_, colIdx) => {
      const h = (headerRow[colIdx] ?? '').trim();
      const sample = (sampleRow[colIdx] ?? '').trim();
      const colLabel = h || `คอลัมน์ ${colIdx + 1}`;
      return {
        index: colIdx,
        header: colLabel,
        sample,
        display: sample ? `${colLabel} (ตัวอย่าง: ${sample.slice(0, 24)})` : colLabel,
      };
    });
  }, [activeSheet, headerRowIdx, maxColumns]);

  // Re-run auto-matching whenever sheet, header row, or mode changes
  useEffect(() => {
    if (!activeSheet) {
      setMapping({});
      return;
    }
    if (headerRowIdx >= 0) {
      const headerRow = activeSheet.matrix[headerRowIdx] ?? [];
      setMapping(autoMatchFields(activeFields, headerRow));
    } else {
      const emptyMap: Record<string, number> = {};
      activeFields.forEach((f, idx) => {
        emptyMap[f.key] = idx < maxColumns ? idx : -1;
      });
      setMapping(emptyMap);
    }
  }, [activeSheet, headerRowIdx, activeFields, maxColumns]);

  const dataRows = useMemo(() => {
    if (!activeSheet) return [];
    const start = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;
    return activeSheet.matrix
      .slice(start)
      .filter((row) => row.some((cell) => String(cell ?? '').trim() !== ''));
  }, [activeSheet, headerRowIdx]);

  const convertedBooksResult = useMemo(() => {
    if (mode !== 'books' || !activeSheet) {
      return { rows: [] as ConvertedBookRow[], skipped: 0 };
    }
    const existingBarcodes = new Set(db.copies.map((c) => c.barcode.toUpperCase()));
    let autoCounter = existingBarcodes.size + 1000;
    const rows: ConvertedBookRow[] = [];
    let skipped = 0;

    const getCell = (row: string[], key: string): string => {
      const colIdx = mapping[key];
      if (colIdx === undefined || colIdx < 0) return '';
      return String(row[colIdx] ?? '').trim();
    };

    for (const rawRow of dataRows) {
      const title = getCell(rawRow, 'title');
      if (!title) {
        skipped++;
        continue;
      }
      const author = getCell(rawRow, 'author') || 'ไม่ระบุผู้แต่ง';
      const deweyCode = getCell(rawRow, 'deweyCode') || '000';
      const categoryGroup = inferDeweyGroup(deweyCode);
      const catInfo = DEWEY_CATEGORIES.find((c) => c.code === categoryGroup);
      const callNumber =
        getCell(rawRow, 'callNumber') || `${deweyCode} ${author.slice(0, 2)}`;
      const shelfLocation =
        getCell(rawRow, 'shelfLocation') || catInfo?.shelfZone || 'ชั้น 1 · ตู้ A1';
      const isbn = getCell(rawRow, 'isbn') || '-';
      const publisher = getCell(rawRow, 'publisher') || '-';

      const yearDigits = getCell(rawRow, 'publishYear').replace(/\D/g, '');
      const parsedYear = Number(yearDigits);
      const publishYear =
        parsedYear >= 1900 && parsedYear <= 2100
          ? parsedYear + 543
          : parsedYear >= 2400 && parsedYear <= 2700
            ? parsedYear
            : 2568;

      const pagesNum = Number(getCell(rawRow, 'pages').replace(/[^\d.]/g, '')) || 200;
      const priceNum = Number(getCell(rawRow, 'price').replace(/[^\d.]/g, '')) || 200;
      const description = getCell(rawRow, 'description') || '';

      let barcode = getCell(rawRow, 'barcode');
      if (!barcode || existingBarcodes.has(barcode.toUpperCase())) {
        do {
          autoCounter++;
          barcode = `BK-2569-${String(autoCounter).padStart(5, '0')}`;
        } while (existingBarcodes.has(barcode.toUpperCase()));
      }
      existingBarcodes.add(barcode.toUpperCase());

      const accessionNo = getCell(rawRow, 'accessionNo') || `ท.${barcode}`;

      rows.push({
        barcode,
        accessionNo,
        title,
        author,
        deweyCode,
        callNumber,
        shelfLocation,
        isbn,
        publisher,
        publishYear,
        pages: pagesNum,
        price: priceNum,
        description,
      });
    }

    return { rows, skipped };
  }, [mode, activeSheet, dataRows, mapping, db.copies]);

  const convertedMembersResult = useMemo(() => {
    if (mode !== 'members' || !activeSheet) {
      return { rows: [] as Omit<Member, 'id' | 'joinedAt'>[], skipped: 0 };
    }
    const rows: Omit<Member, 'id' | 'joinedAt'>[] = [];
    let skipped = 0;

    const getCell = (row: string[], key: string): string => {
      const colIdx = mapping[key];
      if (colIdx === undefined || colIdx < 0) return '';
      return String(row[colIdx] ?? '').trim();
    };

    for (const rawRow of dataRows) {
      let memberCode = getCell(rawRow, 'memberCode');
      let prefix = getCell(rawRow, 'prefix');
      let firstName = getCell(rawRow, 'firstName');
      let lastName = getCell(rawRow, 'lastName');
      const roleRaw = getCell(rawRow, 'role');
      const classroomRaw = getCell(rawRow, 'classroom');
      const phone = getCell(rawRow, 'phone') || '-';
      const email = getCell(rawRow, 'email') || '';

      if (!memberCode || !firstName) {
        skipped++;
        continue;
      }

      if (autoPrefixBWS && /^\d+$/.test(memberCode)) {
        memberCode = `BWS-${memberCode}`;
      }

      if (!prefix) {
        const extracted = extractThaiPrefixAndName(firstName);
        if (extracted.prefix) {
          prefix = extracted.prefix;
          firstName = extracted.rest;
        }
      }

      if (!lastName && firstName.includes(' ')) {
        const parts = firstName.split(/\s+/).filter(Boolean);
        firstName = parts[0] || firstName;
        lastName = parts.slice(1).join(' ');
      }

      const role: MemberRole = inferRoleFromValues(roleRaw, prefix);
      if (!prefix) {
        prefix = role === 'teacher' ? 'ครู' : 'นักเรียน';
      }

      const classroom =
        classroomRaw || (role === 'teacher' ? 'คณะครู/บุคลากร' : 'ม.1/1');

      rows.push({
        memberCode,
        prefix,
        firstName,
        lastName,
        role,
        classroom,
        phone,
        email,
        status: 'active',
      });
    }

    return { rows, skipped };
  }, [mode, activeSheet, dataRows, mapping, autoPrefixBWS]);

  const readyCount =
    mode === 'books'
      ? convertedBooksResult.rows.length
      : convertedMembersResult.rows.length;
  const skippedCount =
    mode === 'books'
      ? convertedBooksResult.skipped
      : convertedMembersResult.skipped;

  const missingRequiredFields = activeFields.filter(
    (f) => f.required && (mapping[f.key] === undefined || mapping[f.key] < 0),
  );

  const handleLoadFile = async (file: File) => {
    setFileError(null);
    setIsReadingFile(true);
    try {
      const result = await extractRawSpreadsheetForConverter(file);
      if (result.sheets.length === 0) {
        setFileError('ไม่พบข้อมูลตารางภายในไฟล์นี้ กรุณาตรวจสอบไฟล์อีกครั้ง');
        setParsedFile(null);
      } else {
        setParsedFile(result);
        setSelectedSheetIdx(0);
        setHeaderRowIdx(result.sheets[0].suggestedHeaderRow);
      }
    } catch (err) {
      setFileError(
        err instanceof Error
          ? `ไม่สามารถอ่านไฟล์ได้: ${err.message}`
          : 'เกิดข้อผิดพลาดในการอ่านไฟล์ฐานข้อมูล',
      );
      setParsedFile(null);
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await handleLoadFile(file);
  };

  const handleDownloadXLSX = () => {
    if (readyCount === 0) {
      notify('warning', 'ยังไม่มีข้อมูลที่พร้อมดาวน์โหลด');
      return;
    }

    if (mode === 'books') {
      const exportRows = convertedBooksResult.rows.map((r) => ({
        บาร์โค้ดตัวเล่ม: r.barcode,
        เลขทะเบียน: r.accessionNo,
        ชื่อหนังสือ: r.title,
        ผู้แต่ง: r.author,
        หมวดหมู่: r.deweyCode,
        เลขเรียกหนังสือ: r.callNumber,
        ชั้นวาง: r.shelfLocation,
        ISBN: r.isbn,
        สำนักพิมพ์: r.publisher,
        ปีพิมพ์: r.publishYear,
        จำนวนหน้า: r.pages,
        ราคา: r.price,
        คำอธิบาย: r.description,
      }));
      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'BooksConverted');
      XLSX.writeFile(wb, `ฐานข้อมูลหนังสือ_แปลงแล้ว_${getTodayISO()}.xlsx`);
      notify('success', `ส่งออกฐานข้อมูลหนังสือ ${readyCount.toLocaleString('th-TH')} รายการ (.xlsx) เรียบร้อย`);
    } else {
      const exportRows = convertedMembersResult.rows.map((m) => ({
        รหัสสมาชิก: m.memberCode,
        คำนำหน้า: m.prefix,
        ชื่อ: m.firstName,
        นามสกุล: m.lastName,
        ประเภท: m.role === 'teacher' ? 'ครู' : 'นักเรียน',
        ห้องเรียน: m.classroom,
        เบอร์โทร: m.phone,
        อีเมล: m.email || '',
      }));
      const ws = XLSX.utils.json_to_sheet(exportRows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'MembersConverted');
      XLSX.writeFile(wb, `ฐานข้อมูลสมาชิก_แปลงแล้ว_${getTodayISO()}.xlsx`);
      notify('success', `ส่งออกฐานข้อมูลสมาชิก ${readyCount.toLocaleString('th-TH')} รายการ (.xlsx) เรียบร้อย`);
    }
  };

  const handleDownloadCSV = () => {
    if (readyCount === 0) {
      notify('warning', 'ยังไม่มีข้อมูลที่พร้อมดาวน์โหลด');
      return;
    }

    if (mode === 'books') {
      const headers = [
        'บาร์โค้ดตัวเล่ม',
        'เลขทะเบียน',
        'ชื่อหนังสือ',
        'ผู้แต่ง',
        'หมวดหมู่',
        'เลขเรียกหนังสือ',
        'ชั้นวาง',
        'ISBN',
        'สำนักพิมพ์',
        'ปีพิมพ์',
        'จำนวนหน้า',
        'ราคา',
        'คำอธิบาย',
      ];
      const rows = convertedBooksResult.rows.map((r) => [
        r.barcode,
        r.accessionNo,
        r.title,
        r.author,
        r.deweyCode,
        r.callNumber,
        r.shelfLocation,
        r.isbn,
        r.publisher,
        r.publishYear,
        r.pages,
        r.price,
        r.description,
      ]);
      downloadCSV(`ฐานข้อมูลหนังสือ_แปลงแล้ว_${getTodayISO()}.csv`, headers, rows);
      notify('success', `ส่งออกฐานข้อมูลหนังสือ ${readyCount.toLocaleString('th-TH')} รายการ (.csv) เรียบร้อย`);
    } else {
      const headers = [
        'รหัสสมาชิก',
        'คำนำหน้า',
        'ชื่อ',
        'นามสกุล',
        'ประเภท',
        'ห้องเรียน',
        'เบอร์โทร',
        'อีเมล',
      ];
      const rows = convertedMembersResult.rows.map((m) => [
        m.memberCode,
        m.prefix,
        m.firstName,
        m.lastName,
        m.role === 'teacher' ? 'ครู' : 'นักเรียน',
        m.classroom,
        m.phone,
        m.email || '',
      ]);
      downloadCSV(`ฐานข้อมูลสมาชิก_แปลงแล้ว_${getTodayISO()}.csv`, headers, rows);
      notify('success', `ส่งออกฐานข้อมูลสมาชิก ${readyCount.toLocaleString('th-TH')} รายการ (.csv) เรียบร้อย`);
    }
  };

  const handleDirectImport = () => {
    if (!canDirectImport) {
      notify('error', 'เฉพาะผู้ดูแลระบบหรือบรรณารักษ์ระดับ Admin เท่านั้นที่สามารถนำเข้าสู่ระบบโดยตรงได้');
      return;
    }
    if (readyCount === 0) {
      notify('warning', 'ไม่พบรายการที่พร้อมนำเข้า');
      return;
    }

    if (mode === 'books') {
      const today = getTodayISO();
      const books: BookTitle[] = [];
      const copies: BookCopy[] = [];
      const bookByTitleAuthor = new Map<string, BookTitle>();

      convertedBooksResult.rows.forEach((row, idx) => {
        const dedupKey = `${row.title.toLowerCase()}||${row.author.toLowerCase()}`;
        let book = bookByTitleAuthor.get(dedupKey);
        if (!book) {
          const bookId = `bk-conv-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
          book = {
            id: bookId,
            title: row.title,
            author: row.author,
            isbn: row.isbn,
            publisher: row.publisher,
            publishYear: row.publishYear,
            deweyCode: row.deweyCode,
            categoryGroup: inferDeweyGroup(row.deweyCode),
            callNumber: row.callNumber,
            shelfLocation: row.shelfLocation,
            pages: row.pages,
            price: row.price,
            description: row.description,
            coverTone: COVER_TONES[idx % COVER_TONES.length],
            addedAt: today,
          };
          bookByTitleAuthor.set(dedupKey, book);
          books.push(book);
        }

        copies.push({
          id: `cp-conv-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          bookId: book.id,
          barcode: row.barcode,
          accessionNo: row.accessionNo,
          status: 'available',
          addedAt: today,
        });
      });

      bulkImportBooks(books, copies);
      notify(
        'success',
        `นำเข้าฐานข้อมูลหนังสือ ${books.length.toLocaleString('th-TH')} เรื่อง (${copies.length.toLocaleString('th-TH')} เล่ม) เรียบร้อยแล้ว`,
      );
      onClose();
    } else {
      const res = importMembersBatch(convertedMembersResult.rows, {
        updateExisting: updateExistingMembers,
      });
      if (res.ok) {
        notify('success', res.message);
        onClose();
      } else {
        notify('error', res.message);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-5xl max-h-[92vh] flex flex-col text-[var(--ink)]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ArrowRightLeft className="w-5 h-5 text-[var(--primary)] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base font-bold truncate">
                ระบบแปลงไฟล์ฐานข้อมูลห้องสมุดเก่า (Database Converter)
              </h2>
              <p className="text-xs text-[var(--ink-muted)] truncate">
                แปลงไฟล์ Excel, CSV, TXT, HTML-XLS หรือ JSON จากโปรแกรมห้องสมุดเก่าให้ตรงรูปแบบโปรแกรมของเรา
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-sm">
          {/* Mode Switch + File Picker */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-5 bg-[var(--background)] border border-[var(--border)] p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-[var(--ink)]">
                1. เลือกประเภทฐานข้อมูลที่ต้องการแปลง
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('books')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 border text-xs font-semibold cursor-pointer transition-colors ${
                    mode === 'books'
                      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                      : 'bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border)] hover:border-[var(--primary)]'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>ฐานข้อมูลหนังสือ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('members')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 border text-xs font-semibold cursor-pointer transition-colors ${
                    mode === 'members'
                      ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                      : 'bg-[var(--surface)] text-[var(--ink-secondary)] border-[var(--border)] hover:border-[var(--primary)]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>ฐานข้อมูลสมาชิก</span>
                </button>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                รองรับไฟล์ส่งออกจากโปรแกรมห้องสมุดเดิมทุกสกุล (.xlsx, .xls, .csv ไทย Windows-874 / UTF-8, .tsv, .txt, .json) และจับคู่คอลัมน์ให้อัตโนมัติ
              </p>
            </div>

            <div className="lg:col-span-7">
              <input
                id="db-converter-file-input"
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.txt,.json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                onChange={handleFileInputChange}
                className="sr-only"
              />
              <label
                htmlFor="db-converter-file-input"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) await handleLoadFile(dropped);
                }}
                className={`h-full min-h-[116px] px-4 py-4 border border-dashed flex flex-col items-center justify-center text-center gap-1.5 cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                    : 'border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]'
                }`}
              >
                {isReadingFile ? (
                  <>
                    <RefreshCw className="w-6 h-6 text-[var(--primary)] animate-spin" />
                    <span className="text-xs font-semibold text-[var(--ink)]">กำลังอ่านโครงสร้างไฟล์...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-6 h-6 text-[var(--primary)]" />
                    <span className="text-xs sm:text-sm font-semibold text-[var(--ink)]">
                      {parsedFile
                        ? `ไฟล์ปัจจุบัน: ${parsedFile.fileName} (คลิกเพื่อเปลี่ยนไฟล์)`
                        : 'คลิกหรือลากไฟล์ฐานข้อมูลเก่ามาวางที่นี่'}
                    </span>
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      {parsedFile && activeSheet
                        ? `พบ ${parsedFile.sheets.length} ชีต · ${activeSheet.matrix.length.toLocaleString('th-TH')} แถว · ${maxColumns} คอลัมน์`
                        : 'รองรับ .xlsx, .xls, .csv, .tsv, .txt, .json (อ่านภาษาไทย TIS-620 / Windows-874 ได้)'}
                    </span>
                  </>
                )}
              </label>
            </div>
          </div>

          {fileError && (
            <div className="p-3 border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs text-[#EF4444] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{fileError}</span>
            </div>
          )}

          {/* Step 2: Sheet / Header Row / Column Mapping */}
          {parsedFile && activeSheet && (
            <>
              <div className="bg-[var(--surface-elevated)] border border-[var(--border)] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
                  <div className="text-xs font-semibold text-[var(--ink)]">
                    2. ตรวจสอบหัวตารางและการจับคู่คอลัมน์ (Field Mapping)
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {parsedFile.sheets.length > 1 && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-[var(--ink-muted)]">ชีต:</span>
                        <select
                          value={selectedSheetIdx}
                          onChange={(e) => {
                            const idx = Number(e.target.value);
                            setSelectedSheetIdx(idx);
                            setHeaderRowIdx(parsedFile.sheets[idx]?.suggestedHeaderRow ?? 0);
                          }}
                          className="px-2.5 py-1 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
                        >
                          {parsedFile.sheets.map((sh, i) => (
                            <option key={sh.name} value={i}>
                              {sh.name} ({sh.matrix.length} แถว)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-[var(--ink-muted)]">แถวหัวตาราง:</span>
                      <select
                        value={headerRowIdx}
                        onChange={(e) => setHeaderRowIdx(Number(e.target.value))}
                        className="px-2.5 py-1 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] max-w-[240px]"
                      >
                        <option value={-1}>ไม่มีแถวหัวตาราง (ใช้คอลัมน์ 1, 2, 3...)</option>
                        {activeSheet.matrix.slice(0, 15).map((r, rIdx) => {
                          const preview = r.filter(Boolean).slice(0, 3).join(' | ');
                          return (
                            <option key={rIdx} value={rIdx}>
                              แถวที่ {rIdx + 1}: {preview.slice(0, 36)}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Mapping Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {activeFields.map((field) => {
                    const selectedCol = mapping[field.key] ?? -1;
                    return (
                      <div
                        key={field.key}
                        className="bg-[var(--background)] border border-[var(--border)] p-2.5 space-y-1"
                      >
                        <label className="flex items-center justify-between text-xs font-medium text-[var(--ink)]">
                          <span>
                            {field.label}
                            {field.required && <span className="text-[#EF4444] ml-1">*</span>}
                          </span>
                          {selectedCol >= 0 && (
                            <span className="text-[10px] text-[#10B981] font-mono-tabular">
                              จับคู่แล้ว
                            </span>
                          )}
                        </label>
                        <select
                          value={selectedCol}
                          onChange={(e) =>
                            setMapping((prev) => ({
                              ...prev,
                              [field.key]: Number(e.target.value),
                            }))
                          }
                          className={`w-full px-2 py-1.5 text-xs bg-[var(--input-bg)] border text-[var(--ink)] ${
                            field.required && selectedCol < 0
                              ? 'border-[#F59E0B]'
                              : 'border-[var(--border)]'
                          }`}
                        >
                          <option value={-1}>-- ไม่ใช้ / ค่าเริ่มต้นอัตโนมัติ --</option>
                          {columnOptions.map((col) => (
                            <option key={col.index} value={col.index}>
                              {col.display}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>

                {/* Member-specific options */}
                {mode === 'members' && (
                  <div className="flex flex-wrap items-center gap-4 pt-1 border-t border-[var(--border)] text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ink-secondary)]">
                      <input
                        type="checkbox"
                        checked={autoPrefixBWS}
                        onChange={(e) => setAutoPrefixBWS(e.target.checked)}
                        className="w-4 h-4 accent-[var(--primary)]"
                      />
                      <span>เติมคำนำหน้า &ldquo;BWS-&rdquo; ให้อัตโนมัติหากรหัสเป็นตัวเลขล้วน (เช่น 69001 &rarr; BWS-69001)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer text-[var(--ink-secondary)]">
                      <input
                        type="checkbox"
                        checked={updateExistingMembers}
                        onChange={(e) => setUpdateExistingMembers(e.target.checked)}
                        className="w-4 h-4 accent-[var(--primary)]"
                      />
                      <span>อัปเดตข้อมูลสมาชิกเดิมหากรหัสซ้ำเมื่อนำเข้าทันที</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Warning or Ready Summary */}
              {missingRequiredFields.length > 0 ? (
                <div className="p-3 border border-[#F59E0B]/40 bg-[#F59E0B]/10 text-xs text-[#F59E0B] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    กรุณาเลือกคอลัมน์สำหรับข้อมูลที่จำเป็น:{' '}
                    {missingRequiredFields.map((f) => f.label).join(', ')}
                  </span>
                </div>
              ) : (
                <div className="p-3 border border-[#10B981]/35 bg-[#10B981]/10 text-xs text-[#10B981] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="font-semibold">
                      แปลงข้อมูลพร้อมใช้งาน {readyCount.toLocaleString('th-TH')} รายการ
                    </span>
                    {skippedCount > 0 && (
                      <span className="text-[var(--ink-muted)]">
                        · ข้ามแถวที่ไม่สมบูรณ์ {skippedCount.toLocaleString('th-TH')} แถว
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    ตัวอย่าง 8 รายการแรกหลังแปลงโครงสร้าง
                  </span>
                </div>
              )}

              {/* Live Preview Table */}
              {readyCount > 0 && (
                <div className="border border-[var(--border)] overflow-x-auto bg-[var(--background)]">
                  {mode === 'books' ? (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)]">
                          <th className="py-2 px-3">บาร์โค้ด</th>
                          <th className="py-2 px-3">เลขทะเบียน</th>
                          <th className="py-2 px-3">ชื่อหนังสือ</th>
                          <th className="py-2 px-3">ผู้แต่ง</th>
                          <th className="py-2 px-3">หมวด/เลขเรียก</th>
                          <th className="py-2 px-3">ชั้นวาง</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {convertedBooksResult.rows.slice(0, 8).map((r, i) => (
                          <tr key={`${r.barcode}-${i}`}>
                            <td className="py-2 px-3 font-mono-tabular whitespace-nowrap">{r.barcode}</td>
                            <td className="py-2 px-3 font-mono-tabular whitespace-nowrap">{r.accessionNo}</td>
                            <td className="py-2 px-3 font-medium text-[var(--ink)] max-w-[240px] truncate">{r.title}</td>
                            <td className="py-2 px-3 text-[var(--ink-secondary)] max-w-[160px] truncate">{r.author}</td>
                            <td className="py-2 px-3 font-mono-tabular whitespace-nowrap">{r.callNumber}</td>
                            <td className="py-2 px-3 text-[var(--ink-muted)] max-w-[160px] truncate">{r.shelfLocation}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)]">
                          <th className="py-2 px-3">รหัสสมาชิก</th>
                          <th className="py-2 px-3">คำนำหน้า</th>
                          <th className="py-2 px-3">ชื่อ</th>
                          <th className="py-2 px-3">นามสกุล</th>
                          <th className="py-2 px-3">ประเภท</th>
                          <th className="py-2 px-3">ห้องเรียน / สังกัด</th>
                          <th className="py-2 px-3">เบอร์โทร</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {convertedMembersResult.rows.slice(0, 8).map((m, i) => (
                          <tr key={`${m.memberCode}-${i}`}>
                            <td className="py-2 px-3 font-mono-tabular whitespace-nowrap">{m.memberCode}</td>
                            <td className="py-2 px-3 whitespace-nowrap">{m.prefix}</td>
                            <td className="py-2 px-3 font-medium text-[var(--ink)]">{m.firstName}</td>
                            <td className="py-2 px-3 text-[var(--ink-secondary)]">{m.lastName}</td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {m.role === 'teacher' ? 'ครู/บุคลากร' : 'นักเรียน'}
                            </td>
                            <td className="py-2 px-3">{m.classroom}</td>
                            <td className="py-2 px-3 font-mono-tabular whitespace-nowrap">{m.phone}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[var(--border)] bg-[var(--surface-elevated)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={readyCount === 0}
              onClick={handleDownloadCSV}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)] disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>ดาวน์โหลด .csv</span>
            </button>

            <button
              type="button"
              disabled={readyCount === 0}
              onClick={handleDownloadXLSX}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[var(--surface)] border border-[#10B981]/50 text-[#10B981] hover:bg-[#10B981]/10 disabled:opacity-40 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>ดาวน์โหลดไฟล์ที่แปลงแล้ว (.xlsx)</span>
            </button>

            {canDirectImport && (
              <button
                type="button"
                disabled={readyCount === 0}
                onClick={handleDirectImport}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] disabled:opacity-40 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>นำเข้าสู่ระบบทันที ({readyCount.toLocaleString('th-TH')} รายการ)</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
