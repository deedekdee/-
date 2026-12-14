import * as XLSX from 'xlsx';
import {
  DEWEY_CATEGORIES,
  LibraryDatabase,
  VisitPurpose,
} from '../types/library';
import { downloadCSV } from './csvExport';
import { formatThaiDate, getOverdueDays, getTodayISO } from './dateUtils';

export type BackupDatasetKey =
  | 'books_copies'
  | 'members'
  | 'loans'
  | 'fines'
  | 'visitors'
  | 'bookings_holds'
  | 'bibliographies';

export interface BackupDatasetMeta {
  key: BackupDatasetKey;
  label: string;
  description: string;
  csvFilenamePrefix: string;
  sheetName: string;
}

export const BACKUP_DATASETS: BackupDatasetMeta[] = [
  {
    key: 'books_copies',
    label: 'ทะเบียนหนังสือและบาร์โค้ด',
    description: 'ชื่อเรื่อง ผู้แต่ง ISBN หมวดดิวอี้ ชั้นวาง เลขทะเบียน บาร์โค้ด และสถานะตัวเล่ม',
    csvFilenamePrefix: 'สำรอง_ทะเบียนหนังสือและบาร์โค้ด',
    sheetName: 'ทะเบียนหนังสือ',
  },
  {
    key: 'members',
    label: 'ทะเบียนสมาชิกและแสตมป์',
    description: 'รหัสสมาชิก ชื่อ-สกุล ห้องเรียน เบอร์โทร อีเมล สถานะ และยอดแสตมป์สะสม',
    csvFilenamePrefix: 'สำรอง_ทะเบียนสมาชิกและแสตมป์',
    sheetName: 'ทะเบียนสมาชิก',
  },
  {
    key: 'loans',
    label: 'ประวัติการยืม-คืนทั้งหมด',
    description: 'รายการยืม-คืน วันที่ยืม กำหนดส่ง วันที่คืน จำนวนวันเกินกำหนด และต่ออายุ',
    csvFilenamePrefix: 'สำรอง_ประวัติยืมคืน',
    sheetName: 'ประวัติยืมคืน',
  },
  {
    key: 'fines',
    label: 'รายการค่าปรับและการชำระ',
    description: 'ยอดค่าปรับเต็ม ยอดที่ชำระแล้ว ยอดคงค้าง สถานะ และหมายเหตุการปรับ',
    csvFilenamePrefix: 'สำรอง_ค่าปรับห้องสมุด',
    sheetName: 'รายการค่าปรับ',
  },
  {
    key: 'visitors',
    label: 'สถิติผู้เข้าใช้บริการ',
    description: 'บันทึกการเข้าใช้ห้องสมุดรายวัน รายบุคคล และแบบกลุ่มคาบเรียน',
    csvFilenamePrefix: 'สำรอง_สถิติผู้เข้าใช้',
    sheetName: 'สถิติผู้เข้าใช้',
  },
  {
    key: 'bookings_holds',
    label: 'จองห้องเรียนและคิวจองหนังสือ',
    description: 'ตารางขอใช้ห้องสมุดสำหรับสอนและรายการจองคิวหนังสือล่วงหน้า',
    csvFilenamePrefix: 'สำรอง_จองห้องและคิวจองหนังสือ',
    sheetName: 'จองห้องและคิวจอง',
  },
  {
    key: 'bibliographies',
    label: 'บรรณานุกรม APA 7th',
    description: 'รายการอ้างอิงบรรณานุกรมและการอ้างอิงในเนื้อหาที่บรรณารักษ์บันทึกไว้',
    csvFilenamePrefix: 'สำรอง_บรรณานุกรมAPA7',
    sheetName: 'บรรณานุกรมAPA7',
  },
];

const PURPOSE_THAI: Record<VisitPurpose, string> = {
  reading: 'อ่านหนังสือ/นิตยสาร',
  borrow_return: 'ยืม-คืนหนังสือ',
  research: 'สืบค้นข้อมูล/ทำรายงาน',
  study_group: 'คาบเรียนห้องสมุด',
};

const COPY_STATUS_THAI: Record<string, string> = {
  available: 'พร้อมให้ยืม',
  borrowed: 'ถูกยืมอยู่',
  reserved: 'ติดคิวจอง',
  damaged: 'ชำรุด',
  lost: 'สูญหาย',
};

const SPOTLIGHT_THAI: Record<string, string> = {
  recommended: 'หนังสือแนะนำ',
  new: 'ปกหนังสือใหม่',
};

function computeSheetColumnWidths(
  headers: string[],
  rows: (string | number)[][],
): { wch: number }[] {
  return headers.map((h, colIdx) => {
    let maxLen = h.length;
    for (const row of rows.slice(0, 500)) {
      const val = String(row[colIdx] ?? '');
      if (val.length > maxLen) maxLen = val.length;
    }
    return { wch: Math.min(48, Math.max(12, maxLen + 4)) };
  });
}

function buildWorksheetFromTable(
  headers: string[],
  rows: (string | number)[][],
): XLSX.WorkSheet {
  const aoa: (string | number)[][] = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = computeSheetColumnWidths(headers, rows);
  return ws;
}

export function buildDatasetTable(
  db: LibraryDatabase,
  key: BackupDatasetKey,
): { headers: string[]; rows: (string | number)[][] } {
  const bookMap = new Map(db.books.map((b) => [b.id, b]));
  const copyMap = new Map(db.copies.map((c) => [c.id, c]));
  const memberMap = new Map(db.members.map((m) => [m.id, m]));
  const deweyMap = new Map(DEWEY_CATEGORIES.map((d) => [d.code, d.shortLabel]));

  switch (key) {
    case 'books_copies': {
      const headers = [
        'รหัสเรื่อง',
        'บาร์โค้ดตัวเล่ม',
        'เลขทะเบียน',
        'ชื่อหนังสือ',
        'ผู้แต่ง',
        'หมวดหมู่',
        'เลขหมู่ดิวอี้',
        'เลขเรียกหนังสือ',
        'ชั้นวาง',
        'ISBN',
        'สำนักพิมพ์',
        'ปีพิมพ์',
        'จำนวนหน้า',
        'ราคา(บาท)',
        'สถานะตัวเล่ม',
        'ป้ายแนะนำ',
        'หมายเหตุสภาพ',
        'วันที่เพิ่ม',
      ];
      const copiesByBook = new Map<string, typeof db.copies>();
      for (const copy of db.copies) {
        const list = copiesByBook.get(copy.bookId) ?? [];
        list.push(copy);
        copiesByBook.set(copy.bookId, list);
      }

      const rows: (string | number)[][] = [];
      for (const book of db.books) {
        const bookCopies = copiesByBook.get(book.id) ?? [];
        const catLabel = deweyMap.get(book.categoryGroup) ?? book.categoryGroup;
        const spotlight = book.spotlightTag ? (SPOTLIGHT_THAI[book.spotlightTag] ?? '') : '';
        if (bookCopies.length === 0) {
          rows.push([
            book.id,
            '-',
            '-',
            book.title,
            book.author,
            catLabel,
            book.deweyCode,
            book.callNumber,
            book.shelfLocation,
            book.isbn || '-',
            book.publisher || '-',
            book.publishYear || '-',
            book.pages || 0,
            book.price || 0,
            'ยังไม่มีตัวเล่ม',
            spotlight,
            '',
            book.addedAt,
          ]);
        } else {
          for (const copy of bookCopies) {
            rows.push([
              book.id,
              copy.barcode,
              copy.accessionNo,
              book.title,
              book.author,
              catLabel,
              book.deweyCode,
              book.callNumber,
              book.shelfLocation,
              book.isbn || '-',
              book.publisher || '-',
              book.publishYear || '-',
              book.pages || 0,
              book.price || 0,
              COPY_STATUS_THAI[copy.status] ?? copy.status,
              spotlight,
              copy.conditionNote ?? '',
              copy.addedAt,
            ]);
          }
        }
      }
      return { headers, rows };
    }

    case 'members': {
      const headers = [
        'รหัสสมาชิก',
        'คำนำหน้า',
        'ชื่อ',
        'นามสกุล',
        'ประเภท',
        'ชั้น/สังกัด',
        'เบอร์โทร',
        'อีเมล',
        'สถานะ',
        'ยืมสะสม(ครั้ง)',
        'แสตมป์สะสมทั้งหมด',
        'แสตมป์ใช้แลกแล้ว',
        'แสตมป์คงเหลือ',
        'วันที่สมัคร',
      ];
      const loanCounts = new Map<string, number>();
      for (const loan of db.loans) {
        loanCounts.set(loan.memberId, (loanCounts.get(loan.memberId) ?? 0) + 1);
      }
      const rows = db.members.map((m) => {
        const loansCount = loanCounts.get(m.id) ?? 0;
        const earned = Math.max(m.stampsEarned ?? 0, loansCount);
        const redeemed = m.stampsRedeemed ?? 0;
        const available = Math.max(0, earned - redeemed);
        return [
          m.memberCode,
          m.prefix,
          m.firstName,
          m.lastName,
          m.role === 'teacher' ? 'ครู/บุคลากร' : 'นักเรียน',
          m.classroom,
          m.phone || '-',
          m.email || '-',
          m.status === 'active' ? 'ปกติ' : 'ระงับสิทธิ์',
          loansCount,
          earned,
          redeemed,
          available,
          m.joinedAt,
        ];
      });
      return { headers, rows };
    }

    case 'loans': {
      const headers = [
        'เลขที่รายการ',
        'รหัสสมาชิก',
        'ชื่อ-สกุลผู้ยืม',
        'ชั้น/สังกัด',
        'บาร์โค้ดหนังสือ',
        'ชื่อหนังสือ',
        'วันที่ยืม',
        'กำหนดส่งคืน',
        'วันที่รับคืน',
        'เกินกำหนด(วัน)',
        'ต่ออายุ(ครั้ง)',
        'สถานะ',
        'แจ้งเตือนทวง(ครั้ง)',
      ];
      const rows = db.loans.map((l) => {
        const m = memberMap.get(l.memberId);
        const b = bookMap.get(l.bookId);
        const c = copyMap.get(l.copyId);
        const overdue = l.status === 'active' ? getOverdueDays(l.dueDate) : 0;
        return [
          l.id,
          m?.memberCode ?? '-',
          m ? `${m.prefix}${m.firstName} ${m.lastName}` : '-',
          m?.classroom ?? '-',
          c?.barcode ?? '-',
          b?.title ?? '-',
          l.borrowedAt,
          l.dueDate,
          l.returnedAt ?? '-',
          overdue,
          l.renewCount,
          l.status === 'active' ? (overdue > 0 ? 'เกินกำหนด' : 'กำลังยืม') : 'คืนแล้ว',
          l.reminderCount ?? 0,
        ];
      });
      return { headers, rows };
    }

    case 'fines': {
      const headers = [
        'รหัสรายการค่าปรับ',
        'รหัสสมาชิก',
        'ชื่อผู้ค้างค่าปรับ',
        'ชั้น/สังกัด',
        'ชื่อหนังสือ',
        'เกินกำหนด(วัน)',
        'ยอดค่าปรับเต็ม(บาท)',
        'ชำระแล้ว(บาท)',
        'คงค้าง(บาท)',
        'สถานะ',
        'วันที่เกิดรายการ',
        'วันที่ดำเนินการ',
        'หมายเหตุ',
      ];
      const rows = db.fines.map((f) => {
        const m = memberMap.get(f.memberId);
        const remaining = f.status === 'unpaid' ? Math.max(0, f.amount - f.paidAmount) : 0;
        const statusThai =
          f.status === 'paid' ? 'ชำระแล้ว' : f.status === 'waived' ? 'ยกเว้นค่าปรับ' : 'ค้างชำระ';
        return [
          f.id,
          m?.memberCode ?? '-',
          m ? `${m.prefix}${m.firstName} ${m.lastName}` : '-',
          m?.classroom ?? '-',
          f.bookTitle,
          f.overdueDays,
          f.amount,
          f.paidAmount,
          remaining,
          statusThai,
          f.createdAt,
          f.resolvedAt ?? '-',
          f.note ?? '',
        ];
      });
      return { headers, rows };
    }

    case 'visitors': {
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
        v.date,
        new Date(v.timestamp).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
        v.memberCode ?? '-',
        v.visitorName,
        v.role === 'teacher' ? 'ครู/บุคลากร' : v.role === 'guest' ? 'บุคคลทั่วไป' : 'นักเรียน',
        v.classroom,
        PURPOSE_THAI[v.purpose] ?? v.purpose,
        v.count,
      ]);
      return { headers, rows };
    }

    case 'bookings_holds': {
      const headers = [
        'ประเภทงาน',
        'วันที่นัดหมาย/จอง',
        'ช่วงเวลา/วันหมดอายุ',
        'สถานที่ / ชื่อหนังสือ',
        'รหัสผู้ขอ',
        'ชื่อครู/สมาชิก',
        'ห้อง/สังกัด',
        'วิชา/รายละเอียด',
        'จำนวน(คน)',
        'สถานะ',
      ];
      const bookingRows: (string | number)[][] = db.roomBookings.map((rb) => [
        'จองห้องเรียนห้องสมุด',
        rb.bookingDate,
        rb.periodLabel,
        rb.roomName,
        rb.memberCode ?? '-',
        rb.teacherName,
        rb.classroom,
        `${rb.subject}${rb.purpose ? ` — ${rb.purpose}` : ''}`,
        rb.studentCount,
        rb.status === 'confirmed'
          ? 'ยืนยันแล้ว'
          : rb.status === 'completed'
            ? 'เสร็จสิ้น'
            : 'ยกเลิก',
      ]);
      const holdRows: (string | number)[][] = db.reservations.map((r) => {
        const m = memberMap.get(r.memberId);
        const b = bookMap.get(r.bookId);
        const statusThai =
          r.status === 'ready'
            ? 'พร้อมรับที่เคาน์เตอร์'
            : r.status === 'waiting'
              ? 'รอคิว'
              : r.status === 'fulfilled'
                ? 'รับเล่มแล้ว'
                : 'ยกเลิก';
        return [
          'จองคิวหนังสือ',
          r.requestedAt.slice(0, 10),
          r.expiresAt ?? '-',
          b?.title ?? '-',
          m?.memberCode ?? '-',
          m ? `${m.prefix}${m.firstName} ${m.lastName}` : '-',
          m?.classroom ?? '-',
          r.copyId ? `ตัวเล่ม ${copyMap.get(r.copyId)?.barcode ?? r.copyId}` : 'รอเล่มว่าง',
          1,
          statusThai,
        ];
      });
      return { headers, rows: [...bookingRows, ...holdRows] };
    }

    case 'bibliographies': {
      const headers = [
        'รหัสรายการ',
        'ประเภทสื่อ',
        'ภาษา',
        'ชื่อเรื่อง',
        'บรรณานุกรมฉบับเต็ม (APA 7th)',
        'อ้างอิงในเนื้อหา (วงเล็บ)',
        'อ้างอิงในเนื้อหา (บรรยาย)',
        'วันที่บันทึก',
      ];
      const rows = (db.bibliographies ?? []).map((entry) => [
        entry.id,
        entry.sourceType,
        entry.language === 'th' ? 'ภาษาไทย' : 'ภาษาอังกฤษ',
        entry.title,
        entry.referencePlain,
        entry.inTextParenthetical,
        entry.inTextNarrative,
        entry.createdAt,
      ]);
      return { headers, rows };
    }
  }
}

export function exportDatasetCSV(db: LibraryDatabase, key: BackupDatasetKey): void {
  const meta = BACKUP_DATASETS.find((d) => d.key === key);
  if (!meta) return;
  const { headers, rows } = buildDatasetTable(db, key);
  const dateStr = getTodayISO();
  downloadCSV(`${meta.csvFilenamePrefix}_${dateStr}.csv`, headers, rows);
}

export function exportDatasetExcel(db: LibraryDatabase, key: BackupDatasetKey): void {
  const meta = BACKUP_DATASETS.find((d) => d.key === key);
  if (!meta) return;
  const { headers, rows } = buildDatasetTable(db, key);
  const ws = buildWorksheetFromTable(headers, rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, meta.sheetName);
  XLSX.writeFile(wb, `${meta.csvFilenamePrefix}_${getTodayISO()}.xlsx`);
}

export function exportAllImportantCSVs(db: LibraryDatabase): number {
  BACKUP_DATASETS.forEach((meta, idx) => {
    window.setTimeout(() => {
      exportDatasetCSV(db, meta.key);
    }, idx * 160);
  });
  return BACKUP_DATASETS.length;
}

export function exportFullDatabaseExcel(db: LibraryDatabase): void {
  const today = getTodayISO();
  const wb = XLSX.utils.book_new();

  const activeLoans = db.loans.filter((l) => l.status === 'active').length;
  const overdueLoans = db.loans.filter(
    (l) => l.status === 'active' && getOverdueDays(l.dueDate) > 0,
  ).length;
  const unpaidFines = db.fines
    .filter((f) => f.status === 'unpaid')
    .reduce((sum, f) => sum + Math.max(0, f.amount - f.paidAmount), 0);
  const visitorTotal = db.visitors.reduce((sum, v) => sum + v.count, 0);

  const summaryHeaders = ['หัวข้อข้อมูล', 'รายละเอียด / จำนวน'];
  const summaryRows: (string | number)[][] = [
    ['ชื่อห้องสมุด', db.settings.libraryName],
    ['สถานศึกษา', db.settings.schoolName],
    ['วันที่สำรองข้อมูล', `${formatThaiDate(today)} (${today})`],
    ['จำนวนรายการหนังสือ (Title)', db.books.length],
    ['จำนวนตัวเล่มทั้งหมด (Copies)', db.copies.length],
    ['ตัวเล่มพร้อมให้ยืม', db.copies.filter((c) => c.status === 'available').length],
    ['จำนวนสมาชิกทั้งหมด', db.members.length],
    ['รายการยืม-คืนสะสมทั้งหมด', db.loans.length],
    ['กำลังยืมอยู่ในขณะนี้', activeLoans],
    ['ค้างส่งเกินกำหนด', overdueLoans],
    ['ยอดค่าปรับค้างชำระ (บาท)', unpaidFines],
    ['จำนวนผู้เข้าใช้บริการสะสม (คน-ครั้ง)', visitorTotal],
    ['รายการจองห้องเรียน', db.roomBookings.length],
    ['รายการคิวจองหนังสือ', db.reservations.length],
    ['รายการบรรณานุกรม APA 7th', (db.bibliographies ?? []).length],
  ];
  XLSX.utils.book_append_sheet(
    wb,
    buildWorksheetFromTable(summaryHeaders, summaryRows),
    'สรุปข้อมูลห้องสมุด',
  );

  // Separate Book Titles sheet + Copies sheet for crystal-clear database backup
  const bookTitleHeaders = [
    'รหัสเรื่อง',
    'ชื่อหนังสือ',
    'ผู้แต่ง',
    'หมวดดิวอี้',
    'เลขเรียกหนังสือ',
    'ชั้นวาง',
    'ISBN',
    'สำนักพิมพ์',
    'ปีพิมพ์',
    'จำนวนหน้า',
    'ราคา(บาท)',
    'ป้ายแนะนำ',
    'คำอธิบาย',
    'วันที่เพิ่ม',
  ];
  const bookTitleRows = db.books.map((b) => [
    b.id,
    b.title,
    b.author,
    b.deweyCode,
    b.callNumber,
    b.shelfLocation,
    b.isbn || '-',
    b.publisher || '-',
    b.publishYear || '-',
    b.pages || 0,
    b.price || 0,
    b.spotlightTag ? (SPOTLIGHT_THAI[b.spotlightTag] ?? '') : '',
    b.description || '',
    b.addedAt,
  ]);
  XLSX.utils.book_append_sheet(
    wb,
    buildWorksheetFromTable(bookTitleHeaders, bookTitleRows),
    'รายชื่อหนังสือ',
  );

  for (const meta of BACKUP_DATASETS) {
    const { headers, rows } = buildDatasetTable(db, meta.key);
    XLSX.utils.book_append_sheet(wb, buildWorksheetFromTable(headers, rows), meta.sheetName);
  }

  XLSX.writeFile(wb, `สำรองข้อมูลห้องสมุดครบชุด_${today}.xlsx`);
}

function escapeHtml(raw: string | number | undefined): string {
  const s = String(raw ?? '');
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportStandaloneArchiveHTML(db: LibraryDatabase): void {
  const today = getTodayISO();
  const bookMap = new Map(db.books.map((b) => [b.id, b]));
  const memberMap = new Map(db.members.map((m) => [m.id, m]));
  const copyMap = new Map(db.copies.map((c) => [c.id, c]));

  const activeLoans = db.loans.filter((l) => l.status === 'active');
  const unpaidFines = db.fines.filter((f) => f.status === 'unpaid');

  const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>เอกสารสำรองฐานข้อมูลห้องสมุด - ${escapeHtml(db.settings.libraryName)} (${escapeHtml(today)})</title>
  <style>
    body { font-family: 'Sarabun', 'Noto Sans Thai', Tahoma, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; line-height: 1.5; }
    .wrap { max-width: 1120px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 28px; }
    h1 { margin: 0 0 4px; font-size: 22px; color: #0f172a; }
    .sub { color: #475569; font-size: 13px; margin-bottom: 18px; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 24px; }
    .kpi { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
    .kpi .lbl { font-size: 12px; color: #475569; }
    .kpi .val { font-size: 20px; font-weight: 700; color: #0284c7; }
    h2 { font-size: 16px; margin: 24px 0 10px; padding-bottom: 6px; border-bottom: 2px solid #e2e8f0; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 16px; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 9px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; color: #1e293b; }
    .bad { color: #dc2626; font-weight: 700; }
    .actions { margin-bottom: 16px; }
    button { background: #0284c7; color: #fff; border: none; padding: 8px 14px; border-radius: 6px; cursor: pointer; font-size: 13px; }
    @media print { .actions { display: none; } body { background: #fff; padding: 0; } .wrap { border: none; padding: 0; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="actions"><button onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button></div>
    <h1>เอกสารสำรองฐานข้อมูลห้องสมุด: ${escapeHtml(db.settings.libraryName)}</h1>
    <div class="sub">${escapeHtml(db.settings.schoolName)} · สำรองข้อมูลเมื่อวันที่ ${escapeHtml(formatThaiDate(today))} (${escapeHtml(today)})</div>

    <div class="kpis">
      <div class="kpi"><div class="lbl">รายการหนังสือ</div><div class="val">${db.books.length} เรื่อง</div></div>
      <div class="kpi"><div class="lbl">ตัวเล่มทั้งหมด</div><div class="val">${db.copies.length} เล่ม</div></div>
      <div class="kpi"><div class="lbl">สมาชิกทั้งหมด</div><div class="val">${db.members.length} คน</div></div>
      <div class="kpi"><div class="lbl">กำลังยืมอยู่</div><div class="val">${activeLoans.length} รายการ</div></div>
      <div class="kpi"><div class="lbl">ค่าปรับค้างชำระ</div><div class="val">${unpaidFines.length} รายการ</div></div>
    </div>

    <h2>1. รายการหนังสือที่กำลังถูกยืม (${activeLoans.length})</h2>
    <table>
      <thead><tr><th>บาร์โค้ด</th><th>ชื่อหนังสือ</th><th>รหัสสมาชิก</th><th>ชื่อผู้ยืม</th><th>วันที่ยืม</th><th>กำหนดส่ง</th><th>สถานะ</th></tr></thead>
      <tbody>
        ${activeLoans.length === 0 ? '<tr><td colspan="7">ไม่มีรายการค้างส่ง</td></tr>' : activeLoans.map((l) => {
          const m = memberMap.get(l.memberId);
          const b = bookMap.get(l.bookId);
          const c = copyMap.get(l.copyId);
          const od = getOverdueDays(l.dueDate);
          return `<tr>
            <td>${escapeHtml(c?.barcode ?? '-')}</td>
            <td>${escapeHtml(b?.title ?? '-')}</td>
            <td>${escapeHtml(m?.memberCode ?? '-')}</td>
            <td>${escapeHtml(m ? `${m.prefix}${m.firstName} ${m.lastName} (${m.classroom})` : '-')}</td>
            <td>${escapeHtml(formatThaiDate(l.borrowedAt))}</td>
            <td>${escapeHtml(formatThaiDate(l.dueDate))}</td>
            <td class="${od > 0 ? 'bad' : ''}">${od > 0 ? `เกินกำหนด ${od} วัน` : 'ปกติ'}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>

    <h2>2. รายการค่าปรับค้างชำระ (${unpaidFines.length})</h2>
    <table>
      <thead><tr><th>รหัสสมาชิก</th><th>ชื่อผู้ค้าง</th><th>ชื่อหนังสือ</th><th>เกิน(วัน)</th><th>คงค้าง(บาท)</th><th>วันที่สร้าง</th></tr></thead>
      <tbody>
        ${unpaidFines.length === 0 ? '<tr><td colspan="6">ไม่มีค่าปรับค้างชำระ</td></tr>' : unpaidFines.map((f) => {
          const m = memberMap.get(f.memberId);
          const remain = Math.max(0, f.amount - f.paidAmount);
          return `<tr>
            <td>${escapeHtml(m?.memberCode ?? '-')}</td>
            <td>${escapeHtml(m ? `${m.prefix}${m.firstName} ${m.lastName}` : '-')}</td>
            <td>${escapeHtml(f.bookTitle)}</td>
            <td>${f.overdueDays}</td>
            <td class="bad">${remain}</td>
            <td>${escapeHtml(formatThaiDate(f.createdAt))}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>

    <h2>3. ทะเบียนหนังสือทั้งหมด (${db.books.length} เรื่อง)</h2>
    <table>
      <thead><tr><th>#</th><th>ชื่อเรื่อง</th><th>ผู้แต่ง</th><th>เลขเรียก</th><th>ชั้นวาง</th><th>ISBN</th><th>ราคา</th></tr></thead>
      <tbody>
        ${db.books.map((b, i) => `<tr>
          <td>${i + 1}</td>
          <td>${escapeHtml(b.title)}</td>
          <td>${escapeHtml(b.author)}</td>
          <td>${escapeHtml(b.callNumber)}</td>
          <td>${escapeHtml(b.shelfLocation)}</td>
          <td>${escapeHtml(b.isbn || '-')}</td>
          <td>${b.price || 0}</td>
        </tr>`).join('')}
      </tbody>
    </table>

    <h2>4. ทะเบียนสมาชิกทั้งหมด (${db.members.length} คน)</h2>
    <table>
      <thead><tr><th>รหัสสมาชิก</th><th>ชื่อ-สกุล</th><th>ประเภท</th><th>ชั้น/สังกัด</th><th>เบอร์โทร</th><th>แสตมป์คงเหลือ</th></tr></thead>
      <tbody>
        ${db.members.map((m) => {
          const earned = Math.max(m.stampsEarned ?? 0, db.loans.filter((l) => l.memberId === m.id).length);
          const avail = Math.max(0, earned - (m.stampsRedeemed ?? 0));
          return `<tr>
            <td>${escapeHtml(m.memberCode)}</td>
            <td>${escapeHtml(`${m.prefix}${m.firstName} ${m.lastName}`)}</td>
            <td>${m.role === 'teacher' ? 'ครู/บุคลากร' : 'นักเรียน'}</td>
            <td>${escapeHtml(m.classroom)}</td>
            <td>${escapeHtml(m.phone || '-')}</td>
            <td>${avail}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  </div>
</body>
</html>`;

  const blob = new Blob(['\uFEFF' + html], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `เอกสารสำรองฐานข้อมูลห้องสมุด_${today}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
