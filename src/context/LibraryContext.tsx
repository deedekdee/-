import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  AppFontSize,
  BibliographyEntry,
  BookCopy,
  BookCopyStatus,
  BookTitle,
  DEFAULT_STAMP_REWARD_TIERS,
  FineRecord,
  LIBRARY_ROOMS,
  LibraryDatabase,
  LibrarySettings,
  LoanTransaction,
  Member,
  Reservation,
  RoomBooking,
  RoomBookingStatus,
  StampRedemptionRecord,
  SystemUserAccount,
  SystemUserRole,
  ThemeId,
  VisitorLog,
  VisitPurpose,
} from '../types/library';
import { createSeedDatabase } from '../data/seedData';
import { addDays, getOverdueDays, getTodayISO } from '../utils/dateUtils';
import { loadDatabaseFromIDB, saveDatabaseToIDB } from '../utils/idbStorage';
import { hashPasswordWithSalt, verifyPasswordWithSalt } from '../utils/securityCrypto';

export interface ToastMessage {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  detail?: string;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  data?: unknown;
}

interface LibraryContextValue {
  db: LibraryDatabase;
  isStorageReady: boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (type: ToastMessage['type'], title: string, detail?: string) => void;

  // Theme, Font Size, Logo & Background Images
  setTheme: (themeId: ThemeId) => void;
  setFontSize: (fontSize: AppFontSize) => void;
  updateLogo: (logoDataUrl: string | undefined) => void;
  updateHeaderBg: (headerBgDataUrl: string | undefined) => void;
  updateVisitorsBg: (visitorsBgDataUrl: string | undefined) => void;
  updateSelfServiceBg: (selfServiceBgDataUrl: string | undefined) => void;
  updateCirculationBg: (circulationBgDataUrl: string | undefined) => void;

  // Security & RBAC Auth
  currentUser: SystemUserAccount | null;
  hasSuperadmin: boolean;
  isOpacPublicMode: boolean;
  setIsOpacPublicMode: (open: boolean) => void;
  isSelfServicePublicMode: boolean;
  setIsSelfServicePublicMode: (open: boolean) => void;
  setupFirstSuperadmin: (username: string, displayName: string, password: string) => Promise<ActionResult>;
  loginAccount: (username: string, password: string) => Promise<ActionResult>;
  logoutAccount: () => void;
  createSystemUser: (input: {
    username: string;
    displayName: string;
    role: SystemUserRole;
    password: string;
  }) => Promise<ActionResult>;
  updateSystemUser: (
    userId: string,
    updates: Partial<Pick<SystemUserAccount, 'displayName' | 'role' | 'status'>>,
  ) => ActionResult;
  resetSystemUserPassword: (userId: string, newPassword: string) => Promise<ActionResult>;
  deleteSystemUser: (userId: string) => ActionResult;

  // Circulation & Self-Service Kiosk
  checkoutBook: (memberCodeOrId: string, copyBarcodeOrId: string) => ActionResult & {
    loan?: LoanTransaction;
    book?: BookTitle;
    copy?: BookCopy;
    newStampsTotal?: number;
    memberId?: string;
  };
  returnBook: (copyBarcodeOrId: string) => ActionResult & {
    loan?: LoanTransaction;
    fine?: FineRecord;
    readyReservation?: { reservation: Reservation; member: Member; book: BookTitle };
  };
  selfCheckoutBook: (memberCodeOrId: string, copyBarcodeOrId: string) => ActionResult & {
    loan?: LoanTransaction;
    book?: BookTitle;
    copy?: BookCopy;
    newStampsTotal?: number;
    memberId?: string;
  };
  selfReturnBook: (copyBarcodeOrId: string) => ActionResult & {
    loan?: LoanTransaction;
    fine?: FineRecord;
    readyReservation?: { reservation: Reservation; member: Member; book: BookTitle };
  };
  renewLoan: (loanId: string) => ActionResult;

  // Visitors Counter
  logVisitor: (input: {
    memberCodeOrId?: string;
    visitorName?: string;
    role?: 'student' | 'teacher' | 'guest';
    classroom?: string;
    purpose: VisitPurpose;
    count?: number;
  }) => ActionResult & { log?: VisitorLog };
  deleteVisitorLog: (logId: string) => void;

  // Classroom Booking & Room Management
  createRoomBooking: (
    input: Omit<RoomBooking, 'id' | 'status' | 'createdAt'>,
  ) => ActionResult & { booking?: RoomBooking };
  updateRoomBookingStatus: (bookingId: string, status: RoomBookingStatus) => ActionResult;
  deleteRoomBooking: (bookingId: string) => ActionResult;
  addLibraryRoom: (roomName: string) => ActionResult;
  removeLibraryRoom: (roomName: string) => ActionResult;

  // Catalog
  addBookWithCopies: (
    book: Omit<BookTitle, 'id' | 'addedAt'>,
    copyBarcodes: { barcode: string; accessionNo: string }[],
  ) => ActionResult;
  bulkImportBooks: (books: BookTitle[], copies: BookCopy[]) => void;
  updateBook: (bookId: string, updates: Partial<BookTitle>) => ActionResult;
  deleteBook: (bookId: string) => ActionResult;
  addCopyToBook: (bookId: string, barcode: string, accessionNo: string) => ActionResult;
  addCopiesBatchToBook: (
    bookId: string,
    items: { barcode: string; accessionNo: string }[],
  ) => ActionResult;
  updateCopyStatus: (copyId: string, status: BookCopyStatus, conditionNote?: string) => ActionResult;
  deleteCopy: (copyId: string) => ActionResult;

  // Members & Stamp Collection
  addMember: (member: Omit<Member, 'id' | 'joinedAt'>) => ActionResult;
  updateMember: (memberId: string, updates: Partial<Member>) => ActionResult;
  deleteMember: (memberId: string) => ActionResult;
  importMembersBatch: (
    members: Omit<Member, 'id' | 'joinedAt'>[],
    options?: { updateExisting?: boolean },
  ) => ActionResult;
  redeemMemberStamps: (
    memberId: string,
    stampsToRedeem?: number,
    rewardName?: string,
  ) => ActionResult;

  // Fines & Reminders
  payFine: (fineId: string, amount?: number, note?: string, settleFull?: boolean) => ActionResult;
  waiveFine: (fineId: string, note: string) => ActionResult;
  recordOverdueReminder: (memberId: string) => void;

  // Reservations
  createReservation: (bookId: string, memberCodeOrId: string) => ActionResult;
  cancelReservation: (reservationId: string) => ActionResult;

  // Bibliography (APA 7th)
  addBibliographyEntry: (entry: Omit<BibliographyEntry, 'id' | 'createdAt'>) => ActionResult;
  deleteBibliographyEntry: (entryId: string) => ActionResult;

  // Settings & Backup
  updateSettings: (updates: Partial<LibrarySettings>) => ActionResult;
  exportDatabaseJSON: () => string;
  importDatabaseJSON: (jsonText: string) => ActionResult;
  resetToSampleData: () => ActionResult;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const LibraryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<LibraryDatabase>(() => createSeedDatabase());
  const [isStorageReady, setIsStorageReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<SystemUserAccount | null>(null);
  const [isOpacPublicMode, setIsOpacPublicMode] = useState(false);
  const [isSelfServicePublicMode, setIsSelfServicePublicMode] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const saveTimerRef = useRef<number | null>(null);

  const hasSuperadmin = db.users.some((u) => u.role === 'superadmin' && u.status === 'active');

  // Sync active theme & font size attribute to <html>
  useEffect(() => {
    const activeTheme = db.settings.themeId || 'cool-ocean';
    document.documentElement.setAttribute('data-theme', activeTheme);
  }, [db.settings.themeId]);

  useEffect(() => {
    let saved: AppFontSize = 'md';
    try {
      const local = window.localStorage.getItem('bws_font_size');
      if (local === 'sm' || local === 'md' || local === 'lg') saved = local;
    } catch {
      // ignore storage access issues
    }
    const activeFontSize = db.settings.fontSize || saved || 'md';
    document.documentElement.setAttribute('data-font-size', activeFontSize);
  }, [db.settings.fontSize]);

  // Load persisted data from IndexedDB on startup
  useEffect(() => {
    let active = true;
    loadDatabaseFromIDB().then((loaded) => {
      if (!active) return;
      if (loaded) {
        const seed = createSeedDatabase();
        let mergedBooks = Array.isArray(loaded.books) ? loaded.books : seed.books;
        let mergedCopies = Array.isArray(loaded.copies) ? loaded.copies : seed.copies;

        if (!loaded.settings?.seeded50Books) {
          const existingBookIds = new Set(mergedBooks.map((b) => b.id));
          const existingBookTitles = new Set(mergedBooks.map((b) => b.title.trim().toLowerCase()));
          const extraBooks = seed.books.filter(
            (b) => !existingBookIds.has(b.id) && !existingBookTitles.has(b.title.trim().toLowerCase()),
          );
          if (extraBooks.length > 0) {
            mergedBooks = [...mergedBooks, ...extraBooks];
          }

          const allowedBookIds = new Set(mergedBooks.map((b) => b.id));
          const existingCopyIds = new Set(mergedCopies.map((c) => c.id));
          const existingBarcodes = new Set(mergedCopies.map((c) => c.barcode.toUpperCase()));
          const extraCopies = seed.copies.filter(
            (c) =>
              allowedBookIds.has(c.bookId) &&
              !existingCopyIds.has(c.id) &&
              !existingBarcodes.has(c.barcode.toUpperCase()),
          );
          if (extraCopies.length > 0) {
            mergedCopies = [...mergedCopies, ...extraCopies];
          }
        }

        setDb({
          ...loaded,
          books: mergedBooks,
          copies: mergedCopies,
          visitors: Array.isArray(loaded.visitors) ? loaded.visitors : seed.visitors,
          roomBookings: Array.isArray(loaded.roomBookings) ? loaded.roomBookings : seed.roomBookings,
          users: Array.isArray(loaded.users) ? loaded.users : [],
          settings: {
            ...seed.settings,
            ...loaded.settings,
            seeded50Books: true,
            memberCardStyle: loaded.settings?.memberCardStyle ?? 'classic-royal',
            memberCardBg: loaded.settings?.memberCardBg ?? 'clean-ivory',
            memberCardShowPhoto: loaded.settings?.memberCardShowPhoto ?? true,
            availableRooms:
              Array.isArray(loaded.settings?.availableRooms) &&
              loaded.settings.availableRooms.length > 0
                ? loaded.settings.availableRooms
                : [...LIBRARY_ROOMS],
            themeId: loaded.settings?.themeId ?? 'cool-ocean',
            fontSize:
              loaded.settings?.fontSize ??
              (() => {
                try {
                  const local = window.localStorage.getItem('bws_font_size');
                  if (local === 'sm' || local === 'md' || local === 'lg') return local;
                } catch {
                  // ignore
                }
                return 'md';
              })(),
            stampsPerCard: loaded.settings?.stampsPerCard ?? 10,
            stampRewardTitle:
              loaded.settings?.stampRewardTitle ?? 'ของที่ระลึก / เกียรติบัตรยอดนักอ่าน',
            stampRewardTiers:
              Array.isArray(loaded.settings?.stampRewardTiers) &&
              loaded.settings.stampRewardTiers.length > 0
                ? loaded.settings.stampRewardTiers
                : DEFAULT_STAMP_REWARD_TIERS.map((t, idx) =>
                    idx === 0 && loaded.settings?.stampsPerCard && loaded.settings?.stampRewardTitle
                      ? {
                          ...t,
                          stampsRequired: loaded.settings.stampsPerCard,
                          rewardTitle: loaded.settings.stampRewardTitle,
                        }
                      : { ...t },
                  ),
          },
        });
      }
      setIsStorageReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounced background save to IndexedDB
  useEffect(() => {
    if (!isStorageReady) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveDatabaseToIDB(db);
    }, 250);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [db, isStorageReady]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, detail?: string) => {
      const id = genId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, type, title, detail }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const requireAdminOrAbove = useCallback((): ActionResult | null => {
    if (!currentUser || (currentUser.role !== 'superadmin' && currentUser.role !== 'admin')) {
      return { ok: false, message: 'สิทธิ์ไม่เพียงพอ (ต้องเป็นระดับ Admin หรือ Superadmin)' };
    }
    return null;
  }, [currentUser]);

  const requireSuperadmin = useCallback((): ActionResult | null => {
    if (!currentUser || currentUser.role !== 'superadmin') {
      return { ok: false, message: 'ต้องใช้งานด้วยบัญชีระดับ Superadmin เท่านั้น' };
    }
    return null;
  }, [currentUser]);

  // Theme, Font Size & Logo
  const setTheme = useCallback((themeId: ThemeId) => {
    setDb((prev) => ({
      ...prev,
      settings: { ...prev.settings, themeId },
    }));
  }, []);

  const setFontSize = useCallback((fontSize: AppFontSize) => {
    try {
      window.localStorage.setItem('bws_font_size', fontSize);
    } catch {
      // ignore
    }
    document.documentElement.setAttribute('data-font-size', fontSize);
    setDb((prev) => ({
      ...prev,
      settings: { ...prev.settings, fontSize },
    }));
  }, []);

  const updateLogo = useCallback(
    (logoDataUrl: string | undefined) => {
      if (!currentUser || (currentUser.role !== 'superadmin' && currentUser.role !== 'admin')) {
        return;
      }
      setDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, logoDataUrl },
      }));
    },
    [currentUser],
  );

  const updateHeaderBg = useCallback(
    (headerBgDataUrl: string | undefined) => {
      if (!currentUser || (currentUser.role !== 'superadmin' && currentUser.role !== 'admin')) {
        return;
      }
      setDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, headerBgDataUrl },
      }));
    },
    [currentUser],
  );

  const updateVisitorsBg = useCallback((visitorsBgDataUrl: string | undefined) => {
    setDb((prev) => ({
      ...prev,
      settings: { ...prev.settings, visitorsBgDataUrl },
    }));
  }, []);

  const updateSelfServiceBg = useCallback((selfServiceBgDataUrl: string | undefined) => {
    setDb((prev) => ({
      ...prev,
      settings: { ...prev.settings, selfServiceBgDataUrl },
    }));
  }, []);

  const updateCirculationBg = useCallback((circulationBgDataUrl: string | undefined) => {
    setDb((prev) => ({
      ...prev,
      settings: { ...prev.settings, circulationBgDataUrl },
    }));
  }, []);

  // Security & RBAC Auth
  const setupFirstSuperadmin = useCallback(
    async (username: string, displayName: string, password: string): Promise<ActionResult> => {
      if (db.users.some((u) => u.role === 'superadmin')) {
        return { ok: false, message: 'ระบบมีบัญชี Superadmin อยู่แล้ว กรุณาเข้าสู่ระบบตามปกติ' };
      }
      const cleanUser = username.trim();
      if (cleanUser.length < 3) {
        return { ok: false, message: 'ชื่อผู้ใช้ต้องมีความยาวอย่างน้อย 3 ตัวอักษร' };
      }
      if (password.length < 6) {
        return { ok: false, message: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร' };
      }
      const { salt, hash } = await hashPasswordWithSalt(password);
      const now = new Date().toISOString();
      const account: SystemUserAccount = {
        id: genId('usr'),
        username: cleanUser,
        displayName: displayName.trim() || 'ผู้ดูแลระบบสูงสุด',
        role: 'superadmin',
        salt,
        passwordHash: hash,
        status: 'active',
        createdAt: now,
        lastLoginAt: now,
      };
      setDb((prev) => ({ ...prev, users: [account, ...prev.users] }));
      setCurrentUser(account);
      setIsOpacPublicMode(false);
      setIsSelfServicePublicMode(false);
      return { ok: true, message: `สร้างบัญชี Superadmin "${cleanUser}" และเข้าสู่ระบบแล้ว` };
    },
    [db.users],
  );

  const loginAccount = useCallback(
    async (username: string, password: string): Promise<ActionResult> => {
      const cleanUser = username.trim().toLowerCase();
      const found = db.users.find((u) => u.username.toLowerCase() === cleanUser);
      if (!found) {
        return { ok: false, message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
      }
      if (found.status === 'disabled') {
        return { ok: false, message: 'บัญชีผู้ใช้นี้ถูกระงับการใช้งาน กรุณาติดต่อ Superadmin' };
      }
      const matched = await verifyPasswordWithSalt(password, found.salt, found.passwordHash);
      if (!matched) {
        return { ok: false, message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' };
      }
      const now = new Date().toISOString();
      const updatedUser: SystemUserAccount = { ...found, lastLoginAt: now };
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === found.id ? updatedUser : u)),
      }));
      setCurrentUser(updatedUser);
      setIsOpacPublicMode(false);
      setIsSelfServicePublicMode(false);
      return { ok: true, message: `ยินดีต้อนรับ ${updatedUser.displayName}` };
    },
    [db.users],
  );

  const logoutAccount = useCallback(() => {
    setCurrentUser(null);
    setIsOpacPublicMode(false);
    setIsSelfServicePublicMode(false);
  }, []);

  const createSystemUser = useCallback(
    async (input: {
      username: string;
      displayName: string;
      role: SystemUserRole;
      password: string;
    }): Promise<ActionResult> => {
      const denied = requireSuperadmin();
      if (denied) return denied;

      const cleanUser = input.username.trim();
      if (cleanUser.length < 3) {
        return { ok: false, message: 'ชื่อผู้ใช้ต้องมีอย่างน้อย 3 ตัวอักษร' };
      }
      if (input.password.length < 6) {
        return { ok: false, message: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' };
      }
      if (db.users.some((u) => u.username.toLowerCase() === cleanUser.toLowerCase())) {
        return { ok: false, message: `ชื่อผู้ใช้ "${cleanUser}" ถูกใช้แล้ว` };
      }
      const { salt, hash } = await hashPasswordWithSalt(input.password);
      const newUser: SystemUserAccount = {
        id: genId('usr'),
        username: cleanUser,
        displayName: input.displayName.trim() || cleanUser,
        role: input.role,
        salt,
        passwordHash: hash,
        status: 'active',
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({ ...prev, users: [...prev.users, newUser] }));
      return { ok: true, message: `เพิ่มบัญชีผู้ใช้ ${cleanUser} (${input.role}) เรียบร้อย` };
    },
    [db.users, requireSuperadmin],
  );

  const updateSystemUser = useCallback(
    (
      userId: string,
      updates: Partial<Pick<SystemUserAccount, 'displayName' | 'role' | 'status'>>,
    ): ActionResult => {
      const denied = requireSuperadmin();
      if (denied) return denied;

      if (currentUser?.id === userId && updates.status === 'disabled') {
        return { ok: false, message: 'ไม่สามารถระงับบัญชี Superadmin ที่กำลังใช้งานอยู่ได้' };
      }
      if (currentUser?.id === userId && updates.role && updates.role !== 'superadmin') {
        return { ok: false, message: 'ไม่สามารถลดระดับสิทธิ์บัญชีตนเองที่กำลังใช้งานอยู่ได้' };
      }

      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === userId ? { ...u, ...updates } : u)),
      }));
      return { ok: true, message: 'อัปเดตสิทธิ์ผู้ใช้งานเรียบร้อย' };
    },
    [currentUser?.id, requireSuperadmin],
  );

  const resetSystemUserPassword = useCallback(
    async (userId: string, newPassword: string): Promise<ActionResult> => {
      const denied = requireSuperadmin();
      if (denied) return denied;
      if (newPassword.length < 6) {
        return { ok: false, message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' };
      }
      const { salt, hash } = await hashPasswordWithSalt(newPassword);
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === userId ? { ...u, salt, passwordHash: hash } : u,
        ),
      }));
      return { ok: true, message: 'ตั้งรหัสผ่านใหม่เรียบร้อย' };
    },
    [requireSuperadmin],
  );

  const deleteSystemUser = useCallback(
    (userId: string): ActionResult => {
      const denied = requireSuperadmin();
      if (denied) return denied;
      if (currentUser?.id === userId) {
        return { ok: false, message: 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้' };
      }
      setDb((prev) => ({
        ...prev,
        users: prev.users.filter((u) => u.id !== userId),
      }));
      return { ok: true, message: 'ลบบัญชีผู้ใช้งานแล้ว' };
    },
    [currentUser?.id, requireSuperadmin],
  );

  const performCheckoutCore = useCallback(
    (memberCodeOrId: string, copyBarcodeOrId: string) => {
      const mKey = memberCodeOrId.trim().toUpperCase();
      const cKey = copyBarcodeOrId.trim().toUpperCase();

      const member = db.members.find(
        (m) => m.id === memberCodeOrId || m.memberCode.toUpperCase() === mKey,
      );
      if (!member) {
        return { ok: false, message: 'ไม่พบข้อมูลสมาชิก กรุณาตรวจสอบรหัสสมาชิกหรือบาร์โค้ด' };
      }
      if (member.status === 'suspended') {
        return { ok: false, message: `สมาชิก ${member.prefix}${member.firstName} ถูกระงับสิทธิ์การยืมชั่วคราว` };
      }

      const unpaidFines = db.fines.filter((f) => f.memberId === member.id && f.status === 'unpaid');
      if (unpaidFines.length > 0) {
        const totalUnpaid = unpaidFines.reduce((sum, f) => sum + (f.amount - f.paidAmount), 0);
        return {
          ok: false,
          message: `สมาชิกมียอดค่าปรับค้างชำระ ฿${totalUnpaid} กรุณาชำระค่าปรับก่อนทำรายการยืมใหม่`,
        };
      }

      const activeLoans = db.loans.filter((l) => l.memberId === member.id && l.status === 'active');
      const maxBooks =
        member.role === 'teacher' ? db.settings.teacherMaxBooks : db.settings.studentMaxBooks;
      if (activeLoans.length >= maxBooks) {
        return {
          ok: false,
          message: `สมาชิกยืมหนังสือครบโควตาสูงสุดแล้ว (${activeLoans.length}/${maxBooks} เล่ม)`,
        };
      }

      const copy = db.copies.find(
        (c) =>
          c.id === copyBarcodeOrId ||
          c.barcode.toUpperCase() === cKey ||
          c.accessionNo.toUpperCase() === cKey,
      );
      if (!copy) {
        return { ok: false, message: `ไม่พบบาร์โค้ดหนังสือ "${copyBarcodeOrId}" ในทะเบียน` };
      }

      const book = db.books.find((b) => b.id === copy.bookId);
      if (!book) {
        return { ok: false, message: 'ไม่พบข้อมูลบรรณานุกรมของหนังสือเล่มนี้' };
      }

      if (copy.status === 'borrowed') {
        return { ok: false, message: `หนังสือ "${book.title}" (${copy.barcode}) กำลังถูกยืมอยู่` };
      }
      if (copy.status === 'damaged' || copy.status === 'lost') {
        return {
          ok: false,
          message: `หนังสือเล่มนี้อยู่ในสถานะ "${copy.status === 'damaged' ? 'ชำรุด' : 'สูญหาย'}" ไม่สามารถให้ยืมได้`,
        };
      }

      const readyHoldForCopy = db.reservations.find(
        (r) => r.status === 'ready' && (r.copyId === copy.id || r.bookId === book.id),
      );
      if (copy.status === 'reserved' && readyHoldForCopy && readyHoldForCopy.memberId !== member.id) {
        const holdMember = db.members.find((m) => m.id === readyHoldForCopy.memberId);
        return {
          ok: false,
          message: `เล่มนี้ติดคิวจองสำหรับ ${holdMember ? `${holdMember.prefix}${holdMember.firstName} ${holdMember.lastName}` : 'สมาชิกท่านอื่น'}`,
        };
      }

      const loanDays =
        member.role === 'teacher' ? db.settings.teacherLoanDays : db.settings.studentLoanDays;
      const today = getTodayISO();
      const dueDate = addDays(today, loanDays);

      const newLoan: LoanTransaction = {
        id: genId('ln'),
        memberId: member.id,
        copyId: copy.id,
        bookId: book.id,
        borrowedAt: new Date().toISOString(),
        dueDate,
        renewCount: 0,
        status: 'active',
      };

      const currentMemberLoansCount = db.loans.filter((l) => l.memberId === member.id).length;
      const currentStampsEarned = Math.max(member.stampsEarned ?? 0, currentMemberLoansCount);
      const nextStampsTotal = currentStampsEarned + 1;

      setDb((prev) => ({
        ...prev,
        copies: prev.copies.map((c) => (c.id === copy.id ? { ...c, status: 'borrowed' } : c)),
        loans: [newLoan, ...prev.loans],
        members: prev.members.map((m) => {
          if (m.id !== member.id) return m;
          const prevEarned = Math.max(
            m.stampsEarned ?? 0,
            prev.loans.filter((l) => l.memberId === m.id).length,
          );
          return { ...m, stampsEarned: prevEarned + 1 };
        }),
        reservations: prev.reservations.map((r) => {
          if (
            (r.status === 'ready' || r.status === 'waiting') &&
            r.memberId === member.id &&
            r.bookId === book.id
          ) {
            return { ...r, status: 'fulfilled', copyId: copy.id };
          }
          return r;
        }),
      }));

      return {
        ok: true,
        message: `บันทึกการยืม "${book.title}" สำเร็จ (+1 แสตมป์สะสม)`,
        loan: newLoan,
        book,
        copy,
        newStampsTotal: nextStampsTotal,
        memberId: member.id,
      };
    },
    [db],
  );

  const checkoutBook = useCallback(
    (memberCodeOrId: string, copyBarcodeOrId: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      return performCheckoutCore(memberCodeOrId, copyBarcodeOrId);
    },
    [performCheckoutCore, requireAdminOrAbove],
  );

  const selfCheckoutBook = useCallback(
    (memberCodeOrId: string, copyBarcodeOrId: string) => {
      return performCheckoutCore(memberCodeOrId, copyBarcodeOrId);
    },
    [performCheckoutCore],
  );

  const performReturnCore = useCallback(
    (copyBarcodeOrId: string) => {
      const cKey = copyBarcodeOrId.trim().toUpperCase();
      const copy = db.copies.find(
        (c) =>
          c.id === copyBarcodeOrId ||
          c.barcode.toUpperCase() === cKey ||
          c.accessionNo.toUpperCase() === cKey,
      );
      if (!copy) {
        return { ok: false, message: `ไม่พบบาร์โค้ดหนังสือ "${copyBarcodeOrId}" ในระบบ` };
      }

      const activeLoan = db.loans.find((l) => l.copyId === copy.id && l.status === 'active');
      if (!activeLoan) {
        return { ok: false, message: `หนังสือรหัส ${copy.barcode} ไม่ได้อยู่ในสถานะกำลังถูกยืม` };
      }

      const book = db.books.find((b) => b.id === copy.bookId);
      const rawOverdueDays = getOverdueDays(activeLoan.dueDate);
      const chargeableDays = Math.max(0, rawOverdueDays - db.settings.graceDays);
      const fineAmount = chargeableDays * db.settings.finePerDay;

      let createdFine: FineRecord | undefined;
      if (fineAmount > 0) {
        createdFine = {
          id: genId('fn'),
          loanId: activeLoan.id,
          memberId: activeLoan.memberId,
          copyId: copy.id,
          bookTitle: book?.title ?? copy.barcode,
          overdueDays: rawOverdueDays,
          amount: fineAmount,
          paidAmount: 0,
          status: 'unpaid',
          createdAt: new Date().toISOString(),
          note: `ส่งคืนเกินกำหนด ${rawOverdueDays} วัน`,
        };
      }

      const waitingReservations = db.reservations
        .filter((r) => r.bookId === copy.bookId && r.status === 'waiting')
        .sort((a, b) => a.requestedAt.localeCompare(b.requestedAt));
      const nextHold = waitingReservations[0];
      const nextHoldMember = nextHold
        ? db.members.find((m) => m.id === nextHold.memberId)
        : undefined;

      const nextCopyStatus: BookCopyStatus = nextHold ? 'reserved' : 'available';
      const today = getTodayISO();
      const holdExpiresAt = addDays(today, db.settings.holdExpiryDays);

      setDb((prev) => ({
        ...prev,
        copies: prev.copies.map((c) => (c.id === copy.id ? { ...c, status: nextCopyStatus } : c)),
        loans: prev.loans.map((l) =>
          l.id === activeLoan.id
            ? { ...l, status: 'returned', returnedAt: new Date().toISOString() }
            : l,
        ),
        fines: createdFine ? [createdFine, ...prev.fines] : prev.fines,
        reservations: nextHold
          ? prev.reservations.map((r) =>
              r.id === nextHold.id
                ? {
                    ...r,
                    status: 'ready',
                    copyId: copy.id,
                    readyAt: new Date().toISOString(),
                    expiresAt: holdExpiresAt,
                  }
                : r,
            )
          : prev.reservations,
      }));

      return {
        ok: true,
        message: `รับคืน "${book?.title ?? copy.barcode}" สำเร็จ`,
        loan: activeLoan,
        fine: createdFine,
        readyReservation:
          nextHold && nextHoldMember && book
            ? { reservation: nextHold, member: nextHoldMember, book }
            : undefined,
      };
    },
    [db],
  );

  const returnBook = useCallback(
    (copyBarcodeOrId: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      return performReturnCore(copyBarcodeOrId);
    },
    [performReturnCore, requireAdminOrAbove],
  );

  const selfReturnBook = useCallback(
    (copyBarcodeOrId: string) => {
      return performReturnCore(copyBarcodeOrId);
    },
    [performReturnCore],
  );

  const renewLoan = useCallback(
    (loanId: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;

      const loan = db.loans.find((l) => l.id === loanId && l.status === 'active');
      if (!loan) return { ok: false, message: 'ไม่พบรายการยืมที่กำลังใช้งาน' };

      if (loan.renewCount >= db.settings.maxRenewals) {
        return {
          ok: false,
          message: `รายการนี้ต่ออายุครบสิทธิ์สูงสุด (${db.settings.maxRenewals} ครั้ง) แล้ว`,
        };
      }

      const waitingHold = db.reservations.find(
        (r) => r.bookId === loan.bookId && r.status === 'waiting',
      );
      if (waitingHold) {
        return {
          ok: false,
          message: 'ไม่สามารถต่ออายุได้ เนื่องจากมีสมาชิกท่านอื่นจองหนังสือเรื่องนี้รออยู่',
        };
      }

      const overdueDays = getOverdueDays(loan.dueDate);
      if (overdueDays > 0) {
        return {
          ok: false,
          message: 'หนังสือเกินกำหนดส่งแล้ว กรุณารับคืนและชำระค่าปรับก่อนทำรายการใหม่',
        };
      }

      const member = db.members.find((m) => m.id === loan.memberId);
      const extendDays =
        member?.role === 'teacher' ? db.settings.teacherLoanDays : db.settings.studentLoanDays;
      const newDueDate = addDays(loan.dueDate, extendDays);

      setDb((prev) => ({
        ...prev,
        loans: prev.loans.map((l) =>
          l.id === loanId ? { ...l, dueDate: newDueDate, renewCount: l.renewCount + 1 } : l,
        ),
      }));

      return { ok: true, message: `ต่ออายุการยืมสำเร็จ กำหนดส่งใหม่คือ ${newDueDate}` };
    },
    [db, requireAdminOrAbove],
  );

  // Visitor Counter (Allowed for all authenticated roles: superadmin, admin, user)
  const logVisitor = useCallback(
    (input: {
      memberCodeOrId?: string;
      visitorName?: string;
      role?: 'student' | 'teacher' | 'guest';
      classroom?: string;
      purpose: VisitPurpose;
      count?: number;
    }) => {
      const today = getTodayISO();
      const nowISO = new Date().toISOString();

      if (input.memberCodeOrId && input.memberCodeOrId.trim()) {
        const key = input.memberCodeOrId.trim().toUpperCase();
        const member = db.members.find(
          (m) => m.id === input.memberCodeOrId || m.memberCode.toUpperCase() === key,
        );
        if (!member) {
          return { ok: false, message: `ไม่พบรหัสสมาชิก "${input.memberCodeOrId}" ในระบบ` };
        }
        const log: VisitorLog = {
          id: genId('vs'),
          timestamp: nowISO,
          date: today,
          memberId: member.id,
          memberCode: member.memberCode,
          visitorName: `${member.prefix}${member.firstName} ${member.lastName}`,
          role: member.role,
          classroom: member.classroom,
          purpose: input.purpose,
          count: Math.max(1, input.count ?? 1),
        };
        setDb((prev) => ({ ...prev, visitors: [log, ...prev.visitors] }));
        return {
          ok: true,
          message: `บันทึกเข้าใช้บริการ: ${log.visitorName} (${log.classroom})`,
          log,
        };
      }

      const log: VisitorLog = {
        id: genId('vs'),
        timestamp: nowISO,
        date: today,
        visitorName: input.visitorName?.trim() || 'ผู้เข้าใช้บริการทั่วไป',
        role: input.role ?? 'student',
        classroom: input.classroom?.trim() || 'ทั่วไป',
        purpose: input.purpose,
        count: Math.max(1, input.count ?? 1),
      };
      setDb((prev) => ({ ...prev, visitors: [log, ...prev.visitors] }));
      return {
        ok: true,
        message: `บันทึกผู้เข้าใช้บริการ ${log.count} คน (${log.visitorName})`,
        log,
      };
    },
    [db.members],
  );

  const deleteVisitorLog = useCallback(
    (logId: string) => {
      if (!currentUser || (currentUser.role !== 'superadmin' && currentUser.role !== 'admin')) {
        return;
      }
      setDb((prev) => ({
        ...prev,
        visitors: prev.visitors.filter((v) => v.id !== logId),
      }));
    },
    [currentUser],
  );

  // Classroom / Library Room Booking (Allowed for superadmin, admin, and user/teacher)
  const createRoomBooking = useCallback(
    (input: Omit<RoomBooking, 'id' | 'status' | 'createdAt'>) => {
      if (!currentUser) {
        return { ok: false, message: 'กรุณาเข้าสู่ระบบก่อนทำการจองห้องเรียน' };
      }
      if (
        !input.roomName.trim() ||
        !input.bookingDate.trim() ||
        !input.periodLabel.trim() ||
        !input.teacherName.trim() ||
        !input.classroom.trim() ||
        !input.subject.trim()
      ) {
        return { ok: false, message: 'กรุณากรอกข้อมูลห้อง วันที่ คาบเรียน ครูผู้สอน ระดับชั้น และวิชาให้ครบถ้วน' };
      }

      const conflict = db.roomBookings.find(
        (b) =>
          b.status === 'confirmed' &&
          b.roomName === input.roomName &&
          b.bookingDate === input.bookingDate &&
          b.periodLabel === input.periodLabel,
      );
      if (conflict) {
        return {
          ok: false,
          message: `${input.roomName} ใน${input.periodLabel} ถูกจองแล้วโดย ${conflict.teacherName} (${conflict.classroom})`,
        };
      }

      const booking: RoomBooking = {
        ...input,
        id: genId('rb'),
        status: 'confirmed',
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({ ...prev, roomBookings: [booking, ...prev.roomBookings] }));
      return {
        ok: true,
        message: `จอง ${booking.roomName} (${booking.periodLabel}) เรียบร้อยแล้ว`,
        booking,
      };
    },
    [currentUser, db.roomBookings],
  );

  const updateRoomBookingStatus = useCallback(
    (bookingId: string, status: RoomBookingStatus) => {
      if (!currentUser) {
        return { ok: false, message: 'กรุณาเข้าสู่ระบบ' };
      }
      setDb((prev) => ({
        ...prev,
        roomBookings: prev.roomBookings.map((b) => (b.id === bookingId ? { ...b, status } : b)),
      }));
      return {
        ok: true,
        message:
          status === 'completed'
            ? 'บันทึกการใช้ห้องเรียนเสร็จสิ้นแล้ว'
            : status === 'cancelled'
              ? 'ยกเลิกการจองห้องเรียนแล้ว'
              : 'อัปเดตสถานะการจองแล้ว',
      };
    },
    [currentUser],
  );

  const deleteRoomBooking = useCallback(
    (bookingId: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      setDb((prev) => ({
        ...prev,
        roomBookings: prev.roomBookings.filter((b) => b.id !== bookingId),
      }));
      return { ok: true, message: 'ลบรายการจองห้องเรียนแล้ว' };
    },
    [requireAdminOrAbove],
  );

  const addLibraryRoom = useCallback(
    (roomName: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      const clean = roomName.trim();
      if (!clean) {
        return { ok: false, message: 'กรุณาระบุชื่อห้องหรือพื้นที่ให้บริการ' };
      }
      const currentRooms =
        db.settings.availableRooms && db.settings.availableRooms.length > 0
          ? db.settings.availableRooms
          : [...LIBRARY_ROOMS];
      if (currentRooms.some((r) => r.toLowerCase() === clean.toLowerCase())) {
        return { ok: false, message: `มีห้อง "${clean}" อยู่ในระบบแล้ว` };
      }
      setDb((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          availableRooms: [...currentRooms, clean],
        },
      }));
      return { ok: true, message: `เพิ่มห้อง "${clean}" ในรายการจองเรียบร้อยแล้ว` };
    },
    [db.settings.availableRooms, requireAdminOrAbove],
  );

  const removeLibraryRoom = useCallback(
    (roomName: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      const currentRooms =
        db.settings.availableRooms && db.settings.availableRooms.length > 0
          ? db.settings.availableRooms
          : [...LIBRARY_ROOMS];
      if (currentRooms.length <= 1) {
        return { ok: false, message: 'ต้องมีห้องให้บริการอย่างน้อย 1 ห้องในระบบ' };
      }
      setDb((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          availableRooms: currentRooms.filter((r) => r !== roomName),
        },
      }));
      return { ok: true, message: `นำห้อง "${roomName}" ออกจากรายการจองแล้ว` };
    },
    [db.settings.availableRooms, requireAdminOrAbove],
  );

  const addBookWithCopies = useCallback(
    (
      bookData: Omit<BookTitle, 'id' | 'addedAt'>,
      copyBarcodes: { barcode: string; accessionNo: string }[],
    ) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;

      if (!bookData.title.trim()) {
        return { ok: false, message: 'กรุณาระบุชื่อหนังสือ' };
      }
      if (copyBarcodes.length === 0) {
        return { ok: false, message: 'กรุณาระบุบาร์โค้ดตัวเล่มอย่างน้อย 1 เล่ม' };
      }

      const existingBarcodes = new Set(db.copies.map((c) => c.barcode.toUpperCase()));
      for (const item of copyBarcodes) {
        if (!item.barcode.trim()) {
          return { ok: false, message: 'พบบาร์โค้ดตัวเล่มที่ว่างเปล่า' };
        }
        if (existingBarcodes.has(item.barcode.trim().toUpperCase())) {
          return { ok: false, message: `บาร์โค้ด ${item.barcode} มีอยู่ในระบบแล้ว` };
        }
      }

      const bookId = genId('bk');
      const today = getTodayISO();
      const newBook: BookTitle = {
        ...bookData,
        id: bookId,
        addedAt: today,
      };

      const newCopies: BookCopy[] = copyBarcodes.map((item) => ({
        id: genId('cp'),
        bookId,
        barcode: item.barcode.trim(),
        accessionNo: item.accessionNo.trim() || item.barcode.trim(),
        status: 'available',
        addedAt: today,
      }));

      setDb((prev) => ({
        ...prev,
        books: [newBook, ...prev.books],
        copies: [...newCopies, ...prev.copies],
      }));

      return { ok: true, message: `เพิ่มหนังสือ "${newBook.title}" จำนวน ${newCopies.length} เล่มเรียบร้อย` };
    },
    [db.copies, requireAdminOrAbove],
  );

  const bulkImportBooks = useCallback(
    (newBooks: BookTitle[], newCopies: BookCopy[]) => {
      if (!currentUser || (currentUser.role !== 'superadmin' && currentUser.role !== 'admin')) {
        return;
      }
      setDb((prev) => ({
        ...prev,
        books: [...newBooks, ...prev.books],
        copies: [...newCopies, ...prev.copies],
      }));
    },
    [currentUser],
  );

  const updateBook = useCallback(
    (bookId: string, updates: Partial<BookTitle>) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      setDb((prev) => ({
        ...prev,
        books: prev.books.map((b) => (b.id === bookId ? { ...b, ...updates } : b)),
      }));
      return { ok: true, message: 'อัปเดตข้อมูลหนังสือเรียบร้อย' };
    },
    [requireAdminOrAbove],
  );

  const deleteBook = useCallback(
    (bookId: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      const hasActiveLoan = db.loans.some((l) => l.bookId === bookId && l.status === 'active');
      if (hasActiveLoan) {
        return { ok: false, message: 'ไม่สามารถลบได้ เนื่องจากยังมีตัวเล่มถูกยืมอยู่ในขณะนี้' };
      }
      setDb((prev) => ({
        ...prev,
        books: prev.books.filter((b) => b.id !== bookId),
        copies: prev.copies.filter((c) => c.bookId !== bookId),
        reservations: prev.reservations.filter((r) => r.bookId !== bookId),
      }));
      return { ok: true, message: 'ลบรายการหนังสือออกจากทะเบียนแล้ว' };
    },
    [db.loans, requireAdminOrAbove],
  );

  const addCopyToBook = useCallback(
    (bookId: string, barcode: string, accessionNo: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      const cleanBarcode = barcode.trim();
      if (!cleanBarcode) return { ok: false, message: 'กรุณาระบุบาร์โค้ดตัวเล่ม' };
      const dup = db.copies.some((c) => c.barcode.toUpperCase() === cleanBarcode.toUpperCase());
      if (dup) return { ok: false, message: `บาร์โค้ด ${cleanBarcode} ซ้ำกับที่มีอยู่ในระบบ` };

      const newCopy: BookCopy = {
        id: genId('cp'),
        bookId,
        barcode: cleanBarcode,
        accessionNo: accessionNo.trim() || cleanBarcode,
        status: 'available',
        addedAt: getTodayISO(),
      };
      setDb((prev) => ({ ...prev, copies: [...prev.copies, newCopy] }));
      return { ok: true, message: `เพิ่มเล่มทะเบียน ${cleanBarcode} สำเร็จ` };
    },
    [db.copies, requireAdminOrAbove],
  );

  const addCopiesBatchToBook = useCallback(
    (bookId: string, items: { barcode: string; accessionNo: string }[]) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      const existing = new Set(db.copies.map((c) => c.barcode.toUpperCase()));
      const today = getTodayISO();
      const created: BookCopy[] = [];
      for (const item of items) {
        const bc = item.barcode.trim();
        if (!bc || existing.has(bc.toUpperCase())) continue;
        existing.add(bc.toUpperCase());
        created.push({
          id: genId('cp'),
          bookId,
          barcode: bc,
          accessionNo: item.accessionNo.trim() || bc,
          status: 'available',
          addedAt: today,
        });
      }
      if (created.length === 0) {
        return { ok: false, message: 'บาร์โค้ดทั้งหมดซ้ำกับที่มีอยู่ในระบบแล้ว' };
      }
      setDb((prev) => ({ ...prev, copies: [...prev.copies, ...created] }));
      return { ok: true, message: `เพิ่มตัวเล่มบาร์โค้ดใหม่ ${created.length} เล่มเรียบร้อย` };
    },
    [db.copies, requireAdminOrAbove],
  );

  const updateCopyStatus = useCallback(
    (copyId: string, status: BookCopyStatus, conditionNote?: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      const hasActiveLoan = db.loans.some((l) => l.copyId === copyId && l.status === 'active');
      if (hasActiveLoan && status !== 'borrowed') {
        return { ok: false, message: 'กรุณารับคืนหนังสือก่อนเปลี่ยนสถานะตัวเล่ม' };
      }
      setDb((prev) => ({
        ...prev,
        copies: prev.copies.map((c) =>
          c.id === copyId ? { ...c, status, conditionNote } : c,
        ),
      }));
      return { ok: true, message: 'อัปเดตสถานะตัวเล่มแล้ว' };
    },
    [db.loans, requireAdminOrAbove],
  );

  const deleteCopy = useCallback(
    (copyId: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      const hasActiveLoan = db.loans.some((l) => l.copyId === copyId && l.status === 'active');
      if (hasActiveLoan) {
        return { ok: false, message: 'ไม่สามารถลบตัวเล่มที่กำลังถูกยืมอยู่ได้' };
      }
      setDb((prev) => ({
        ...prev,
        copies: prev.copies.filter((c) => c.id !== copyId),
      }));
      return { ok: true, message: 'ลบตัวเล่มเรียบร้อย' };
    },
    [db.loans, requireAdminOrAbove],
  );

  const addMember = useCallback(
    (memberData: Omit<Member, 'id' | 'joinedAt'>) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      const code = memberData.memberCode.trim();
      if (!code || !memberData.firstName.trim()) {
        return { ok: false, message: 'กรุณาระบุรหัสสมาชิกและชื่อให้ครบถ้วน' };
      }
      if (db.members.some((m) => m.memberCode.toUpperCase() === code.toUpperCase())) {
        return { ok: false, message: `รหัสสมาชิก ${code} มีอยู่ในระบบแล้ว` };
      }
      const newMember: Member = {
        ...memberData,
        memberCode: code,
        id: genId('mb'),
        joinedAt: getTodayISO(),
      };
      setDb((prev) => ({ ...prev, members: [newMember, ...prev.members] }));
      return { ok: true, message: `ลงทะเบียนสมาชิก ${newMember.prefix}${newMember.firstName} สำเร็จ` };
    },
    [db.members, requireAdminOrAbove],
  );

  const updateMember = useCallback(
    (memberId: string, updates: Partial<Member>) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      setDb((prev) => ({
        ...prev,
        members: prev.members.map((m) => (m.id === memberId ? { ...m, ...updates } : m)),
      }));
      return { ok: true, message: 'บันทึกข้อมูลสมาชิกเรียบร้อย' };
    },
    [requireAdminOrAbove],
  );

  const deleteMember = useCallback(
    (memberId: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      const activeLoan = db.loans.some((l) => l.memberId === memberId && l.status === 'active');
      if (activeLoan) {
        return { ok: false, message: 'ไม่สามารถลบสมาชิกที่ยังมีหนังสือค้างส่งได้' };
      }
      setDb((prev) => ({
        ...prev,
        members: prev.members.filter((m) => m.id !== memberId),
        reservations: prev.reservations.filter((r) => r.memberId !== memberId),
      }));
      return { ok: true, message: 'ลบรายชื่อสมาชิกแล้ว' };
    },
    [db.loans, requireAdminOrAbove],
  );

  const importMembersBatch = useCallback(
    (
      incoming: Omit<Member, 'id' | 'joinedAt'>[],
      options?: { updateExisting?: boolean },
    ): ActionResult => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      if (!incoming || incoming.length === 0) {
        return {
          ok: false,
          message: 'ไม่พบรายชื่อสมาชิกที่นำเข้าได้ กรุณาตรวจสอบรูปแบบรหัสสมาชิกและชื่อ',
        };
      }

      const updateExisting = Boolean(options?.updateExisting);
      const existingByCode = new Map<string, Member>(
        db.members.map((m) => [m.memberCode.toUpperCase(), m]),
      );
      const seenIncomingCodes = new Set<string>();
      const today = getTodayISO();

      const validNew: Member[] = [];
      const updatesByCode = new Map<string, Omit<Member, 'id' | 'joinedAt'>>();
      let skippedDuplicates = 0;
      let skippedIncomplete = 0;

      for (const m of incoming) {
        const code = m.memberCode.trim();
        const first = m.firstName.trim();
        if (!code || !first) {
          skippedIncomplete++;
          continue;
        }
        const upperCode = code.toUpperCase();
        if (seenIncomingCodes.has(upperCode)) {
          skippedDuplicates++;
          continue;
        }
        seenIncomingCodes.add(upperCode);

        if (existingByCode.has(upperCode)) {
          if (updateExisting) {
            updatesByCode.set(upperCode, { ...m, memberCode: code, firstName: first });
          } else {
            skippedDuplicates++;
          }
          continue;
        }

        validNew.push({
          ...m,
          memberCode: code,
          firstName: first,
          id: genId('mb'),
          joinedAt: today,
        });
      }

      if (validNew.length === 0 && updatesByCode.size === 0) {
        if (skippedDuplicates > 0) {
          return {
            ok: false,
            message: `รหัสสมาชิกซ้ำกับที่มีอยู่แล้วทั้งหมด (${skippedDuplicates} รายการ) — หากต้องการอัปเดตข้อมูลเดิม ให้ติ๊ก "อัปเดตข้อมูลหากรหัสสมาชิกซ้ำ"`,
          };
        }
        return {
          ok: false,
          message: 'ไม่พบรายชื่อใหม่ที่นำเข้าได้ (กรุณาตรวจสอบรหัสสมาชิกและชื่อในแต่ละแถว)',
        };
      }

      setDb((prev) => {
        const nextExisting =
          updatesByCode.size > 0
            ? prev.members.map((existing) => {
                const patch = updatesByCode.get(existing.memberCode.toUpperCase());
                if (!patch) return existing;
                return {
                  ...existing,
                  prefix: patch.prefix || existing.prefix,
                  firstName: patch.firstName || existing.firstName,
                  lastName: patch.lastName || existing.lastName,
                  role: patch.role || existing.role,
                  classroom: patch.classroom && patch.classroom !== '-' ? patch.classroom : existing.classroom,
                  phone: patch.phone || existing.phone,
                  email: patch.email || existing.email,
                  status: patch.status || existing.status,
                };
              })
            : prev.members;
        return { ...prev, members: [...validNew, ...nextExisting] };
      });

      const parts: string[] = [];
      if (validNew.length > 0) parts.push(`นำเข้าใหม่ ${validNew.length.toLocaleString('th-TH')} รายการ`);
      if (updatesByCode.size > 0) parts.push(`อัปเดตข้อมูลเดิม ${updatesByCode.size.toLocaleString('th-TH')} รายการ`);
      if (skippedDuplicates > 0) parts.push(`ข้ามรหัสซ้ำ ${skippedDuplicates.toLocaleString('th-TH')} รายการ`);
      if (skippedIncomplete > 0) parts.push(`ข้อมูลไม่ครบ ${skippedIncomplete.toLocaleString('th-TH')} รายการ`);

      return {
        ok: true,
        message: parts.join(' · '),
      };
    },
    [db.members, requireAdminOrAbove],
  );

  const redeemMemberStamps = useCallback(
    (memberId: string, stampsToRedeem?: number, rewardName?: string): ActionResult => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;

      const member = db.members.find((m) => m.id === memberId);
      if (!member) {
        return { ok: false, message: 'ไม่พบข้อมูลสมาชิก' };
      }

      const cost = Math.max(1, stampsToRedeem ?? db.settings.stampsPerCard ?? 10);
      const totalLoans = db.loans.filter((l) => l.memberId === member.id).length;
      const earned = Math.max(member.stampsEarned ?? 0, totalLoans);
      const redeemed = member.stampsRedeemed ?? 0;
      const available = Math.max(0, earned - redeemed);

      if (available < cost) {
        return {
          ok: false,
          message: `แสตมป์คงเหลือไม่เพียงพอ (มี ${available} ดวง · ต้องใช้ ${cost} ดวง)`,
        };
      }

      const title =
        rewardName?.trim() ||
        db.settings.stampRewardTitle ||
        'ของที่ระลึก / เกียรติบัตรยอดนักอ่าน';
      const record: StampRedemptionRecord = {
        id: genId('st'),
        rewardName: title,
        stampsUsed: cost,
        redeemedAt: new Date().toISOString(),
      };

      setDb((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                stampsEarned: Math.max(
                  m.stampsEarned ?? 0,
                  prev.loans.filter((l) => l.memberId === m.id).length,
                ),
                stampsRedeemed: (m.stampsRedeemed ?? 0) + cost,
                stampRedemptions: [record, ...(m.stampRedemptions ?? [])],
              }
            : m,
        ),
      }));

      return {
        ok: true,
        message: `แลกรางวัล "${title}" สำเร็จ (ใช้แสตมป์ ${cost} ดวง)`,
      };
    },
    [db.loans, db.members, db.settings.stampRewardTitle, db.settings.stampsPerCard, requireAdminOrAbove],
  );

  const payFine = useCallback(
    (fineId: string, amount?: number, note?: string, settleFull?: boolean) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      setDb((prev) => ({
        ...prev,
        fines: prev.fines.map((f) => {
          if (f.id !== fineId) return f;
          const remaining = Math.max(0, f.amount - f.paidAmount);
          const payVal = amount !== undefined ? Math.max(0, amount) : remaining;
          const newPaid = Math.min(f.amount, f.paidAmount + payVal);
          const isFullyPaid = Boolean(settleFull) || newPaid >= f.amount;
          const trimmedNote = note?.trim();
          const autoDiscountNote =
            isFullyPaid && newPaid < f.amount
              ? `ปรับจริง ${newPaid.toLocaleString('th-TH')} บาท (จากยอดเต็ม ${f.amount.toLocaleString('th-TH')} บาท)${trimmedNote ? ` · ${trimmedNote}` : ''}`
              : trimmedNote || f.note;
          return {
            ...f,
            paidAmount: newPaid,
            status: isFullyPaid ? 'paid' : 'unpaid',
            resolvedAt: isFullyPaid ? new Date().toISOString() : f.resolvedAt,
            note: autoDiscountNote,
          };
        }),
      }));
      return { ok: true, message: 'บันทึกรับชำระค่าปรับเรียบร้อย' };
    },
    [requireAdminOrAbove],
  );

  const waiveFine = useCallback(
    (fineId: string, note: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      setDb((prev) => ({
        ...prev,
        fines: prev.fines.map((f) =>
          f.id === fineId
            ? {
                ...f,
                status: 'waived',
                resolvedAt: new Date().toISOString(),
                note: note.trim() || 'ยกเว้นค่าปรับโดยบรรณารักษ์',
              }
            : f,
        ),
      }));
      return { ok: true, message: 'ยกเว้นค่าปรับเรียบร้อย' };
    },
    [requireAdminOrAbove],
  );

  const recordOverdueReminder = useCallback((memberId: string) => {
    const now = new Date().toISOString();
    setDb((prev) => ({
      ...prev,
      loans: prev.loans.map((l) =>
        l.memberId === memberId && l.status === 'active' && getOverdueDays(l.dueDate) > 0
          ? {
              ...l,
              lastRemindedAt: now,
              reminderCount: (l.reminderCount ?? 0) + 1,
            }
          : l,
      ),
    }));
  }, []);

  const addBibliographyEntry = useCallback(
    (entry: Omit<BibliographyEntry, 'id' | 'createdAt'>) => {
      const newEntry: BibliographyEntry = {
        ...entry,
        id: genId('bib'),
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({
        ...prev,
        bibliographies: [newEntry, ...(prev.bibliographies ?? [])],
      }));
      return { ok: true, message: 'บันทึกรายการบรรณานุกรมเรียบร้อย' };
    },
    [],
  );

  const deleteBibliographyEntry = useCallback((entryId: string) => {
    setDb((prev) => ({
      ...prev,
      bibliographies: (prev.bibliographies ?? []).filter((b) => b.id !== entryId),
    }));
    return { ok: true, message: 'ลบรายการบรรณานุกรมเรียบร้อย' };
  }, []);

  const createReservation = useCallback(
    (bookId: string, memberCodeOrId: string) => {
      const mKey = memberCodeOrId.trim().toUpperCase();
      const member = db.members.find(
        (m) => m.id === memberCodeOrId || m.memberCode.toUpperCase() === mKey,
      );
      if (!member) {
        return { ok: false, message: 'ไม่พบรหัสสมาชิกนี้ในระบบ' };
      }
      if (member.status === 'suspended') {
        return { ok: false, message: 'บัญชีสมาชิกถูกระงับสิทธิ์ชั่วคราว' };
      }

      const book = db.books.find((b) => b.id === bookId);
      if (!book) {
        return { ok: false, message: 'ไม่พบข้อมูลหนังสือ' };
      }

      const dupHold = db.reservations.find(
        (r) =>
          r.bookId === bookId &&
          r.memberId === member.id &&
          (r.status === 'waiting' || r.status === 'ready'),
      );
      if (dupHold) {
        return { ok: false, message: 'สมาชิกได้จองหนังสือเรื่องนี้ไว้แล้ว' };
      }

      const availableCopy = db.copies.find((c) => c.bookId === bookId && c.status === 'available');
      const today = getTodayISO();

      const newHold: Reservation = {
        id: genId('rs'),
        bookId,
        memberId: member.id,
        copyId: availableCopy ? availableCopy.id : undefined,
        requestedAt: new Date().toISOString(),
        readyAt: availableCopy ? new Date().toISOString() : undefined,
        expiresAt: availableCopy ? addDays(today, db.settings.holdExpiryDays) : undefined,
        status: availableCopy ? 'ready' : 'waiting',
      };

      setDb((prev) => ({
        ...prev,
        copies: availableCopy
          ? prev.copies.map((c) => (c.id === availableCopy.id ? { ...c, status: 'reserved' } : c))
          : prev.copies,
        reservations: [newHold, ...prev.reservations],
      }));

      return {
        ok: true,
        message: availableCopy
          ? `จองหนังสือ "${book.title}" สำเร็จ และพร้อมให้ ${member.prefix}${member.firstName} มารับที่เคาน์เตอร์`
          : `เข้าคิวจองหนังสือ "${book.title}" สำเร็จ ระบบจะแจ้งเตือนเมื่อมีผู้ส่งคืน`,
      };
    },
    [db],
  );

  const cancelReservation = useCallback(
    (reservationId: string) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      const target = db.reservations.find((r) => r.id === reservationId);
      if (!target) return { ok: false, message: 'ไม่พบรายการจอง' };

      setDb((prev) => ({
        ...prev,
        copies:
          target.status === 'ready' && target.copyId
            ? prev.copies.map((c) =>
                c.id === target.copyId && c.status === 'reserved'
                  ? { ...c, status: 'available' }
                  : c,
              )
            : prev.copies,
        reservations: prev.reservations.map((r) =>
          r.id === reservationId ? { ...r, status: 'cancelled' } : r,
        ),
      }));
      return { ok: true, message: 'ยกเลิกการจองเรียบร้อย' };
    },
    [db.reservations, requireAdminOrAbove],
  );

  const updateSettings = useCallback(
    (updates: Partial<LibrarySettings>) => {
      const denied = requireAdminOrAbove();
      if (denied) return denied;
      setDb((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...updates },
      }));
      return { ok: true, message: 'บันทึกการตั้งค่าเรียบร้อย' };
    },
    [requireAdminOrAbove],
  );

  const exportDatabaseJSON = useCallback(() => {
    return JSON.stringify(db, null, 2);
  }, [db]);

  const importDatabaseJSON = useCallback(
    (jsonText: string) => {
      const denied = requireSuperadmin();
      if (denied) return denied;
      try {
        const parsed = JSON.parse(jsonText) as LibraryDatabase;
        if (
          !parsed ||
          !Array.isArray(parsed.books) ||
          !Array.isArray(parsed.copies) ||
          !Array.isArray(parsed.members) ||
          !Array.isArray(parsed.loans) ||
          !parsed.settings
        ) {
          return { ok: false, message: 'โครงสร้างไฟล์สำรองข้อมูลไม่ถูกต้อง' };
        }
        setDb({
          ...parsed,
          visitors: Array.isArray(parsed.visitors) ? parsed.visitors : [],
          roomBookings: Array.isArray(parsed.roomBookings) ? parsed.roomBookings : [],
          users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : db.users,
          settings: {
            ...createSeedDatabase().settings,
            ...parsed.settings,
            availableRooms:
              Array.isArray(parsed.settings?.availableRooms) &&
              parsed.settings.availableRooms.length > 0
                ? parsed.settings.availableRooms
                : [...LIBRARY_ROOMS],
          },
        });
        return { ok: true, message: 'กู้คืนข้อมูลห้องสมุดสำเร็จ' };
      } catch {
        return { ok: false, message: 'ไม่สามารถอ่านไฟล์ JSON ได้ กรุณาตรวจสอบไฟล์อีกครั้ง' };
      }
    },
    [db.users, requireSuperadmin],
  );

  const resetToSampleData = useCallback(() => {
    const denied = requireSuperadmin();
    if (denied) return denied;
    const fresh = createSeedDatabase();
    setDb((prev) => ({
      ...fresh,
      users: prev.users,
      settings: {
        ...fresh.settings,
        themeId: prev.settings.themeId,
      },
    }));
    return { ok: true, message: 'รีเซ็ตข้อมูลกลับสู่ชุดข้อมูลตัวอย่างแล้ว (คงบัญชีผู้ใช้ไว้)' };
  }, [requireSuperadmin]);

  return (
    <LibraryContext.Provider
      value={{
        db,
        isStorageReady,
        toasts,
        dismissToast,
        notify,
        setTheme,
        setFontSize,
        updateLogo,
        updateHeaderBg,
        updateVisitorsBg,
        updateSelfServiceBg,
        updateCirculationBg,
        currentUser,
        hasSuperadmin,
        isOpacPublicMode,
        setIsOpacPublicMode,
        isSelfServicePublicMode,
        setIsSelfServicePublicMode,
        setupFirstSuperadmin,
        loginAccount,
        logoutAccount,
        createSystemUser,
        updateSystemUser,
        resetSystemUserPassword,
        deleteSystemUser,
        checkoutBook,
        returnBook,
        selfCheckoutBook,
        selfReturnBook,
        renewLoan,
        logVisitor,
        deleteVisitorLog,
        createRoomBooking,
        updateRoomBookingStatus,
        deleteRoomBooking,
        addLibraryRoom,
        removeLibraryRoom,
        addBookWithCopies,
        bulkImportBooks,
        updateBook,
        deleteBook,
        addCopyToBook,
        addCopiesBatchToBook,
        updateCopyStatus,
        deleteCopy,
        addMember,
        updateMember,
        deleteMember,
        importMembersBatch,
        redeemMemberStamps,
        payFine,
        waiveFine,
        recordOverdueReminder,
        createReservation,
        cancelReservation,
        addBibliographyEntry,
        deleteBibliographyEntry,
        updateSettings,
        exportDatabaseJSON,
        importDatabaseJSON,
        resetToSampleData,
      }}
    >
      {children}
    </LibraryContext.Provider>
  );
};

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within LibraryProvider');
  return ctx;
}
