export type DeweyGroupCode =
  | '000'
  | '100'
  | '200'
  | '300'
  | '400'
  | '500'
  | '600'
  | '700'
  | '800'
  | '900'
  | 'FIC';

export interface DeweyCategoryInfo {
  code: DeweyGroupCode;
  label: string;
  shortLabel: string;
  shelfZone: string;
}

export const DEWEY_CATEGORIES: DeweyCategoryInfo[] = [
  { code: '000', label: '000 คอมพิวเตอร์ สารสนเทศ และความรู้ทั่วไป', shortLabel: '000 ความรู้ทั่วไป/คอมฯ', shelfZone: 'ชั้น 1 · ตู้ A1' },
  { code: '100', label: '100 ปรัชญาและจิตวิทยา', shortLabel: '100 ปรัชญา/จิตวิทยา', shelfZone: 'ชั้น 1 · ตู้ A2' },
  { code: '200', label: '200 ศาสนาและจริยธรรม', shortLabel: '200 ศาสนา', shelfZone: 'ชั้น 1 · ตู้ A3' },
  { code: '300', label: '300 สังคมศาสตร์และการศึกษา', shortLabel: '300 สังคมศาสตร์', shelfZone: 'ชั้น 1 · ตู้ A4' },
  { code: '400', label: '400 ภาษาศาสตร์', shortLabel: '400 ภาษาศาสตร์', shelfZone: 'ชั้น 1 · ตู้ B1' },
  { code: '500', label: '500 วิทยาศาสตร์และคณิตศาสตร์', shortLabel: '500 วิทยาศาสตร์/คณิตฯ', shelfZone: 'ชั้น 2 · ตู้ B2' },
  { code: '600', label: '600 เทคโนโลยีและวิทยาศาสตร์ประยุกต์', shortLabel: '600 เทคโนโลยี', shelfZone: 'ชั้น 2 · ตู้ B3' },
  { code: '700', label: '700 ศิลปกรรม ดนตรี และกีฬา', shortLabel: '700 ศิลปะ/กีฬา', shelfZone: 'ชั้น 2 · ตู้ C1' },
  { code: '800', label: '800 วรรณคดีและวรรณกรรม', shortLabel: '800 วรรณคดี', shelfZone: 'ชั้น 2 · ตู้ C2' },
  { code: '900', label: '900 ประวัติศาสตร์และภูมิศาสตร์', shortLabel: '900 ประวัติศาสตร์', shelfZone: 'ชั้น 2 · ตู้ C3' },
  { code: 'FIC', label: 'น นวนิยายและเรื่องสั้นเยาวชน', shortLabel: 'น นวนิยาย/เรื่องสั้น', shelfZone: 'ชั้น 1 · มุมรักการอ่าน' },
];

export type BookCopyStatus = 'available' | 'borrowed' | 'reserved' | 'damaged' | 'lost';
export type BookSpotlightTag = 'recommended' | 'new';

export interface BookTitle {
  id: string;
  title: string;
  author: string;
  isbn: string;
  publisher: string;
  publishYear: number;
  deweyCode: string;
  categoryGroup: DeweyGroupCode;
  callNumber: string;
  shelfLocation: string;
  pages: number;
  price: number;
  description: string;
  coverTone: string;
  coverDataUrl?: string;
  spotlightTag?: BookSpotlightTag;
  addedAt: string;
}

export interface BookCopy {
  id: string;
  bookId: string;
  barcode: string;
  accessionNo: string;
  status: BookCopyStatus;
  conditionNote?: string;
  addedAt: string;
}

export type MemberRole = 'student' | 'teacher';
export type MemberStatus = 'active' | 'suspended';

export interface StampRedemptionRecord {
  id: string;
  rewardName: string;
  stampsUsed: number;
  redeemedAt: string;
}

export interface Member {
  id: string;
  memberCode: string;
  prefix: string;
  firstName: string;
  lastName: string;
  role: MemberRole;
  classroom: string;
  phone: string;
  email: string;
  status: MemberStatus;
  photoDataUrl?: string;
  stampsEarned?: number;
  stampsRedeemed?: number;
  stampRedemptions?: StampRedemptionRecord[];
  joinedAt: string;
}

export interface LoanTransaction {
  id: string;
  memberId: string;
  copyId: string;
  bookId: string;
  borrowedAt: string;
  dueDate: string;
  returnedAt?: string;
  renewCount: number;
  status: 'active' | 'returned';
  lastRemindedAt?: string;
  reminderCount?: number;
}

export interface FineRecord {
  id: string;
  loanId: string;
  memberId: string;
  copyId: string;
  bookTitle: string;
  overdueDays: number;
  amount: number;
  paidAmount: number;
  status: 'unpaid' | 'paid' | 'waived';
  createdAt: string;
  resolvedAt?: string;
  note?: string;
}

export interface Reservation {
  id: string;
  bookId: string;
  memberId: string;
  copyId?: string;
  requestedAt: string;
  readyAt?: string;
  expiresAt?: string;
  status: 'waiting' | 'ready' | 'fulfilled' | 'cancelled';
}

export type VisitPurpose = 'reading' | 'borrow_return' | 'research' | 'study_group';

export interface VisitorLog {
  id: string;
  timestamp: string;
  date: string; // YYYY-MM-DD
  memberId?: string;
  memberCode?: string;
  visitorName: string;
  role: 'student' | 'teacher' | 'guest';
  classroom: string;
  purpose: VisitPurpose;
  count: number; // 1 for individual, N for class group visit
}

export type RoomBookingStatus = 'confirmed' | 'completed' | 'cancelled';

export interface RoomBooking {
  id: string;
  roomName: string;
  bookingDate: string; // YYYY-MM-DD
  periodLabel: string;
  teacherName: string;
  memberCode?: string;
  classroom: string;
  subject: string;
  studentCount: number;
  purpose: string;
  status: RoomBookingStatus;
  createdAt: string;
}

export const LIBRARY_ROOMS = [
  'ห้องสมุดโซนกลาง (จัดกิจกรรมรวม)',
  'ห้องฉายภาพยนตร์ / สื่อมัลติมีเดีย',
  'มุมสืบค้นคอมพิวเตอร์ (30 ที่นั่ง)',
  'ห้องประชุมกลุ่มย่อย / ติววิชาการ',
] as const;

export const CLASS_PERIODS = [
  'คาบ 1 (08:30–09:20)',
  'คาบ 2 (09:20–10:10)',
  'คาบ 3 (10:20–11:10)',
  'คาบ 4 (11:10–12:00)',
  'พักกลางวัน (12:00–13:00)',
  'คาบ 5 (13:00–13:50)',
  'คาบ 6 (13:50–14:40)',
  'คาบ 7 (14:40–15:30)',
  'หลังเลิกเรียน (15:30–16:30)',
] as const;

export type ThemeId =
  | 'cinema-crimson'
  | 'cool-ocean'
  | 'nordic-frost'
  | 'sage-eyecare'
  | 'mint-breeze'
  | 'lavender-mist'
  | 'pastel-blossom'
  | 'pastel-sky'
  | 'pastel-peach'
  | 'twilight-slate'
  | 'emerald-studio'
  | 'warm-linen'
  | 'clean-daylight';

export type ThemeNavLayout = 'sidebar' | 'topbar' | 'floating-rail';
export type AppFontSize = 'sm' | 'md' | 'lg';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  toneGroup: 'โทนสีเย็น' | 'โทนสบายตา' | 'โทนพาสเทล' | 'โทนเข้ม' | 'โทนสว่าง';
  layoutLabel: string;
  navLayout: ThemeNavLayout;
  swatch: string;
  bgPreview: string;
  surfacePreview: string;
  isLight?: boolean;
}

export const THEME_PALETTES: ThemePalette[] = [
  {
    id: 'cinema-crimson',
    name: 'แดงซีเนม่า (เข้ม)',
    toneGroup: 'โทนเข้ม',
    layoutLabel: 'แถบข้างขอบคม',
    navLayout: 'sidebar',
    swatch: '#E50914',
    bgPreview: '#0B0D12',
    surfacePreview: '#13161E',
  },
  {
    id: 'cool-ocean',
    name: 'ฟ้ามหาสมุทร (สีเย็น)',
    toneGroup: 'โทนสีเย็น',
    layoutLabel: 'เมนูแนวนอนบน',
    navLayout: 'topbar',
    swatch: '#0EA5E9',
    bgPreview: '#0B1522',
    surfacePreview: '#112134',
  },
  {
    id: 'nordic-frost',
    name: 'นอร์ดิกฟรอสต์ (สีเย็นสบายตา)',
    toneGroup: 'โทนสีเย็น',
    layoutLabel: 'แถบข้างลอยขอบมน',
    navLayout: 'floating-rail',
    swatch: '#0284C7',
    bgPreview: '#EAF1F8',
    surfacePreview: '#FFFFFF',
    isLight: true,
  },
  {
    id: 'sage-eyecare',
    name: 'เขียวเซจถนอมสายตา',
    toneGroup: 'โทนสบายตา',
    layoutLabel: 'เมนูแนวนอนบน',
    navLayout: 'topbar',
    swatch: '#15803D',
    bgPreview: '#EEF4EF',
    surfacePreview: '#FAFDFB',
    isLight: true,
  },
  {
    id: 'mint-breeze',
    name: 'มิ้นต์บรีซ (สีเย็นพาสเทล)',
    toneGroup: 'โทนสีเย็น',
    layoutLabel: 'แถบข้างขอบมน',
    navLayout: 'sidebar',
    swatch: '#0D9488',
    bgPreview: '#ECF7F6',
    surfacePreview: '#FFFFFF',
    isLight: true,
  },
  {
    id: 'lavender-mist',
    name: 'ลาเวนเดอร์มิสต์ (สบายตา)',
    toneGroup: 'โทนพาสเทล',
    layoutLabel: 'แถบข้างลอยขอบมน',
    navLayout: 'floating-rail',
    swatch: '#6D28D9',
    bgPreview: '#F2F1F8',
    surfacePreview: '#FFFFFF',
    isLight: true,
  },
  {
    id: 'pastel-blossom',
    name: 'ชมพูซากุระ (พาสเทล)',
    toneGroup: 'โทนพาสเทล',
    layoutLabel: 'แถบข้างลอยขอบมน',
    navLayout: 'floating-rail',
    swatch: '#EC4899',
    bgPreview: '#FDF2F8',
    surfacePreview: '#FFFFFF',
    isLight: true,
  },
  {
    id: 'pastel-sky',
    name: 'ฟ้าเบบี้บลู (พาสเทล)',
    toneGroup: 'โทนพาสเทล',
    layoutLabel: 'เมนูแนวนอนบน',
    navLayout: 'topbar',
    swatch: '#38BDF8',
    bgPreview: '#EFF8FF',
    surfacePreview: '#FFFFFF',
    isLight: true,
  },
  {
    id: 'pastel-peach',
    name: 'พีชละมุน (พาสเทล)',
    toneGroup: 'โทนพาสเทล',
    layoutLabel: 'แถบข้างขอบมน',
    navLayout: 'sidebar',
    swatch: '#F97316',
    bgPreview: '#FFF5EE',
    surfacePreview: '#FFFFFF',
    isLight: true,
  },
  {
    id: 'twilight-slate',
    name: 'ทไวไลท์สเลต (เย็นสุขุม)',
    toneGroup: 'โทนสีเย็น',
    layoutLabel: 'เมนูแนวนอนบน',
    navLayout: 'topbar',
    swatch: '#38BDF8',
    bgPreview: '#0F172A',
    surfacePreview: '#1E293B',
  },
  {
    id: 'emerald-studio',
    name: 'เขียวมรกต (เข้ม)',
    toneGroup: 'โทนเข้ม',
    layoutLabel: 'แถบข้างขอบคม',
    navLayout: 'sidebar',
    swatch: '#10B981',
    bgPreview: '#07110E',
    surfacePreview: '#0F1D19',
  },
  {
    id: 'warm-linen',
    name: 'ครีมลินิน (อ่านสบายตา)',
    toneGroup: 'โทนสบายตา',
    layoutLabel: 'แถบข้างลอยอบอุ่น',
    navLayout: 'floating-rail',
    swatch: '#B45309',
    bgPreview: '#F6F2EA',
    surfacePreview: '#FFFDF8',
    isLight: true,
  },
  {
    id: 'clean-daylight',
    name: 'สว่างสะอาดตา (คลาสสิก)',
    toneGroup: 'โทนสว่าง',
    layoutLabel: 'แถบข้างมาตรฐาน',
    navLayout: 'sidebar',
    swatch: '#DC2626',
    bgPreview: '#F3F4F6',
    surfacePreview: '#FFFFFF',
    isLight: true,
  },
];

export type SystemUserRole = 'superadmin' | 'admin' | 'user';

export interface SystemUserAccount {
  id: string;
  username: string;
  displayName: string;
  role: SystemUserRole;
  salt: string;
  passwordHash: string;
  status: 'active' | 'disabled';
  createdAt: string;
  lastLoginAt?: string;
}

export type MemberCardStyleId =
  | 'classic-royal'
  | 'modern-wave'
  | 'minimal-ivory'
  | 'sport-diagonal'
  | 'emerald-emblem';

export interface MemberCardStyleOption {
  id: MemberCardStyleId;
  name: string;
  description: string;
  accentHex: string;
  secondaryHex: string;
}

export const MEMBER_CARD_STYLES: MemberCardStyleOption[] = [
  {
    id: 'classic-royal',
    name: '1. คลาสสิกกรมท่า-ทอง',
    description: 'หัวบัตรกรมท่าเข้มตัดขอบทอง หรูหราเป็นทางการ',
    accentHex: '#1E3A8A',
    secondaryHex: '#D97706',
  },
  {
    id: 'modern-wave',
    name: '2. โมเดิร์นคลื่นฟ้า',
    description: 'แถบโค้งทันสมัย โทนฟ้าครามสดใสสะอาดตา',
    accentHex: '#0284C7',
    secondaryHex: '#38BDF8',
  },
  {
    id: 'minimal-ivory',
    name: '3. มินิมอลเรียบหรู',
    description: 'กรอบเส้นบางสะอาดตา เน้นความอ่านง่ายชัดเจน',
    accentHex: '#0F172A',
    secondaryHex: '#E11D48',
  },
  {
    id: 'sport-diagonal',
    name: '4. แถบเฉียงไดนามิก',
    description: 'แถบเฉียงสีแดง-กรมท่า สไตล์โรงเรียนชั้นนำ',
    accentHex: '#B91C1C',
    secondaryHex: '#1E293B',
  },
  {
    id: 'emerald-emblem',
    name: '5. มรกตพฤกษา',
    description: 'โทนเขียวมรกต-ทอง อ่อนโยนร่มรื่นสไตล์ห้องสมุด',
    accentHex: '#047857',
    secondaryHex: '#F59E0B',
  },
];

export type MemberCardBgId =
  | 'clean-ivory'
  | 'sky-pastel'
  | 'geo-grid'
  | 'lounge-photo'
  | 'classic-library';

export interface MemberCardBgOption {
  id: MemberCardBgId;
  name: string;
  previewCss: string;
}

export const MEMBER_CARD_BACKGROUNDS: MemberCardBgOption[] = [
  {
    id: 'clean-ivory',
    name: '1. ขาวงาช้างสะอาด',
    previewCss: 'linear-gradient(135deg, #FFFFFF 0%, #F8FAFC 100%)',
  },
  {
    id: 'sky-pastel',
    name: '2. ฟ้าพาสเทลละมุน',
    previewCss: 'linear-gradient(135deg, #EFF6FF 0%, #E0F2FE 55%, #F0F9FF 100%)',
  },
  {
    id: 'geo-grid',
    name: '3. ลายกริดเรขาคณิต',
    previewCss: 'linear-gradient(135deg, #F8FAFC 0%, #EEF2FF 100%)',
  },
  {
    id: 'lounge-photo',
    name: '4. ภาพมุมอ่านหนังสือ',
    previewCss: 'linear-gradient(135deg, #DBEAFE 0%, #E0E7FF 100%)',
  },
  {
    id: 'classic-library',
    name: '5. ภาพชั้นหนังสือคลาสสิก',
    previewCss: 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)',
  },
];

export interface StampRewardTier {
  id: string;
  stampsRequired: number;
  rewardTitle: string;
}

export const DEFAULT_STAMP_REWARD_TIERS: StampRewardTier[] = [
  { id: 'tier-10', stampsRequired: 10, rewardTitle: 'ของที่ระลึก / เกียรติบัตรยอดนักอ่าน' },
  { id: 'tier-20', stampsRequired: 20, rewardTitle: 'สมุดโน้ตและชุดเครื่องเขียนห้องสมุด' },
  { id: 'tier-30', stampsRequired: 30, rewardTitle: 'กระเป๋าผ้าและเกียรติบัตรระดับดีเด่น' },
];

export interface LibrarySettings {
  libraryName: string;
  schoolName: string;
  logoDataUrl?: string;
  headerBgDataUrl?: string;
  visitorsBgDataUrl?: string;
  selfServiceBgDataUrl?: string;
  circulationBgDataUrl?: string;
  availableRooms?: string[];
  themeId: ThemeId;
  fontSize?: AppFontSize;
  memberCardStyle?: MemberCardStyleId;
  memberCardBg?: MemberCardBgId;
  memberCardShowPhoto?: boolean;
  seeded50Books?: boolean;
  studentMaxBooks: number;
  studentLoanDays: number;
  teacherMaxBooks: number;
  teacherLoanDays: number;
  finePerDay: number;
  graceDays: number;
  holdExpiryDays: number;
  maxRenewals: number;
  stampsPerCard?: number;
  stampRewardTitle?: string;
  stampRewardTiers?: StampRewardTier[];
}

export type BibliographySourceType =
  | 'book'
  | 'journal'
  | 'website'
  | 'thesis'
  | 'ebook'
  | 'video'
  | 'ai';

export interface BibliographyEntry {
  id: string;
  sourceType: BibliographySourceType;
  language: 'th' | 'en';
  title: string;
  referencePlain: string;
  referenceParts: { text: string; italic?: boolean }[];
  inTextParenthetical: string;
  inTextNarrative: string;
  createdAt: string;
}

export interface LibraryDatabase {
  books: BookTitle[];
  copies: BookCopy[];
  members: Member[];
  loans: LoanTransaction[];
  fines: FineRecord[];
  reservations: Reservation[];
  visitors: VisitorLog[];
  roomBookings: RoomBooking[];
  bibliographies?: BibliographyEntry[];
  users: SystemUserAccount[];
  settings: LibrarySettings;
}

export type NavSection =
  | 'dashboard'
  | 'circulation'
  | 'self-service'
  | 'visitors'
  | 'room-bookings'
  | 'catalog'
  | 'members'
  | 'fines'
  | 'reservations'
  | 'reports'
  | 'bibliography'
  | 'security'
  | 'settings';
