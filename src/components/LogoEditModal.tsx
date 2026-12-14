import React, { useRef } from 'react';
import { BookOpen, ImagePlus, RotateCcw, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { resizeImageFileToDataUrl } from '../utils/imageUtils';

interface LogoEditModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LogoEditModal: React.FC<LogoEditModalProps> = ({ isOpen, onClose }) => {
  const { db, updateLogo, notify } = useLibrary();
  const fileRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 256, 256, 0.92, true);
      updateLogo(dataUrl);
      notify('success', 'อัปเดตโลโก้โรงเรียน/ห้องสมุดเรียบร้อย');
      onClose();
    } catch {
      notify('error', 'ไม่สามารถอัปโหลดรูปโลโก้ได้', 'กรุณาเลือกไฟล์ PNG, JPG, SVG หรือ WEBP');
    }
  };

  const handleReset = () => {
    updateLogo(undefined);
    notify('info', 'คืนค่าโลโก้เริ่มต้นของระบบแล้ว');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 no-print">
      <div className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-md text-[var(--ink)]">
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <h2 className="text-base font-semibold">แก้ไขโลโก้ห้องสมุด / ตราโรงเรียน</h2>
          <button
            onClick={onClose}
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-col items-center justify-center gap-3 p-6 bg-[var(--background)] border border-[var(--border)]">
            {db.settings.logoDataUrl ? (
              <img
                src={db.settings.logoDataUrl}
                alt="โลโก้ห้องสมุด"
                className="w-24 h-24 object-contain"
              />
            ) : (
              <div className="w-20 h-20 bg-[var(--primary)] text-white flex items-center justify-center">
                <BookOpen className="w-10 h-10" />
              </div>
            )}
            <div className="text-xs text-[var(--ink-muted)] text-center">
              โลโก้จะแสดงในแถบเมนูหลัก หน้าสืบค้น OPAC บัตรสมาชิก และหัวใบเสร็จยืม-คืน
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              <span>เลือกรูปโลโก้ใหม่</span>
            </button>

            {db.settings.logoDataUrl && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ใช้ไอคอนเดิม</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
