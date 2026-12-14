import heroBgImg from '../assets/images/cinema_library_hero_1796471273333.jpg';
import opacLoungeImg from '../assets/images/opac_reading_lounge_1796471272689.jpg';
import visitorsEntranceImg from '../assets/images/visitors_entrance_bg_1796689933923.jpg';
import selfServiceKioskImg from '../assets/images/self_service_kiosk_bg_1796689933916.jpg';
import circulationDeskBgImg from '../assets/images/circulation_desk_bg_1796716346051.jpg';

export const DEFAULT_HERO_BG = heroBgImg;
export const DEFAULT_OPAC_LOUNGE_BG = opacLoungeImg;
export const DEFAULT_VISITORS_BG = visitorsEntranceImg;
export const DEFAULT_SELF_SERVICE_BG = selfServiceKioskImg;
export const DEFAULT_CIRCULATION_BG = circulationDeskBgImg;

export const LIBRARY_BACKDROP_PRESETS = [
  {
    id: 'circulation',
    label: 'เคาน์เตอร์ยืม-คืนสมัยใหม่รับแสงเช้า',
    src: circulationDeskBgImg,
  },
  {
    id: 'visitors',
    label: 'โถงต้อนรับห้องสมุดรับแสงเช้า',
    src: visitorsEntranceImg,
  },
  {
    id: 'self-service',
    label: 'มุมยืม-คืนด้วยตนเองสมัยใหม่',
    src: selfServiceKioskImg,
  },
  {
    id: 'opac-lounge',
    label: 'โถงอ่านหนังสือโปร่งสบายตา',
    src: opacLoungeImg,
  },
  {
    id: 'hero-classic',
    label: 'ชั้นหนังสือห้องสมุดคลาสสิก',
    src: heroBgImg,
  },
] as const;

const LEGACY_HERO_PATH = '/src/assets/images/cinema_library_hero_1796471273333.jpg';
const LEGACY_OPAC_PATH = '/src/assets/images/opac_reading_lounge_1796471272689.jpg';

export function resolveLibraryAssetUrl(url: string | undefined, fallback: string = heroBgImg): string {
  if (!url) return fallback;
  if (url === LEGACY_HERO_PATH) return heroBgImg;
  if (url === LEGACY_OPAC_PATH) return opacLoungeImg;
  return url;
}
