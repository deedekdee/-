import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Bot,
  Check,
  Copy,
  FileText,
  Globe,
  GraduationCap,
  Plus,
  Printer,
  Quote,
  Sparkles,
  Tablet,
  Trash2,
  Video,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { BibliographyEntry, BibliographySourceType } from '../types/library';
import { PrintPayload } from './PrintSheetModal';

interface BibliographyViewProps {
  onOpenPrint: (payload: PrintPayload) => void;
}

interface ReferencePart {
  text: string;
  italic?: boolean;
}

const SOURCE_OPTIONS: {
  id: BibliographySourceType;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'book', label: 'หนังสือ (Book)', desc: 'ตำรา หนังสือวิชาการ พิมพ์ครั้งที่/สำนักพิมพ์', icon: BookOpen },
  { id: 'journal', label: 'บทความวารสาร', desc: 'วารสารวิชาการ ปีที่(ฉบับที่) เลขหน้า', icon: FileText },
  { id: 'website', label: 'เว็บไซต์ / ออนไลน์', desc: 'บทความเว็บ ข้อมูลออนไลน์ พร้อม URL', icon: Globe },
  { id: 'thesis', label: 'วิทยานิพนธ์ / วิจัย', desc: 'ปริญญานิพนธ์ ดุษฎีนิพนธ์ ระดับ/สถาบัน', icon: GraduationCap },
  { id: 'ebook', label: 'หนังสืออิเล็กทรอนิกส์', desc: 'E-Book พร้อม DOI หรือ URL', icon: Tablet },
  { id: 'video', label: 'วิดีโอ / YouTube', desc: 'สื่อวิดีทัศน์ออนไลน์ คลิปการสอน', icon: Video },
  { id: 'ai', label: 'ปัญญาประดิษฐ์ (AI)', desc: 'ChatGPT, Gemini, Claude ตามเกณฑ์ APA 7th', icon: Bot },
];

const AI_PRESETS: {
  label: string;
  developer: string;
  model: string;
  versionTh: string;
  versionEn: string;
  url: string;
}[] = [
  {
    label: 'Google Gemini',
    developer: 'Google',
    model: 'Gemini',
    versionTh: 'รุ่น 2.0 Flash',
    versionEn: '2.0 Flash version',
    url: 'https://gemini.google.com',
  },
  {
    label: 'OpenAI ChatGPT',
    developer: 'OpenAI',
    model: 'ChatGPT',
    versionTh: 'รุ่นวันที่ 14 มีนาคม',
    versionEn: 'Mar 14 version',
    url: 'https://chat.openai.com/chat',
  },
  {
    label: 'Anthropic Claude',
    developer: 'Anthropic',
    model: 'Claude',
    versionTh: 'รุ่น 3.5 Sonnet',
    versionEn: '3.5 Sonnet version',
    url: 'https://claude.ai',
  },
  {
    label: 'Microsoft Copilot',
    developer: 'Microsoft',
    model: 'Copilot',
    versionTh: 'รุ่นปี 2568',
    versionEn: '2025 version',
    url: 'https://copilot.microsoft.com',
  },
  {
    label: 'Perplexity AI',
    developer: 'Perplexity AI',
    model: 'Perplexity',
    versionTh: 'รุ่น Sonar',
    versionEn: 'Sonar version',
    url: 'https://www.perplexity.ai',
  },
];

const THAI_HONORIFICS = [
  'ศาสตราจารย์ ดร.',
  'รองศาสตราจารย์ ดร.',
  'ผู้ช่วยศาสตราจารย์ ดร.',
  'ศ.ดร.',
  'รศ.ดร.',
  'ผศ.ดร.',
  'ศ.',
  'รศ.',
  'ผศ.',
  'ดร.',
  'อาจารย์',
  'อ.',
  'นาย',
  'นางสาว',
  'นาง',
  'น.ส.',
  'พระมหา',
  'พระครู',
];

function cleanThaiAuthorName(raw: string): string {
  let s = raw.trim();
  for (const prefix of THAI_HONORIFICS) {
    if (s.startsWith(prefix)) {
      s = s.slice(prefix.length).trim();
    }
  }
  return s;
}

function formatEnglishReferenceAuthor(raw: string): { ref: string; surname: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { ref: '', surname: '' };
  if (trimmed.includes(',')) {
    const [last, rest] = trimmed.split(',').map((p) => p.trim());
    const initials = (rest || '')
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => `${w[0].toUpperCase()}.`)
      .join(' ');
    return {
      ref: initials ? `${last}, ${initials}` : last,
      surname: last,
    };
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return { ref: parts[0], surname: parts[0] };
  const last = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((w) => `${w[0].toUpperCase()}.`)
    .join(' ');
  return {
    ref: `${last}, ${initials}`,
    surname: last,
  };
}

export const BibliographyView: React.FC<BibliographyViewProps> = ({ onOpenPrint }) => {
  const { db, addBibliographyEntry, deleteBibliographyEntry, notify } = useLibrary();

  const [sourceType, setSourceType] = useState<BibliographySourceType>('book');
  const [language, setLanguage] = useState<'th' | 'en'>('th');
  const [authorsText, setAuthorsText] = useState<string>('สมชาย ใจดี');
  const [isCorporateAuthor, setIsCorporateAuthor] = useState<boolean>(false);
  const [year, setYear] = useState<string>('2567');
  const [monthDay, setMonthDay] = useState<string>('');
  const [title, setTitle] = useState<string>('การจัดการสารสนเทศและห้องสมุดยุคดิจิทัล');
  const [edition, setEdition] = useState<string>('');
  const [publisher, setPublisher] = useState<string>('สำนักพิมพ์แห่งจุฬาลงกรณ์มหาวิทยาลัย');
  const [journalName, setJournalName] = useState<string>('วารสารบรรณารักษศาสตร์');
  const [volume, setVolume] = useState<string>('42');
  const [issue, setIssue] = useState<string>('2');
  const [pages, setPages] = useState<string>('15-32');
  const [siteName, setSiteName] = useState<string>('สำนักงานคณะกรรมการการศึกษาขั้นพื้นฐาน');
  const [degreeName, setDegreeName] = useState<string>('วิทยานิพนธ์ปริญญามหาบัณฑิต');
  const [institution, setInstitution] = useState<string>('มหาวิทยาลัยเชียงใหม่');
  const [aiVersion, setAiVersion] = useState<string>('รุ่น 2.0 Flash');
  const [aiDescriptor, setAiDescriptor] = useState<string>('แบบจำลองภาษาขนาดใหญ่');
  const [aiPromptNote, setAiPromptNote] = useState<string>('');
  const [urlOrDoi, setUrlOrDoi] = useState<string>('');
  const [citePage, setCitePage] = useState<string>('');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const savedList = db.bibliographies ?? [];

  const handleLoadFromBook = (bookId: string) => {
    const book = db.books.find((b) => b.id === bookId);
    if (!book) return;
    setSourceType('book');
    const isThai = /[\u0E00-\u0E7F]/.test(book.title + book.author);
    setLanguage(isThai ? 'th' : 'en');
    setIsCorporateAuthor(false);
    setAuthorsText(book.author);
    const yr = book.publishYear < 2400 && isThai ? book.publishYear + 543 : book.publishYear;
    setYear(String(yr));
    setTitle(book.title);
    setPublisher(book.publisher);
    setEdition('');
    setUrlOrDoi('');
    notify('info', 'ดึงข้อมูลหนังสือจากทะเบียนเรียบร้อย', book.title);
  };

  const applyAiPreset = (preset: (typeof AI_PRESETS)[number], targetLang: 'th' | 'en' = language) => {
    setIsCorporateAuthor(true);
    setAuthorsText(preset.developer);
    setTitle(preset.model);
    setAiVersion(targetLang === 'th' ? preset.versionTh : preset.versionEn);
    setAiDescriptor(targetLang === 'th' ? 'แบบจำลองภาษาขนาดใหญ่' : 'Large language model');
    setUrlOrDoi(preset.url);
    setYear(targetLang === 'th' ? '2568' : '2025');
  };

  const handleSourceSwitch = (nextType: BibliographySourceType) => {
    setSourceType(nextType);
    if (nextType === 'website' && !monthDay) {
      setMonthDay(language === 'th' ? '15 พฤษภาคม' : 'May 15');
    }
    if (nextType === 'video' && !monthDay) {
      setMonthDay(language === 'th' ? '10 มีนาคม' : 'March 10');
    }
    if (nextType === 'ai') {
      applyAiPreset(AI_PRESETS[0], language);
    }
  };

  const generated = useMemo(() => {
    const rawAuthors = authorsText
      .split(/\n|;/)
      .map((a) => a.trim())
      .filter(Boolean);

    const safeYear = year.trim() || (language === 'th' ? 'ม.ป.ป.' : 'n.d.');

    // Build Reference Author String + In-text Author Key
    let refAuthor = '';
    let inTextParentheticalAuthor = '';
    let inTextNarrativeAuthor = '';

    if (rawAuthors.length === 0) {
      refAuthor = language === 'th' ? title.trim() || 'ไม่ปรากฏผู้แต่ง' : title.trim() || 'Anonymous';
      inTextParentheticalAuthor = refAuthor;
      inTextNarrativeAuthor = refAuthor;
    } else if (isCorporateAuthor) {
      refAuthor = rawAuthors[0];
      inTextParentheticalAuthor = rawAuthors[0];
      inTextNarrativeAuthor = rawAuthors[0];
    } else if (language === 'th') {
      const cleaned = rawAuthors.map(cleanThaiAuthorName);
      if (cleaned.length === 1) {
        refAuthor = cleaned[0];
        inTextParentheticalAuthor = cleaned[0];
        inTextNarrativeAuthor = cleaned[0];
      } else if (cleaned.length === 2) {
        refAuthor = `${cleaned[0]}, และ ${cleaned[1]}`;
        inTextParentheticalAuthor = `${cleaned[0]} และ ${cleaned[1]}`;
        inTextNarrativeAuthor = `${cleaned[0]} และ ${cleaned[1]}`;
      } else {
        const upTo20 = cleaned.slice(0, 20);
        refAuthor = `${upTo20.slice(0, -1).join(', ')}, และ ${upTo20[upTo20.length - 1]}`;
        inTextParentheticalAuthor = `${cleaned[0]} และคณะ`;
        inTextNarrativeAuthor = `${cleaned[0]} และคณะ`;
      }
    } else {
      const parsed = rawAuthors.map(formatEnglishReferenceAuthor);
      if (parsed.length === 1) {
        refAuthor = parsed[0].ref;
        inTextParentheticalAuthor = parsed[0].surname;
        inTextNarrativeAuthor = parsed[0].surname;
      } else if (parsed.length === 2) {
        refAuthor = `${parsed[0].ref}, & ${parsed[1].ref}`;
        inTextParentheticalAuthor = `${parsed[0].surname} & ${parsed[1].surname}`;
        inTextNarrativeAuthor = `${parsed[0].surname} and ${parsed[1].surname}`;
      } else {
        const upTo20 = parsed.slice(0, 20);
        refAuthor = `${upTo20
          .slice(0, -1)
          .map((p) => p.ref)
          .join(', ')}, & ${upTo20[upTo20.length - 1].ref}`;
        inTextParentheticalAuthor = `${parsed[0].surname} et al.`;
        inTextNarrativeAuthor = `${parsed[0].surname} et al.`;
      }
    }

    const ensurePeriod = (txt: string) => (txt.endsWith('.') ? txt : `${txt}.`);
    const dateSegment =
      (sourceType === 'website' || sourceType === 'video') && monthDay.trim()
        ? language === 'th'
          ? `(${safeYear}, ${monthDay.trim()}). `
          : `(${safeYear}, ${monthDay.trim()}). `
        : `(${safeYear}). `;

    const parts: ReferencePart[] = [];
    if (rawAuthors.length > 0) {
      parts.push({ text: `${ensurePeriod(refAuthor)} ` });
      parts.push({ text: dateSegment });
    }

    const cleanTitle = title.trim() || (language === 'th' ? 'ชื่อเรื่อง' : 'Title');
    const cleanUrl = urlOrDoi.trim();
    const formattedLink = cleanUrl
      ? cleanUrl.startsWith('10.')
        ? `https://doi.org/${cleanUrl}`
        : cleanUrl
      : '';

    if (sourceType === 'book' || sourceType === 'ebook') {
      if (rawAuthors.length === 0) {
        parts.push({ text: cleanTitle, italic: true });
        if (edition.trim()) {
          parts.push({
            text:
              language === 'th'
                ? ` (พิมพ์ครั้งที่ ${edition.trim()})`
                : ` (${edition.trim()} ed.)`,
          });
        }
        parts.push({ text: `. ${dateSegment}` });
      } else {
        parts.push({ text: cleanTitle, italic: true });
        if (edition.trim()) {
          parts.push({
            text:
              language === 'th'
                ? ` (พิมพ์ครั้งที่ ${edition.trim()}). `
                : ` (${edition.trim()} ed.). `,
          });
        } else {
          parts.push({ text: '. ' });
        }
      }
      if (publisher.trim()) {
        parts.push({ text: `${ensurePeriod(publisher.trim())}` });
      }
      if (formattedLink) {
        parts.push({ text: ` ${formattedLink}` });
      }
    } else if (sourceType === 'journal') {
      if (rawAuthors.length === 0) {
        parts.push({ text: `${ensurePeriod(cleanTitle)} ` });
        parts.push({ text: dateSegment });
      } else {
        parts.push({ text: `${ensurePeriod(cleanTitle)} ` });
      }
      const jName = journalName.trim() || (language === 'th' ? 'ชื่อวารสาร' : 'Journal Title');
      parts.push({ text: jName, italic: true });
      if (volume.trim()) {
        parts.push({ text: `, ${volume.trim()}`, italic: true });
      }
      if (issue.trim()) {
        parts.push({ text: `(${issue.trim()})` });
      }
      if (pages.trim()) {
        parts.push({ text: `, ${pages.trim()}.` });
      } else {
        parts.push({ text: '.' });
      }
      if (formattedLink) {
        parts.push({ text: ` ${formattedLink}` });
      }
    } else if (sourceType === 'website') {
      if (rawAuthors.length === 0) {
        parts.push({ text: cleanTitle, italic: true });
        parts.push({ text: `. ${dateSegment}` });
      } else {
        parts.push({ text: cleanTitle, italic: true });
        parts.push({ text: '. ' });
      }
      if (siteName.trim() && siteName.trim() !== refAuthor) {
        parts.push({ text: `${ensurePeriod(siteName.trim())} ` });
      }
      if (formattedLink) {
        parts.push({ text: formattedLink });
      }
    } else if (sourceType === 'thesis') {
      if (rawAuthors.length === 0) {
        parts.push({ text: cleanTitle, italic: true });
        parts.push({ text: ` [${degreeName.trim() || 'วิทยานิพนธ์'}, ${institution.trim() || 'สถาบัน'}]. ${dateSegment}` });
      } else {
        parts.push({ text: cleanTitle, italic: true });
        parts.push({
          text: ` [${degreeName.trim() || (language === 'th' ? 'วิทยานิพนธ์' : 'Master’s thesis')}, ${
            institution.trim() || (language === 'th' ? 'มหาวิทยาลัย' : 'University')
          }].`,
        });
      }
      if (formattedLink) {
        parts.push({ text: ` ${formattedLink}` });
      }
    } else if (sourceType === 'video') {
      parts.push({ text: cleanTitle, italic: true });
      parts.push({ text: language === 'th' ? ' [วิดีโอ]. ' : ' [Video]. ' });
      parts.push({ text: `${siteName.trim() || 'YouTube'}.` });
      if (formattedLink) {
        parts.push({ text: ` ${formattedLink}` });
      }
    } else if (sourceType === 'ai') {
      parts.push({ text: cleanTitle, italic: true });
      if (aiVersion.trim()) {
        parts.push({ text: ` (${aiVersion.trim()})` });
      }
      const desc =
        aiDescriptor.trim() ||
        (language === 'th' ? 'แบบจำลองภาษาขนาดใหญ่' : 'Large language model');
      parts.push({ text: ` [${desc}].` });
      if (formattedLink) {
        parts.push({ text: ` ${formattedLink}` });
      }
    }

    const plainRef = parts.map((p) => p.text).join('').trim();

    const pageTrim = citePage.trim();
    const pageSuffix = pageTrim
      ? language === 'th'
        ? pageTrim.includes('-')
          ? `, น. ${pageTrim}`
          : `, น. ${pageTrim}`
        : pageTrim.includes('-')
          ? `, pp. ${pageTrim}`
          : `, p. ${pageTrim}`
      : '';

    const inTextParenthetical = `(${inTextParentheticalAuthor}, ${safeYear}${pageSuffix})`;
    const inTextNarrative = pageSuffix
      ? `${inTextNarrativeAuthor} (${safeYear}${pageSuffix})`
      : `${inTextNarrativeAuthor} (${safeYear})`;

    return {
      parts,
      plainRef,
      inTextParenthetical,
      inTextNarrative,
    };
  }, [
    authorsText,
    isCorporateAuthor,
    language,
    year,
    monthDay,
    sourceType,
    title,
    edition,
    publisher,
    journalName,
    volume,
    issue,
    pages,
    siteName,
    degreeName,
    institution,
    aiVersion,
    aiDescriptor,
    urlOrDoi,
    citePage,
  ]);

  const handleCopy = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify('success', `คัดลอก${label}เรียบร้อย`);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      notify('info', 'กรุณาคัดลอกข้อความจากกล่องแสดงผลโดยตรง');
    }
  };

  const handleSaveToList = () => {
    if (!title.trim()) {
      notify('warning', 'กรุณากรอกชื่อเรื่องก่อนบันทึก');
      return;
    }
    const res = addBibliographyEntry({
      sourceType,
      language,
      title: title.trim(),
      referencePlain: generated.plainRef,
      referenceParts: generated.parts,
      inTextParenthetical: generated.inTextParenthetical,
      inTextNarrative: generated.inTextNarrative,
    });
    if (res.ok) notify('success', res.message);
  };

  const sortedSavedList: BibliographyEntry[] = useMemo(() => {
    return [...savedList].sort((a, b) => a.referencePlain.localeCompare(b.referencePlain, 'th'));
  }, [savedList]);

  const handleCopyAllReferences = async () => {
    if (sortedSavedList.length === 0) return;
    const combined = sortedSavedList.map((e) => e.referencePlain).join('\n\n');
    await handleCopy('all-refs', combined, 'รายการบรรณานุกรมทั้งหมด');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight flex items-center gap-2.5">
            <BookMarked className="w-6 h-6 text-[var(--primary)]" />
            <span>ระบบเขียนบรรณานุกรมอัตโนมัติ (APA 7th Edition)</span>
          </h1>
          <p className="text-sm text-[var(--ink-muted)] mt-1">
            สร้างบรรณานุกรมท้ายเล่มตามมาตรฐาน APA ฉบับพิมพ์ครั้งที่ 7 พร้อมรูปแบบการอ้างอิงในเนื้อหา (นาม-ปี) อัตโนมัติ
          </p>
        </div>

        <div className="inline-flex p-1 bg-[var(--surface)] border border-[var(--border)] theme-control self-start">
          <button
            type="button"
            onClick={() => {
              setLanguage('th');
              if (sourceType === 'ai' && aiDescriptor === 'Large language model') {
                setAiDescriptor('แบบจำลองภาษาขนาดใหญ่');
              }
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold theme-control cursor-pointer ${
              language === 'th'
                ? 'bg-[var(--primary)] text-white'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            เอกสารภาษาไทย (พ.ศ.)
          </button>
          <button
            type="button"
            onClick={() => {
              setLanguage('en');
              if (sourceType === 'ai' && aiDescriptor === 'แบบจำลองภาษาขนาดใหญ่') {
                setAiDescriptor('Large language model');
              }
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold theme-control cursor-pointer ${
              language === 'en'
                ? 'bg-[var(--primary)] text-white'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            English / International
          </button>
        </div>
      </div>

      {/* Step 1: Source Type Selector */}
      <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-bold text-[var(--ink)]">
            1. เลือกประเภทแหล่งข้อมูลที่ต้องการอ้างอิง
          </div>

          {/* Quick Pick from Library Catalog */}
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--primary)] shrink-0" />
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleLoadFromBook(e.target.value);
              }}
              className="px-3 py-1.5 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control max-w-xs"
            >
              <option value="">-- ดึงข้อมูลหนังสือจากทะเบียนห้องสมุด --</option>
              {db.books.slice(0, 50).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.author})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {SOURCE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = sourceType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSourceSwitch(opt.id)}
                className={`p-3 border text-left theme-card transition-colors cursor-pointer flex flex-col gap-1.5 ${
                  active
                    ? 'bg-[var(--primary)] border-[var(--primary)] text-white shadow-sm'
                    : 'bg-[var(--background)] border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)]'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-white' : 'text-[var(--primary)]'}`} />
                <div className="text-xs font-bold leading-tight">{opt.label}</div>
                <div
                  className={`text-[10px] leading-snug line-clamp-2 ${
                    active ? 'text-white/85' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {opt.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Workspace: Left = Form | Right = Live APA 7th Output */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Inputs */}
        <div className="lg:col-span-6 bg-[var(--surface)] border border-[var(--border)] theme-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h2 className="text-base font-bold text-[var(--ink)]">2. กรอกข้อมูลแหล่งสารสนเทศ</h2>
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={isCorporateAuthor}
                onChange={(e) => setIsCorporateAuthor(e.target.checked)}
              />
              <span>ผู้แต่งเป็นหน่วยงาน/องค์กร</span>
            </label>
          </div>

          <div className="space-y-3 text-sm">
            {sourceType === 'ai' && (
              <div className="p-3 bg-[var(--background)] border border-[var(--border)] theme-control space-y-2">
                <div className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>เลือกเครื่องมือ AI ยอดนิยมเพื่อกรอกข้อมูลอัตโนมัติ:</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AI_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyAiPreset(preset)}
                      className={`px-2.5 py-1 text-[11px] font-medium border theme-control cursor-pointer transition-colors ${
                        title === preset.model && authorsText === preset.developer
                          ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                          : 'bg-[var(--surface)] border-[var(--border)] text-[var(--ink)] hover:border-[var(--primary)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                {sourceType === 'ai'
                  ? 'บริษัท / ผู้พัฒนา AI (Author)'
                  : isCorporateAuthor
                    ? 'ชื่อหน่วยงาน / องค์กรผู้จัดทำ'
                    : language === 'th'
                      ? 'ชื่อ-นามสกุลผู้แต่ง (หลายคนให้ขึ้นบรรทัดใหม่ เช่น สมชาย ใจดี)'
                      : 'Author Name(s) (1 per line, e.g., John Smith or Smith, J.)'}
              </label>
              <textarea
                rows={sourceType === 'ai' ? 1 : 2}
                value={authorsText}
                onChange={(e) => setAuthorsText(e.target.value)}
                placeholder={
                  sourceType === 'ai'
                    ? 'เช่น OpenAI, Google, Anthropic'
                    : isCorporateAuthor
                      ? 'เช่น กระทรวงศึกษาธิการ'
                      : language === 'th'
                        ? 'สมชาย ใจดี\nสุดา รักเรียน'
                        : 'John Smith\nMary Jones'
                }
                className="w-full px-3 py-2 text-sm bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                  {sourceType === 'ai'
                    ? language === 'th'
                      ? 'ปีที่ใช้งาน AI (พ.ศ.)'
                      : 'Year of AI Version'
                    : language === 'th'
                      ? 'ปีที่พิมพ์ / เผยแพร่ (พ.ศ.)'
                      : 'Publication Year'}
                </label>
                <input
                  type="text"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder={language === 'th' ? 'เช่น 2568 หรือ ม.ป.ป.' : 'e.g. 2025 or n.d.'}
                  className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                />
              </div>

              {(sourceType === 'website' || sourceType === 'video') ? (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    วัน เดือน ที่เผยแพร่ (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    value={monthDay}
                    onChange={(e) => setMonthDay(e.target.value)}
                    placeholder={language === 'th' ? 'เช่น 15 พฤษภาคม' : 'e.g. May 15'}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                  />
                </div>
              ) : sourceType === 'ai' ? (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    รุ่น / เวอร์ชันของ AI (Version)
                  </label>
                  <input
                    type="text"
                    value={aiVersion}
                    onChange={(e) => setAiVersion(e.target.value)}
                    placeholder={language === 'th' ? 'เช่น รุ่น 2.0 Flash หรือ รุ่นวันที่ 14 มีนาคม' : 'e.g. Mar 14 version'}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    เลขหน้าที่ใช้อ้างอิงในเนื้อหา (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    value={citePage}
                    onChange={(e) => setCitePage(e.target.value)}
                    placeholder={language === 'th' ? 'เช่น 45 หรือ 45-46' : 'e.g. 45 or 45-46'}
                    className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                {sourceType === 'journal'
                  ? 'ชื่อบทความ *'
                  : sourceType === 'website'
                    ? 'ชื่อเรื่อง / หัวข้อหน้าเว็บ *'
                    : sourceType === 'video'
                      ? 'ชื่อคลิปวิดีโอ *'
                      : sourceType === 'ai'
                        ? 'ชื่อโมเดล / โปรแกรม AI *'
                        : 'ชื่อเรื่อง / ชื่อหนังสือ *'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
              />
            </div>

            {(sourceType === 'book' || sourceType === 'ebook') && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    พิมพ์ครั้งที่ (ตั้งแต่ 2 ขึ้นไป)
                  </label>
                  <input
                    type="text"
                    value={edition}
                    onChange={(e) => setEdition(e.target.value)}
                    placeholder="เช่น 2 หรือเว้นว่าง"
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    สำนักพิมพ์ (Publisher)
                  </label>
                  <input
                    type="text"
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    placeholder="ไม่ต้องใส่สถานที่พิมพ์ตาม APA 7th"
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                  />
                </div>
              </div>
            )}

            {sourceType === 'journal' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    ชื่อวารสาร (Journal Name)
                  </label>
                  <input
                    type="text"
                    value={journalName}
                    onChange={(e) => setJournalName(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                      ปีที่ (Vol.)
                    </label>
                    <input
                      type="text"
                      value={volume}
                      onChange={(e) => setVolume(e.target.value)}
                      className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                      ฉบับที่ (Issue)
                    </label>
                    <input
                      type="text"
                      value={issue}
                      onChange={(e) => setIssue(e.target.value)}
                      className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                      เลขหน้า
                    </label>
                    <input
                      type="text"
                      value={pages}
                      onChange={(e) => setPages(e.target.value)}
                      placeholder="15-32"
                      className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                    />
                  </div>
                </div>
              </>
            )}

            {(sourceType === 'website' || sourceType === 'video') && (
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                  {sourceType === 'video' ? 'แพลตฟอร์ม (เช่น YouTube)' : 'ชื่อเว็บไซต์'}
                </label>
                <input
                  type="text"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                />
              </div>
            )}

            {sourceType === 'thesis' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    ระดับปริญญา / ประเภทงานวิจัย
                  </label>
                  <input
                    type="text"
                    value={degreeName}
                    onChange={(e) => setDegreeName(e.target.value)}
                    placeholder="เช่น วิทยานิพนธ์ปริญญามหาบัณฑิต"
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    สถาบัน / มหาวิทยาลัย
                  </label>
                  <input
                    type="text"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                  />
                </div>
              </div>
            )}

            {sourceType === 'ai' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    คำอธิบายประเภท AI ในวงเล็บ [ ]
                  </label>
                  <input
                    type="text"
                    value={aiDescriptor}
                    onChange={(e) => setAiDescriptor(e.target.value)}
                    placeholder={
                      language === 'th'
                        ? 'เช่น แบบจำลองภาษาขนาดใหญ่'
                        : 'e.g. Large language model'
                    }
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    คำสั่ง Prompt / หัวข้อที่สอบถาม AI (บันทึกช่วยจำ)
                  </label>
                  <input
                    type="text"
                    value={aiPromptNote}
                    onChange={(e) => setAiPromptNote(e.target.value)}
                    placeholder="เช่น สรุปแนวคิดเศรษฐกิจพอเพียง..."
                    className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                DOI หรือ URL (ถ้ามี)
              </label>
              <input
                type="text"
                value={urlOrDoi}
                onChange={(e) => setUrlOrDoi(e.target.value)}
                placeholder="เช่น https://... หรือ 10.1037/..."
                className="w-full px-3 py-2 font-mono-tabular bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] theme-control"
              />
            </div>
          </div>
        </div>

        {/* Live Output Panel */}
        <div className="lg:col-span-6 space-y-4">
          {/* Reference List Result */}
          <div className="bg-[var(--surface)] border-2 border-[var(--primary)] theme-card p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-[var(--ink)]">
                บรรณานุกรมท้ายเล่ม (Reference List · APA 7th)
              </div>
              <button
                type="button"
                onClick={() => handleCopy('ref', generated.plainRef, 'บรรณานุกรม')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] theme-control cursor-pointer"
              >
                {copiedKey === 'ref' ? (
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKey === 'ref' ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
              </button>
            </div>

            <div className="p-4 bg-[var(--background)] border border-[var(--border)] theme-control text-sm leading-relaxed text-[var(--ink)] pl-10 -indent-6 break-words">
              {generated.parts.map((part, idx) =>
                part.italic ? (
                  <em key={idx} className="italic">
                    {part.text}
                  </em>
                ) : (
                  <span key={idx}>{part.text}</span>
                ),
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveToList}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white theme-control cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่มเข้ารายการบรรณานุกรมของฉัน</span>
              </button>
            </div>
          </div>

          {/* In-Text Citation Result */}
          <div className="bg-[var(--surface)] border border-[var(--border)] theme-card p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--ink)]">
              <Quote className="w-4 h-4 text-[var(--primary)]" />
              <span>การอ้างอิงในเนื้อหา (In-text Citation ระบบ นาม-ปี)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 bg-[var(--background)] border border-[var(--border)] theme-control space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                    แบบวงเล็บท้ายประโยค (Parenthetical)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy('paren', generated.inTextParenthetical, 'อ้างอิงแบบวงเล็บ')
                    }
                    className="text-xs text-[var(--primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>คัดลอก</span>
                  </button>
                </div>
                <div className="text-sm font-bold text-[var(--ink)]">
                  {generated.inTextParenthetical}
                </div>
              </div>

              <div className="p-3.5 bg-[var(--background)] border border-[var(--border)] theme-control space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                    แบบแทรกในประโยค (Narrative)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy('narr', generated.inTextNarrative, 'อ้างอิงแบบแทรกในประโยค')
                    }
                    className="text-xs text-[var(--primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>คัดลอก</span>
                  </button>
                </div>
                <div className="text-sm font-bold text-[var(--ink)]">
                  {generated.inTextNarrative} ...
                </div>
              </div>
            </div>

            <div className="text-[11px] text-[var(--ink-muted)] leading-relaxed bg-[var(--surface-elevated)]/60 border border-[var(--border)] p-3 theme-control space-y-1">
              <div>
                <strong>หลักเกณฑ์ APA 7th Edition:</strong> ใช้ระบบ นาม-ปี ทั้งภาษาไทย (ชื่อ นามสกุล, พ.ศ.) และอังกฤษ (Surname, Year) · กรณีผู้แต่งตั้งแต่ 3 คนขึ้นไป ให้ใช้ &quot;และคณะ&quot; หรือ &quot;et al.&quot; ตั้งแต่อ้างอิงในเนื้อหาครั้งแรกทันที
              </div>
              {sourceType === 'ai' && (
                <div className="text-[var(--ink-secondary)]">
                  <strong>แนวทางอ้างอิง AI (APA 7th):</strong> ให้ใส่ชื่อบริษัทผู้พัฒนา AI เป็นผู้แต่ง ตามด้วยปี พ.ศ./ค.ศ. ชื่อโมเดลตัวเอียง (รุ่น) [คำอธิบายประเภท AI] และ URL · ในเนื้อหาให้ระบุข้อความหรือคำสั่ง Prompt{aiPromptNote ? ` เช่น "${aiPromptNote}"` : ''} ควบคู่กับการอ้างอิง
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Saved Bibliography List */}
      <section className="bg-[var(--surface)] border border-[var(--border)] theme-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--ink)]">
              รายการบรรณานุกรมที่รวบรวมไว้ ({sortedSavedList.length} รายการ)
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              จัดเรียงตามลำดับตัวอักษรอัตโนมัติ พร้อมคัดลอกทั้งหมดหรือสั่งพิมพ์เอกสาร A4
            </p>
          </div>
          {sortedSavedList.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyAllReferences}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] theme-control cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>คัดลอกทั้งหมด</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenPrint({ type: 'bibliography-list', entries: sortedSavedList })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)] theme-control cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์บรรณานุกรม (A4)</span>
              </button>
            </div>
          )}
        </div>

        {sortedSavedList.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--ink-muted)]">
            ยังไม่มีรายการที่บันทึก กดปุ่ม &quot;เพิ่มเข้ารายการบรรณานุกรมของฉัน&quot; ด้านบนเพื่อรวบรวมส่งออกหรือสั่งพิมพ์
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {sortedSavedList.map((entry) => (
              <div
                key={entry.id}
                className="p-4 flex items-start justify-between gap-4 hover:bg-[var(--surface-elevated)]/40"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-sm text-[var(--ink)] leading-relaxed pl-6 -indent-6">
                    {entry.referenceParts.map((part, idx) =>
                      part.italic ? (
                        <em key={idx} className="italic">
                          {part.text}
                        </em>
                      ) : (
                        <span key={idx}>{part.text}</span>
                      ),
                    )}
                  </div>
                  <div className="text-xs text-[var(--ink-muted)]">
                    อ้างอิงในเนื้อหา: <span className="font-semibold text-[var(--ink-secondary)]">{entry.inTextParenthetical}</span> ·{' '}
                    <span>{entry.inTextNarrative}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(entry.id, entry.referencePlain, 'บรรณานุกรม')}
                    className="p-1.5 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink)] theme-control cursor-pointer"
                    title="คัดลอก"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteBibliographyEntry(entry.id);
                      notify('info', 'ลบรายการบรรณานุกรมเรียบร้อย');
                    }}
                    className="p-1.5 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[#EF4444] theme-control cursor-pointer"
                    title="ลบรายการ"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
