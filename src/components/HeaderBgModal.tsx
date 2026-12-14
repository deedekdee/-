import React, { useRef } from 'react';
import { Image, ImagePlus, RotateCcw, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import {
  DEFAULT_CIRCULATION_BG,
  DEFAULT_HERO_BG,
  DEFAULT_SELF_SERVICE_BG,
  DEFAULT_VISITORS_BG,
  LIBRARY_BACKDROP_PRESETS,
  resolveLibraryAssetUrl,
} from '../data/defaultAssets';
import { resizeImageFileToDataUrl } from '../utils/imageUtils';

export type BackdropTarget = 'header' | 'visitors' | 'self-service' | 'circulation';

interface HeaderBgModalProps {
  isOpen: boolean;
  onClose: () => void;
  target?: BackdropTarget;
}

export const HeaderBgModal: React.FC<HeaderBgModalProps> = ({
  isOpen,
  onClose,
  target = 'header',
}) => {
  const {
    db,
    updateHeaderBg,
    updateVisitorsBg,
    updateSelfServiceBg,
    updateCirculationBg,
    notify,
  } = useLibrary();
  const fileRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const targetMeta =
    target === 'visitors'
      ? {
          title: 'เปลี่ยนภาพพื้นหลังหน้านับผู้เข้าใช้บริการ',
          previewSubtitle: 'ระบบนับผู้เข้าใช้บริการห้องสมุด',
          currentVal: db.settings.visitorsBgDataUrl,
          fallback: DEFAULT_VISITORS_BG,
          updateFn: updateVisitorsBg,
        }
      : target === 'self-service'
        ? {
            title: 'เปลี่ยนภาพพื้นหลังหน้ายืม-คืนด้วยตนเอง',
            previewSubtitle: 'ตู้บริการยืม-คืนหนังสือด้วยตนเอง',
            currentVal: db.settings.selfServiceBgDataUrl,
            fallback: DEFAULT_SELF_SERVICE_BG,
            updateFn: updateSelfServiceBg,
          }
        : target === 'circulation'
          ? {
              title: 'เปลี่ยนภาพพื้นหลังหน้าเคาน์เตอร์ยืม-คืน',
              previewSubtitle: 'เคาน์เตอร์ยืม-คืนด่วน (สแกนบาร์โค้ด)',
              currentVal: db.settings.circulationBgDataUrl,
              fallback: DEFAULT_CIRCULATION_BG,
              updateFn: updateCirculationBg,
            }
          : {
              title: 'เปลี่ยนภาพพื้นหลัง Header หน้าแรก',
              previewSubtitle: db.settings.schoolName,
              currentVal: db.settings.headerBgDataUrl,
              fallback: DEFAULT_HERO_BG,
              updateFn: updateHeaderBg,
            };

  const activeBg = resolveLibraryAssetUrl(targetMeta.currentVal, targetMeta.fallback);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 1440, 640, 0.85, false);
      targetMeta.updateFn(dataUrl);
      notify('success', `อัปเดตภาพพื้นหลังเรียบร้อยแล้ว`);
      onClose();
    } catch {
      notify('error', 'ไม่สามารถอัปโหลดภาพพื้นหลังได้', 'กรุณาเลือกไฟล์ JPG, PNG หรือ WEBP');
    }
  };

  const handleSelectPreset = (src: string, label: string) => {
    targetMeta.updateFn(src === targetMeta.fallback ? undefined : src);
    notify('success', `ตั้งค่าภาพพื้นหลังเป็น "${label}" แล้ว`);
    onClose();
  };

  const handleReset = () => {
    targetMeta.updateFn(undefined);
    notify('info', 'คืนค่าภาพพื้นหลังเริ่มต้นเรียบร้อย');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 no-print">
      <div className="bg-[var(--surface)] border border-[var(--border)] theme-card w-full max-w-2xl text-[var(--ink)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Image className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold">{targetMeta.title}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            aria-label="ปิด"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Live Preview at 80% clarity */}
          <div className="relative h-36 border border-[var(--border)] overflow-hidden bg-[#0F172A] flex items-end">
            <img
              src={activeBg}
              alt="ตัวอย่างภาพพื้นหลัง"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-80"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/35 to-transparent" />
            <div className="relative z-10 p-4 max-w-full">
              <div className="text-[11px] text-white/90 font-semibold truncate drop-shadow">
                {targetMeta.previewSubtitle}
              </div>
              <div className="text-lg font-extrabold text-white whitespace-nowrap truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                {db.settings.libraryName}
              </div>
            </div>
          </div>

          {/* Preset selector */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-[var(--ink-secondary)]">
              เลือกจากภาพตัวอย่างในระบบ (5 ภาพความละเอียดสูง):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {LIBRARY_BACKDROP_PRESETS.map((preset) => {
                const isSelected = activeBg === preset.src;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.src, preset.label)}
                    className={`group text-left border overflow-hidden cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/40'
                        : 'border-[var(--border)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <div className="h-20 w-full overflow-hidden bg-[#0B0D12]">
                      <img
                        src={preset.src}
                        alt={preset.label}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="px-3 py-2 text-xs font-medium text-[var(--ink)] bg-[var(--surface-elevated)] truncate">
                      {preset.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[var(--border)]">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white theme-control cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              <span>อัปโหลดภาพจากคอมพิวเตอร์</span>
            </button>

            {targetMeta.currentVal && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] theme-control cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ใช้ภาพเริ่มต้น</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
