import React, { useState } from 'react';
import { Check, LayoutTemplate, Palette } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { THEME_PALETTES, ThemeId } from '../types/library';

interface ThemePickerProps {
  compact?: boolean;
}

export const ThemePicker: React.FC<ThemePickerProps> = ({ compact = false }) => {
  const { db, setTheme, notify } = useLibrary();
  const [open, setOpen] = useState(false);

  const activeTheme = db.settings.themeId || 'cool-ocean';
  const currentPalette = THEME_PALETTES.find((t) => t.id === activeTheme) ?? THEME_PALETTES[0];

  const handleSelect = (id: ThemeId, name: string, layoutLabel: string) => {
    setTheme(id);
    setOpen(false);
    notify('info', `เปลี่ยนธีมและรูปแบบหน้าจอเป็น "${name}"`, `รูปแบบจัดวาง: ${layoutLabel}`);
  };

  if (!compact) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {THEME_PALETTES.map((t) => {
          const isSelected = t.id === activeTheme;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => handleSelect(t.id, t.name, t.layoutLabel)}
              className={`flex flex-col gap-2.5 p-3 border text-left theme-card transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[var(--primary)] bg-[var(--surface-elevated)] ring-1 ring-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]'
              }`}
            >
              {/* Mini Layout Wireframe Preview showing different UI structure per theme */}
              <div
                className="w-full h-14 border border-black/20 p-1.5 flex gap-1.5 overflow-hidden relative"
                style={{ backgroundColor: t.bgPreview }}
              >
                {t.navLayout === 'topbar' ? (
                  <div className="flex-1 flex flex-col gap-1">
                    <div
                      className="h-3 w-full flex items-center justify-between px-1.5"
                      style={{ backgroundColor: t.surfacePreview }}
                    >
                      <span className="w-4 h-1.5" style={{ backgroundColor: t.swatch }} />
                      <span className="w-8 h-1 bg-current opacity-30" />
                    </div>
                    <div className="flex-1 grid grid-cols-3 gap-1">
                      <div style={{ backgroundColor: t.surfacePreview }} />
                      <div style={{ backgroundColor: t.surfacePreview }} />
                      <div style={{ backgroundColor: t.swatch, opacity: 0.8 }} />
                    </div>
                  </div>
                ) : t.navLayout === 'floating-rail' ? (
                  <>
                    <div
                      className="w-5 h-full rounded-sm flex flex-col items-center py-1 gap-1"
                      style={{ backgroundColor: t.surfacePreview }}
                    >
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: t.swatch }} />
                      <span className="w-2.5 h-1 rounded-sm bg-current opacity-30" />
                    </div>
                    <div className="flex-1 flex flex-col gap-1">
                      <div
                        className="h-3.5 rounded-sm"
                        style={{ backgroundColor: t.surfacePreview }}
                      />
                      <div
                        className="flex-1 rounded-sm"
                        style={{ backgroundColor: t.surfacePreview, opacity: 0.85 }}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div
                      className="w-5 h-full flex flex-col items-center py-1 gap-1 border-r border-white/10"
                      style={{ backgroundColor: t.surfacePreview }}
                    >
                      <span className="w-3 h-1.5" style={{ backgroundColor: t.swatch }} />
                      <span className="w-3 h-1 bg-current opacity-30" />
                    </div>
                    <div className="flex-1 flex flex-col gap-1">
                      <div className="h-2.5" style={{ backgroundColor: t.surfacePreview }} />
                      <div className="flex-1" style={{ backgroundColor: t.surfacePreview }} />
                    </div>
                  </>
                )}

                {isSelected && (
                  <span
                    className="absolute top-1 right-1 w-4 h-4 flex items-center justify-center text-white"
                    style={{ backgroundColor: t.swatch }}
                  >
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--ink)] truncate">{t.name}</div>
                <div className="text-[11px] text-[var(--ink-muted)] truncate">
                  {t.toneGroup} · {t.layoutLabel}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--primary)] theme-control transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="เลือกโทนสีและหน้าตาธีม"
      >
        <Palette className="w-3.5 h-3.5 text-[var(--primary)]" />
        <span
          className="w-2.5 h-2.5 shrink-0 border border-white/25"
          style={{ backgroundColor: currentPalette.swatch }}
        />
        <span className="hidden md:inline">ธีม / หน้าตา</span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-1.5 w-72 max-h-[75vh] overflow-y-auto bg-[var(--surface)] border border-[var(--border)] theme-card shadow-xl z-50 p-2 space-y-1">
            <div className="px-2 py-1.5 text-[11px] font-semibold text-[var(--ink-muted)] flex items-center gap-1.5 border-b border-[var(--border)]">
              <LayoutTemplate className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>เลือกโทนสีพาสเทล / สีเย็น / สบายตา</span>
            </div>
            {THEME_PALETTES.map((t) => {
              const isSelected = t.id === activeTheme;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelect(t.id, t.name, t.layoutLabel)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 text-left theme-control transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--primary)] text-white'
                      : 'text-[var(--ink)] hover:bg-[var(--surface-elevated)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-5 h-5 shrink-0 border border-white/25"
                      style={{
                        background: `linear-gradient(135deg, ${t.bgPreview} 45%, ${t.swatch} 45%)`,
                      }}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-medium truncate">{t.name}</span>
                      <span
                        className={`block text-[10px] truncate ${
                          isSelected ? 'text-white/85' : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {t.toneGroup} · {t.layoutLabel}
                      </span>
                    </span>
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
