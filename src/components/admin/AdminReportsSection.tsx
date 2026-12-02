import React, { useCallback, useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { exportAttendanceExcel, exportAttendancePdf } from '../../lib/report-export';
import type { ReportDataResponse, UserProfile } from '../../types/app';
import { StatusBadge } from '../StatusBadge';

interface AdminReportsSectionProps {
  todayDateStr: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const AdminReportsSection: React.FC<AdminReportsSectionProps> = ({
  todayDateStr,
  onNotify,
}) => {
  const [periodType, setPeriodType] = useState<
    'daily' | 'weekly' | 'monthly' | 'semester' | 'yearly'
  >('monthly');
  const [referenceDate, setReferenceDate] = useState(todayDateStr);
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [teacherId, setTeacherId] = useState<string>('');
  const [teachers, setTeachers] = useState<UserProfile[]>([]);
  const [report, setReport] = useState<ReportDataResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadTeachers = useCallback(async () => {
    try {
      const res = await apiRequest<{ teachers: UserProfile[] }>('/api/admin/teachers');
      setTeachers(res.teachers);
    } catch {
      // handled silently
    }
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        periodType,
        referenceDate,
        semester,
      });
      if (teacherId) params.set('teacherId', teacherId);
      const res = await apiRequest<ReportDataResponse>(
        `/api/admin/reports?${params.toString()}`
      );
      setReport(res);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menyusun laporan kehadiran.',
        true
      );
    } finally {
      setLoading(false);
    }
  }, [periodType, referenceDate, semester, teacherId, onNotify]);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleDownloadPdf = async () => {
    if (!report) return;
    setExportingPdf(true);
    try {
      await exportAttendancePdf(report);
      onNotify('Laporan PDF resmi berhasil diunduh.');
    } catch {
      onNotify('Gagal membuat file PDF.', true);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadExcel = () => {
    if (!report) return;
    try {
      exportAttendanceExcel(report);
      onNotify('Laporan Excel (.xlsx) berhasil diunduh.');
    } catch {
      onNotify('Gagal membuat file Excel.', true);
    }
  };

  return (
    <div className="space-y-6">
      {/* Controls */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F2647]">
              Laporan & Rekapitulasi Kehadiran
            </h2>
            <p className="text-xs text-slate-600">
              Cetak laporan resmi harian, mingguan, bulanan, per semester, tahunan, per guru, atau rekap seluruh guru.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!report || exportingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F2647] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#173663] disabled:opacity-60 whitespace-nowrap min-h-[44px]"
            >
              <FileDown className="h-4 w-4 text-[#E5C158]" />
              <span>{exportingPdf ? 'Menyusun PDF...' : 'Unduh PDF'}</span>
            </button>

            <button
              type="button"
              disabled={!report}
              onClick={handleDownloadExcel}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap min-h-[44px]"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Unduh Excel</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap min-h-[44px]"
            >
              <Printer className="h-4 w-4" />
              <span>Cetak</span>
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label
              htmlFor="rep-period"
              className="block text-xs font-semibold text-slate-600"
            >
              Jenis Periode Laporan
            </label>
            <select
              id="rep-period"
              value={periodType}
              onChange={(e) =>
                setPeriodType(
                  e.target.value as
                    | 'daily'
                    | 'weekly'
                    | 'monthly'
                    | 'semester'
                    | 'yearly'
                )
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
            >
              <option value="daily">Harian</option>
              <option value="weekly">Mingguan</option>
              <option value="monthly">Bulanan</option>
              <option value="semester">Per Semester</option>
              <option value="yearly">Tahunan</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="rep-date"
              className="block text-xs font-semibold text-slate-600"
            >
              Tanggal Referensi
            </label>
            <input
              id="rep-date"
              type="date"
              value={referenceDate}
              onChange={(e) => setReferenceDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
            />
          </div>

          {periodType === 'semester' && (
            <div>
              <label
                htmlFor="rep-semester"
                className="block text-xs font-semibold text-slate-600"
              >
                Pilih Semester
              </label>
              <select
                id="rep-semester"
                value={semester}
                onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
              >
                <option value="Ganjil">Semester Ganjil (Jul–Des)</option>
                <option value="Genap">Semester Genap (Jan–Jun)</option>
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="rep-teacher"
              className="block text-xs font-semibold text-slate-600"
            >
              Cakupan Guru
            </label>
            <select
              id="rep-teacher"
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[42px]"
            >
              <option value="">Rekap Seluruh Guru</option>
              {teachers.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  Per Guru: {t.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Report Preview */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        {loading || !report ? (
          <p className="py-12 text-center text-sm text-slate-500">
            Menyusun data laporan...
          </p>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-base font-bold text-[#0F2647]">
                  Rekapitulasi — {report.period.label}
                </h3>
                <p className="text-xs text-slate-600">
                  {report.institution.schoolName} · Tahun Pelajaran{' '}
                  {report.institution.academicYear}
                </p>
              </div>
              <p className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                Hari Kerja Efektif: {report.workingDaysCount} hari
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 pr-3">No</th>
                    <th className="py-2.5 pr-4">Nama Guru</th>
                    <th className="py-2.5 px-2 text-center">Hadir</th>
                    <th className="py-2.5 px-2 text-center">Telat</th>
                    <th className="py-2.5 px-2 text-center">Izin</th>
                    <th className="py-2.5 px-2 text-center">Sakit</th>
                    <th className="py-2.5 px-2 text-center">Dinas</th>
                    <th className="py-2.5 px-2 text-center">Alpa</th>
                    <th className="py-2.5 px-2 text-right">Telat (Mnt)</th>
                    <th className="py-2.5 pl-2 text-right">Persentase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.recap.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-500">
                        Belum ada data guru untuk ditampilkan.
                      </td>
                    </tr>
                  ) : (
                    report.recap.map((r, i) => (
                      <tr key={r.teacherId} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">
                          {i + 1}
                        </td>
                        <td className="py-2.5 pr-4">
                          <p className="font-semibold text-slate-900">{r.fullName}</p>
                          <p className="text-xs text-slate-500">
                            {r.nip || r.position}
                          </p>
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                          {r.hadir}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                          {r.terlambat}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                          {r.izin}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                          {r.sakit}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                          {r.dinasLuar}
                        </td>
                        <td className="py-2.5 px-2 text-center font-mono tabular-nums">
                          {r.alpa}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                          {r.totalLateMinutes}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono font-bold text-[#0F2647] tabular-nums">
                          {r.attendanceRatePercent}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div>
              <h4 className="text-sm font-bold text-[#0F2647]">
                Rincian Catatan Kehadiran ({report.records.length} entri)
              </h4>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 font-semibold text-slate-600">
                      <th className="py-2 pr-3">Tanggal</th>
                      <th className="py-2 pr-4">Nama Guru</th>
                      <th className="py-2 pr-3">Datang</th>
                      <th className="py-2 pr-3">Pulang</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.records.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">
                          Belum ada catatan kehadiran pada periode ini.
                        </td>
                      </tr>
                    ) : (
                      report.records.slice(0, 100).map((rec) => (
                        <tr key={rec.id} className="hover:bg-slate-50">
                          <td className="py-2 pr-3 font-mono tabular-nums">
                            {rec.date}
                          </td>
                          <td className="py-2 pr-4 font-medium text-slate-900">
                            {rec.fullName}
                          </td>
                          <td className="py-2 pr-3 font-mono tabular-nums">
                            {rec.checkInTimeStr}
                          </td>
                          <td className="py-2 pr-3 font-mono tabular-nums">
                            {rec.checkOutTimeStr}
                          </td>
                          <td className="py-2 pr-3">
                            <StatusBadge status={rec.status} />
                          </td>
                          <td className="py-2 text-slate-600">
                            {rec.notes || rec.correctionReason || '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
