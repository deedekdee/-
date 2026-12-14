import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check, XCircle } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { formatThaiDate } from '../utils/dateUtils';

interface ReservationsViewProps {
  embedded?: boolean;
}

export const ReservationsView: React.FC<ReservationsViewProps> = ({ embedded = false }) => {
  const { db, currentUser, createReservation, cancelReservation, checkoutBook, notify } = useLibrary();
  const canManageAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'admin';

  const [selectedBookId, setSelectedBookId] = useState(db.books[0]?.id ?? '');
  const [selectedMemberCode, setSelectedMemberCode] = useState(db.members[0]?.memberCode ?? '');
  const [statusFilter, setStatusFilter] = useState<'active' | 'history'>('active');

  const items = useMemo(() => {
    const bookMap = new Map(db.books.map((b) => [b.id, b]));
    const memberMap = new Map(db.members.map((m) => [m.id, m]));
    const copyMap = new Map(db.copies.map((c) => [c.id, c]));

    return db.reservations
      .filter((r) =>
        statusFilter === 'active'
          ? r.status === 'waiting' || r.status === 'ready'
          : r.status === 'fulfilled' || r.status === 'cancelled',
      )
      .map((r) => ({
        hold: r,
        book: bookMap.get(r.bookId),
        member: memberMap.get(r.memberId),
        copy: r.copyId ? copyMap.get(r.copyId) : undefined,
      }));
  }, [db, statusFilter]);

  const handleCreateHold = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBookId || !selectedMemberCode) return;
    const res = createReservation(selectedBookId, selectedMemberCode);
    if (res.ok) notify('success', res.message);
    else notify('error', 'ไม่สามารถจองหนังสือได้', res.message);
  };

  return (
    <div className="space-y-5">
      {!embedded ? (
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
            ระบบจองหนังสือและคิวรอรับ (Reservations)
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            จองหนังสือที่กำลังถูกยืม หรือสำรองเล่มว่างไว้รอสมาชิกมารับที่เคาน์เตอร์ภายใน {db.settings.holdExpiryDays} วัน
          </p>
        </div>
      ) : (
        <div className="text-sm text-[var(--ink-muted)]">
          จองหนังสือที่กำลังถูกยืม หรือสำรองเล่มว่างไว้รอสมาชิกมารับที่เคาน์เตอร์ภายใน {db.settings.holdExpiryDays} วัน
        </div>
      )}

      <form
        onSubmit={handleCreateHold}
        className="bg-[var(--surface)] border border-[var(--border)] p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-5">
          <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
            เลือกหนังสือที่ต้องการจอง
          </label>
          <select
            value={selectedBookId}
            onChange={(e) => setSelectedBookId(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
          >
            {db.books.slice(0, 150).map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} ({b.callNumber})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4">
          <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
            ผู้จอง (สมาชิก)
          </label>
          <select
            value={selectedMemberCode}
            onChange={(e) => setSelectedMemberCode(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
          >
            {db.members.slice(0, 200).map((m) => (
              <option key={m.id} value={m.memberCode}>
                {m.memberCode} — {m.prefix}
                {m.firstName} {m.lastName} ({m.classroom})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] cursor-pointer"
          >
            <BookmarkPlus className="w-4 h-4" />
            <span>บันทึกคิวจอง</span>
          </button>
        </div>
      </form>

      <div className="bg-[var(--surface)] border border-[var(--border)]">
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
          <div className="inline-flex p-0.5 bg-[var(--background)] border border-[var(--border)]">
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                statusFilter === 'active'
                  ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              คิวจองปัจจุบัน
            </button>
            <button
              onClick={() => setStatusFilter('history')}
              className={`px-3 py-1.5 text-xs font-medium cursor-pointer ${
                statusFilter === 'history'
                  ? 'bg-[var(--surface-elevated)] text-[var(--ink)]'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              ประวัติการจอง
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--ink-muted)]">
            ไม่พบรายการจองในหมวดนี้
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--background)]/60 text-xs text-[var(--ink-muted)]">
                  <th className="py-2.5 px-4 text-left font-medium">ชื่อหนังสือ</th>
                  <th className="py-2.5 px-4 text-left font-medium">ผู้จอง · ชั้นเรียน</th>
                  <th className="py-2.5 px-4 text-left font-medium">วันที่จอง</th>
                  <th className="py-2.5 px-4 text-left font-medium">สถานะคิว</th>
                  <th className="py-2.5 px-4 text-right font-medium">ดำเนินการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {items.map(({ hold, book, member, copy }) => (
                  <tr key={hold.id} className="hover:bg-[var(--surface-elevated)]/60">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[var(--ink)]">{book?.title}</div>
                      <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                        {book?.callNumber} {copy ? `· เล่ม ${copy.barcode}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-[var(--ink)]">
                        {member ? `${member.prefix}${member.firstName} ${member.lastName}` : '-'}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)] font-mono-tabular">
                        {member?.memberCode} · {member?.classroom}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono-tabular text-[var(--ink-muted)]">
                      {formatThaiDate(hold.requestedAt)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {hold.status === 'ready' && (
                        <span className="text-[#10B981] font-semibold">
                          พร้อมรับที่เคาน์เตอร์ (ถึง {formatThaiDate(hold.expiresAt)})
                        </span>
                      )}
                      {hold.status === 'waiting' && (
                        <span className="text-[#F59E0B] font-medium">รอผู้ยืมนำมาส่งคืน</span>
                      )}
                      {hold.status === 'fulfilled' && (
                        <span className="text-[var(--ink-secondary)]">รับเล่มและยืมแล้ว</span>
                      )}
                      {hold.status === 'cancelled' && (
                        <span className="text-[var(--ink-muted)]">ยกเลิกแล้ว</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canManageAdmin && (hold.status === 'ready' || hold.status === 'waiting') && (
                        <div className="inline-flex items-center gap-1.5">
                          {hold.status === 'ready' && copy && member && (
                            <button
                              onClick={() => {
                                const res = checkoutBook(member.id, copy.id);
                                if (res.ok) notify('success', res.message);
                                else notify('error', res.message);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>ส่งมอบและยืมทันที</span>
                            </button>
                          )}
                          <button
                            onClick={() => {
                              const res = cancelReservation(hold.id);
                              if (res.ok) notify('info', res.message);
                              else notify('error', res.message);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[#EF4444] theme-control cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>ยกเลิก</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
