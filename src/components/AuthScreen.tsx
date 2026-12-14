import React, { useState } from 'react';
import { BookOpen, Globe, KeyRound, Lock, ScanBarcode, ShieldCheck, UserCheck } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { DEVELOPER_CREDIT } from '../data/seedData';
import { ThemePicker } from './ThemePicker';

export const AuthScreen: React.FC = () => {
  const {
    db,
    hasSuperadmin,
    setupFirstSuperadmin,
    loginAccount,
    setIsOpacPublicMode,
    setIsSelfServicePublicMode,
    notify,
  } = useLibrary();

  const defaultHintUser = db.users[0]?.username ?? '';
  const [username, setUsername] = useState(hasSuperadmin ? defaultHintUser : 'superadmin');
  const [displayName, setDisplayName] = useState('หัวหน้าบรรณารักษ์');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleFirstSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      notify('error', 'รหัสผ่านทั้งสองช่องไม่ตรงกัน');
      return;
    }
    setSubmitting(true);
    const res = await setupFirstSuperadmin(username, displayName, password);
    setSubmitting(false);
    if (res.ok) {
      notify('success', res.message);
    } else {
      notify('error', res.message);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await loginAccount(username, password);
    setSubmitting(false);
    if (res.ok) {
      notify('success', res.message);
    } else {
      notify('error', 'เข้าสู่ระบบไม่สำเร็จ', res.message);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--ink)] flex flex-col">
      <header className="px-6 py-4 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {db.settings.logoDataUrl ? (
            <img
              src={db.settings.logoDataUrl}
              alt="โลโก้โรงเรียน"
              className="w-9 h-9 object-contain shrink-0"
            />
          ) : (
            <div className="w-9 h-9 bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold whitespace-nowrap truncate">{db.settings.libraryName}</div>
            <div className="text-xs text-[var(--ink-muted)] truncate">{db.settings.schoolName}</div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          <ThemePicker compact />
          <button
            type="button"
            onClick={() => setIsSelfServicePublicMode(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-[#10B981]/50 bg-[#10B981]/10 text-[#10B981] hover:bg-[#10B981] hover:text-white theme-control whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>ยืม-คืนด้วยตนเอง</span>
          </button>
          <button
            type="button"
            onClick={() => setIsOpacPublicMode(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] theme-control whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>เข้าหน้าสืบค้น OPAC</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 border border-[var(--border)] bg-[var(--surface)]">
          {/* Left Security Info */}
          <div className="lg:col-span-5 p-6 sm:p-8 bg-[var(--surface-elevated)] border-b lg:border-b-0 lg:border-r border-[var(--border)] flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="w-11 h-11 bg-[var(--primary)] text-white flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight">
                ระบบรักษาความปลอดภัย 3 ระดับสิทธิ์
              </h1>
              <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                ป้องกันการแก้ไขทะเบียนหนังสือ ฐานข้อมูลสมาชิก หรือยอดค่าปรับโดยไม่ได้รับอนุญาต รหัสผ่านทุกบัญชีถูกเข้ารหัสแบบ PBKDF2 SHA-256 ภายในเครื่อง
              </p>
            </div>

            <div className="space-y-3 text-xs border-t border-[var(--border)] pt-4">
              <div>
                <span className="font-semibold text-[var(--primary)]">Superadmin</span>
                <span className="text-[var(--ink-muted)]"> — จัดการบัญชีผู้ใช้ ล้างข้อมูล และควบคุมทุกส่วน</span>
              </div>
              <div>
                <span className="font-semibold text-[#10B981]">Admin (บรรณารักษ์)</span>
                <span className="text-[var(--ink-muted)]"> — ยืม-คืน จัดการทะเบียน พิมพ์บัตร และค่าปรับ</span>
              </div>
              <div>
                <span className="font-semibold text-[#60A5FA]">User (ครู/ผู้ช่วย)</span>
                <span className="text-[var(--ink-muted)]"> — นับผู้เข้าใช้ จองห้องเรียน ยืม-คืนด้วยตนเอง และสร้าง Label หนังสือ</span>
              </div>
            </div>
          </div>

          {/* Right Form */}
          <div className="lg:col-span-7 p-6 sm:p-8">
            {!hasSuperadmin ? (
              <form onSubmit={handleFirstSetup} className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-[var(--primary)]">
                    การตั้งค่าความปลอดภัยครั้งแรก
                  </div>
                  <h2 className="text-xl font-bold mt-1">สร้างบัญชี Superadmin ประจำเครื่อง</h2>
                  <p className="text-xs text-[var(--ink-muted)] mt-1">
                    กำหนดชื่อผู้ใช้และรหัสผ่านหลักเพื่อเริ่มใช้งานโปรแกรมและสร้างบัญชี Admin / User เพิ่มเติมได้ภายหลัง
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                      ชื่อผู้ใช้ (Username) *
                    </label>
                    <input
                      required
                      type="text"
                      minLength={3}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] font-mono-tabular focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                      ชื่อ-ตำแหน่งที่แสดง *
                    </label>
                    <input
                      required
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                      ตั้งรหัสผ่าน (อย่างน้อย 6 ตัวอักษร) *
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full px-3 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                      ยืนยันรหัสผ่านอีกครั้ง *
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full px-3 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-5 text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>{submitting ? 'กำลังเข้ารหัส...' : 'สร้างบัญชี Superadmin และเข้าใช้งาน'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <div className="text-xs font-semibold text-[var(--primary)]">ยืนยันตัวตน</div>
                  <h2 className="text-xl font-bold mt-1">เข้าสู่ระบบบริหารงานห้องสมุด</h2>
                  <p className="text-xs text-[var(--ink-muted)] mt-1">
                    กรอกชื่อผู้ใช้และรหัสผ่านระดับ Superadmin, Admin หรือ User
                  </p>
                </div>

                <div className="space-y-3 text-sm">
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                      ชื่อผู้ใช้ (Username)
                    </label>
                    <div className="relative">
                      <UserCheck className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        required
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] font-mono-tabular focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                      รหัสผ่าน (Password)
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        required
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="กรอกรหัสผ่าน..."
                        className="w-full pl-9 pr-3 py-2.5 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-5 text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{submitting ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <footer className="px-6 py-3 border-t border-[var(--border)] bg-[var(--surface)] text-center text-xs text-[var(--ink-muted)] space-y-0.5">
        <div>{DEVELOPER_CREDIT.line1}</div>
        <div>{DEVELOPER_CREDIT.line2}</div>
      </footer>
    </div>
  );
};
