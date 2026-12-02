import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { SpecialSchedule, WorkSchedule } from '../../types/app';

interface AdminScheduleSectionProps {
  todayDateStr: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

const WEEKDAYS = [
  { id: 1, label: 'Senin' },
  { id: 2, label: 'Selasa' },
  { id: 3, label: 'Rabu' },
  { id: 4, label: 'Kamis' },
  { id: 5, label: 'Jumat' },
  { id: 6, label: 'Sabtu' },
  { id: 0, label: 'Minggu' },
];

export const AdminScheduleSection: React.FC<AdminScheduleSectionProps> = ({
  todayDateStr,
  onNotify,
}) => {
  const [checkInTime, setCheckInTime] = useState('07:00');
  const [lateToleranceMinutes, setLateToleranceMinutes] = useState(15);
  const [checkOutTime, setCheckOutTime] = useState('14:00');
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [specials, setSpecials] = useState<SpecialSchedule[]>([]);
  const [saving, setSaving] = useState(false);

  // Add special / holiday form
  const [spTitle, setSpTitle] = useState('');
  const [spType, setSpType] = useState<'holiday' | 'special_schedule' | 'academic_event'>('holiday');
  const [spStart, setSpStart] = useState(todayDateStr);
  const [spEnd, setSpEnd] = useState(todayDateStr);
  const [spIn, setSpIn] = useState('07:30');
  const [spOut, setSpOut] = useState('12:00');
  const [spTol, setSpTol] = useState('15');
  const [spNotes, setSpNotes] = useState('');

  const loadSchedule = useCallback(async () => {
    try {
      const res = await apiRequest<{
        workSchedule: WorkSchedule;
        specialSchedules: SpecialSchedule[];
      }>('/api/admin/schedule');
      setCheckInTime(res.workSchedule.checkInTime);
      setLateToleranceMinutes(res.workSchedule.lateToleranceMinutes);
      setCheckOutTime(res.workSchedule.checkOutTime);
      setSelectedDays(
        res.workSchedule.workDays
          .split(',')
          .map(Number)
          .filter((n) => !Number.isNaN(n))
      );
      setSpecials(res.specialSchedules);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memuat pengaturan jadwal.',
        true
      );
    }
  }, [onNotify]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const toggleDay = (dayId: number) => {
    setSelectedDays((prev) =>
      prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]
    );
  };

  const handleSaveWorkSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedDays.length === 0) {
      onNotify('Pilih minimal satu hari kerja.', true);
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/admin/schedule', {
        method: 'PUT',
        body: JSON.stringify({
          checkInTime,
          lateToleranceMinutes: Number(lateToleranceMinutes),
          checkOutTime,
          workDays: selectedDays.join(','),
        }),
      });
      onNotify('Pengaturan jam kerja berhasil disimpan.');
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menyimpan jam kerja.',
        true
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddSpecial = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/special-schedules', {
        method: 'POST',
        body: JSON.stringify({
          title: spTitle,
          type: spType,
          startDate: spStart,
          endDate: spEnd,
          customCheckIn: spType === 'special_schedule' ? spIn : '',
          customCheckOut: spType === 'special_schedule' ? spOut : '',
          customToleranceMinutes: spType === 'special_schedule' ? Number(spTol) : null,
          notes: spNotes,
        }),
      });
      setSpTitle('');
      setSpNotes('');
      onNotify('Agenda / hari libur berhasil ditambahkan ke kalender.');
      await loadSchedule();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menambah kalender.',
        true
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSpecial = async (id: number) => {
    try {
      await apiRequest(`/api/admin/special-schedules/${id}`, {
        method: 'DELETE',
      });
      onNotify('Agenda kalender dihapus.');
      await loadSchedule();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal menghapus agenda.',
        true
      );
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Default Work Hours */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-5">
        <div className="flex items-center gap-2.5">
          <Clock className="h-5 w-5 text-[#0F2647]" />
          <h2 className="text-lg font-bold text-[#0F2647]">
            Pengaturan Jam Kerja (WITA)
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-600">
          Zona waktu otomatis menggunakan Asia/Makassar (WITA).
        </p>

        <form onSubmit={handleSaveWorkSchedule} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="sched-in"
                className="block text-sm font-semibold text-slate-700"
              >
                Jam Masuk
              </label>
              <input
                id="sched-in"
                type="time"
                required
                value={checkInTime}
                onChange={(e) => setCheckInTime(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono min-h-[44px]"
              />
            </div>
            <div>
              <label
                htmlFor="sched-out"
                className="block text-sm font-semibold text-slate-700"
              >
                Jam Pulang
              </label>
              <input
                id="sched-out"
                type="time"
                required
                value={checkOutTime}
                onChange={(e) => setCheckOutTime(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-mono min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="sched-tol"
              className="block text-sm font-semibold text-slate-700"
            >
              Batas Toleransi Keterlambatan (Menit)
            </label>
            <input
              id="sched-tol"
              type="number"
              min={0}
              max={180}
              required
              value={lateToleranceMinutes}
              onChange={(e) => setLateToleranceMinutes(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono min-h-[44px]"
            />
          </div>

          <div>
            <span className="block text-sm font-semibold text-slate-700">
              Hari Kerja Sekolah
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {WEEKDAYS.map((day) => {
                const active = selectedDays.includes(day.id);
                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => toggleDay(day.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors min-h-[38px] ${
                      active
                        ? 'border-[#0F2647] bg-[#0F2647] text-white'
                        : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-[#0F2647] px-4 py-3 text-sm font-bold text-white hover:bg-[#173663] disabled:opacity-60 min-h-[48px]"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Jam Kerja'}
          </button>
        </form>
      </section>

      {/* Holidays, Special Schedules, Academic Calendar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7 space-y-6">
        <div>
          <div className="flex items-center gap-2.5">
            <Calendar className="h-5 w-5 text-[#0F2647]" />
            <h2 className="text-lg font-bold text-[#0F2647]">
              Hari Libur, Jadwal Khusus & Kalender Akademik
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Atur hari libur resmi, jam masuk khusus (misal Ramadhan/Ujian), atau agenda akademik.
          </p>
        </div>

        <form
          onSubmit={handleAddSpecial}
          className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="sp-title" className="block text-xs font-semibold text-slate-700">
                Nama Hari Libur / Kegiatan
              </label>
              <input
                id="sp-title"
                type="text"
                required
                minLength={2}
                value={spTitle}
                onChange={(e) => setSpTitle(e.target.value)}
                placeholder="Contoh: Libur Maulid / Jadwal Ramadhan"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="sp-type" className="block text-xs font-semibold text-slate-700">
                Kategori
              </label>
              <select
                id="sp-type"
                value={spType}
                onChange={(e) =>
                  setSpType(
                    e.target.value as 'holiday' | 'special_schedule' | 'academic_event'
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="holiday">Hari Libur (Tidak Ada Absensi)</option>
                <option value="special_schedule">Jadwal Jam Khusus</option>
                <option value="academic_event">Agenda Kalender Akademik</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sp-start" className="block text-xs font-semibold text-slate-700">
                Dari Tanggal
              </label>
              <input
                id="sp-start"
                type="date"
                required
                value={spStart}
                onChange={(e) => setSpStart(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="sp-end" className="block text-xs font-semibold text-slate-700">
                Sampai Tanggal
              </label>
              <input
                id="sp-end"
                type="date"
                required
                value={spEnd}
                onChange={(e) => setSpEnd(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          {spType === 'special_schedule' && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="sp-in" className="block text-xs font-semibold text-slate-700">
                  Jam Masuk Khusus
                </label>
                <input
                  id="sp-in"
                  type="time"
                  value={spIn}
                  onChange={(e) => setSpIn(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="sp-out" className="block text-xs font-semibold text-slate-700">
                  Jam Pulang Khusus
                </label>
                <input
                  id="sp-out"
                  type="time"
                  value={spOut}
                  onChange={(e) => setSpOut(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="sp-tol" className="block text-xs font-semibold text-slate-700">
                  Toleransi (Mnt)
                </label>
                <input
                  id="sp-tol"
                  type="number"
                  min={0}
                  max={180}
                  value={spTol}
                  onChange={(e) => setSpTol(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="sp-notes" className="block text-xs font-semibold text-slate-700">
                Catatan (Opsional)
              </label>
              <input
                id="sp-notes"
                type="text"
                value={spNotes}
                onChange={(e) => setSpNotes(e.target.value)}
                placeholder="Keterangan tambahan..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F2647] px-4 py-2 text-sm font-bold text-white hover:bg-[#173663] whitespace-nowrap min-h-[38px]"
            >
              <Plus className="h-4 w-4 text-[#E5C158]" />
              <span>Tambahkan</span>
            </button>
          </div>
        </form>

        <div>
          <h3 className="text-sm font-bold text-[#0F2647]">
            Daftar Kalender Terjadwal
          </h3>
          {specials.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              Belum ada hari libur atau jadwal khusus yang ditambahkan.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100">
              {specials.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-600">
                      <span className="font-mono tabular-nums">
                        {item.startDate === item.endDate
                          ? item.startDate
                          : `${item.startDate} s.d. ${item.endDate}`}
                      </span>
                      {' · '}
                      {item.type === 'holiday'
                        ? 'Hari Libur'
                        : item.type === 'special_schedule'
                          ? `Jadwal Khusus (${item.customCheckIn} – ${item.customCheckOut})`
                          : 'Kalender Akademik'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSpecial(item.id)}
                    aria-label={`Hapus ${item.title}`}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
