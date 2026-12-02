import React from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Clock,
  FileText,
  HeartPulse,
  MinusCircle,
} from 'lucide-react';

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const normalized = status.toUpperCase();

  const configs: Record<
    string,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    HADIR: {
      label: 'Hadir',
      classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />,
    },
    TERLAMBAT: {
      label: 'Terlambat',
      classes: 'border-amber-200 bg-amber-50 text-amber-800',
      icon: <Clock className="h-3.5 w-3.5 text-amber-700" />,
    },
    IZIN: {
      label: 'Izin',
      classes: 'border-blue-200 bg-blue-50 text-blue-800',
      icon: <FileText className="h-3.5 w-3.5 text-blue-700" />,
    },
    SAKIT: {
      label: 'Sakit',
      classes: 'border-violet-200 bg-violet-50 text-violet-800',
      icon: <HeartPulse className="h-3.5 w-3.5 text-violet-700" />,
    },
    'DINAS LUAR': {
      label: 'Dinas Luar',
      classes: 'border-sky-200 bg-sky-50 text-sky-800',
      icon: <Briefcase className="h-3.5 w-3.5 text-sky-700" />,
    },
    ALPA: {
      label: 'Alpa',
      classes: 'border-red-200 bg-red-50 text-red-800',
      icon: <AlertCircle className="h-3.5 w-3.5 text-red-700" />,
    },
    'BELUM ABSEN': {
      label: 'Belum Absen',
      classes: 'border-slate-200 bg-slate-100 text-slate-700',
      icon: <MinusCircle className="h-3.5 w-3.5 text-slate-500" />,
    },
    PENDING: {
      label: 'Menunggu',
      classes: 'border-amber-200 bg-amber-50 text-amber-800',
      icon: <Clock className="h-3.5 w-3.5 text-amber-700" />,
    },
    APPROVED: {
      label: 'Disetujui',
      classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />,
    },
    REJECTED: {
      label: 'Ditolak',
      classes: 'border-red-200 bg-red-50 text-red-800',
      icon: <AlertCircle className="h-3.5 w-3.5 text-red-700" />,
    },
  };

  const cfg = configs[normalized] ?? {
    label: status,
    classes: 'border-slate-200 bg-slate-50 text-slate-700',
    icon: <MinusCircle className="h-3.5 w-3.5 text-slate-500" />,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${cfg.classes}`}
    >
      {cfg.icon}
      <span>{cfg.label}</span>
    </span>
  );
};
