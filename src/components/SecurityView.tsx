import React, { useState } from 'react';
import { KeyRound, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';
import { SystemUserRole } from '../types/library';
import { formatThaiDate } from '../utils/dateUtils';

const ROLE_LABELS: Record<SystemUserRole, { label: string; desc: string; color: string }> = {
  superadmin: {
    label: 'Superadmin',
    desc: 'สิทธิ์สูงสุด: จัดการบัญชีผู้ใช้ ตั้งค่าระบบ สำรอง/ล้างข้อมูล และทุกโมดูล',
    color: 'text-[var(--primary)]',
  },
  admin: {
    label: 'Admin (บรรณารักษ์)',
    desc: 'ปฏิบัติงานห้องสมุดเต็มรูปแบบ: ยืม-คืน ทะเบียนหนังสือ สมาชิก ค่าปรับ รายงาน',
    color: 'text-[#10B981]',
  },
  user: {
    label: 'User (ครู / ผู้ช่วย)',
    desc: 'นับผู้เข้าใช้บริการ ดูทะเบียนหนังสือ สร้าง Label หนังสือ และสืบค้น OPAC',
    color: 'text-[#60A5FA]',
  },
};

export const SecurityView: React.FC = () => {
  const {
    db,
    currentUser,
    createSystemUser,
    updateSystemUser,
    resetSystemUserPassword,
    deleteSystemUser,
    notify,
  } = useLibrary();

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<SystemUserRole>('admin');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);

  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  if (currentUser?.role !== 'superadmin') {
    return (
      <div className="bg-[var(--surface)] border border-[var(--border)] p-8 text-center text-sm text-[var(--ink-muted)]">
        หน้านี้สงวนสิทธิ์เฉพาะผู้ดูแลระบบระดับ Superadmin เท่านั้น
      </div>
    );
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    const res = await createSystemUser({ username, displayName, role, password });
    setCreating(false);
    if (res.ok) {
      notify('success', res.message);
      setUsername('');
      setDisplayName('');
      setPassword('');
    } else {
      notify('error', res.message);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUserId) return;
    const res = await resetSystemUserPassword(resetUserId, newPassword);
    if (res.ok) {
      notify('success', res.message);
      setResetUserId(null);
      setNewPassword('');
    } else {
      notify('error', res.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-[var(--primary)]" />
          <span>จัดการผู้ใช้งานและความปลอดภัย (Superadmin / Admin / User)</span>
        </h1>
        <p className="text-sm text-[var(--ink-muted)] mt-1">
          สร้างบัญชีบรรณารักษ์ (Admin) และครู/ผู้ช่วย (User) พร้อมกำหนดสิทธิ์การเข้าถึงและเข้ารหัสรหัสผ่านด้วย PBKDF2
        </p>
      </div>

      {/* Role Summary Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(['superadmin', 'admin', 'user'] as SystemUserRole[]).map((r) => (
          <div key={r} className="bg-[var(--surface)] border border-[var(--border)] p-4 space-y-1.5">
            <div className={`text-sm font-bold ${ROLE_LABELS[r].color}`}>{ROLE_LABELS[r].label}</div>
            <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{ROLE_LABELS[r].desc}</p>
          </div>
        ))}
      </div>

      {/* Add User Form */}
      <form
        onSubmit={handleCreateUser}
        className="bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4"
      >
        <h2 className="text-base font-semibold flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[var(--primary)]" />
          <span>เพิ่มบัญชีผู้ใช้งานใหม่</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ชื่อผู้ใช้ (Username) *
            </label>
            <input
              required
              minLength={3}
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="เช่น librarian01"
              className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ชื่อที่แสดง *
            </label>
            <input
              required
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="เช่น ครูสมศรี (บรรณารักษ์)"
              className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              ระดับสิทธิ์ (Role)
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as SystemUserRole)}
              className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            >
              <option value="admin">Admin (บรรณารักษ์)</option>
              <option value="user">User (ครู / ผู้ช่วย)</option>
              <option value="superadmin">Superadmin (ผู้ดูแลสูงสุด)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
              รหัสผ่าน (อย่างน้อย 6 ตัว) *
            </label>
            <input
              required
              minLength={6}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white cursor-pointer disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            <span>{creating ? 'กำลังบันทึก...' : 'สร้างบัญชีผู้ใช้'}</span>
          </button>
        </div>
      </form>

      {/* Accounts Table */}
      <div className="bg-[var(--surface)] border border-[var(--border)] overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] bg-[var(--background)]/60 text-xs text-[var(--ink-muted)]">
              <th className="py-2.5 px-4 text-left font-medium">ชื่อผู้ใช้</th>
              <th className="py-2.5 px-4 text-left font-medium">ชื่อที่แสดง</th>
              <th className="py-2.5 px-4 text-left font-medium">ระดับสิทธิ์</th>
              <th className="py-2.5 px-4 text-left font-medium">สถานะ</th>
              <th className="py-2.5 px-4 text-left font-medium">วันที่สร้าง</th>
              <th className="py-2.5 px-4 text-right font-medium">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {db.users.map((u) => {
              const isSelf = u.id === currentUser.id;
              return (
                <tr key={u.id} className="hover:bg-[var(--surface-elevated)]/60">
                  <td className="py-3 px-4 font-mono-tabular font-semibold text-[var(--ink)]">
                    {u.username}
                    {isSelf && (
                      <span className="ml-2 text-[11px] text-[var(--primary)] font-normal">(คุณ)</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-[var(--ink)]">{u.displayName}</td>
                  <td className="py-3 px-4">
                    <select
                      value={u.role}
                      disabled={isSelf}
                      onChange={(e) => {
                        const res = updateSystemUser(u.id, {
                          role: e.target.value as SystemUserRole,
                        });
                        if (res.ok) notify('success', res.message);
                        else notify('error', res.message);
                      }}
                      className="px-2 py-1 text-xs bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)] disabled:opacity-60"
                    >
                      <option value="superadmin">Superadmin</option>
                      <option value="admin">Admin</option>
                      <option value="user">User</option>
                    </select>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <button
                      type="button"
                      disabled={isSelf}
                      onClick={() => {
                        const res = updateSystemUser(u.id, {
                          status: u.status === 'active' ? 'disabled' : 'active',
                        });
                        if (res.ok) notify('success', res.message);
                        else notify('error', res.message);
                      }}
                      className={`font-medium cursor-pointer disabled:cursor-default ${
                        u.status === 'active' ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      {u.status === 'active' ? 'ใช้งานปกติ' : 'ระงับสิทธิ์'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono-tabular text-[var(--ink-muted)]">
                    {formatThaiDate(u.createdAt)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setResetUserId(u.id);
                          setNewPassword('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)] hover:border-[var(--primary)] cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>เปลี่ยนรหัส</span>
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = deleteSystemUser(u.id);
                            if (res.ok) notify('success', res.message);
                            else notify('error', res.message);
                          }}
                          className="p-1.5 border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[#EF4444] cursor-pointer"
                          title="ลบบัญชี"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {resetUserId && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleResetPassword}
            className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-sm p-6 space-y-4 text-[var(--ink)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <h3 className="text-base font-semibold">ตั้งรหัสผ่านใหม่</h3>
              <button
                type="button"
                onClick={() => setResetUserId(null)}
                className="p-1 text-[var(--ink-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--ink-secondary)] mb-1">
                รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)
              </label>
              <input
                required
                minLength={6}
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] text-[var(--ink)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetUserId(null)}
                className="px-4 py-2 text-xs border border-[var(--border)] text-[var(--ink-muted)] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold bg-[var(--primary)] text-white cursor-pointer"
              >
                บันทึกรหัสผ่าน
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
