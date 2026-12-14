import React, { useState } from 'react';
import { BookmarkCheck, DoorOpen } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { getTodayISO } from '../utils/dateUtils';
import { PrintPayload } from './PrintSheetModal';
import { ReservationsView } from './ReservationsView';
import { RoomBookingsView } from './RoomBookingsView';

interface BookingsHubViewProps {
  onOpenPrint: (payload: PrintPayload) => void;
  defaultTab?: 'rooms' | 'books';
}

export const BookingsHubView: React.FC<BookingsHubViewProps> = ({
  onOpenPrint,
  defaultTab = 'rooms',
}) => {
  const { db } = useLibrary();
  const [activeTab, setActiveTab] = useState<'rooms' | 'books'>(defaultTab);
  const today = getTodayISO();

  const todayRoomsCount = db.roomBookings.filter(
    (b) => b.status === 'confirmed' && b.bookingDate === today,
  ).length;
  const activeBookHoldsCount = db.reservations.filter(
    (r) => r.status === 'ready' || r.status === 'waiting',
  ).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
            ศูนย์รวมระบบจอง (ห้องเรียน และ คิวจองหนังสือ)
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            รวมระบบจองห้องเรียน/พื้นที่ห้องสมุด และคิวจองหนังสือของสมาชิกไว้ในหน้าจอเดียว
          </p>
        </div>

        <div className="inline-flex p-1 bg-[var(--surface)] border border-[var(--border)] theme-control self-start shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('rooms')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold theme-control transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'rooms'
                ? 'bg-[var(--primary)] text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <DoorOpen className="w-4 h-4 shrink-0" />
            <span>จองห้องเรียน ({todayRoomsCount} วันนี้)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('books')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold theme-control transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'books'
                ? 'bg-[var(--primary)] text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <BookmarkCheck className="w-4 h-4 shrink-0" />
            <span>คิวจองหนังสือ ({activeBookHoldsCount})</span>
          </button>
        </div>
      </div>

      {activeTab === 'rooms' ? (
        <RoomBookingsView embedded onOpenPrint={onOpenPrint} />
      ) : (
        <ReservationsView embedded />
      )}
    </div>
  );
};
