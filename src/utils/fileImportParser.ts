import * as XLSX from 'xlsx';
import {
  BookCopy,
  BookTitle,
  DEWEY_CATEGORIES,
  DeweyGroupCode,
  Member,
  MemberRole,
  MemberStatus,
} from '../types/library';
import { getTodayISO } from './dateUtils';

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

export function normalizeImportKey(k: string): string {
  return k.trim().toLowerCase().replace(/[\s_\-./()]+/g, '');
}

function getField(row: Record<string, unknown>, candidates: string[]): string {
  const keys = Object.keys(row);
  for (const c of candidates) {
    const normC = normalizeImportKey(c);
    const matched = keys.find((k) => normalizeImportKey(k) === normC);
    if (matched && row[matched] !== undefined && row[matched] !== null) {
      const val = String(row[matched]).trim();
      if (val) return val;
    }
  }
  return '';
}

export function inferDeweyGroup(deweyInput: string): DeweyGroupCode {
  const clean = deweyInput.trim().toUpperCase();
  if (!clean) return '000';
  if (clean.startsWith('น') || clean.startsWith('F') || clean.includes('นิยาย')) return 'FIC';
  const digit = clean[0];
  if (digit >= '0' && digit <= '9') {
    return `${digit}00` as DeweyGroupCode;
  }
  return '000';
}

function decodeBufferSmart(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(buffer).replace(/^\uFEFF/, '');
    }
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(buffer).replace(/^\uFEFF/, '');
    }
  }
  // Heuristic for headerless UTF-16LE (many 0x00 bytes on odd positions)
  const sampleLen = Math.min(200, bytes.length);
  if (sampleLen >= 8) {
    let oddNulls = 0;
    for (let i = 1; i < sampleLen; i += 2) {
      if (bytes[i] === 0) oddNulls++;
    }
    if (oddNulls > sampleLen / 6) {
      return new TextDecoder('utf-16le').decode(buffer).replace(/^\uFEFF/, '');
    }
  }

  let text = new TextDecoder('utf-8').decode(buffer);
  if (text.includes('\uFFFD')) {
    try {
      const win874 = new TextDecoder('windows-874').decode(buffer);
      if (win874) text = win874;
    } catch {
      // keep utf-8 text if windows-874 is unavailable
    }
  }
  return text.replace(/^\uFEFF/, '');
}

const KNOWN_HEADER_TOKENS = [
  'รหัสสมาชิก',
  'รหัสนักเรียน',
  'เลขประจำตัว',
  'รหัสประจำตัว',
  'รหัสผู้ใช้',
  'รหัสบัตร',
  'เลขบัตร',
  'รหัส',
  'ชื่อหนังสือ',
  'ชื่อเรื่อง',
  'ชื่อนามสกุล',
  'ชื่อสกุล',
  'ชื่อนักเรียน',
  'ชื่อสมาชิก',
  'ชื่อครู',
  'คำนำหน้า',
  'ชื่อ',
  'นามสกุล',
  'ห้องเรียน',
  'ระดับชั้น',
  'ชั้นเรียน',
  'ชั้น',
  'ห้อง',
  'ประเภท',
  'เบอร์โทร',
  'โทรศัพท์',
  'membercode',
  'studentcode',
  'studentid',
  'memberid',
  'userid',
  'username',
  'prefix',
  'firstname',
  'lastname',
  'fullname',
  'classroom',
  'class',
  'grade',
  'phone',
  'title',
  'booktitle',
  'author',
  'barcode',
  'บาร์โค้ด',
];

function rowMatchesKnownHeaders(cells: unknown[]): boolean {
  let hits = 0;
  for (const c of cells) {
    const norm = normalizeImportKey(String(c ?? ''));
    if (!norm) continue;
    if (KNOWN_HEADER_TOKENS.some((tok) => norm === tok || norm.includes(tok))) {
      hits++;
    }
  }
  return hits >= 2;
}

function parseDelimitedTextToMatrix(rawText: string, ext: string): string[][] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  const nonEmptyLines = normalized.split('\n').filter((l) => l.trim().length > 0);
  if (nonEmptyLines.length === 0) return [];

  const sampleLine = nonEmptyLines[0];
  const tabCount = (sampleLine.match(/\t/g) ?? []).length;
  const commaCount = (sampleLine.match(/,/g) ?? []).length;
  const semiCount = (sampleLine.match(/;/g) ?? []).length;
  const pipeCount = (sampleLine.match(/\|/g) ?? []).length;

  let delimiter = ',';
  if (ext === 'tsv' || (tabCount >= commaCount && tabCount > 0)) delimiter = '\t';
  else if (commaCount > 0) delimiter = ',';
  else if (semiCount > 0) delimiter = ';';
  else if (pipeCount > 0) delimiter = '|';
  else if (nonEmptyLines.some((l) => l.includes('\t'))) delimiter = '\t';
  else if (/\s{2,}/.test(sampleLine)) {
    return nonEmptyLines.map((l) => l.trim().split(/\s{2,}/).map((c) => c.trim()));
  }

  if (delimiter === ',') {
    // Full RFC-4180 quote-aware CSV parser (handles embedded commas and newlines inside quotes)
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < normalized.length; i++) {
      const ch = normalized[i];
      const next = normalized[i + 1];
      if (ch === '"') {
        if (inQuotes && next === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (ch === '\n' && !inQuotes) {
        currentRow.push(currentCell.trim());
        if (currentRow.some((v) => v !== '')) rows.push(currentRow);
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += ch;
      }
    }
    currentRow.push(currentCell.trim());
    if (currentRow.some((v) => v !== '')) rows.push(currentRow);
    return rows;
  }

  return nonEmptyLines.map((line) =>
    line.split(delimiter).map((cell) => cell.trim().replace(/^"(.*)"$/, '$1')),
  );
}

function matrixToSmartObjects(matrix: unknown[][]): Record<string, unknown>[] {
  if (matrix.length === 0) return [];

  // Scan first 25 rows for a genuine header row (skipping school title banner rows)
  let headerRowIdx = -1;
  const scanLimit = Math.min(25, matrix.length);
  for (let r = 0; r < scanLimit; r++) {
    if (rowMatchesKnownHeaders(matrix[r])) {
      headerRowIdx = r;
      break;
    }
  }

  if (headerRowIdx >= 0) {
    const rawHeaders = matrix[headerRowIdx].map((h, idx) => {
      const txt = String(h ?? '').trim();
      return txt || `col_${idx + 1}`;
    });
    // Ensure unique header keys so duplicate "col" names don't overwrite each other
    const used = new Map<string, number>();
    const headers = rawHeaders.map((h) => {
      const count = used.get(h) ?? 0;
      used.set(h, count + 1);
      return count === 0 ? h : `${h}_${count + 1}`;
    });

    const out: Record<string, unknown>[] = [];
    for (let r = headerRowIdx + 1; r < matrix.length; r++) {
      const rowArr = matrix[r];
      if (!rowArr || rowArr.every((v) => String(v ?? '').trim() === '')) continue;
      const obj: Record<string, unknown> = {};
      for (let c = 0; c < headers.length; c++) {
        obj[headers[c]] = rowArr[c] ?? '';
      }
      out.push(obj);
    }
    return out;
  }

  // Fallback: headerless tabular data
  const nonEmptyRows = matrix.filter((r) => r.some((v) => String(v ?? '').trim() !== ''));
  if (nonEmptyRows.length === 0) return [];

  const maxCols = Math.max(...nonEmptyRows.map((r) => r.filter((v) => String(v ?? '').trim() !== '').length));

  return nonEmptyRows
    .filter((arr) => {
      const nonEmptyCells = arr.filter((v) => String(v ?? '').trim() !== '');
      // Skip single-cell school title banner rows when the table has 2+ columns
      if (maxCols >= 2 && nonEmptyCells.length <= 1) return false;
      return true;
    })
    .map((arr) => {
      // Trim leading blank columns so positional parser starts at first populated column
      let firstPopulated = 0;
      while (firstPopulated < arr.length && String(arr[firstPopulated] ?? '').trim() === '') {
        firstPopulated++;
      }
      const trimmedArr = arr.slice(firstPopulated);
      const obj: Record<string, unknown> = {};
      trimmedArr.forEach((val, idx) => {
        obj[`__col_${idx}`] = String(val ?? '').trim();
      });
      return obj;
    });
}

function sheetToSmartObjects(sheet: XLSX.WorkSheet): Record<string, unknown>[] {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
    raw: false,
  });
  return matrixToSmartObjects(matrix);
}

export async function parseAnySpreadsheetFile(file: File): Promise<Record<string, unknown>[]> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const buffer = await file.arrayBuffer();

  if (ext === 'json') {
    const text = decodeBufferSmart(buffer);
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed as Record<string, unknown>[];
    if (parsed && Array.isArray(parsed.books)) return parsed.books as Record<string, unknown>[];
    if (parsed && Array.isArray(parsed.members)) return parsed.members as Record<string, unknown>[];
    if (parsed && Array.isArray(parsed.data)) return parsed.data as Record<string, unknown>[];
    if (parsed && Array.isArray(parsed.rows)) return parsed.rows as Record<string, unknown>[];
    return [];
  }

  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
    const text = decodeBufferSmart(buffer);
    // If someone saved an HTML table as .txt/.csv, delegate to SheetJS
    if (/<table[\s>]/i.test(text)) {
      const wbHtml = XLSX.read(text, { type: 'string' });
      const firstSheet = wbHtml.SheetNames[0];
      return firstSheet ? sheetToSmartObjects(wbHtml.Sheets[firstSheet]) : [];
    }
    const matrix = parseDelimitedTextToMatrix(text, ext);
    return matrixToSmartObjects(matrix);
  }

  // XLSX, XLS, ODS (also handles HTML-exported .xls files natively in SheetJS)
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: 'array' });
  } catch {
    // Fallback if .xls is actually plain text/CSV/HTML in Windows-874
    const text = decodeBufferSmart(buffer);
    if (/<table[\s>]/i.test(text)) {
      wb = XLSX.read(text, { type: 'string' });
    } else {
      const matrix = parseDelimitedTextToMatrix(text, 'csv');
      return matrixToSmartObjects(matrix);
    }
  }

  let fallbackRows: Record<string, unknown>[] = [];
  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;
    const rows = sheetToSmartObjects(sheet);
    if (rows.length === 0) continue;
    if (fallbackRows.length === 0) fallbackRows = rows;
    // Prefer a sheet whose objects have named header keys (not just __col_0)
    if (!('__col_0' in rows[0])) {
      return rows;
    }
  }
  return fallbackRows;
}

export interface RawConverterSheet {
  name: string;
  matrix: string[][];
  suggestedHeaderRow: number; // -1 means headerless
}

export interface RawConverterSpreadsheet {
  fileName: string;
  sheets: RawConverterSheet[];
}

function detectSuggestedHeaderRow(matrix: string[][]): number {
  const limit = Math.min(25, matrix.length);
  for (let r = 0; r < limit; r++) {
    if (rowMatchesKnownHeaders(matrix[r])) return r;
  }
  // If row 0 has mostly text labels and row 1 has numbers/codes, suggest row 0
  if (matrix.length >= 2) {
    const r0NonEmpty = matrix[0].filter((c) => c.trim() !== '').length;
    if (r0NonEmpty >= 2) return 0;
  }
  return -1;
}

export async function extractRawSpreadsheetForConverter(
  file: File,
): Promise<RawConverterSpreadsheet> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const buffer = await file.arrayBuffer();

  if (ext === 'json') {
    const text = decodeBufferSmart(buffer);
    const parsed = JSON.parse(text);
    const arr: Record<string, unknown>[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.books)
        ? parsed.books
        : Array.isArray(parsed?.members)
          ? parsed.members
          : Array.isArray(parsed?.data)
            ? parsed.data
            : Array.isArray(parsed?.rows)
              ? parsed.rows
              : [];
    if (arr.length === 0) return { fileName: file.name, sheets: [] };
    const keySet = new Set<string>();
    arr.slice(0, 50).forEach((obj) => Object.keys(obj).forEach((k) => keySet.add(k)));
    const headers = Array.from(keySet);
    const matrix: string[][] = [
      headers,
      ...arr.map((obj) => headers.map((h) => String(obj[h] ?? '').trim())),
    ];
    return {
      fileName: file.name,
      sheets: [{ name: 'JSON Data', matrix, suggestedHeaderRow: 0 }],
    };
  }

  if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
    const text = decodeBufferSmart(buffer);
    if (/<table[\s>]/i.test(text)) {
      const wbHtml = XLSX.read(text, { type: 'string' });
      const sheets: RawConverterSheet[] = wbHtml.SheetNames.map((name) => {
        const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(wbHtml.Sheets[name], {
          header: 1,
          defval: '',
          blankrows: false,
          raw: false,
        });
        const matrix = rawMatrix.map((row) => row.map((cell) => String(cell ?? '').trim()));
        return { name, matrix, suggestedHeaderRow: detectSuggestedHeaderRow(matrix) };
      }).filter((s) => s.matrix.length > 0);
      return { fileName: file.name, sheets };
    }
    const matrix = parseDelimitedTextToMatrix(text, ext);
    return {
      fileName: file.name,
      sheets:
        matrix.length > 0
          ? [{ name: 'ข้อมูลหลัก', matrix, suggestedHeaderRow: detectSuggestedHeaderRow(matrix) }]
          : [],
    };
  }

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, { type: 'array' });
  } catch {
    const text = decodeBufferSmart(buffer);
    if (/<table[\s>]/i.test(text)) {
      wb = XLSX.read(text, { type: 'string' });
    } else {
      const matrix = parseDelimitedTextToMatrix(text, 'csv');
      return {
        fileName: file.name,
        sheets:
          matrix.length > 0
            ? [{ name: 'ข้อมูลหลัก', matrix, suggestedHeaderRow: detectSuggestedHeaderRow(matrix) }]
            : [],
      };
    }
  }

  const sheets: RawConverterSheet[] = wb.SheetNames.map((name) => {
    const sheet = wb.Sheets[name];
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
      raw: false,
    });
    const matrix = rawMatrix.map((row) => row.map((cell) => String(cell ?? '').trim()));
    return { name, matrix, suggestedHeaderRow: detectSuggestedHeaderRow(matrix) };
  }).filter((s) => s.matrix.length > 0);

  return { fileName: file.name, sheets };
}

export interface ParsedBooksResult {
  books: BookTitle[];
  copies: BookCopy[];
  skipped: number;
}

/**
 * Parses up to 30,000+ rows in non-blocking chunks so the browser UI stays responsive.
 */
export async function convertRowsToBooksChunked(
  rows: Record<string, unknown>[],
  existingBarcodes: Set<string>,
  onProgress?: (pct: number, processed: number, total: number) => void,
): Promise<ParsedBooksResult> {
  const books: BookTitle[] = [];
  const copies: BookCopy[] = [];
  const bookByTitleAuthor = new Map<string, BookTitle>();
  let skipped = 0;

  const today = getTodayISO();
  const total = rows.length;
  const CHUNK_SIZE = 1500;
  let autoCounter = existingBarcodes.size + 1000;

  for (let start = 0; start < total; start += CHUNK_SIZE) {
    const end = Math.min(total, start + CHUNK_SIZE);
    for (let i = start; i < end; i++) {
      const row = rows[i];
      const title = getField(row, [
        'ชื่อหนังสือ',
        'ชื่อเรื่อง',
        'title',
        'book_title',
        'booktitle',
        'name',
      ]);
      if (!title) {
        skipped++;
        continue;
      }

      const author = getField(row, ['ผู้แต่ง', 'ผู้เขียน', 'author', 'writer']) || 'ไม่ระบุผู้แต่ง';
      const isbn = getField(row, ['isbn', 'เลขisbn']) || '-';
      const publisher = getField(row, ['สำนักพิมพ์', 'publisher']) || '-';
      const yearStr = getField(row, ['ปีพิมพ์', 'ปีที่พิมพ์', 'year', 'publishyear']);
      const publishYear = Number(yearStr) || 2568;
      const deweyRaw =
        getField(row, ['หมวดหมู่', 'เลขหมู่', 'หมวดดิวอี้', 'dewey', 'deweycode', 'category']) ||
        '000';
      const categoryGroup = inferDeweyGroup(deweyRaw);
      const catInfo = DEWEY_CATEGORIES.find((c) => c.code === categoryGroup);
      const callNumber =
        getField(row, ['เลขเรียกหนังสือ', 'เลขเรียก', 'callnumber', 'callno']) ||
        `${deweyRaw} ${author.slice(0, 2)}`;
      const shelfLocation =
        getField(row, ['ชั้นวาง', 'ตำแหน่งชั้นวาง', 'shelf', 'location', 'shelflocation']) ||
        catInfo?.shelfZone ||
        'ชั้น 1 · ตู้ A1';
      const pages = Number(getField(row, ['จำนวนหน้า', 'pages'])) || 200;
      const price = Number(getField(row, ['ราคา', 'ราคาบาท', 'price'])) || 200;
      const description = getField(row, ['คำอธิบาย', 'สาระสังเขป', 'description', 'desc']) || '';

      let barcode = getField(row, ['บาร์โค้ด', 'รหัสบาร์โค้ด', 'บาร์โค้ดตัวเล่ม', 'barcode', 'code']);
      if (!barcode) {
        autoCounter++;
        barcode = `BK-2569-${String(autoCounter).padStart(5, '0')}`;
      }
      while (existingBarcodes.has(barcode.toUpperCase())) {
        autoCounter++;
        barcode = `BK-2569-${String(autoCounter).padStart(5, '0')}`;
      }
      existingBarcodes.add(barcode.toUpperCase());

      const accessionNo =
        getField(row, ['เลขทะเบียน', 'accession', 'accessionno']) || `ท.${barcode}`;

      const dedupKey = `${title.toLowerCase()}||${author.toLowerCase()}`;
      let book = bookByTitleAuthor.get(dedupKey);
      if (!book) {
        const bookId = `bk-imp-${start}-${i}-${Math.random().toString(36).slice(2, 5)}`;
        book = {
          id: bookId,
          title,
          author,
          isbn,
          publisher,
          publishYear,
          deweyCode: deweyRaw,
          categoryGroup,
          callNumber,
          shelfLocation,
          pages,
          price,
          description,
          coverTone: COVER_TONES[(books.length + i) % COVER_TONES.length],
          addedAt: today,
        };
        bookByTitleAuthor.set(dedupKey, book);
        books.push(book);
      }

      copies.push({
        id: `cp-imp-${start}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        bookId: book.id,
        barcode,
        accessionNo,
        status: 'available',
        addedAt: today,
      });
    }

    if (onProgress) {
      onProgress(Math.round((end / total) * 100), end, total);
    }
    // Yield to browser event loop between chunks
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  return { books, copies, skipped };
}

const THAI_PREFIX_LIST = [
  'ว่าที่ร้อยตรี',
  'นางสาว',
  'เด็กหญิง',
  'เด็กชาย',
  'อาจารย์',
  'น.ส.',
  'ด.ญ.',
  'ด.ช.',
  'นาง',
  'นาย',
  'ครู',
  'ดร.',
];

export function extractThaiPrefixAndName(raw: string): { prefix: string; rest: string } {
  const trimmed = raw.trim();
  for (const p of THAI_PREFIX_LIST) {
    if (trimmed.startsWith(p)) {
      return { prefix: p, rest: trimmed.slice(p.length).trim() };
    }
  }
  return { prefix: '', rest: trimmed };
}

export function inferRoleFromValues(roleRaw: string, prefix: string): MemberRole {
  const low = roleRaw.trim().toLowerCase();
  if (
    low.includes('ครู') ||
    low.includes('อาจารย์') ||
    low.includes('บุคลากร') ||
    low.includes('teacher') ||
    low.includes('staff')
  ) {
    return 'teacher';
  }
  if (!low && (prefix === 'ครู' || prefix === 'อาจารย์')) {
    return 'teacher';
  }
  return 'student';
}

function parsePositionalColumnsToMember(cols: string[]): Omit<Member, 'id' | 'joinedAt'> | null {
  const cleaned = cols.map((c) => c.trim());
  while (cleaned.length > 0 && !cleaned[cleaned.length - 1]) cleaned.pop();
  if (cleaned.length < 2) return null;

  // If column 0 is purely a small row sequence number (1, 2, 3...) and column 1 looks like a code, shift left
  let startIdx = 0;
  if (
    cleaned.length >= 4 &&
    /^\d{1,3}$/.test(cleaned[0]) &&
    (/^[A-Za-z0-9\-_]{4,}$/.test(cleaned[1]) || cleaned[1].includes('-'))
  ) {
    startIdx = 1;
  }

  const c = cleaned.slice(startIdx);
  if (c.length < 2) return null;

  const memberCode = c[0];
  if (!memberCode) return null;

  let prefix = '';
  let firstName = '';
  let lastName = '';
  let roleRaw = '';
  let classroom = '-';
  let phone = '';
  let email = '';

  if (c.length === 2) {
    // [code, fullName]
    const extracted = extractThaiPrefixAndName(c[1]);
    prefix = extracted.prefix;
    const parts = extracted.rest.split(/\s+/).filter(Boolean);
    firstName = parts[0] ?? '';
    lastName = parts.slice(1).join(' ');
  } else if (c.length === 3) {
    // [code, fullName, classroom] OR [code, firstName, lastName]
    const col1HasSpace = /\s/.test(c[1].trim());
    const col2LooksClass = /^(ม\.|ป\.|อ\.|m\.|p\.|ห้อง|กลุ่ม|ชั้น|\d+\/\d+)/i.test(c[2]);
    if (col1HasSpace || col2LooksClass) {
      const extracted = extractThaiPrefixAndName(c[1]);
      prefix = extracted.prefix;
      const parts = extracted.rest.split(/\s+/).filter(Boolean);
      firstName = parts[0] ?? '';
      lastName = parts.slice(1).join(' ');
      classroom = c[2] || '-';
    } else {
      const extracted = extractThaiPrefixAndName(c[1]);
      prefix = extracted.prefix;
      firstName = extracted.rest;
      lastName = c[2];
    }
  } else if (c.length === 4) {
    // [code, prefix, firstName, lastName] OR [code, firstName, lastName, classroom]
    const col1IsPrefix = THAI_PREFIX_LIST.some((p) => c[1] === p);
    if (col1IsPrefix) {
      prefix = c[1];
      firstName = c[2];
      lastName = c[3];
    } else {
      const extracted = extractThaiPrefixAndName(c[1]);
      prefix = extracted.prefix;
      firstName = extracted.rest;
      lastName = c[2];
      classroom = c[3] || '-';
    }
  } else if (c.length === 5) {
    // [code, prefix, firstName, lastName, classroom] OR [code, firstName, lastName, role, classroom]
    const col1IsPrefix = THAI_PREFIX_LIST.some((p) => c[1] === p);
    if (col1IsPrefix) {
      prefix = c[1];
      firstName = c[2];
      lastName = c[3];
      classroom = c[4] || '-';
    } else {
      const extracted = extractThaiPrefixAndName(c[1]);
      prefix = extracted.prefix;
      firstName = extracted.rest;
      lastName = c[2];
      roleRaw = c[3];
      classroom = c[4] || '-';
    }
  } else if (c.length === 6) {
    // [code, prefix, firstName, lastName, roleOrClassroom, classroomOrPhone]
    prefix = c[1];
    firstName = c[2];
    lastName = c[3];
    const col4IsRole = /^(student|teacher|staff|นักเรียน|ครู|อาจารย์|บุคลากร)$/i.test(c[4]);
    if (col4IsRole) {
      roleRaw = c[4];
      classroom = c[5] || '-';
    } else {
      classroom = c[4] || '-';
      phone = c[5] || '';
    }
  } else {
    // 7+ columns: [code, prefix, firstName, lastName, role, classroom, phone, email]
    prefix = c[1];
    firstName = c[2];
    lastName = c[3];
    roleRaw = c[4];
    classroom = c[5] || '-';
    phone = c[6] || '';
    email = c[7] || '';
  }

  if (!firstName) return null;
  const role = inferRoleFromValues(roleRaw, prefix);
  return {
    memberCode,
    prefix: prefix || (role === 'teacher' ? 'ครู' : 'นักเรียน'),
    firstName,
    lastName,
    role,
    classroom: classroom || '-',
    phone,
    email,
    status: 'active',
  };
}

export function convertRowsToMembers(
  rows: Record<string, unknown>[],
): Omit<Member, 'id' | 'joinedAt'>[] {
  const result: Omit<Member, 'id' | 'joinedAt'>[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    // Headerless fallback row generated by sheetToSmartObjects
    if ('__col_0' in row) {
      const cols: string[] = [];
      let idx = 0;
      while (`__col_${idx}` in row) {
        cols.push(String(row[`__col_${idx}`] ?? '').trim());
        idx++;
      }
      const parsed = parsePositionalColumnsToMember(cols);
      if (parsed) result.push(parsed);
      continue;
    }

    const memberCode = getField(row, [
      'รหัสสมาชิก',
      'รหัสนักเรียน',
      'เลขประจำตัวนักเรียน',
      'เลขประจำตัว',
      'รหัสประจำตัวนักเรียน',
      'รหัสประจำตัว',
      'เลขประจำตัวประชาชน',
      'รหัสประจำตัวประชาชน',
      'รหัสผู้ใช้',
      'รหัสบัตร',
      'เลขบัตร',
      'รหัส',
      'บาร์โค้ด',
      'membercode',
      'studentcode',
      'studentid',
      'memberid',
      'userid',
      'username',
      'code',
      'id',
    ]);
    let prefix = getField(row, ['คำนำหน้า', 'คำนำหน้าชื่อ', 'คำนำ', 'prefix', 'title']);
    let firstName = getField(row, [
      'ชื่อ',
      'ชื่อจริง',
      'ชื่อตัว',
      'ชื่อนักเรียน',
      'ชื่อสมาชิก',
      'ชื่อครู',
      'ชื่อผู้ยืม',
      'firstname',
      'first_name',
      'fname',
      'name',
    ]);
    let lastName = getField(row, ['นามสกุล', 'สกุล', 'lastname', 'last_name', 'surname', 'lname']);

    // Support combined "ชื่อ-นามสกุล" / "ชื่อสกุล" column
    if (!firstName) {
      const fullName = getField(row, [
        'ชื่อนามสกุล',
        'ชื่อสกุล',
        'ชื่อ-นามสกุล',
        'ชื่อ-สกุล',
        'ชื่อสกุลนักเรียน',
        'ชื่อนามสกุลนักเรียน',
        'fullname',
        'full_name',
      ]);
      if (fullName) {
        const extracted = extractThaiPrefixAndName(fullName);
        if (!prefix && extracted.prefix) prefix = extracted.prefix;
        const parts = extracted.rest.split(/\s+/).filter(Boolean);
        firstName = parts[0] ?? '';
        lastName = parts.slice(1).join(' ');
      }
    } else {
      const extracted = extractThaiPrefixAndName(firstName);
      if (!prefix && extracted.prefix && extracted.rest) {
        prefix = extracted.prefix;
        firstName = extracted.rest;
      }
      if (!lastName && /\s/.test(firstName)) {
        const parts = firstName.split(/\s+/).filter(Boolean);
        firstName = parts[0] ?? '';
        lastName = parts.slice(1).join(' ');
      }
    }

    if (!memberCode || !firstName) continue;

    const roleRaw = getField(row, ['ประเภท', 'ประเภทสมาชิก', 'กลุ่ม', 'ตำแหน่ง', 'บทบาท', 'role', 'type']);
    const role = inferRoleFromValues(roleRaw, prefix);

    const classroom =
      getField(row, [
        'ห้องเรียน',
        'ระดับชั้น',
        'ชั้นเรียน',
        'ชั้น',
        'ห้อง',
        'สังกัด',
        'กลุ่มสาระ',
        'classroom',
        'class',
        'grade',
        'department',
      ]) || '-';
    const phone = getField(row, ['เบอร์โทร', 'เบอร์โทรศัพท์', 'โทรศัพท์', 'โทร', 'มือถือ', 'phone', 'tel', 'mobile']) || '';
    const email = getField(row, ['อีเมล', 'email', 'mail']) || '';
    const statusRaw = getField(row, ['สถานะ', 'status']).toLowerCase();
    const status: MemberStatus = statusRaw.includes('ระงับ') || statusRaw === 'suspended' ? 'suspended' : 'active';

    result.push({
      memberCode,
      prefix: prefix || (role === 'teacher' ? 'ครู' : 'นักเรียน'),
      firstName,
      lastName,
      role,
      classroom,
      phone,
      email,
      status,
    });
  }
  return result;
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  if (delimiter === '\t' || delimiter === '|' || delimiter === ';') {
    return line.split(delimiter).map((s) => s.trim().replace(/^"(.*)"$/, '$1'));
  }
  if (delimiter === 'spaces') {
    return line.trim().split(/\s{2,}/).map((s) => s.trim());
  }
  // CSV comma parser respecting quotes
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Parses copy-pasted member text from Excel / Google Sheets (Tab-delimited), CSV, Semicolon, Pipe, or JSON.
 */
export function parsePastedMembersText(rawText: string): {
  members: Omit<Member, 'id' | 'joinedAt'>[];
  skippedRows: number;
} {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return { members: [], skippedRows: 0 };

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.members)
          ? parsed.members
          : [];
      const members = convertRowsToMembers(arr as Record<string, unknown>[]);
      return { members, skippedRows: Math.max(0, arr.length - members.length) };
    } catch {
      // fall through to line parser
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { members: [], skippedRows: 0 };

  // Detect primary delimiter from lines
  const sample = lines[0];
  let delimiter: string = ',';
  if (lines.some((l) => l.includes('\t'))) delimiter = '\t';
  else if (sample.includes(',')) delimiter = ',';
  else if (sample.includes(';')) delimiter = ';';
  else if (sample.includes('|')) delimiter = '|';
  else if (/\s{2,}/.test(sample)) delimiter = 'spaces';

  const matrix = lines.map((l) => splitDelimitedLine(l, delimiter));

  // If line 0 looks like column headers, use convertRowsToMembers with object keys
  if (rowMatchesKnownHeaders(matrix[0])) {
    const headers = matrix[0].map((h, i) => h || `col_${i + 1}`);
    const objRows: Record<string, unknown>[] = [];
    for (let r = 1; r < matrix.length; r++) {
      const obj: Record<string, unknown> = {};
      headers.forEach((h, cIdx) => {
        obj[h] = matrix[r][cIdx] ?? '';
      });
      objRows.push(obj);
    }
    const members = convertRowsToMembers(objRows);
    return { members, skippedRows: Math.max(0, objRows.length - members.length) };
  }

  // Otherwise parse each row positionally (supporting 2 to 8+ columns)
  const members: Omit<Member, 'id' | 'joinedAt'>[] = [];
  let skippedRows = 0;
  for (const rowCells of matrix) {
    const parsed = parsePositionalColumnsToMember(rowCells);
    if (parsed) members.push(parsed);
    else skippedRows++;
  }
  return { members, skippedRows };
}

export function downloadBookTemplateXLSX(): void {
  const rows = [
    {
      บาร์โค้ดตัวเล่ม: 'BK-2569-1001',
      เลขทะเบียน: 'ท.1001/2569',
      ชื่อหนังสือ: 'ฟิสิกส์ยุคใหม่สำหรับนักเรียน',
      ผู้แต่ง: 'ดร.สมศักดิ์ วิทยาการ',
      หมวดหมู่: '530',
      เลขเรียกหนังสือ: '530 ส241ฟ',
      ชั้นวาง: 'ชั้น 2 · ตู้ B2 วิทยาศาสตร์และคณิตฯ',
      ISBN: '978-616-00-0001-1',
      สำนักพิมพ์: 'สสวท.',
      ปีพิมพ์: 2568,
      จำนวนหน้า: 280,
      ราคา: 250,
    },
    {
      บาร์โค้ดตัวเล่ม: 'BK-2569-1002',
      เลขทะเบียน: 'ท.1002/2569',
      ชื่อหนังสือ: 'วรรณกรรมสร้างสรรค์เยาวชน',
      ผู้แต่ง: 'อ.กนกวรรณ อักษรศรี',
      หมวดหมู่: 'น',
      เลขเรียกหนังสือ: 'น ก142ว',
      ชั้นวาง: 'ชั้น 1 · มุมรักการอ่าน',
      ISBN: '978-616-00-0002-8',
      สำนักพิมพ์: 'แพรวสำนักพิมพ์',
      ปีพิมพ์: 2568,
      จำนวนหน้า: 190,
      ราคา: 195,
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'BooksTemplate');
  XLSX.writeFile(wb, 'แม่แบบนำเข้าทะเบียนหนังสือ.xlsx');
}

export function downloadMemberTemplateXLSX(): void {
  const rows = [
    {
      รหัสสมาชิก: 'BWS-69101',
      คำนำหน้า: 'เด็กหญิง',
      ชื่อ: 'ปณิดา',
      นามสกุล: 'เจริญรุ่งเรือง',
      ประเภท: 'นักเรียน',
      ห้องเรียน: 'ม.2/1',
      เบอร์โทร: '081-111-2233',
      อีเมล: 'panida@school.ac.th',
    },
    {
      รหัสสมาชิก: 'BWS-1010',
      คำนำหน้า: 'ครู',
      ชื่อ: 'วิชัย',
      นามสกุล: 'สอนดี',
      ประเภท: 'ครู',
      ห้องเรียน: 'กลุ่มสาระคณิตศาสตร์',
      เบอร์โทร: '089-444-5566',
      อีเมล: 'wichai@school.ac.th',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'MembersTemplate');
  XLSX.writeFile(wb, 'แม่แบบนำเข้าสมาชิกห้องสมุด.xlsx');
}
