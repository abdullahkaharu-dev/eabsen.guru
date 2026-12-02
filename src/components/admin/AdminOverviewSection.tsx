import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, Search, X } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type {
  AdminDashboardResponse,
  AdminDashboardRow,
  AttendanceStatus,
} from '../../types/app';
import { StatusBadge } from '../StatusBadge';

interface AdminOverviewSectionProps {
  todayDateStr: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const AdminOverviewSection: React.FC<AdminOverviewSectionProps> = ({
  todayDateStr,
  onNotify,
}) => {
  const [date, setDate] = useState(todayDateStr);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [data, setData] = useState<AdminDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Correction modal state
  const [editingRow, setEditingRow] = useState<AdminDashboardRow | null>(null);
  const [corrStatus, setCorrStatus] = useState<AttendanceStatus>('HADIR');
  const [corrIn, setCorrIn] = useState('');
  const [corrOut, setCorrOut] = useState('');
  const [corrNotes, setCorrNotes] = useState('');
  const [corrReason, setCorrReason] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        date,
        search,
        status: statusFilter,
      });
      const res = await apiRequest<AdminDashboardResponse>(
        `/api/admin/dashboard?${params.toString()}`
      );
      setData(res);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memuat ringkasan harian.',
        true
      );
    } finally {
      setLoading(false);
    }
  }, [date, search, statusFilter, onNotify]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const openCorrection = (row: AdminDashboardRow) => {
    setEditingRow(row);
    setCorrStatus(
      row.status === 'BELUM ABSEN' ? 'HADIR' : (row.status as AttendanceStatus)
    );
    setCorrIn(row.checkInTimeStr ? row.checkInTimeStr.slice(0, 5) : '');
    setCorrOut(row.checkOutTimeStr ? row.checkOutTimeStr.slice(0, 5) : '');
    setCorrNotes(row.notes || '');
    setCorrReason('');
  };

  const handleSaveCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSaving(true);
    try {
      await apiRequest('/api/admin/attendance/correct', {
        method: 'POST',
        body: JSON.stringify({
          userId: editingRow.teacherId,
          date: editingRow.date,
          status: corrStatus,
          checkInTimeStr: corrIn,
          checkOutTimeStr: corrOut,
          notes: corrNotes,
          correctionReason: corrReason,
        }),
      });
      setEditingRow(null);
      onNotify(`Data kehadiran ${editingRow.fullName} berhasil diperbarui.`);
      await fetchDashboard();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menyimpan koreksi absensi.',
        true
      );
    } finally {
      setSaving(false);
    }
  };

  const s = data?.summary;

  const kpiItems = [
    { label: 'Seluruh Guru', value: s?.totalTeachers ?? 0, tone: 'text-[#0F2647]' },
    { label: 'Hadir Hari Ini', value: s?.hadirCount ?? 0, tone: 'text-emerald-700' },
    { label: 'Terlambat', value: s?.terlambatCount ?? 0, tone: 'text-amber-700' },
    { label: 'Izin', value: s?.izinCount ?? 0, tone: 'text-blue-700' },
    { label: 'Sakit', value: s?.sakitCount ?? 0, tone: 'text-violet-700' },
    { label: 'Belum Absen', value: s?.belumAbsenCount ?? 0, tone: 'text-slate-700' },
    { label: 'Sudah Pulang', value: s?.sudahPulangCount ?? 0, tone: 'text-[#0F2647]' },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid (7 requested indicators, clean hairline borders, tabular numerals) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {kpiItems.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-white p-4"
          >
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p
              className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${item.tone}`}
            >
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filter Toolbar & Daily Attendance Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F2647]">
              Daftar Hadir Harian Guru
            </h2>
            <p className="text-xs text-slate-600">
              Jadwal berlaku:{' '}
              <span className="font-mono font-semibold">
                {data?.effectiveSchedule.checkInTime ?? '07:00'} –{' '}
                {data?.effectiveSchedule.checkOutTime ?? '14:00'} WITA
              </span>
              {data?.effectiveSchedule.isHoliday
                ? ` · Libur: ${data.effectiveSchedule.holidayTitle}`
                : data?.effectiveSchedule.specialTitle
                  ? ` · Khusus: ${data.effectiveSchedule.specialTitle}`
                  : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:w-56 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Cari nama guru"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau NIP..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 min-h-[40px]"
              />
            </div>

            <input
              type="date"
              aria-label="Filter tanggal"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 min-h-[40px]"
            />

            <select
              aria-label="Filter status kehadiran"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 min-h-[40px]"
            >
              <option value="ALL">Semua Status</option>
              <option value="HADIR">Hadir</option>
              <option value="TERLAMBAT">Terlambat</option>
              <option value="IZIN">Izin</option>
              <option value="SAKIT">Sakit</option>
              <option value="DINAS LUAR">Dinas Luar</option>
              <option value="ALPA">Alpa</option>
              <option value="BELUM ABSEN">Belum Absen</option>
            </select>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 pr-3">No</th>
                <th className="py-3 pr-4">Nama Guru</th>
                <th className="py-3 pr-4">Tanggal</th>
                <th className="py-3 pr-4">Jam Datang</th>
                <th className="py-3 pr-4">Jam Pulang</th>
                <th className="py-3 pr-4">Status Kehadiran</th>
                <th className="py-3 pr-4">Keterangan</th>
                <th className="py-3 text-right">Koreksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Memuat data daftar hadir...
                  </td>
                </tr>
              ) : !data || data.rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Tidak ada data guru yang sesuai filter pencarian.
                  </td>
                </tr>
              ) : (
                data.rows.map((row, index) => (
                  <tr key={row.teacherId} className="hover:bg-slate-50">
                    <td className="py-3 pr-3 font-mono tabular-nums text-slate-500">
                      {index + 1}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-900">{row.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {row.position}
                        {row.nip ? ` · ${row.nip}` : ''}
                      </p>
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-slate-700">
                      {row.date}
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-slate-900">
                      {row.checkInTimeStr ?? '-'}
                    </td>
                    <td className="py-3 pr-4 font-mono tabular-nums text-slate-900">
                      {row.checkOutTimeStr ?? '-'}
                    </td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 max-w-xs">
                      {row.lateMinutes > 0 && (
                        <span className="font-medium text-amber-800">
                          Terlambat {row.lateMinutes} menit.{' '}
                        </span>
                      )}
                      {row.notes || row.correctionReason || '-'}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openCorrection(row)}
                        aria-label={`Koreksi kehadiran ${row.fullName}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-[#0F2647] hover:bg-slate-100 whitespace-nowrap"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Koreksi</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attendance Correction Modal */}
      {editingRow && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="corr-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="corr-modal-title" className="text-lg font-bold text-[#0F2647]">
                  Koreksi Kehadiran Guru
                </h3>
                <p className="text-xs text-slate-600">
                  {editingRow.fullName} · Tanggal {editingRow.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                aria-label="Tutup modal koreksi"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCorrection} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="corr-status"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Status Kehadiran
                </label>
                <select
                  id="corr-status"
                  value={corrStatus}
                  onChange={(e) => setCorrStatus(e.target.value as AttendanceStatus)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                >
                  <option value="HADIR">HADIR</option>
                  <option value="TERLAMBAT">TERLAMBAT</option>
                  <option value="IZIN">IZIN</option>
                  <option value="SAKIT">SAKIT</option>
                  <option value="DINAS LUAR">DINAS LUAR</option>
                  <option value="ALPA">ALPA</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="corr-in"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Jam Datang (Opsional)
                  </label>
                  <input
                    id="corr-in"
                    type="time"
                    value={corrIn}
                    onChange={(e) => setCorrIn(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="corr-out"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Jam Pulang (Opsional)
                  </label>
                  <input
                    id="corr-out"
                    type="time"
                    value={corrOut}
                    onChange={(e) => setCorrOut(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="corr-notes"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Keterangan Tambahan
                </label>
                <input
                  id="corr-notes"
                  type="text"
                  value={corrNotes}
                  onChange={(e) => setCorrNotes(e.target.value)}
                  placeholder="Catatan tambahan (opsional)"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <div>
                <label
                  htmlFor="corr-reason"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Alasan Perubahan (Wajib untuk Audit Log)
                </label>
                <textarea
                  id="corr-reason"
                  required
                  minLength={3}
                  rows={2}
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="Contoh: Kendala jaringan saat guru absen pagi / surat izin menyusul"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0F2647] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#173663] disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Koreksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
