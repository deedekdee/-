import React from 'react';
import { Type } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { AppFontSize } from '../types/library';

interface FontSizePickerProps {
  compact?: boolean;
}

const FONT_OPTIONS: {
  id: AppFontSize;
  shortLabel: string;
  fullLabel: string;
  previewClass: string;
}[] = [
  { id: 'sm', shortLabel: 'เล็ก', fullLabel: 'ขนาดเล็ก (กระทัดรัด)', previewClass: 'text-[11px]' },
  { id: 'md', shortLabel: 'กลาง', fullLabel: 'ขนาดกลาง (มาตรฐาน)', previewClass: 'text-xs' },
  { id: 'lg', shortLabel: 'ใหญ่', fullLabel: 'ขนาดใหญ่ (อ่านง่าย)', previewClass: 'text-sm' },
];

export const FontSizePicker: React.FC<FontSizePickerProps> = ({ compact = false }) => {
  const { db, setFontSize, notify } = useLibrary();
  const activeSize: AppFontSize = db.settings.fontSize || 'md';

  const handleSelect = (opt: (typeof FONT_OPTIONS)[number]) => {
    if (opt.id === activeSize) return;
    setFontSize(opt.id);
    notify('info', `ปรับขนาดตัวอักษรและเมนูเป็น "${opt.fullLabel}"`);
  };

  if (compact) {
    return (
      <div
        className="inline-flex items-center p-0.5 border border-[var(--border)] bg-[var(--surface)] theme-control shrink-0"
        role="group"
        aria-label="ปรับขนาดตัวอักษรและเมนู 3 ขนาด"
        title="ปรับขนาดตัวอักษรและเมนู (เล็ก / กลาง / ใหญ่)"
      >
        <span className="hidden xl:inline-flex items-center gap-1 pl-2 pr-1.5 text-[11px] font-medium text-[var(--ink-muted)] whitespace-nowrap">
          <Type className="w-3.5 h-3.5 text-[var(--primary)]" />
          <span>ขนาดอักษร:</span>
        </span>
        {FONT_OPTIONS.map((opt) => {
          const isActive = activeSize === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelect(opt)}
              title={opt.fullLabel}
              className={`px-2 py-1 font-semibold theme-control transition-colors whitespace-nowrap cursor-pointer ${opt.previewClass} ${
                isActive
                  ? 'bg-[var(--primary)] text-white'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]'
              }`}
            >
              {opt.shortLabel}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-2.5">
      {FONT_OPTIONS.map((opt) => {
        const isActive = activeSize === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => handleSelect(opt)}
            className={`p-3 border text-left theme-control transition-colors cursor-pointer ${
              isActive
                ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--ink)] ring-1 ring-[var(--primary)]'
                : 'border-[var(--border)] bg-[var(--background)] text-[var(--ink-secondary)] hover:border-[var(--primary)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`font-bold ${opt.previewClass}`}>ก ข ค · {opt.shortLabel}</span>
              <Type className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
            </div>
            <div className="text-[11px] text-[var(--ink-muted)] mt-1">{opt.fullLabel}</div>
          </button>
        );
      })}
    </div>
  );
};
