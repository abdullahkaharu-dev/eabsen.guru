import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
} from 'lucide-react';
import type {
  InstitutionSettings,
  ServerTimeParts,
  UserProfile,
} from '../types/app';
import { PWAInstallButton } from './PWAInstallButton';
import { AdminLeavesSection } from './admin/AdminLeavesSection';
import { AdminOverviewSection } from './admin/AdminOverviewSection';
import { AdminReportsSection } from './admin/AdminReportsSection';
import { AdminScheduleSection } from './admin/AdminScheduleSection';
import { AdminSettingsSection } from './admin/AdminSettingsSection';
import { AdminTeachersSection } from './admin/AdminTeachersSection';

interface AdminDashboardProps {
  user: UserProfile;
  institution: InstitutionSettings;
  initialServerTime: ServerTimeParts;
  onInstitutionUpdated: (inst: InstitutionSettings) => void;
  onLogout: () => void;
}

type AdminSection =
  | 'overview'
  | 'teachers'
  | 'schedule'
  | 'leaves'
  | 'reports'
  | 'settings';

const DEFAULT_CREST = '/src/assets/images/madrasah_emblem_crest_1796231697763.jpg';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  institution,
  initialServerTime,
  onInstitutionUpdated,
  onLogout,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [toast, setToast] = useState<{ text: string; isError: boolean } | null>(
    null
  );
  const [liveTime, setLiveTime] = useState(initialServerTime.timeStr);

  useEffect(() => {
    const timer = setInterval(() => {
      const formatted = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Makassar',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).format(new Date());
      setLiveTime(formatted);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const notify = React.useCallback((text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  const navItems: Array<{
    id: AdminSection;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'overview',
      label: 'Ringkasan Harian',
      shortLabel: 'Beranda',
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      id: 'teachers',
      label: 'Manajemen Guru',
      shortLabel: 'Guru',
      icon: <Users className="h-4 w-4" />,
    },
    {
      id: 'schedule',
      label: 'Jam Kerja & Kalender',
      shortLabel: 'Jadwal',
      icon: <CalendarClock className="h-4 w-4" />,
    },
    {
      id: 'leaves',
      label: 'Verifikasi Izin & Sakit',
      shortLabel: 'Izin',
      icon: <ClipboardCheck className="h-4 w-4" />,
    },
    {
      id: 'reports',
      label: 'Laporan PDF & Excel',
      shortLabel: 'Laporan',
      icon: <FileBarChart2 className="h-4 w-4" />,
    },
    {
      id: 'settings',
      label: 'Lembaga & Keamanan',
      shortLabel: 'Pengaturan',
      icon: <Settings className="h-4 w-4" />,
    },
  ];

  const logoSrc = institution.logoDataUrl?.trim() || DEFAULT_CREST;

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-20 lg:flex lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:shrink-0 lg:flex-col lg:justify-between lg:bg-[#0F2647] lg:text-white">
        <div>
          <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
            <img
              src={logoSrc}
              alt={institution.schoolName}
              referrerPolicy="no-referrer"
              className="h-10 w-10 shrink-0 rounded-lg border border-[#C59B27]/60 bg-white object-contain p-0.5"
            />
            <div className="min-w-0">
              <p className="font-display text-xs font-bold leading-snug text-white">
                {institution.schoolName}
              </p>
              <p className="mt-0.5 text-[11px] text-[#E5C158]">Panel Administrator</p>
            </div>
          </div>

          <nav aria-label="Menu Admin" className="space-y-1 p-3">
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors min-h-[44px] ${
                    active
                      ? 'bg-[#173663] text-[#E5C158]'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-white/10 p-4 space-y-3">
          <div className="rounded-xl bg-white/5 p-3">
            <p className="text-xs text-slate-300">Waktu Server (WITA)</p>
            <p className="mt-0.5 font-mono text-lg font-bold text-[#E5C158] tabular-nums">
              {liveTime}
            </p>
            <p className="text-[11px] text-slate-300">{initialServerTime.displayDate}</p>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {user.fullName}
              </p>
              <p className="truncate text-[11px] text-slate-300">
                @{user.username}
              </p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Keluar dari akun Admin"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white hover:bg-white/20"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src={logoSrc}
                alt={institution.schoolName}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-lg border border-slate-200 object-contain p-0.5 lg:hidden"
              />
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold text-[#0F2647] sm:text-lg">
                  {navItems.find((i) => i.id === section)?.label}
                </h1>
                <p className="hidden text-xs text-slate-500 sm:block">
                  {institution.schoolName} · Tahun Pelajaran {institution.academicYear} ({institution.semester})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <span className="hidden font-mono text-xs font-semibold text-[#0F2647] tabular-nums sm:inline lg:hidden">
                {liveTime} WITA
              </span>
              <PWAInstallButton variant="header" />
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 lg:hidden min-h-[40px]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 space-y-6">
          {toast && (
            <div
              role="status"
              className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
                toast.isError
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {toast.isError ? (
                <AlertTriangle className="h-5 w-5 shrink-0 text-red-700" />
              ) : (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
              )}
              <span>{toast.text}</span>
            </div>
          )}

          {section === 'overview' && (
            <AdminOverviewSection
              todayDateStr={initialServerTime.dateStr}
              onNotify={notify}
            />
          )}
          {section === 'teachers' && (
            <AdminTeachersSection onNotify={notify} />
          )}
          {section === 'schedule' && (
            <AdminScheduleSection
              todayDateStr={initialServerTime.dateStr}
              onNotify={notify}
            />
          )}
          {section === 'leaves' && <AdminLeavesSection onNotify={notify} />}
          {section === 'reports' && (
            <AdminReportsSection
              todayDateStr={initialServerTime.dateStr}
              onNotify={notify}
            />
          )}
          {section === 'settings' && (
            <AdminSettingsSection
              institution={institution}
              onInstitutionUpdated={onInstitutionUpdated}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav (<= 15% sticky height cap) */}
      <nav
        aria-label="Navigasi Admin Mobile"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-6 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden"
      >
        {navItems.map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`flex flex-col items-center justify-center gap-1 px-1 ${
                active ? 'text-[#0F2647] font-bold' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full text-[10px]">
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
