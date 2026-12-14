import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEFAULT_OPAC_LOUNGE_BG, resolveLibraryAssetUrl } from '../data/defaultAssets';
import { DEVELOPER_CREDIT } from '../data/seedData';
import { BookCopy, BookTitle, DEWEY_CATEGORIES } from '../types/library';
import { FontSizePicker } from './FontSizePicker';

interface OpacPortalViewProps {
  onExitOpac: () => void;
  exitLabel?: string;
}

const PAGE_SIZE = 12;

const POPULAR_KEYWORDS = ['ไพธอน', 'คณิตศาสตร์', 'ฟิสิกส์', 'ภาษาอังกฤษ', 'ประวัติศาสตร์', 'นวนิยาย'];

export const OpacPortalView: React.FC<OpacPortalViewProps> = ({
  onExitOpac,
  exitLabel = 'กลับสู่หน้าบรรณารักษ์',
}) => {
  const { db, createReservation, notify } = useLibrary();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('ALL');
  const [spotlightFilter, setSpotlightFilter] = useState<'all' | 'recommended' | 'new'>('all');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedBook, setSelectedBook] = useState<BookTitle | null>(null);
  const [reserveMemberCode, setReserveMemberCode] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const copiesByBook = useMemo(() => {
    const map = new Map<string, BookCopy[]>();
    for (const c of db.copies) {
      const arr = map.get(c.bookId);
      if (arr) arr.push(c);
      else map.set(c.bookId, [c]);
    }
    return map;
  }, [db.copies]);

  const totalAvailableCopies = useMemo(
    () => db.copies.filter((c) => c.status === 'available').length,
    [db.copies],
  );

  const spotlightCounts = useMemo(() => {
    let recommended = 0;
    let newBooks = 0;
    for (const b of db.books) {
      if (b.spotlightTag === 'recommended') recommended++;
      else if (b.spotlightTag === 'new') newBooks++;
    }
    return { recommended, newBooks };
  }, [db.books]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: { book: BookTitle; copies: BookCopy[]; available: number }[] = [];
    for (const book of db.books) {
      if (category !== 'ALL' && book.categoryGroup !== category) continue;
      if (spotlightFilter === 'recommended' && book.spotlightTag !== 'recommended') continue;
      if (spotlightFilter === 'new' && book.spotlightTag !== 'new') continue;
      const copies = copiesByBook.get(book.id) ?? [];
      let available = 0;
      for (const c of copies) {
        if (c.status === 'available') available++;
      }
      if (onlyAvailable && available === 0) continue;
      if (q) {
        const hit =
          book.title.toLowerCase().includes(q) ||
          book.author.toLowerCase().includes(q) ||
          book.callNumber.toLowerCase().includes(q) ||
          book.description.toLowerCase().includes(q) ||
          book.isbn.toLowerCase().includes(q) ||
          book.shelfLocation.toLowerCase().includes(q);
        if (!hit) continue;
      }
      out.push({ book, copies, available });
    }
    // Prioritize recommended & new spotlight books at top
    out.sort((a, b) => {
      const rank = (tag?: string) => (tag === 'recommended' ? 0 : tag === 'new' ? 1 : 2);
      return rank(a.book.spotlightTag) - rank(b.book.spotlightTag);
    });
    return out;
  }, [db.books, copiesByBook, query, category, spotlightFilter, onlyAvailable]);

  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedResults = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return results.slice(start, start + PAGE_SIZE);
  }, [results, safePage]);

  const handleSelfReserve = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBook || !reserveMemberCode.trim()) return;
    const res = createReservation(selectedBook.id, reserveMemberCode.trim());
    if (res.ok) {
      notify('success', 'ส่งคำขอจองหนังสือสำเร็จ', res.message);
      setReserveMemberCode('');
      setSelectedBook(null);
    } else {
      notify('error', 'ไม่สามารถจองได้', res.message);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    searchInputRef.current?.focus();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Bright Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {db.settings.logoDataUrl ? (
              <img
                src={db.settings.logoDataUrl}
                alt="โลโก้ห้องสมุด"
                className="w-9 h-9 object-contain shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-[#0284C7] text-white flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {db.settings.libraryName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                ระบบสืบค้นหนังสือออนไลน์ OPAC · {db.settings.schoolName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <FontSizePicker compact />
            <button
              onClick={onExitOpac}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:border-[#0284C7] hover:text-[#0284C7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{exitLabel}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Bright, Modern Hero Spotlight Search Stage */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-[#EFF6FF] via-[#F8FAFC] to-white">
        <img
          src={resolveLibraryAssetUrl(db.settings.headerBgDataUrl, DEFAULT_OPAC_LOUNGE_BG)}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-10 pointer-events-none"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 0%, rgba(14, 165, 233, 0.12), transparent 65%)',
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-7 pb-6 space-y-5">
          {/* Headline + Clean Numeric Summary */}
          <div className="text-center max-w-3xl mx-auto space-y-1.5">
            <h1 className="text-xl sm:text-3xl font-extrabold text-slate-900 tracking-tight text-balance">
              ระบบสืบค้นสารสนเทศ (OPAC)
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 font-mono-tabular">
              หนังสือทั้งหมด {db.books.length.toLocaleString('th-TH')} เรื่อง ·{' '}
              {db.copies.length.toLocaleString('th-TH')} เล่ม · พร้อมให้บริการ{' '}
              <span className="font-bold text-[#059669]">
                {totalAvailableCopies.toLocaleString('th-TH')}
              </span>{' '}
              เล่ม
            </p>
          </div>

          {/* Dominant Standout Search Box */}
          <form onSubmit={handleSearchSubmit} className="max-w-4xl mx-auto">
            <div className="bg-white rounded-2xl border-2 border-[#0284C7]/45 focus-within:border-[#0284C7] shadow-xl shadow-sky-900/5 p-1.5 sm:p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 transition-colors">
              <div className="relative flex-1 flex items-center">
                <Search className="w-5 h-5 sm:w-6 sm:h-6 text-[#0284C7] ml-3 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="พิมพ์ชื่อหนังสือ, ชื่อผู้แต่ง, เลขเรียกหนังสือ, หมวดวิชา หรือ ISBN..."
                  className="w-full px-3 py-2.5 sm:py-3 text-sm sm:text-base bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setPage(1);
                      searchInputRef.current?.focus();
                    }}
                    className="p-1.5 mr-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                    aria-label="ล้างคำค้นหา"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>สืบค้นหนังสือ</span>
              </button>
            </div>
          </form>

          {/* Popular Keywords + Available Filter + Match Counter */}
          <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-slate-500 font-medium mr-1">
                <Sparkles className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>คำค้นยอดนิยม:</span>
              </span>
              {POPULAR_KEYWORDS.map((kw) => {
                const active = query.trim() === kw;
                return (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => {
                      setQuery(active ? '' : kw);
                      setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0284C7] text-white border-[#0284C7]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#0284C7] hover:text-[#0284C7]'
                    }`}
                  >
                    {kw}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyAvailable}
                  onChange={(e) => {
                    setOnlyAvailable(e.target.checked);
                    setPage(1);
                  }}
                  className="w-4 h-4 accent-[#0284C7] rounded cursor-pointer"
                />
                <span>เฉพาะเล่มที่ว่างพร้อมยืม</span>
              </label>
              <span className="font-mono-tabular text-slate-600 font-medium">
                พบ {results.length.toLocaleString('th-TH')} เรื่อง
              </span>
            </div>
          </div>

          {/* Dewey Category & Spotlight Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setSpotlightFilter('all');
                setCategory('ALL');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                category === 'ALL' && spotlightFilter === 'all'
                  ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-[#0284C7] hover:text-[#0284C7]'
              }`}
            >
              ทุกหมวดหมู่ ({db.books.length.toLocaleString('th-TH')})
            </button>
            <button
              type="button"
              onClick={() => {
                setSpotlightFilter((prev) => (prev === 'recommended' ? 'all' : 'recommended'));
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                spotlightFilter === 'recommended'
                  ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:border-amber-500'
              }`}
            >
              หนังสือแนะนำ ({spotlightCounts.recommended})
            </button>
            <button
              type="button"
              onClick={() => {
                setSpotlightFilter((prev) => (prev === 'new' ? 'all' : 'new'));
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                spotlightFilter === 'new'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:border-emerald-500'
              }`}
            >
              หนังสือใหม่ ({spotlightCounts.newBooks})
            </button>
            {DEWEY_CATEGORIES.map((cat) => {
              const active = category === cat.code;
              return (
                <button
                  key={cat.code}
                  type="button"
                  onClick={() => {
                    setCategory(cat.code);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0284C7] text-white border-[#0284C7] font-semibold shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#0284C7] hover:text-[#0284C7]'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Bright Book Catalog Grid */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col justify-between gap-6">
        {pagedResults.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-xl bg-sky-50 text-[#0284C7] flex items-center justify-center mx-auto">
              <Search className="w-6 h-6" />
            </div>
            <div className="text-base font-bold text-slate-900">
              ไม่พบหนังสือที่ตรงกับคำค้นหา
            </div>
            <p className="text-xs text-slate-500">
              ลองค้นด้วยคำสำคัญที่สั้นลง หรือกดปุ่มด้านล่างเพื่อแสดงหนังสือทุกหมวดหมู่
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('ALL');
                setSpotlightFilter('all');
                setOnlyAvailable(false);
                setPage(1);
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0284C7] text-white hover:bg-[#0369A1] cursor-pointer"
            >
              แสดงหนังสือทั้งหมด
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {pagedResults.map(({ book, copies, available }) => (
              <button
                key={book.id}
                type="button"
                onClick={() => setSelectedBook(book)}
                className="group text-left bg-white border border-slate-200 hover:border-[#0284C7] rounded-xl p-3.5 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all flex gap-3.5 cursor-pointer"
              >
                {/* Book Cover Art / Spine */}
                <div
                  className="relative w-24 h-34 rounded-lg shrink-0 overflow-hidden shadow-sm border border-slate-200 flex flex-col justify-between p-2.5"
                  style={{
                    background: `linear-gradient(155deg, ${book.coverTone} 0%, #1E293B 100%)`,
                  }}
                >
                  {book.coverDataUrl && (
                    <>
                      <img
                        src={book.coverDataUrl}
                        alt={book.title}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/35" />
                    </>
                  )}
                  {book.spotlightTag && (
                    <span
                      className={`relative z-10 self-start px-1.5 py-0.5 text-[9px] font-bold text-white rounded-xs shadow-xs ${
                        book.spotlightTag === 'recommended' ? 'bg-amber-600' : 'bg-emerald-600'
                      }`}
                    >
                      {book.spotlightTag === 'recommended' ? 'หนังสือแนะนำ' : 'หนังสือใหม่'}
                    </span>
                  )}
                  <div className="relative z-10 space-y-0.5 mt-auto">
                    <div className="text-[10px] font-mono-tabular font-bold text-white/85 drop-shadow">
                      {book.deweyCode}
                    </div>
                    <div className="text-[11px] font-bold text-white line-clamp-3 leading-snug drop-shadow">
                      {book.title}
                    </div>
                  </div>
                </div>

                {/* Clean Structured Book Info */}
                <div className="min-w-0 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <div className="text-[11px] font-mono-tabular text-slate-500">
                      {book.callNumber} · พ.ศ. {book.publishYear}
                    </div>
                    <h2 className="text-sm font-bold text-slate-900 group-hover:text-[#0284C7] line-clamp-2 leading-snug transition-colors">
                      {book.title}
                    </h2>
                    <div className="text-xs text-slate-600 truncate">{book.author}</div>
                  </div>

                  <div className="pt-2.5 mt-2 border-t border-slate-100 space-y-1">
                    <div className="flex items-center gap-1 text-[11px] text-slate-500 truncate">
                      <MapPin className="w-3 h-3 text-[#0284C7] shrink-0" />
                      <span className="truncate">{book.shelfLocation}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          available > 0 ? 'text-[#059669]' : 'text-[#D97706]'
                        }`}
                      >
                        {available > 0
                          ? `พร้อมยืม ${available}/${copies.length} เล่ม`
                          : `ถูกยืมหมด (0/${copies.length})`}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0284C7] opacity-85 group-hover:opacity-100">
                        <span>จอง</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Pagination & Credit Footer */}
        <footer className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
          <div className="space-y-0.5">
            <div className="font-mono-tabular text-slate-700 font-medium">
              หน้า {safePage.toLocaleString('th-TH')} / {totalPages.toLocaleString('th-TH')} · คลิกที่หนังสือเพื่อดูสถานะตัวเล่มและจองล่วงหน้า
            </div>
            <div className="text-[11px] text-slate-500 leading-snug">
              <span>{DEVELOPER_CREDIT.line1}</span>
              <span className="block">{DEVELOPER_CREDIT.line2}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:border-[#0284C7] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>ก่อนหน้า</span>
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 font-medium hover:border-[#0284C7] disabled:opacity-40 cursor-pointer"
            >
              <span>ถัดไป</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </footer>
      </main>

      {/* Bright Book Detail & Self-Service Hold Modal */}
      {selectedBook && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col text-slate-900 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h2 className="text-base font-bold pr-4 text-slate-900">{selectedBook.title}</h2>
              <button
                type="button"
                onClick={() => setSelectedBook(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-sm">
              <div className="flex items-start gap-4">
                <div className="relative w-20 h-28 rounded-lg shrink-0 overflow-hidden shadow-sm border border-slate-200">
                  {selectedBook.coverDataUrl ? (
                    <img
                      src={selectedBook.coverDataUrl}
                      alt={selectedBook.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div
                      className="w-full h-full p-2 flex flex-col justify-between text-white"
                      style={{
                        background: `linear-gradient(155deg, ${selectedBook.coverTone} 0%, #1E293B 100%)`,
                      }}
                    >
                      <span className="text-[10px] font-mono-tabular font-bold">
                        {selectedBook.deweyCode}
                      </span>
                      <span className="text-[10px] font-bold line-clamp-3 leading-tight">
                        {selectedBook.title}
                      </span>
                    </div>
                  )}
                  {selectedBook.spotlightTag && (
                    <span
                      className={`absolute top-0 inset-x-0 text-[9px] font-bold text-white text-center py-0.5 ${
                        selectedBook.spotlightTag === 'recommended' ? 'bg-amber-600' : 'bg-emerald-600'
                      }`}
                    >
                      {selectedBook.spotlightTag === 'recommended' ? 'หนังสือแนะนำ' : 'หนังสือใหม่'}
                    </span>
                  )}
                </div>

                <div className="text-xs text-slate-600 space-y-1.5 flex-1 min-w-0">
                  <div>
                    ผู้แต่ง: <span className="text-slate-900 font-semibold">{selectedBook.author}</span>
                  </div>
                  <div>
                    เลขเรียกหนังสือ:{' '}
                    <span className="font-mono-tabular text-[#0284C7] font-bold">
                      {selectedBook.callNumber}
                    </span>{' '}
                    · ISBN <span className="font-mono-tabular">{selectedBook.isbn}</span>
                  </div>
                  <div>
                    สำนักพิมพ์: {selectedBook.publisher} (พ.ศ. {selectedBook.publishYear}) ·{' '}
                    {selectedBook.pages} หน้า
                  </div>
                  <div className="flex items-center gap-1 text-slate-700">
                    <MapPin className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                    <span className="font-semibold">{selectedBook.shelfLocation}</span>
                  </div>
                </div>
              </div>

              {selectedBook.description && (
                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5 leading-relaxed">
                  {selectedBook.description}
                </p>
              )}

              <div>
                <div className="text-xs font-bold text-slate-900 mb-2">สถานะตัวเล่มบนชั้น</div>
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
                  {(copiesByBook.get(selectedBook.id) ?? []).map((c) => (
                    <div key={c.id} className="px-3.5 py-2.5 flex justify-between text-xs bg-white">
                      <span className="font-mono-tabular font-medium text-slate-800">{c.barcode}</span>
                      <span
                        className={
                          c.status === 'available'
                            ? 'text-[#059669] font-semibold'
                            : 'text-[#D97706] font-medium'
                        }
                      >
                        {c.status === 'available'
                          ? 'อยู่บนชั้น พร้อมให้ยืม'
                          : c.status === 'borrowed'
                            ? 'กำลังถูกยืม'
                            : c.status === 'reserved'
                              ? 'ติดจองรอรับ'
                              : 'งดให้บริการชั่วคราว'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSelfReserve} className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="text-xs font-bold text-slate-900">
                  จองหนังสือล่วงหน้า (กรอกรหัสนักเรียน / รหัสสมาชิก)
                </div>
                <div className="flex gap-2">
                  <input
                    required
                    type="text"
                    value={reserveMemberCode}
                    onChange={(e) => setReserveMemberCode(e.target.value)}
                    placeholder="เช่น BWS-69001"
                    className="flex-1 px-3.5 py-2.5 text-xs font-mono-tabular rounded-lg bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-[#0284C7] focus:bg-white"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg bg-[#0284C7] text-white hover:bg-[#0369A1] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>ยืนยันการจอง</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
