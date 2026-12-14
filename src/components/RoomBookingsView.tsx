import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  DoorOpen,
  Download,
  Plus,
  Printer,
  Settings2,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { CLASS_PERIODS, LIBRARY_ROOMS, RoomBookingStatus } from '../types/library';
import { downloadCSV } from '../utils/csvExport';
import { formatThaiDate, getTodayISO } from '../utils/dateUtils';
import { PrintPayload } from './PrintSheetModal';

interface RoomBookingsViewProps {
  onOpenPrint?: (payload: PrintPayload) => void;
  embedded?: boolean;
}

const STATUS_STYLE: Record<RoomBookingStatus, { label: string; color: string }> = {
  confirmed: { label: 'จองยืนยันแล้ว', color: 'text-[#10B981]' },
  completed: { label: 'ใช้ห้องเสร็จสิ้น', color: 'text-[#60A5FA]' },
  cancelled: { label: 'ยกเลิกแล้ว', color: 'text-[#EF4444]' },
};

export const RoomBookingsView: React.FC<RoomBookingsViewProps> = ({
  onOpenPrint,
  embedded = false,
}) => {
  const {
    db,
    currentUser,
    createRoomBooking,
    updateRoomBookingStatus,
    deleteRoomBooking,
    addLibraryRoom,
    removeLibraryRoom,
    notify,
  } = useLibrary();

  const today = getTodayISO();
  const canManageAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'admin';

  const roomsList = useMemo(
    () =>
      db.settings.availableRooms && db.settings.availableRooms.length > 0
        ? db.settings.availableRooms
        : [...LIBRARY_ROOMS],
    [db.settings.availableRooms],
  );

  const [roomName, setRoomName] = useState<string>(roomsList[0] ?? LIBRARY_ROOMS[0]);
  const [bookingDate, setBookingDate] = useState<string>(today);
  const [periodLabel, setPeriodLabel] = useState<string>(CLASS_PERIODS[0]);
  const [teacherName, setTeacherName] = useState<string>(currentUser?.displayName ?? '');
  const [memberCode, setMemberCode] = useState<string>('');
  const [classroom, setClassroom] = useState<string>('ม.2/1');
  const [subject, setSubject] = useState<string>('ภาษาไทย / สืบค้นข้อมูล');
  const [studentCount, setStudentCount] = useState<number>(36);
  const [purpose, setPurpose] = useState<string>('จัดการเรียนการสอนในห้องสมุดและค้นคว้าโครงงาน');

  const [filterDate, setFilterDate] = useState<string>('');
  const [filterRoom, setFilterRoom] = useState<string>('ALL');

  // Room Manager state (Librarian/Admin)
  const [showRoomManager, setShowRoomManager] = useState(false);
  const [newRoomInput, setNewRoomInput] = useState('');

  useEffect(() => {
    if (!roomsList.includes(roomName) && roomsList.length > 0) {
      setRoomName(roomsList[0]);
    }
  }, [roomsList, roomName]);

  const stats = useMemo(() => {
    const confirmedAll = db.roomBookings.filter((b) => b.status === 'confirmed').length;
    const todayActive = db.roomBookings.filter(
      (b) => b.bookingDate === today && b.status === 'confirmed',
    ).length;
    const completedAll = db.roomBookings.filter((b) => b.status === 'completed').length;
    return {
      total: db.roomBookings.length,
      confirmedAll,
      todayActive,
      completedAll,
    };
  }, [db.roomBookings, today]);

  const occupiedPeriodsForSelection = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of db.roomBookings) {
      if (b.status === 'confirmed' && b.roomName === roomName && b.bookingDate === bookingDate) {
        map.set(b.periodLabel, `${b.teacherName} (${b.classroom})`);
      }
    }
    return map;
  }, [db.roomBookings, roomName, bookingDate]);

  const filteredBookings = useMemo(() => {
    return db.roomBookings
      .filter((b) => {
        if (filterDate && b.bookingDate !== filterDate) return false;
        if (filterRoom !== 'ALL' && b.roomName !== filterRoom) return false;
        return true;
      })
      .sort((a, b) => {
        const dCmp = b.bookingDate.localeCompare(a.bookingDate);
        if (dCmp !== 0) return dCmp;
        return a.periodLabel.localeCompare(b.periodLabel);
      });
  }, [db.roomBookings, filterDate, filterRoom]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createRoomBooking({
      roomName,
      bookingDate,
      periodLabel,
      teacherName: teacherName.trim(),
      memberCode: memberCode.trim() || undefined,
      classroom: classroom.trim(),
      subject: subject.trim(),
      studentCount: Math.max(1, Number(studentCount) || 1),
      purpose: purpose.trim() || 'การเรียนการสอน',
    });
    if (res.ok) {
      notify('success', res.message);
    } else {
      notify('error', 'ไม่สามารถจองห้องเรียนได้', res.message);
    }
  };

  const handleAddRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addLibraryRoom(newRoomInput);
    if (res.ok) {
      notify('success', res.message);
      setRoomName(newRoomInput.trim());
      setNewRoomInput('');
    } else {
      notify('error', res.message);
    }
  };

  const handleRemoveRoom = (target: string) => {
    const res = removeLibraryRoom(target);
    if (res.ok) {
      notify('info', res.message);
      if (filterRoom === target) setFilterRoom('ALL');
    } else {
      notify('error', res.message);
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'วันที่ใช้ห้อง',
      'คาบเรียน',
      'ห้องเรียน/พื้นที่',
      'ครูผู้จอง',
      'รหัสสมาชิก',
      'ชั้น/ห้อง',
      'รายวิชา',
      'จำนวนนักเรียน',
      'วัตถุประสงค์',
      'สถานะ',
    ];
    const rows = filteredBookings.map((b) => [
      formatThaiDate(b.bookingDate),
      b.periodLabel,
      b.roomName,
      b.teacherName,
      b.memberCode ?? '-',
      b.classroom,
      b.subject,
      b.studentCount,
      b.purpose,
      STATUS_STYLE[b.status].label,
    ]);
    downloadCSV('ตารางจองห้องเรียนห้องสมุด.csv', headers, rows);
    notify('success', 'ส่งออกตารางจองห้องเรียนเป็น CSV เรียบร้อย');
  };

  const handlePrintSchedule = () => {
    if (!onOpenPrint) return;
    onOpenPrint({
      type: 'room-bookings',
      dateLabel: filterDate ? formatThaiDate(filterDate) : 'รายการจองทั้งหมด',
      bookings: filteredBookings,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {!embedded ? (
          <div>
            <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
              ระบบจองห้องเรียนและพื้นที่การเรียนรู้ห้องสมุด
            </h1>
            <p className="text-sm text-[var(--ink-muted)] mt-1">
              จองห้องฉายสื่อ มุมคอมพิวเตอร์ และโซนจัดกิจกรรมล่วงหน้า พร้อมตรวจสอบคาบว่างอัตโนมัติ
            </p>
          </div>
        ) : (
          <div className="text-sm text-[var(--ink-muted)]">
            จองห้องฉายสื่อ มุมสืบค้น และพื้นที่การเรียนรู้ล่วงหน้า พร้อมเพิ่มห้องที่ให้บริการได้
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManageAdmin && (
            <button
              type="button"
              onClick={() => setShowRoomManager((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border theme-control whitespace-nowrap shrink-0 cursor-pointer ${
                showRoomManager
                  ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                  : 'bg-[var(--surface-elevated)] text-[var(--ink)] border-[var(--border)] hover:border-[var(--primary)]'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>เพิ่ม / จัดการห้อง ({roomsList.length})</span>
            </button>
          )}
          {onOpenPrint && (
            <button
              type="button"
              onClick={handlePrintSchedule}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>พิมพ์ตารางจอง (A4)</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] theme-control whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ส่งออก CSV</span>
          </button>
        </div>
      </div>

      {/* Librarian Room Management Drawer/Panel */}
      {canManageAdmin && showRoomManager && (
        <div className="bg-[var(--surface)] border border-[var(--primary)]/60 theme-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div className="flex items-center gap-2">
              <DoorOpen className="w-4 h-4 text-[var(--primary)]" />
              <h2 className="text-sm font-semibold text-[var(--ink)]">
                จัดการรายชื่อห้องที่เปิดให้บริการจอง (สำหรับบรรณารักษ์)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowRoomManager(false)}
              className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddRoom} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newRoomInput}
              onChange={(e) => setNewRoomInput(e.target.value)}
              placeholder="พิมพ์ชื่อห้องใหม่ เช่น ห้องปฏิบัติการภาษา ชั้น 2, มุมติว O-NET..."
              className="flex-1 px-3.5 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control focus:outline-none focus:border-[var(--primary)]"
            />
            <button
              type="submit"
              disabled={!newRoomInput.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] disabled:opacity-40 theme-control whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มห้องให้บริการ</span>
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {roomsList.map((r) => (
              <div
                key={r}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-[var(--background)] border border-[var(--border)] theme-control text-xs"
              >
                <span className="text-[var(--ink)] font-medium truncate" title={r}>
                  {r}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveRoom(r)}
                  disabled={roomsList.length <= 1}
                  title="นำห้องนี้ออก"
                  className="p-1 text-[var(--ink-muted)] hover:text-[#EF4444] disabled:opacity-30 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4 Compact KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card px-4 py-3">
          <div className="text-[11px] text-[var(--ink-muted)]">พื้นที่ห้องที่เปิดจอง</div>
          <div className="text-2xl font-bold text-[var(--ink)] font-mono-tabular mt-1">
            {roomsList.length}
            <span className="text-xs text-[var(--ink-muted)] font-normal ml-1">ห้อง</span>
          </div>
        </div>
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card px-4 py-3">
          <div className="text-[11px] text-[var(--ink-muted)]">คิวจองใช้งานวันนี้</div>
          <div className="text-2xl font-bold text-[#10B981] font-mono-tabular mt-1">
            {stats.todayActive}
            <span className="text-xs text-[var(--ink-muted)] font-normal ml-1">คาบ</span>
          </div>
        </div>
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card px-4 py-3">
          <div className="text-[11px] text-[var(--ink-muted)]">ยืนยันรอดำเนินการ</div>
          <div className="text-2xl font-bold text-[var(--primary)] font-mono-tabular mt-1">
            {stats.confirmedAll}
            <span className="text-xs text-[var(--ink-muted)] font-normal ml-1">รายการ</span>
          </div>
        </div>
        <div className="bg-[var(--surface)] border border-[var(--border)] theme-card px-4 py-3">
          <div className="text-[11px] text-[var(--ink-muted)]">ใช้ห้องเสร็จสิ้นสะสม</div>
          <div className="text-2xl font-bold text-[var(--ink)] font-mono-tabular mt-1">
            {stats.completedAll}
            <span className="text-xs text-[var(--ink-muted)] font-normal ml-1">ครั้ง</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Booking Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-[var(--surface)] border border-[var(--border)] theme-card p-5 space-y-4 h-fit"
        >
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
            <CalendarCheck className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-base font-semibold text-[var(--ink)]">ลงทะเบียนจองห้องเรียนใหม่</h2>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                ห้องเรียน / โซนกิจกรรม *
              </label>
              <select
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
              >
                {roomsList.map((room) => (
                  <option key={room} value={room}>
                    {room}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  วันที่ใช้งาน *
                </label>
                <input
                  required
                  type="date"
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  คาบเรียน / ช่วงเวลา *
                </label>
                <select
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                >
                  {CLASS_PERIODS.map((p) => {
                    const takenBy = occupiedPeriodsForSelection.get(p);
                    return (
                      <option key={p} value={p}>
                        {takenBy ? `${p} [ไม่ว่าง: ${takenBy}]` : p}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Live Period Slot Grid */}
            <div className="bg-[var(--background)] border border-[var(--border)] theme-control p-3 space-y-2">
              <div className="text-[11px] font-medium text-[var(--ink-muted)]">
                สถานะคาบว่างของ {roomName} ({formatThaiDate(bookingDate)}):
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {CLASS_PERIODS.map((p) => {
                  const taken = occupiedPeriodsForSelection.has(p);
                  const isSelected = periodLabel === p;
                  const shortP = p.split(' ')[0] + (p.includes('คาบ') ? ' ' + p.split(' ')[1] : '');
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriodLabel(p)}
                      title={taken ? `จองแล้วโดย ${occupiedPeriodsForSelection.get(p)}` : p}
                      className={`px-2 py-1 text-[11px] font-medium border theme-control truncate cursor-pointer ${
                        taken
                          ? 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]'
                          : isSelected
                            ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--primary)]'
                      }`}
                    >
                      {shortP}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  ชื่อครูผู้จอง / ผู้สอน *
                </label>
                <input
                  required
                  type="text"
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  placeholder="เช่น อ.สมชาย ใจดี"
                  className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  รหัสสมาชิก (ถ้ามี)
                </label>
                <input
                  type="text"
                  value={memberCode}
                  onChange={(e) => setMemberCode(e.target.value)}
                  placeholder="เช่น BWS-1001"
                  className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  ระดับชั้น / ห้อง *
                </label>
                <input
                  required
                  type="text"
                  value={classroom}
                  onChange={(e) => setClassroom(e.target.value)}
                  placeholder="ม.2/1"
                  className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  รายวิชา *
                </label>
                <input
                  required
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="เช่น วิทยาศาสตร์"
                  className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                  จำนวนนักเรียน
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  max={300}
                  value={studentCount}
                  onChange={(e) => setStudentCount(Number(e.target.value))}
                  className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                กิจกรรม / สื่อที่ต้องการใช้
              </label>
              <textarea
                rows={2}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="เช่น ใช้โปรเจกเตอร์ และให้นักเรียนสืบค้นโครงงาน..."
                className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white theme-control flex items-center justify-center gap-2 cursor-pointer"
            >
              <DoorOpen className="w-4 h-4" />
              <span>ยืนยันการจองห้องเรียน</span>
            </button>
          </div>
        </form>

        {/* Booking Schedule Table */}
        <div className="lg:col-span-7 bg-[var(--surface)] border border-[var(--border)] theme-card flex flex-col">
          <div className="px-5 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[var(--primary)]" />
              <h2 className="text-base font-semibold text-[var(--ink)]">
                ตารางรายการจองห้องเรียน ({filteredBookings.length})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
              />
              {filterDate && (
                <button
                  type="button"
                  onClick={() => setFilterDate('')}
                  className="px-2 py-1.5 text-xs border border-[var(--border)] bg-[var(--background)] text-[var(--ink-muted)] hover:text-[var(--ink)] theme-control cursor-pointer"
                >
                  ทุกวัน
                </button>
              )}
              <select
                value={filterRoom}
                onChange={(e) => setFilterRoom(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control max-w-[180px]"
              >
                <option value="ALL">ทุกห้องเรียน</option>
                {roomsList.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-[var(--border)] max-h-[600px] overflow-y-auto">
            {filteredBookings.length === 0 ? (
              <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
                ไม่พบรายการจองห้องเรียนในช่วงเวลาที่เลือก
              </div>
            ) : (
              filteredBookings.map((b) => (
                <div
                  key={b.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--surface-elevated)]/60"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--ink)]">{b.roomName}</span>
                      <span className={`text-xs font-medium ${STATUS_STYLE[b.status].color}`}>
                        · {STATUS_STYLE[b.status].label}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--ink-secondary)] font-mono-tabular">
                      วันที่ {formatThaiDate(b.bookingDate)} · {b.periodLabel}
                    </div>
                    <div className="text-xs text-[var(--ink-muted)]">
                      ครูผู้สอน: <span className="text-[var(--ink)] font-medium">{b.teacherName}</span> · ชั้น{' '}
                      <span className="font-medium text-[var(--ink)]">{b.classroom}</span> ({b.studentCount} คน) · วิชา{' '}
                      {b.subject}
                    </div>
                    {b.purpose && (
                      <div className="text-[11px] text-[var(--ink-muted)]">กิจกรรม: {b.purpose}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {b.status === 'confirmed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const res = updateRoomBookingStatus(b.id, 'completed');
                            if (res.ok) notify('success', res.message);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] text-[#10B981] hover:border-[#10B981] theme-control cursor-pointer"
                          title="บันทึกการใช้ห้องเสร็จสิ้น"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>เสร็จสิ้น</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const res = updateRoomBookingStatus(b.id, 'cancelled');
                            if (res.ok) notify('info', res.message);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[var(--background)] border border-[var(--border)] text-[#F59E0B] hover:border-[#F59E0B] theme-control cursor-pointer"
                          title="ยกเลิกการจอง"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>ยกเลิก</span>
                        </button>
                      </>
                    )}
                    {canManageAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          const res = deleteRoomBooking(b.id);
                          if (res.ok) notify('info', res.message);
                        }}
                        className="p-1.5 border border-[var(--border)] text-[var(--ink-muted)] hover:text-[#EF4444] theme-control cursor-pointer"
                        title="ลบรายการ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
