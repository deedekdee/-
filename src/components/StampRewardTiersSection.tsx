import React, { useState } from 'react';
import { Award, Gift, Plus, Trash2 } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEFAULT_STAMP_REWARD_TIERS, StampRewardTier } from '../types/library';

interface StampRewardTiersSectionProps {
  compact?: boolean;
}

export const StampRewardTiersSection: React.FC<StampRewardTiersSectionProps> = ({
  compact = false,
}) => {
  const { db, updateSettings, notify } = useLibrary();

  const tiers: StampRewardTier[] = (
    db.settings.stampRewardTiers && db.settings.stampRewardTiers.length > 0
      ? db.settings.stampRewardTiers
      : DEFAULT_STAMP_REWARD_TIERS
  )
    .slice()
    .sort((a, b) => a.stampsRequired - b.stampsRequired);

  const [newStamps, setNewStamps] = useState<string>('40');
  const [newRewardTitle, setNewRewardTitle] = useState<string>('');

  const persistTiers = (nextList: StampRewardTier[]) => {
    const sorted = [...nextList].sort((a, b) => a.stampsRequired - b.stampsRequired);
    const first = sorted[0];
    return updateSettings({
      stampRewardTiers: sorted,
      stampsPerCard: first?.stampsRequired ?? 10,
      stampRewardTitle: first?.rewardTitle ?? 'ของที่ระลึก / เกียรติบัตรยอดนักอ่าน',
    });
  };

  const handleAddTier = (e: React.FormEvent) => {
    e.preventDefault();
    const count = Math.max(1, Math.min(500, Math.round(Number(newStamps) || 0)));
    const title = newRewardTitle.trim();
    if (!count || !title) {
      notify('warning', 'กรุณากรอกจำนวนแสตมป์และชื่อของรางวัลให้ครบถ้วน');
      return;
    }

    const existing = tiers.find((t) => t.stampsRequired === count);
    let nextTiers: StampRewardTier[];
    if (existing) {
      nextTiers = tiers.map((t) =>
        t.stampsRequired === count ? { ...t, rewardTitle: title } : t,
      );
    } else {
      nextTiers = [
        ...tiers,
        {
          id: `tier-${count}-${Date.now().toString(36)}`,
          stampsRequired: count,
          rewardTitle: title,
        },
      ];
    }

    const res = persistTiers(nextTiers);
    if (res.ok) {
      notify('success', `เพิ่มรางวัลแสตมป์ ${count} ดวงเรียบร้อย`, title);
      setNewStamps(String(count + 10));
      setNewRewardTitle('');
    } else {
      notify('error', res.message);
    }
  };

  const handleUpdateTierTitle = (id: string, rewardTitle: string) => {
    const next = tiers.map((t) => (t.id === id ? { ...t, rewardTitle } : t));
    persistTiers(next);
  };

  const handleRemoveTier = (id: string) => {
    if (tiers.length <= 1) {
      notify('warning', 'ต้องมีระดับรางวัลแสตมป์อย่างน้อย 1 รายการ');
      return;
    }
    const next = tiers.filter((t) => t.id !== id);
    const res = persistTiers(next);
    if (res.ok) notify('info', 'ลบระดับรางวัลแสตมป์แล้ว');
  };

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-500 shrink-0" />
          <div>
            <div className="text-sm font-bold text-[var(--ink)]">
              ระดับรางวัลสะสมแสตมป์นักอ่าน (เช่น 10 ดวง, 20 ดวง, 30 ดวง)
            </div>
            <div className="text-xs text-[var(--ink-muted)]">
              เพิ่มเงื่อนไขได้หลายระดับ สมาชิกยืมหนังสือ 1 เล่ม = 1 ดวง สามารถเลือกแลกตามระดับที่สะสมถึง
            </div>
          </div>
        </div>
      </div>

      {/* Existing Tiers List */}
      <div className="border border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--background)]">
        {tiers.map((tier) => (
          <div
            key={tier.id}
            className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold font-mono-tabular bg-amber-500/15 text-amber-600 border border-amber-500/30 whitespace-nowrap shrink-0">
                <Gift className="w-3.5 h-3.5" />
                <span>{tier.stampsRequired} ดวง</span>
              </span>
              <input
                type="text"
                value={tier.rewardTitle}
                onChange={(e) => handleUpdateTierTitle(tier.id, e.target.value)}
                aria-label={`ชื่อรางวัลสำหรับ ${tier.stampsRequired} ดวง`}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>
            <button
              type="button"
              onClick={() => handleRemoveTier(tier.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[#EF4444] hover:border-[#EF4444]/40 cursor-pointer self-end sm:self-auto whitespace-nowrap shrink-0"
              title="ลบระดับรางวัลนี้"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>ลบ</span>
            </button>
          </div>
        ))}
      </div>

      {/* Add New Stamp Reward Tier Form */}
      <form
        onSubmit={handleAddTier}
        className="p-3 bg-[var(--surface-elevated)] border border-[var(--border)] flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5"
      >
        <div className="w-full sm:w-36 shrink-0">
          <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
            จำนวนแสตมป์ (ดวง)
          </label>
          <input
            type="number"
            min={1}
            max={500}
            required
            value={newStamps}
            onChange={(e) => setNewStamps(e.target.value)}
            placeholder="เช่น 20"
            className="w-full px-3 py-2 text-xs font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
          />
        </div>
        <div className="flex-1 min-w-0">
          <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
            ของรางวัลที่ได้รับ (เช่น 20 ดวง ได้สมุดโน้ต / 30 ดวง ได้กระเป๋าผ้า)
          </label>
          <input
            type="text"
            required
            value={newRewardTitle}
            onChange={(e) => setNewRewardTitle(e.target.value)}
            placeholder="ระบุชื่อของรางวัลหรือสิทธิพิเศษ..."
            className="w-full px-3 py-2 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>เพิ่มรางวัลแสตมป์</span>
        </button>
      </form>
    </div>
  );
};
