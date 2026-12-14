import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookCheck,
  BookCopy,
  BookMarked,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  ClockAlert,
  Globe,
  ImagePlus,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorDown,
  ScanBarcode,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { DEVELOPER_CREDIT } from './data/seedData';
import { NavSection, THEME_PALETTES } from './types/library';
import { DashboardView } from './components/DashboardView';
import { CirculationView } from './components/CirculationView';
import { SelfServiceKioskView } from './components/SelfServiceKioskView';
import { VisitorsView } from './components/VisitorsView';
import { BookingsHubView } from './components/BookingsHubView';
import { CatalogView } from './components/CatalogView';
import { MembersView } from './components/MembersView';
import { FinesView } from './components/FinesView';
import { ReportsView } from './components/ReportsView';
import { BibliographyView } from './components/BibliographyView';
import { OpacPortalView } from './components/OpacPortalView';
import { SettingsView } from './components/SettingsView';
import { SecurityView } from './components/SecurityView';
import { AuthScreen } from './components/AuthScreen';
import { ThemePicker } from './components/ThemePicker';
import { FontSizePicker } from './components/FontSizePicker';
import { LogoEditModal } from './components/LogoEditModal';
import { HeaderBgModal } from './components/HeaderBgModal';
import { PrintPayload, PrintSheetModal } from './components/PrintSheetModal';
import { DesktopInstallModal } from './components/DesktopInstallModal';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { getOverdueDays } from './utils/dateUtils';

const NAV_ITEMS: { id: NavSection; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'หน้าหลักห้องสมุด', icon: LayoutDashboard },
  { id: 'circulation', label: 'เคาน์เตอร์ยืม-คืน', icon: ScanBarcode },
  { id: 'self-service', label: 'ยืม-คืนด้วยตนเอง', icon: BookCheck },
  { id: 'visitors', label: 'นับผู้เข้าใช้บริการ', icon: UserCheck },
  { id: 'reservations', label: 'ระบบจอง (ห้องเรียน / หนังสือ)', icon: BookmarkCheck },
  { id: 'catalog', label: 'ทะเบียนหนังสือ', icon: BookCopy },
  { id: 'members', label: 'สมาชิกและพิมพ์บัตร', icon: Users },
  { id: 'fines', label: 'ค้างส่งและค่าปรับ', icon: ClockAlert },
  { id: 'reports', label: 'รายงานสถิติ / พิมพ์', icon: BarChart3 },
  { id: 'bibliography', label: 'เขียนบรรณานุกรม APA 7th', icon: BookMarked },
  { id: 'settings', label: 'ตั้งค่าและสำรองข้อมูล', icon: Settings },
  { id: 'security', label: 'จัดการสิทธิ์ผู้ใช้', icon: ShieldCheck },
];

const ToastOverlay: React.FC = () => {
  const { toasts, dismissToast } = useLibrary();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto bg-[var(--surface-elevated)] border border-[var(--border)] theme-card shadow-lg p-3.5 flex items-start gap-2.5 text-[var(--ink)]"
        >
          {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />}
          {t.type === 'warning' && <Info className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />}
          {t.type === 'error' && <XCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />}
          {t.type === 'info' && <Info className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[var(--ink)]">{t.title}</div>
            {t.detail && <div className="text-xs text-[var(--ink-muted)] mt-0.5">{t.detail}</div>}
          </div>
          <button
            onClick={() => dismissToast(t.id)}
            className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-4 left-4 z-[60] flex items-center gap-2 bg-[#F59E0B] text-[#0B0D12] px-3 py-1.5 text-xs font-semibold shadow-lg no-print">
      <WifiOff className="w-3.5 h-3.5" />
      <span>โหมดออฟไลน์ — กำลังใช้งานฐานข้อมูลในเครื่อง</span>
    </div>
  );
};

const LibraryWorkspace: React.FC = () => {
  const {
    db,
    currentUser,
    isOpacPublicMode,
    setIsOpacPublicMode,
    isSelfServicePublicMode,
    setIsSelfServicePublicMode,
    logoutAccount,
    notify,
  } = useLibrary();
  const { isInstalled } = usePWAInstall();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [isOpacMode, setIsOpacMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [printPayload, setPrintPayload] = useState<PrintPayload | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [logoModalOpen, setLogoModalOpen] = useState(false);
  const [headerBgModalOpen, setHeaderBgModalOpen] = useState(false);

  const activePalette = useMemo(
    () => THEME_PALETTES.find((t) => t.id === (db.settings.themeId || 'cool-ocean')) ?? THEME_PALETTES[0],
    [db.settings.themeId],
  );
  const navLayout = activePalette.navLayout;

  const visibleNavItems = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'user') {
      return NAV_ITEMS.filter(
        (item) =>
          item.id === 'visitors' ||
          item.id === 'reservations' ||
          item.id === 'self-service' ||
          item.id === 'catalog' ||
          item.id === 'bibliography',
      );
    }
    if (currentUser.role === 'admin') {
      return NAV_ITEMS.filter((item) => item.id !== 'security');
    }
    return NAV_ITEMS;
  }, [currentUser]);

  const effectiveSection: NavSection = useMemo(() => {
    if (visibleNavItems.some((item) => item.id === activeSection)) {
      return activeSection;
    }
    return visibleNavItems[0]?.id ?? 'visitors';
  }, [visibleNavItems, activeSection]);

  const overdueCount = db.loans.filter(
    (l) => l.status === 'active' && getOverdueDays(l.dueDate) > 0,
  ).length;
  const activeHoldsCount = db.reservations.filter(
    (r) => r.status === 'ready' || r.status === 'waiting',
  ).length;
  const todayBookingsCount = db.roomBookings.filter(
    (b) => b.status === 'confirmed' && b.bookingDate === new Date().toISOString().slice(0, 10),
  ).length;

  const canManageAdmin = currentUser?.role === 'superadmin' || currentUser?.role === 'admin';
  const roleLabel =
    currentUser?.role === 'superadmin'
      ? 'Superadmin'
      : currentUser?.role === 'admin'
        ? 'Admin (บรรณารักษ์)'
        : 'User (ครู/ผู้ช่วย)';

  if (isSelfServicePublicMode) {
    return (
      <>
        <SelfServiceKioskView
          onOpenPrint={setPrintPayload}
          onExitKiosk={() => setIsSelfServicePublicMode(false)}
          exitLabel={currentUser ? 'กลับสู่หน้าบรรณารักษ์' : 'กลับหน้าเข้าสู่ระบบ'}
        />
        <PrintSheetModal
          payload={printPayload}
          settings={db.settings}
          onClose={() => setPrintPayload(null)}
        />
        <ToastOverlay />
        <OfflineBanner />
      </>
    );
  }

  if (isOpacPublicMode || (currentUser && isOpacMode)) {
    return (
      <>
        <OpacPortalView
          onExitOpac={() => {
            setIsOpacMode(false);
            setIsOpacPublicMode(false);
          }}
          exitLabel={currentUser ? 'กลับสู่หน้าบรรณารักษ์' : 'เข้าสู่ระบบเจ้าหน้าที่'}
        />
        <ToastOverlay />
        <OfflineBanner />
      </>
    );
  }

  if (!currentUser) {
    return (
      <>
        <AuthScreen />
        <ToastOverlay />
        <OfflineBanner />
      </>
    );
  }

  const currentNav = visibleNavItems.find((n) => n.id === effectiveSection) ?? visibleNavItems[0];
  const isLockedSingleScreen = effectiveSection === 'catalog';

  const handleOpenOpac = () => {
    setMobileMenuOpen(false);
    setIsOpacMode(true);
  };

  const handleLogout = () => {
    setMobileMenuOpen(false);
    setIsOpacMode(false);
    setIsSelfServicePublicMode(false);
    logoutAccount();
    notify('info', 'ออกจากระบบเรียบร้อย');
  };

  const getNavBadge = (id: NavSection): number => {
    if (id === 'fines') return overdueCount;
    if (id === 'reservations' || id === 'room-bookings') return activeHoldsCount + todayBookingsCount;
    return 0;
  };

  const renderBrandBlock = () => (
    <div className="flex items-center gap-3 min-w-0">
      {db.settings.logoDataUrl ? (
        <img
          src={db.settings.logoDataUrl}
          alt="โลโก้โรงเรียน"
          className="w-9 h-9 object-contain shrink-0 bg-[var(--background)] border border-[var(--border)] p-0.5"
        />
      ) : (
        <div className="w-9 h-9 bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
          <BookOpen className="w-5 h-5" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div
          className="text-sm sm:text-base font-extrabold text-[var(--ink)] tracking-tight whitespace-nowrap truncate"
          title={db.settings.libraryName}
        >
          {db.settings.libraryName}
        </div>
        <div className="text-[11px] font-medium text-[var(--ink-secondary)] whitespace-nowrap truncate">
          {db.settings.schoolName}
        </div>
      </div>
    </div>
  );

  const isTopbarLayout = navLayout === 'topbar';
  const isFloatingRail = navLayout === 'floating-rail';

  return (
    <div
      className={`h-screen overflow-hidden bg-[var(--background)] text-[var(--ink)] flex ${
        isTopbarLayout ? 'flex-col' : isFloatingRail ? 'p-0 lg:p-3 lg:gap-3' : ''
      }`}
    >
      {/* Desktop Sidebar (Sidebar or Floating Rail Layout) */}
      {!isTopbarLayout && (
        <aside
          className={`hidden lg:flex w-64 shrink-0 flex-col bg-[var(--surface)] no-print ${
            isFloatingRail
              ? 'border border-[var(--border)] theme-card shadow-[var(--shadow-card)] overflow-hidden'
              : 'border-r border-[var(--border)]'
          }`}
        >
          <div className="px-4 py-4 border-b border-[var(--border)] space-y-3 shrink-0">
            {renderBrandBlock()}

            {canManageAdmin && (
              <button
                type="button"
                onClick={() => setLogoModalOpen(true)}
                className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border border-[var(--border)] bg-[var(--background)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:border-[var(--primary)] theme-control transition-colors cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>แก้ไขโลโก้</span>
              </button>
            )}
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = effectiveSection === item.id;
              const badgeNum = getNavBadge(item.id);

              return (
                <button
                  key={item.id}
                  onClick={() => setActiveSection(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium theme-control transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[var(--primary)] text-white'
                      : 'text-[var(--ink-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {badgeNum > 0 && (
                    <span
                      className={`text-xs font-mono-tabular ${
                        isActive ? 'text-white' : 'text-[#EF4444] font-semibold'
                      }`}
                    >
                      {badgeNum}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-3.5 border-t border-[var(--border)] space-y-2 shrink-0">
            <button
              onClick={handleOpenOpac}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] theme-control transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>เปิดหน้าจอสืบค้น OPAC</span>
            </button>
            <button
              onClick={() => setInstallModalOpen(true)}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-[var(--background)] border border-[var(--primary)]/60 text-[var(--ink)] hover:bg-[var(--primary)] hover:text-white theme-control transition-colors cursor-pointer"
            >
              <MonitorDown className="w-3.5 h-3.5" />
              <span>{isInstalled ? 'โหลดโฟลเดอร์แฟลชไดรฟ์' : 'โหลดโปรแกรม / แฟรชไดรฟ์'}</span>
            </button>

            <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--ink)] truncate">
                  {currentUser.displayName}
                </div>
                <div className="text-[11px] text-[var(--primary)] font-medium truncate">
                  {roleLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="ออกจากระบบ"
                className="p-2 border border-[var(--border)] bg-[var(--background)] text-[var(--ink-muted)] hover:text-[#EF4444] hover:border-[#EF4444]/50 theme-control transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="pt-1.5 border-t border-[var(--border)]/60 text-[10px] leading-relaxed text-[var(--ink-muted)]">
              <div className="font-semibold text-[var(--ink-secondary)] truncate">
                {DEVELOPER_CREDIT.name} ({DEVELOPER_CREDIT.phone})
              </div>
              <div className="truncate">{DEVELOPER_CREDIT.role}</div>
            </div>
          </div>
        </aside>
      )}

      {/* Mobile Drawer (All Layouts) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-[var(--surface)] border-r border-[var(--border)] flex flex-col z-10">
            <div className="px-4 py-4 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {db.settings.logoDataUrl ? (
                  <img
                    src={db.settings.logoDataUrl}
                    alt="โลโก้"
                    className="w-7 h-7 object-contain shrink-0"
                  />
                ) : (
                  <div className="w-7 h-7 bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                )}
                <span className="text-sm font-bold text-[var(--ink)] whitespace-nowrap truncate">
                  {db.settings.libraryName}
                </span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = effectiveSection === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium theme-control cursor-pointer ${
                      isActive
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--ink-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[var(--border)] space-y-2">
              <div className="flex items-center justify-between gap-2 pb-1">
                <span className="text-xs font-medium text-[var(--ink-muted)]">ขนาดอักษรเมนู:</span>
                <FontSizePicker compact />
              </div>
              {canManageAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setLogoModalOpen(true);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-[var(--border)] bg-[var(--background)] text-[var(--ink)] theme-control"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>แก้ไขโลโก้</span>
                </button>
              )}
              <button
                onClick={handleOpenOpac}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] theme-control"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>เปิดหน้าจอสืบค้น OPAC</span>
              </button>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setInstallModalOpen(true);
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold bg-[var(--primary)] text-white theme-control"
              >
                <MonitorDown className="w-3.5 h-3.5" />
                <span>โหลดโปรแกรม / แฟรชไดรฟ์</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium border border-[#EF4444]/40 text-[#EF4444] theme-control"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ออกจากระบบ ({currentUser.username})</span>
              </button>
              <div className="pt-1 text-[10px] text-[var(--ink-muted)] text-center space-y-0.5">
                <div>{DEVELOPER_CREDIT.name} · โทร {DEVELOPER_CREDIT.phone}</div>
                <div>{DEVELOPER_CREDIT.role}</div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div
        className={`flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden ${
          isFloatingRail
            ? 'lg:border lg:border-[var(--border)] lg:bg-[var(--surface)]/30 theme-card'
            : ''
        }`}
      >
        <header className="shrink-0 z-20 bg-[var(--surface)]/95 backdrop-blur-md border-b border-[var(--border)] no-print">
          <div className="px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] theme-control cursor-pointer shrink-0"
                aria-label="เปิดเมนู"
              >
                <Menu className="w-4 h-4" />
              </button>

              {isTopbarLayout ? (
                <div className="min-w-0 max-w-md">{renderBrandBlock()}</div>
              ) : (
                <div className="flex items-center gap-2.5 text-sm min-w-0">
                  <span className="font-extrabold text-sm sm:text-base text-[var(--ink)] tracking-tight hidden sm:inline whitespace-nowrap">
                    {db.settings.libraryName}
                  </span>
                  <span className="text-[var(--ink-muted)] hidden sm:inline">/</span>
                  <span className="font-semibold text-[var(--primary)] truncate">{currentNav.label}</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <FontSizePicker compact />
              <ThemePicker compact />
              <button
                onClick={() => setInstallModalOpen(true)}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[var(--primary)]/60 bg-[var(--surface-elevated)] text-[var(--ink)] hover:bg-[var(--primary)] hover:text-white theme-control transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MonitorDown className="w-3.5 h-3.5" />
                <span>โหลดโปรแกรม / แฟรชไดรฟ์</span>
              </button>
              <button
                onClick={handleOpenOpac}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink)] theme-control whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>มุมมอง OPAC</span>
              </button>
              {canManageAdmin && effectiveSection !== 'circulation' && (
                <button
                  onClick={() => setActiveSection('circulation')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ScanBarcode className="w-3.5 h-3.5" />
                  <span>ยืม-คืนด่วน</span>
                </button>
              )}
              {isTopbarLayout && (
                <button
                  type="button"
                  onClick={handleLogout}
                  title={`ออกจากระบบ (${currentUser.displayName})`}
                  className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--border)] bg-[var(--background)] text-[var(--ink-muted)] hover:text-[#EF4444] theme-control cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Horizontal Top Navigation Bar (Only in Topbar Theme Layout) */}
          {isTopbarLayout && (
            <nav className="hidden lg:flex items-center gap-1 px-6 py-2 border-t border-[var(--border)] bg-[var(--background)]/70 overflow-x-auto">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = effectiveSection === item.id;
                const badgeNum = getNavBadge(item.id);
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveSection(item.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium theme-control whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--surface)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                    {badgeNum > 0 && (
                      <span
                        className={`text-[11px] font-mono-tabular ${
                          isActive ? 'text-white' : 'text-[#EF4444] font-bold'
                        }`}
                      >
                        ({badgeNum})
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}
        </header>

        <main
          className={
            isLockedSingleScreen
              ? 'flex-1 min-h-0 overflow-hidden p-4 sm:p-6 max-w-[1440px] w-full mx-auto no-print'
              : 'flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto no-print'
          }
        >
          {effectiveSection === 'dashboard' && (
            <DashboardView
              onNavigate={setActiveSection}
              onOpenPrint={setPrintPayload}
              onOpenHeaderBgModal={() => setHeaderBgModalOpen(true)}
            />
          )}
          {effectiveSection === 'circulation' && (
            <CirculationView onOpenPrint={setPrintPayload} />
          )}
          {effectiveSection === 'self-service' && (
            <SelfServiceKioskView onOpenPrint={setPrintPayload} />
          )}
          {effectiveSection === 'visitors' && <VisitorsView />}
          {(effectiveSection === 'reservations' || effectiveSection === 'room-bookings') && (
            <BookingsHubView onOpenPrint={setPrintPayload} />
          )}
          {effectiveSection === 'catalog' && <CatalogView onOpenPrint={setPrintPayload} />}
          {effectiveSection === 'members' && <MembersView onOpenPrint={setPrintPayload} />}
          {effectiveSection === 'fines' && <FinesView onOpenPrint={setPrintPayload} />}
          {effectiveSection === 'reports' && <ReportsView onOpenPrint={setPrintPayload} />}
          {effectiveSection === 'bibliography' && (
            <BibliographyView onOpenPrint={setPrintPayload} />
          )}
          {effectiveSection === 'settings' && (
            <SettingsView
              onOpenLogoModal={() => setLogoModalOpen(true)}
              onOpenHeaderBgModal={() => setHeaderBgModalOpen(true)}
            />
          )}
          {effectiveSection === 'security' && <SecurityView />}
        </main>

        {isTopbarLayout && (
          <footer className="shrink-0 px-6 py-2 border-t border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)] no-print">
            <div className="leading-snug">
              <div>{DEVELOPER_CREDIT.line1}</div>
              <div>{DEVELOPER_CREDIT.line2}</div>
            </div>
            <span>
              ผู้ใช้งาน: {currentUser.displayName} ({roleLabel})
            </span>
          </footer>
        )}
      </div>

      <PrintSheetModal
        payload={printPayload}
        settings={db.settings}
        onClose={() => setPrintPayload(null)}
      />
      <DesktopInstallModal
        isOpen={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        onNotify={notify}
      />
      <LogoEditModal isOpen={logoModalOpen} onClose={() => setLogoModalOpen(false)} />
      <HeaderBgModal isOpen={headerBgModalOpen} onClose={() => setHeaderBgModalOpen(false)} />
      <ToastOverlay />
      <OfflineBanner />
    </div>
  );
};

export default function App() {
  return (
    <LibraryProvider>
      <LibraryWorkspace />
    </LibraryProvider>
  );
}
