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

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateStr: string | Date, days: number): string {
  const d = typeof dateStr === 'string' ? new Date(`${dateStr}T00:00:00`) : new Date(dateStr);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function addYearsISO(dateStr: string | Date, years: number): string {
  const raw =
    typeof dateStr === 'string'
      ? new Date(`${dateStr.slice(0, 10)}T00:00:00`)
      : new Date(dateStr);
  const d = Number.isNaN(raw.getTime()) ? new Date() : raw;
  const origMonth = d.getMonth();
  d.setFullYear(d.getFullYear() + years);
  // Handle Feb 29 -> Mar 1 rollover cleanly by stepping back to Feb 28
  if (d.getMonth() !== origMonth) {
    d.setDate(0);
  }
  return toISODate(d);
}

export function getTodayISO(): string {
  return toISODate(new Date());
}

/**
 * Positive number if target date is past due relative to today (or compareDate).
 */
export function getOverdueDays(dueDateStr: string, compareDateStr?: string): number {
  const due = new Date(`${dueDateStr.slice(0, 10)}T00:00:00`);
  const cmp = compareDateStr
    ? new Date(`${compareDateStr.slice(0, 10)}T00:00:00`)
    : new Date(`${getTodayISO()}T00:00:00`);
  const diffMs = cmp.getTime() - due.getTime();
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(0, days);
}

export function formatThaiDate(dateInput?: string): string {
  if (!dateInput) return '-';
  const d = new Date(dateInput.length === 10 ? `${dateInput}T00:00:00` : dateInput);
  if (Number.isNaN(d.getTime())) return dateInput;
  const day = d.getDate();
  const month = THAI_MONTHS_SHORT[d.getMonth()];
  const yearBE = d.getFullYear() + 543;
  return `${day} ${month} ${yearBE}`;
}

export function formatThaiMonthYear(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr) - 1;
  if (Number.isNaN(y) || Number.isNaN(m) || m < 0 || m > 11) return yearMonth;
  return `${THAI_MONTHS_SHORT[m]} ${y + 543}`;
}

export function formatCurrency(amount: number): string {
  return `฿${amount.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
