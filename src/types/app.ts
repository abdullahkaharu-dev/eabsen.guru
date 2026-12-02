export type UserRole = 'admin' | 'guru';

export type AttendanceStatus =
  | 'HADIR'
  | 'TERLAMBAT'
  | 'IZIN'
  | 'SAKIT'
  | 'DINAS LUAR'
  | 'ALPA';

export interface UserProfile {
  id: number;
  uid: string | null;
  username: string;
  email: string | null;
  role: UserRole;
  fullName: string;
  nip: string | null;
  position: string;
  phone: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

export interface InstitutionSettings {
  id: number;
  appName: string;
  schoolName: string;
  address: string;
  academicYear: string;
  semester: string;
  npsn: string | null;
  principalName: string;
  principalNip: string | null;
  logoDataUrl: string | null;
}

export interface WorkSchedule {
  id: number;
  checkInTime: string;
  lateToleranceMinutes: number;
  checkOutTime: string;
  workDays: string;
  timezone: string;
}

export interface SpecialSchedule {
  id: number;
  startDate: string;
  endDate: string;
  title: string;
  type: 'holiday' | 'special_schedule' | 'academic_event';
  customCheckIn: string | null;
  customCheckOut: string | null;
  customToleranceMinutes: number | null;
  notes: string | null;
}

export interface EffectiveSchedule {
  dateStr: string;
  dayOfWeek: number;
  isWorkingDay: boolean;
  isHoliday: boolean;
  holidayTitle: string | null;
  specialTitle: string | null;
  checkInTime: string;
  checkOutTime: string;
  lateToleranceMinutes: number;
}

export interface ServerTimeParts {
  dateStr: string;
  timeStr: string;
  hhmm: string;
  dayOfWeek: number;
  displayDate: string;
}

export interface AttendanceRecord {
  id: number;
  userId: number;
  date: string;
  checkInAt: string | null;
  checkInTimeStr: string | null;
  checkOutAt: string | null;
  checkOutTimeStr: string | null;
  status: AttendanceStatus;
  lateMinutes: number;
  notes: string | null;
  correctionReason: string | null;
}

export interface LeaveRequest {
  id: number;
  userId: number;
  leaveType: 'IZIN' | 'SAKIT' | 'DINAS LUAR';
  startDate: string;
  endDate: string;
  reason: string;
  attachmentNote: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AdminDashboardRow {
  teacherId: number;
  fullName: string;
  nip: string | null;
  position: string;
  avatarUrl: string | null;
  date: string;
  recordId: number | null;
  checkInTimeStr: string | null;
  checkOutTimeStr: string | null;
  status: AttendanceStatus | 'BELUM ABSEN';
  lateMinutes: number;
  notes: string;
  correctionReason: string;
}

export interface AdminDashboardResponse {
  date: string;
  serverTime: ServerTimeParts;
  effectiveSchedule: EffectiveSchedule;
  summary: {
    totalTeachers: number;
    hadirCount: number;
    terlambatCount: number;
    izinCount: number;
    sakitCount: number;
    dinasLuarCount: number;
    alpaCount: number;
    belumAbsenCount: number;
    sudahPulangCount: number;
    pendingLeavesCount: number;
  };
  rows: AdminDashboardRow[];
}

export interface ReportDataResponse {
  institution: InstitutionSettings;
  period: {
    startDate: string;
    endDate: string;
    label: string;
  };
  workingDaysCount: number;
  records: Array<{
    id: number;
    date: string;
    userId: number;
    fullName: string;
    nip: string;
    position: string;
    checkInTimeStr: string;
    checkOutTimeStr: string;
    status: string;
    lateMinutes: number;
    notes: string;
    correctionReason: string;
  }>;
  recap: Array<{
    teacherId: number;
    fullName: string;
    nip: string;
    position: string;
    hadir: number;
    terlambat: number;
    izin: number;
    sakit: number;
    dinasLuar: number;
    alpa: number;
    totalLateMinutes: number;
    totalEffectivePresent: number;
    attendanceRatePercent: number;
  }>;
}

export interface AuditLogEntry {
  id: number;
  actorUserId: number | null;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: string;
  createdAt: string;
}
