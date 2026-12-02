import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, KeyRound, Plus, Search, UserCheck, UserX, X } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { UserProfile } from '../../types/app';

interface AdminTeachersSectionProps {
  onNotify: (msg: string, isError?: boolean) => void;
}

export const AdminTeachersSection: React.FC<AdminTeachersSectionProps> = ({
  onNotify,
}) => {
  const [teachers, setTeachers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Create / Edit Teacher Modal
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nip, setNip] = useState('');
  const [position, setPosition] = useState('Guru Kelas');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null);
  const [recoveryPassword, setRecoveryPassword] = useState('');

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ teachers: UserProfile[] }>('/api/admin/teachers');
      setTeachers(res.teachers);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memuat daftar akun guru.',
        true
      );
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  const openCreateModal = () => {
    setEditingTeacher(null);
    setFullName('');
    setUsername('');
    setPassword('');
    setNip('');
    setPosition('Guru Kelas');
    setPhone('');
    setEmail('');
    setAvatarUrl('');
    setShowFormModal(true);
  };

  const openEditModal = (t: UserProfile) => {
    setEditingTeacher(t);
    setFullName(t.fullName);
    setUsername(t.username);
    setPassword('');
    setNip(t.nip || '');
    setPosition(t.position || 'Guru Kelas');
    setPhone(t.phone || '');
    setEmail(t.email || '');
    setAvatarUrl(t.avatarUrl || '');
    setShowFormModal(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 500_000) {
      onNotify('Ukuran foto maksimal 500 KB.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingTeacher) {
        await apiRequest(`/api/admin/teachers/${editingTeacher.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName,
            nip,
            position,
            phone,
            email,
            avatarUrl,
          }),
        });
        onNotify(`Profil ${fullName} berhasil diperbarui.`);
      } else {
        await apiRequest('/api/admin/teachers', {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            username,
            password,
            nip,
            position,
            phone,
            email,
            avatarUrl,
          }),
        });
        onNotify(`Akun guru ${fullName} berhasil dibuat.`);
      }
      setShowFormModal(false);
      await loadTeachers();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menyimpan data guru.',
        true
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (t: UserProfile) => {
    try {
      await apiRequest(`/api/admin/teachers/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !t.isActive }),
      });
      onNotify(
        !t.isActive
          ? `Akun ${t.fullName} diaktifkan kembali.`
          : `Akun ${t.fullName} dinonaktifkan.`
      );
      await loadTeachers();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengubah status akun.',
        true
      );
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/teachers/${resetTarget.id}/reset-password`,
        {
          method: 'POST',
          body: JSON.stringify({ newPassword: recoveryPassword }),
        }
      );
      setResetTarget(null);
      setRecoveryPassword('');
      onNotify(res.message);
      await loadTeachers();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mereset password guru.',
        true
      );
    } finally {
      setSaving(false);
    }
  };

  const filtered = teachers.filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.fullName.toLowerCase().includes(q) ||
      t.username.toLowerCase().includes(q) ||
      (t.nip || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#0F2647]">
            Manajemen Akun Guru
          </h2>
          <p className="text-xs text-slate-600">
            Tambah guru baru, kelola status aktif, atau pulihkan password akun guru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Cari guru"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama / username..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm min-h-[40px]"
            />
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F2647] px-4 py-2 text-sm font-bold text-white hover:bg-[#173663] whitespace-nowrap min-h-[40px]"
          >
            <Plus className="h-4 w-4 text-[#E5C158]" />
            <span>Tambah Guru</span>
          </button>
        </div>
      </div>

      <div className="mt-5 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 pr-3">No</th>
              <th className="py-3 pr-4">Nama & Jabatan</th>
              <th className="py-3 pr-4">Username</th>
              <th className="py-3 pr-4">NIP / NUPTK</th>
              <th className="py-3 pr-4">Status</th>
              <th className="py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-500">
                  Memuat daftar guru...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-500">
                  Belum ada akun guru terdaftar. Klik &ldquo;Tambah Guru&rdquo; untuk membuat akun.
                </td>
              </tr>
            ) : (
              filtered.map((t, idx) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="py-3 pr-3 font-mono tabular-nums text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-3">
                      {t.avatarUrl ? (
                        <img
                          src={t.avatarUrl}
                          alt={t.fullName}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 rounded-full border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0F2647]/10 text-xs font-bold text-[#0F2647]">
                          {t.fullName
                            .split(' ')
                            .slice(0, 2)
                            .map((p) => p[0])
                            .join('')
                            .toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-slate-900">{t.fullName}</p>
                        <p className="text-xs text-slate-500">{t.position}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-slate-700">
                    {t.username}
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-slate-700 tabular-nums">
                    {t.nip || '-'}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${
                        t.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-red-200 bg-red-50 text-red-800'
                      }`}
                    >
                      {t.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        aria-label={`Ubah data ${t.fullName}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(t);
                          setRecoveryPassword('');
                        }}
                        aria-label={`Pulihkan password ${t.fullName}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#0F2647] hover:bg-slate-100"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>Reset PW</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(t)}
                        aria-label={
                          t.isActive
                            ? `Nonaktifkan ${t.fullName}`
                            : `Aktifkan ${t.fullName}`
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                          t.isActive
                            ? 'border-red-200 text-red-700 hover:bg-red-50'
                            : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {t.isActive ? (
                          <>
                            <UserX className="h-3.5 w-3.5" />
                            <span>Nonaktifkan</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>Aktifkan</span>
                          </>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Teacher Modal */}
      {showFormModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="teacher-form-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <h3 id="teacher-form-title" className="text-lg font-bold text-[#0F2647]">
                {editingTeacher ? 'Ubah Data Guru' : 'Tambah Akun Guru Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                aria-label="Tutup form guru"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="t-fullname"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Nama Lengkap & Gelar
                </label>
                <input
                  id="t-fullname"
                  type="text"
                  required
                  minLength={3}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Siti Fatimah, S.Pd.I"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="t-username"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Username Login
                  </label>
                  <input
                    id="t-username"
                    type="text"
                    required
                    disabled={Boolean(editingTeacher)}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="siti.fatimah"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-100 min-h-[44px]"
                  />
                </div>

                {!editingTeacher && (
                  <div>
                    <label
                      htmlFor="t-password"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Password Awal (Min. 6)
                    </label>
                    <input
                      id="t-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="t-nip"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    NIP / NUPTK / PegID
                  </label>
                  <input
                    id="t-nip"
                    type="text"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    placeholder="Opsional"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="t-position"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Jabatan / Mata Pelajaran
                  </label>
                  <input
                    id="t-position"
                    type="text"
                    required
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    placeholder="Guru Kelas IV"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="t-phone"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    No. WhatsApp / HP
                  </label>
                  <input
                    id="t-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="t-email"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Email Google (Opsional)
                  </label>
                  <input
                    id="t-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="guru@gmail.com"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="t-photo"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Foto Guru (Opsional, maks 500 KB)
                </label>
                <input
                  id="t-photo"
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="mt-1.5 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#0F2647]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0F2647] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#173663] disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Data Guru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password Recovery / Reset Modal */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-pw-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="reset-pw-title" className="text-lg font-bold text-[#0F2647]">
                  Pemulihan Password Akun
                </h3>
                <p className="text-xs text-slate-600">
                  {resetTarget.fullName} ({resetTarget.username})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Tutup modal reset password"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="recovery-pw"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Password Sementara Baru (Min. 6 karakter)
                </label>
                <input
                  id="recovery-pw"
                  type="password"
                  required
                  minLength={6}
                  value={recoveryPassword}
                  onChange={(e) => setRecoveryPassword(e.target.value)}
                  placeholder="Masukkan password sementara baru"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Guru akan diminta mengganti password saat login berikutnya.
                </p>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0F2647] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#173663] disabled:opacity-60"
                >
                  {saving ? 'Mereset...' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
