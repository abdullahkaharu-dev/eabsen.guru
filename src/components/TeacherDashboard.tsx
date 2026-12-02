import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  FilePlus2,
  History,
  Home,
  KeyRound,
  LogIn,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  AttendanceRecord,
  EffectiveSchedule,
  InstitutionSettings,
  LeaveRequest,
  ServerTimeParts,
  UserProfile,
} from '../types/app';
import { PWAInstallButton } from './PWAInstallButton';
import { StatusBadge } from './StatusBadge';

interface TeacherDashboardProps {
  user: UserProfile;
  institution: InstitutionSettings;
  initialServerTime: ServerTimeParts;
  onLogout: () => void;
  onUserUpdated: (user: UserProfile) => void;
}

type TeacherTab = 'home' | 'history' | 'leaves' | 'account';

interface TodayResponse {
  serverTime: ServerTimeParts;
  effectiveSchedule: EffectiveSchedule;
  record: AttendanceRecord | null;
  activeLeaveToday: LeaveRequest | null;
}

const DEFAULT_CREST = '/src/assets/images/madrasah_emblem_crest_1796231697763.jpg';

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  user,
  institution,
  initialServerTime,
  onLogout,
  onUserUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<TeacherTab>(
    user.mustChangePassword ? 'account' : 'home'
  );
  const [todayData, setTodayData] = useState<TodayResponse | null>(null);
  const [history, setHistory] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Live WITA server clock ticked locally from server snapshot
  const [liveTimeStr, setLiveTimeStr] = useState(initialServerTime.timeStr);

  // History filter
  const [filterMonth, setFilterMonth] = useState(
    initialServerTime.dateStr.slice(0, 7)
  );

  // Leave form
  const [leaveType, setLeaveType] = useState<'IZIN' | 'SAKIT' | 'DINAS LUAR'>('IZIN');
  const [leaveStartDate, setLeaveStartDate] = useState(initialServerTime.dateStr);
  const [leaveEndDate, setLeaveEndDate] = useState(initialServerTime.dateStr);
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveAttachmentNote, setLeaveAttachmentNote] = useState('');

  // Change password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const loadTodayAndLeaves = useCallback(async () => {
    try {
      const [todayRes, leavesRes] = await Promise.all([
        apiRequest<TodayResponse>('/api/attendance/today'),
        apiRequest<{ leaves: LeaveRequest[] }>('/api/leaves/my'),
      ]);
      setTodayData(todayRes);
      setLiveTimeStr(todayRes.serverTime.timeStr);
      setLeaves(leavesRes.leaves);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat data kehadiran.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const [year, month] = filterMonth.split('-').map(Number);
      let query = '';
      if (year && month) {
        const start = `${filterMonth}-01`;
        const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const end = `${filterMonth}-${String(lastDay).padStart(2, '0')}`;
        query = `?startDate=${start}&endDate=${end}`;
      }
      const res = await apiRequest<{ records: AttendanceRecord[] }>(
        `/api/attendance/my-history${query}`
      );
      setHistory(res.records);
    } catch {
      // handled silently or via toast
    }
  }, [filterMonth]);

  useEffect(() => {
    loadTodayAndLeaves();
  }, [loadTodayAndLeaves]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Smooth 1s WITA clock tick
  useEffect(() => {
    const timer = setInterval(() => {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Makassar',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(new Date());
      setLiveTimeStr(parts);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleCheckIn = async () => {
    setFeedback(null);
    setActionBusy(true);
    try {
      const res = await apiRequest<{
        message: string;
        record: AttendanceRecord;
        serverTime: ServerTimeParts;
      }>('/api/attendance/check-in', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setTodayData((prev) =>
        prev
          ? { ...prev, record: res.record, serverTime: res.serverTime }
          : prev
      );
      await loadHistory();
      setFeedback({ type: 'success', text: res.message });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mencatat Absen Datang.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleCheckOut = async () => {
    setFeedback(null);
    setActionBusy(true);
    try {
      const res = await apiRequest<{
        message: string;
        record: AttendanceRecord;
        serverTime: ServerTimeParts;
      }>('/api/attendance/check-out', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setTodayData((prev) =>
        prev
          ? { ...prev, record: res.record, serverTime: res.serverTime }
          : prev
      );
      await loadHistory();
      setFeedback({ type: 'success', text: res.message });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mencatat Absen Pulang.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setActionBusy(true);
    try {
      await apiRequest('/api/leaves', {
        method: 'POST',
        body: JSON.stringify({
          leaveType,
          startDate: leaveStartDate,
          endDate: leaveEndDate,
          reason: leaveReason,
          attachmentNote: leaveAttachmentNote,
        }),
      });
      setLeaveReason('');
      setLeaveAttachmentNote('');
      setFeedback({
        type: 'success',
        text: 'Pengajuan izin berhasil dikirim dan menunggu verifikasi Admin.',
      });
      await loadTodayAndLeaves();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengirim pengajuan izin.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword !== confirmNewPassword) {
      setFeedback({ type: 'error', text: 'Konfirmasi password baru tidak cocok.' });
      return;
    }
    setActionBusy(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onUserUpdated({ ...user, mustChangePassword: false });
      setFeedback({ type: 'success', text: res.message });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengubah password.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const recordToday = todayData?.record ?? null;
  const eff = todayData?.effectiveSchedule;
  const hasCheckedIn = Boolean(recordToday?.checkInTimeStr || recordToday);
  const hasCheckedOut = Boolean(recordToday?.checkOutTimeStr);
  const canCheckIn =
    !loading &&
    !actionBusy &&
    !hasCheckedIn &&
    Boolean(eff?.isWorkingDay) &&
    !eff?.isHoliday;
  const canCheckOut =
    !loading &&
    !actionBusy &&
    Boolean(recordToday?.checkInTimeStr) &&
    !hasCheckedOut;

  const logoSrc = institution.logoDataUrl?.trim() || DEFAULT_CREST;

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20 md:pb-8">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-[#0F2647] text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={logoSrc}
              alt={institution.schoolName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-lg border border-[#C59B27]/60 bg-white object-contain p-0.5"
            />
            <span className="truncate font-display text-sm font-bold text-white sm:text-base whitespace-nowrap">
              {institution.schoolName}
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-200">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
                activeTab === 'home'
                  ? 'border-b-2 border-[#E5C158] text-white font-semibold'
                  : 'hover:text-white'
              }`}
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
                activeTab === 'history'
                  ? 'border-b-2 border-[#E5C158] text-white font-semibold'
                  : 'hover:text-white'
              }`}
            >
              Riwayat
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leaves')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
                activeTab === 'leaves'
                  ? 'border-b-2 border-[#E5C158] text-white font-semibold'
                  : 'hover:text-white'
              }`}
            >
              Izin & Sakit
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('account')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors ${
                activeTab === 'account'
                  ? 'border-b-2 border-[#E5C158] text-white font-semibold'
                  : 'hover:text-white'
              }`}
            >
              Akun
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton variant="header" />
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
        {user.mustChangePassword && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
              <span>
                Untuk keamanan akun Anda, silakan ganti password sementara di menu{' '}
                <strong>Akun & Password</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('account')}
              className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
            >
              Ubah Password
            </button>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
            ) : (
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-700" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {activeTab === 'home' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left column: Teacher Profile + Live Server Clock + Main Buttons */}
            <section className="space-y-6 lg:col-span-7">
              {/* Profile & Server Time Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.fullName}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 rounded-full border-2 border-[#C59B27] object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#C59B27] bg-[#0F2647] text-lg font-bold text-white">
                        {user.fullName
                          .split(' ')
                          .slice(0, 2)
                          .map((p) => p[0])
                          .join('')
                          .toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h1 className="text-lg font-bold text-[#0F2647] sm:text-xl">
                        {user.fullName}
                      </h1>
                      <p className="text-xs text-slate-600 sm:text-sm">
                        {user.position}
                        {user.nip ? ` · NIP ${user.nip}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-xs font-medium text-slate-500">
                      Waktu Server (WITA)
                    </p>
                    <p
                      data-testid="teacher-live-clock"
                      className="font-mono text-2xl font-bold text-[#0F2647] tabular-nums sm:text-3xl"
                    >
                      {liveTimeStr}
                    </p>
                    <p className="text-xs text-slate-600">
                      {todayData?.serverTime.displayDate || initialServerTime.displayDate}
                    </p>
                  </div>
                </div>

                {/* Today's Schedule Summary Strip */}
                <div className="mt-5 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-center sm:text-left">
                  <div>
                    <p className="text-xs text-slate-500">Jam Masuk</p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums sm:text-base">
                      {eff?.checkInTime ?? '07:00'} WITA
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Toleransi</p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums sm:text-base">
                      {eff?.lateToleranceMinutes ?? 15} menit
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Jam Pulang</p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums sm:text-base">
                      {eff?.checkOutTime ?? '14:00'} WITA
                    </p>
                  </div>
                </div>

                {eff?.isHoliday && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <strong>Hari Libur:</strong> {eff.holidayTitle}. Absensi tidak dibuka hari ini.
                  </div>
                )}
                {eff && !eff.isHoliday && !eff.isWorkingDay && (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                    Hari ini bukan hari kerja terjadwal.
                  </div>
                )}
                {eff?.specialTitle && (
                  <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
                    <strong>Jadwal Khusus Berlaku:</strong> {eff.specialTitle}
                  </div>
                )}
              </div>

              {/* Primary Two Attendance Buttons */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                <h2 className="text-base font-bold text-[#0F2647]">
                  Pencatatan Kehadiran Hari Ini
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Jam kehadiran dicatat otomatis sesuai waktu server resmi sekolah.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-label="Absen Datang"
                    disabled={!canCheckIn}
                    onClick={handleCheckIn}
                    className="flex flex-col items-center justify-center gap-2 rounded-xl bg-[#0F2647] px-6 py-5 text-white shadow-sm transition-colors hover:bg-[#173663] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 min-h-[96px]"
                  >
                    <LogIn className="h-7 w-7 text-[#E5C158]" />
                    <span className="font-display text-base font-bold tracking-wide">
                      ABSEN DATANG
                    </span>
                    <span className="text-xs opacity-85">
                      {recordToday?.checkInTimeStr
                        ? `Tercatat pukul ${recordToday.checkInTimeStr}`
                        : 'Tekan saat tiba di madrasah'}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-label="Absen Pulang"
                    disabled={!canCheckOut}
                    onClick={handleCheckOut}
                    className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-[#C59B27] bg-[#FFFBEB] px-6 py-5 text-[#0F2647] shadow-sm transition-colors hover:bg-[#FEF3C7] disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 min-h-[96px]"
                  >
                    <LogOut className="h-7 w-7 text-[#B48A1E]" />
                    <span className="font-display text-base font-bold tracking-wide">
                      ABSEN PULANG
                    </span>
                    <span className="text-xs opacity-85">
                      {recordToday?.checkOutTimeStr
                        ? `Tercatat pukul ${recordToday.checkOutTimeStr}`
                        : hasCheckedIn
                          ? 'Tekan saat jam pulang selesai'
                          : 'Lakukan Absen Datang dahulu'}
                    </span>
                  </button>
                </div>

                {/* Today Status Detail (hairline separation instead of nested card) */}
                <div className="mt-6 border-t border-slate-100 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      Status Kehadiran Hari Ini
                    </span>
                    <StatusBadge
                      status={recordToday?.status ?? 'BELUM ABSEN'}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-slate-500">Jam Datang</p>
                      <p className="font-mono font-semibold text-slate-900 tabular-nums">
                        {recordToday?.checkInTimeStr ?? '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Jam Pulang</p>
                      <p className="font-mono font-semibold text-slate-900 tabular-nums">
                        {recordToday?.checkOutTimeStr ?? '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Keterlambatan</p>
                      <p className="font-mono font-semibold text-slate-900 tabular-nums">
                        {recordToday && recordToday.lateMinutes > 0
                          ? `${recordToday.lateMinutes} menit`
                          : '0 menit'}
                      </p>
                    </div>
                  </div>
                  {recordToday?.notes && (
                    <p className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
                      Keterangan: {recordToday.notes}
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Right column: Recent History + Mobile Install Prompt */}
            <aside className="space-y-6 lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-bold text-[#0F2647]">
                    Riwayat Terbaru
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="text-xs font-semibold text-[#0F2647] hover:underline"
                  >
                    Lihat Semua
                  </button>
                </div>

                {history.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">
                    Belum ada catatan kehadiran pada bulan ini.
                  </p>
                ) : (
                  <div className="mt-4 divide-y divide-slate-100">
                    {history.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                            {item.date}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            Datang: {item.checkInTimeStr ?? '-'} · Pulang:{' '}
                            {item.checkOutTimeStr ?? '-'}
                          </p>
                        </div>
                        <StatusBadge status={item.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:hidden">
                <p className="text-sm font-semibold text-[#0F2647]">
                  Pasang di Layar Utama HP
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Akses cepat setiap pagi langsung dari ikon di layar utama ponsel Anda.
                </p>
                <div className="mt-3">
                  <PWAInstallButton variant="card" />
                </div>
              </div>
            </aside>
          </div>
        )}

        {activeTab === 'history' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F2647]">
                  Riwayat Kehadiran Pribadi
                </h2>
                <p className="text-xs text-slate-600">
                  Data kehadiran tercatat permanen dan hanya dapat dikoreksi oleh Admin.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="history-month" className="text-xs font-semibold text-slate-600">
                  Bulan:
                </label>
                <input
                  id="history-month"
                  type="month"
                  value={filterMonth}
                  onChange={(e) => setFilterMonth(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            {history.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Tidak ada catatan kehadiran untuk bulan {filterMonth}.
              </div>
            ) : (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3 pr-4">No</th>
                      <th className="py-3 pr-4">Tanggal</th>
                      <th className="py-3 pr-4">Jam Datang</th>
                      <th className="py-3 pr-4">Jam Pulang</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.map((rec, idx) => (
                      <tr key={rec.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-4 font-mono tabular-nums text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums font-medium text-slate-900">
                          {rec.date}
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums">
                          {rec.checkInTimeStr ?? '-'}
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums">
                          {rec.checkOutTimeStr ?? '-'}
                        </td>
                        <td className="py-3 pr-4">
                          <StatusBadge status={rec.status} />
                        </td>
                        <td className="py-3 text-xs text-slate-600">
                          {rec.lateMinutes > 0
                            ? `Terlambat ${rec.lateMinutes} menit`
                            : rec.notes || rec.correctionReason || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'leaves' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-5">
              <div className="flex items-center gap-2.5">
                <FilePlus2 className="h-5 w-5 text-[#0F2647]" />
                <h2 className="text-lg font-bold text-[#0F2647]">
                  Pengajuan Izin / Sakit / Dinas
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Pengajuan akan diverifikasi oleh Admin Madrasah.
              </p>

              <form onSubmit={handleSubmitLeave} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="leave-type"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Jenis Pengajuan
                  </label>
                  <select
                    id="leave-type"
                    value={leaveType}
                    onChange={(e) =>
                      setLeaveType(e.target.value as 'IZIN' | 'SAKIT' | 'DINAS LUAR')
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 min-h-[44px]"
                  >
                    <option value="IZIN">Izin</option>
                    <option value="SAKIT">Sakit</option>
                    <option value="DINAS LUAR">Dinas Luar</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="leave-start"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Tanggal Mulai
                    </label>
                    <input
                      id="leave-start"
                      type="date"
                      required
                      value={leaveStartDate}
                      onChange={(e) => setLeaveStartDate(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="leave-end"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Tanggal Selesai
                    </label>
                    <input
                      id="leave-end"
                      type="date"
                      required
                      value={leaveEndDate}
                      onChange={(e) => setLeaveEndDate(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 min-h-[44px]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="leave-reason"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Alasan / Keterangan
                  </label>
                  <textarea
                    id="leave-reason"
                    required
                    minLength={5}
                    rows={3}
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Jelaskan keperluan izin, keluhan sakit, atau tugas dinas luar..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor="leave-note"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Nomor Surat / Catatan Lampiran (Opsional)
                  </label>
                  <input
                    id="leave-note"
                    type="text"
                    value={leaveAttachmentNote}
                    onChange={(e) => setLeaveAttachmentNote(e.target.value)}
                    placeholder="Contoh: Surat Keterangan Dokter Puskesmas"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 min-h-[44px]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={actionBusy}
                  className="w-full rounded-lg bg-[#0F2647] px-4 py-3 text-sm font-bold text-white hover:bg-[#173663] disabled:opacity-60 min-h-[48px]"
                >
                  {actionBusy ? 'Mengirim...' : 'Kirim Pengajuan'}
                </button>
              </form>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7">
              <h2 className="text-lg font-bold text-[#0F2647]">
                Daftar Pengajuan Anda
              </h2>
              {leaves.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  Belum ada riwayat pengajuan izin atau sakit.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {leaves.map((l) => (
                    <div key={l.id} className="py-4 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={l.leaveType} />
                          <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                            {l.startDate} s.d. {l.endDate}
                          </span>
                        </div>
                        <StatusBadge status={l.status} />
                      </div>
                      <p className="text-sm text-slate-800">{l.reason}</p>
                      {l.attachmentNote && (
                        <p className="text-xs text-slate-500">
                          Lampiran: {l.attachmentNote}
                        </p>
                      )}
                      {l.reviewNotes && (
                        <p className="text-xs font-medium text-slate-700">
                          Catatan Admin: {l.reviewNotes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {activeTab === 'account' && (
          <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F2647] text-[#E5C158]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#0F2647]">
                  Ubah Password Akun
                </h2>
                <p className="text-xs text-slate-600">
                  Username: <span className="font-mono font-semibold">{user.username}</span>
                </p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="mt-6 space-y-4">
              {!user.mustChangePassword && (
                <div>
                  <label
                    htmlFor="teacher-curr-pw"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Password Saat Ini
                  </label>
                  <input
                    id="teacher-curr-pw"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="teacher-new-pw"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Password Baru (Minimal 6 karakter)
                </label>
                <input
                  id="teacher-new-pw"
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <div>
                <label
                  htmlFor="teacher-confirm-pw"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Konfirmasi Password Baru
                </label>
                <input
                  id="teacher-confirm-pw"
                  type="password"
                  required
                  minLength={6}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm min-h-[44px]"
                />
              </div>

              <button
                type="submit"
                disabled={actionBusy}
                className="w-full rounded-lg bg-[#0F2647] px-4 py-3 text-sm font-bold text-white hover:bg-[#173663] disabled:opacity-60 min-h-[48px]"
              >
                {actionBusy ? 'Menyimpan...' : 'Simpan Password Baru'}
              </button>
            </form>
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (<= 15% sticky height cap) */}
      <nav
        aria-label="Navigasi Guru"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center justify-center gap-1 ${
            activeTab === 'home' ? 'text-[#0F2647] font-bold' : 'text-slate-500'
          }`}
        >
          <Home className="h-5 w-5" />
          <span className="text-[11px]">Absensi</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`flex flex-col items-center justify-center gap-1 ${
            activeTab === 'history' ? 'text-[#0F2647] font-bold' : 'text-slate-500'
          }`}
        >
          <History className="h-5 w-5" />
          <span className="text-[11px]">Riwayat</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('leaves')}
          className={`flex flex-col items-center justify-center gap-1 ${
            activeTab === 'leaves' ? 'text-[#0F2647] font-bold' : 'text-slate-500'
          }`}
        >
          <CalendarDays className="h-5 w-5" />
          <span className="text-[11px]">Izin/Sakit</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('account')}
          className={`flex flex-col items-center justify-center gap-1 ${
            activeTab === 'account' ? 'text-[#0F2647] font-bold' : 'text-slate-500'
          }`}
        >
          <UserIcon className="h-5 w-5" />
          <span className="text-[11px]">Akun</span>
        </button>
      </nav>
    </div>
  );
};
