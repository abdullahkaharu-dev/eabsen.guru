import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  DatabaseBackup,
  History,
  KeyRound,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { AuditLogEntry, InstitutionSettings } from '../../types/app';

interface AdminSettingsSectionProps {
  institution: InstitutionSettings;
  onInstitutionUpdated: (inst: InstitutionSettings) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const AdminSettingsSection: React.FC<AdminSettingsSectionProps> = ({
  institution,
  onInstitutionUpdated,
  onNotify,
}) => {
  const [appName, setAppName] = useState(institution.appName);
  const [schoolName, setSchoolName] = useState(institution.schoolName);
  const [address, setAddress] = useState(institution.address);
  const [academicYear, setAcademicYear] = useState(institution.academicYear);
  const [semester, setSemester] = useState(institution.semester);
  const [npsn, setNpsn] = useState(institution.npsn || '');
  const [principalName, setPrincipalName] = useState(institution.principalName);
  const [principalNip, setPrincipalNip] = useState(institution.principalNip || '');
  const [logoDataUrl, setLogoDataUrl] = useState(institution.logoDataUrl || '');
  const [saving, setSaving] = useState(false);

  // Share link
  const [copiedLink, setCopiedLink] = useState(false);

  // Admin change password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Audit logs
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);

  const loadAuditLogs = useCallback(async () => {
    try {
      const res = await apiRequest<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs');
      setLogs(res.logs);
    } catch {
      // handled silently
    }
  }, []);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      onNotify('Ukuran logo maksimal 1 MB.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ institution: InstitutionSettings }>(
        '/api/admin/settings',
        {
          method: 'PUT',
          body: JSON.stringify({
            appName,
            schoolName,
            address,
            academicYear,
            semester,
            npsn,
            principalName,
            principalNip,
            logoDataUrl,
          }),
        }
      );
      onInstitutionUpdated(res.institution);
      onNotify('Identitas madrasah berhasil disimpan.');
      await loadAuditLogs();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menyimpan identitas.',
        true
      );
    } finally {
      setSaving(false);
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmNewPassword) {
      onNotify('Konfirmasi password baru tidak cocok.', true);
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onNotify(res.message);
      await loadAuditLogs();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengubah password Admin.',
        true
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadBackup = async () => {
    try {
      const dump = await apiRequest<Record<string, unknown>>('/api/admin/backup');
      const blob = new Blob([JSON.stringify(dump, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup-absensi-guru-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('File cadangan database (JSON) berhasil diunduh.');
      await loadAuditLogs();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal mengunduh cadangan.',
        true
      );
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await apiRequest<{ message: string }>('/api/admin/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      onNotify(res.message);
      await loadAuditLogs();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'File cadangan tidak valid atau gagal dipulihkan.',
        true
      );
    }
    e.target.value = '';
  };

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      onNotify('Tautan aplikasi disalin. Bagikan kepada seluruh guru.');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      onNotify('Salin tautan secara manual dari kotak alamat.', true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Institution Identity */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-[#0F2647]" />
            <h2 className="text-lg font-bold text-[#0F2647]">
              Identitas Sekolah / Madrasah
            </h2>
          </div>

          <form onSubmit={handleSaveInstitution} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="inst-app" className="block text-xs font-semibold text-slate-700">
                  Nama Aplikasi
                </label>
                <input
                  id="inst-app"
                  type="text"
                  required
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label htmlFor="inst-school" className="block text-xs font-semibold text-slate-700">
                  Nama Lembaga
                </label>
                <input
                  id="inst-school"
                  type="text"
                  required
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="inst-addr" className="block text-xs font-semibold text-slate-700">
                Alamat Lengkap Lembaga
              </label>
              <input
                id="inst-addr"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="inst-year" className="block text-xs font-semibold text-slate-700">
                  Tahun Pelajaran
                </label>
                <input
                  id="inst-year"
                  type="text"
                  required
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label htmlFor="inst-sem" className="block text-xs font-semibold text-slate-700">
                  Semester Aktif
                </label>
                <select
                  id="inst-sem"
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
              <div>
                <label htmlFor="inst-npsn" className="block text-xs font-semibold text-slate-700">
                  NPSN / NSM
                </label>
                <input
                  id="inst-npsn"
                  type="text"
                  value={npsn}
                  onChange={(e) => setNpsn(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="inst-prin" className="block text-xs font-semibold text-slate-700">
                  Nama Kepala Madrasah (untuk PDF)
                </label>
                <input
                  id="inst-prin"
                  type="text"
                  required
                  value={principalName}
                  onChange={(e) => setPrincipalName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div>
                <label htmlFor="inst-prin-nip" className="block text-xs font-semibold text-slate-700">
                  NIP Kepala Madrasah (Opsional)
                </label>
                <input
                  id="inst-prin-nip"
                  type="text"
                  value={principalNip}
                  onChange={(e) => setPrincipalNip(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="inst-logo" className="block text-xs font-semibold text-slate-700">
                Ganti Logo Sekolah / Madrasah (Opsional)
              </label>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <input
                  id="inst-logo"
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="block text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 py-2 file:text-xs file:font-semibold file:text-[#0F2647]"
                />
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoDataUrl('')}
                    className="text-xs font-semibold text-red-700 hover:underline"
                  >
                    Gunakan Logo Bawaan
                  </button>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#0F2647] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#173663] disabled:opacity-60 min-h-[44px]"
            >
              {saving ? 'Menyimpan...' : 'Simpan Identitas Lembaga'}
            </button>
          </form>
        </section>

        {/* Share Link + Backup/Restore + Change Password */}
        <div className="space-y-6 lg:col-span-5">
          {/* Shareable Link */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="text-base font-bold text-[#0F2647]">
              Tautan Aplikasi untuk Guru
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Bagikan tautan berikut melalui WhatsApp grup guru agar guru dapat masuk dan memasang ikon aplikasi di HP.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <input
                type="text"
                readOnly
                aria-label="Tautan aplikasi"
                value={shareUrl}
                className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800"
              />
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2647] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#173663] min-h-[38px]"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#E5C158]" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[#E5C158]" />
                    <span>Salin</span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* Backup & Restore */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <DatabaseBackup className="h-5 w-5 text-[#0F2647]" />
              <h3 className="text-base font-bold text-[#0F2647]">
                Pencadangan & Pemulihan Data
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Unduh cadangan data berkala dalam format JSON atau pulihkan konfigurasi dari file cadangan.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F2647] px-4 py-2 text-xs font-bold text-white hover:bg-[#173663] min-h-[40px]"
              >
                <DatabaseBackup className="h-4 w-4 text-[#E5C158]" />
                <span>Unduh Cadangan (JSON)</span>
              </button>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[40px]">
                <Upload className="h-4 w-4" />
                <span>Pulihkan Cadangan</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleRestoreFile}
                  className="hidden"
                />
              </label>
            </div>
          </section>

          {/* Change Admin Password */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-5 w-5 text-[#0F2647]" />
              <h3 className="text-base font-bold text-[#0F2647]">
                Ubah Password Admin
              </h3>
            </div>
            <form onSubmit={handleChangeAdminPassword} className="mt-4 space-y-3">
              <input
                type="password"
                required
                aria-label="Password saat ini"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Password saat ini"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                aria-label="Password baru"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Password baru (min. 6 karakter)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                aria-label="Konfirmasi password baru"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Ulangi password baru"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-lg bg-[#0F2647] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#173663]"
              >
                Perbarui Password Admin
              </button>
            </form>
          </section>
        </div>
      </div>

      {/* Audit Log */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-[#0F2647]" />
            <h3 className="text-base font-bold text-[#0F2647]">
              Audit Log Perubahan & Aktivitas Sistem
            </h3>
          </div>
          <button
            type="button"
            onClick={loadAuditLogs}
            className="text-xs font-semibold text-[#0F2647] hover:underline"
          >
            Muat Ulang
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 font-semibold text-slate-600">
                <th className="py-2.5 pr-3">Waktu (WITA)</th>
                <th className="py-2.5 pr-4">Pelaku</th>
                <th className="py-2.5 pr-3">Aksi</th>
                <th className="py-2.5">Rincian Perubahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    Belum ada catatan audit log.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {new Intl.DateTimeFormat('id-ID', {
                        timeZone: 'Asia/Makassar',
                        dateStyle: 'short',
                        timeStyle: 'medium',
                      }).format(new Date(log.createdAt))}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900 whitespace-nowrap">
                      {log.actorName}{' '}
                      <span className="font-normal text-slate-500">({log.actorRole})</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[#0F2647] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 text-slate-700">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
