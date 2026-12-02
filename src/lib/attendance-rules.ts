export type AttendanceStatus =
  | 'HADIR'
  | 'TERLAMBAT'
  | 'IZIN'
  | 'SAKIT'
  | 'DINAS LUAR'
  | 'ALPA';

export interface WorkScheduleConfig {
  checkInTime: string; // HH:mm
  lateToleranceMinutes: number;
  checkOutTime: string; // HH:mm
  workDays: string; // comma-separated 0..6 (0=Sunday, 1=Monday ... 6=Saturday)
  timezone?: string;
}

export interface SpecialScheduleRule {
  id?: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  title: string;
  type: 'holiday' | 'special_schedule' | 'academic_event' | string;
  customCheckIn?: string | null;
  customCheckOut?: string | null;
  customToleranceMinutes?: number | null;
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

export interface WitaDateTimeParts {
  dateStr: string; // YYYY-MM-DD
  timeStr: string; // HH:mm:ss
  hhmm: string; // HH:mm
  dayOfWeek: number; // 0=Sunday .. 6=Saturday
  displayDate: string; // e.g., Rabu, 02 Desember 2026
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getWitaDateTimeParts(date: Date = new Date()): WitaDateTimeParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const hour = map.hour === '24' ? '00' : map.hour;
  const dateStr = `${map.year}-${map.month}-${map.day}`;
  const timeStr = `${hour}:${map.minute}:${map.second}`;
  const hhmm = `${hour}:${map.minute}`;
  const dayOfWeek = WEEKDAY_MAP[map.weekday] ?? 1;

  const displayFormatter = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return {
    dateStr,
    timeStr,
    hhmm,
    dayOfWeek,
    displayDate: displayFormatter.format(date),
  };
}

export function getDayOfWeekFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return 1;
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function validateTimeHHmm(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function validateDateYYYYMMDD(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseTimeToMinutes(timeStr: string): number {
  const parts = timeStr.split(':').map(Number);
  const hours = parts[0] ?? 0;
  const minutes = parts[1] ?? 0;
  return hours * 60 + minutes;
}

export function resolveEffectiveSchedule(
  dateStr: string,
  baseSchedule: WorkScheduleConfig,
  specialSchedules: SpecialScheduleRule[] = []
): EffectiveSchedule {
  const dayOfWeek = getDayOfWeekFromDateStr(dateStr);
  const workDaysList = baseSchedule.workDays
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 6);

  const matchingHoliday = specialSchedules.find(
    (s) => s.type === 'holiday' && s.startDate <= dateStr && dateStr <= s.endDate
  );

  if (matchingHoliday) {
    return {
      dateStr,
      dayOfWeek,
      isWorkingDay: false,
      isHoliday: true,
      holidayTitle: matchingHoliday.title,
      specialTitle: null,
      checkInTime: baseSchedule.checkInTime,
      checkOutTime: baseSchedule.checkOutTime,
      lateToleranceMinutes: baseSchedule.lateToleranceMinutes,
    };
  }

  const matchingSpecial = specialSchedules.find(
    (s) =>
      s.type === 'special_schedule' &&
      s.startDate <= dateStr &&
      dateStr <= s.endDate
  );

  const isScheduledWeekday = workDaysList.includes(dayOfWeek);

  if (matchingSpecial) {
    return {
      dateStr,
      dayOfWeek,
      isWorkingDay: true,
      isHoliday: false,
      holidayTitle: null,
      specialTitle: matchingSpecial.title,
      checkInTime:
        matchingSpecial.customCheckIn && validateTimeHHmm(matchingSpecial.customCheckIn)
          ? matchingSpecial.customCheckIn
          : baseSchedule.checkInTime,
      checkOutTime:
        matchingSpecial.customCheckOut && validateTimeHHmm(matchingSpecial.customCheckOut)
          ? matchingSpecial.customCheckOut
          : baseSchedule.checkOutTime,
      lateToleranceMinutes:
        typeof matchingSpecial.customToleranceMinutes === 'number'
          ? matchingSpecial.customToleranceMinutes
          : baseSchedule.lateToleranceMinutes,
    };
  }

  return {
    dateStr,
    dayOfWeek,
    isWorkingDay: isScheduledWeekday,
    isHoliday: false,
    holidayTitle: null,
    specialTitle: null,
    checkInTime: baseSchedule.checkInTime,
    checkOutTime: baseSchedule.checkOutTime,
    lateToleranceMinutes: baseSchedule.lateToleranceMinutes,
  };
}

export function evaluateCheckInStatus(
  arrivalTimeStr: string,
  schedule: Pick<EffectiveSchedule, 'checkInTime' | 'lateToleranceMinutes'>
): { status: 'HADIR' | 'TERLAMBAT'; lateMinutes: number } {
  const arrivalMinutes = parseTimeToMinutes(arrivalTimeStr);
  const scheduledMinutes = parseTimeToMinutes(schedule.checkInTime);
  const deadlineMinutes = scheduledMinutes + Math.max(0, schedule.lateToleranceMinutes);

  if (arrivalMinutes <= deadlineMinutes) {
    return {
      status: 'HADIR',
      lateMinutes: 0,
    };
  }

  return {
    status: 'TERLAMBAT',
    lateMinutes: Math.max(1, arrivalMinutes - scheduledMinutes),
  };
}

export function enumerateDatesInRange(
  startDate: string,
  endDate: string,
  maxDays = 366
): string[] {
  if (!validateDateYYYYMMDD(startDate) || !validateDateYYYYMMDD(endDate)) {
    return [];
  }
  if (startDate > endDate) return [];

  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const start = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));

  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && dates.length < maxDays) {
    const y = cursor.getUTCFullYear();
    const m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cursor.getUTCDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export type ReportPeriodType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'semester'
  | 'yearly';

export function computePeriodDateRange(
  periodType: ReportPeriodType,
  referenceDateStr: string,
  semester: 'Ganjil' | 'Genap' = 'Ganjil'
): { startDate: string; endDate: string; label: string } {
  const safeDate = validateDateYYYYMMDD(referenceDateStr)
    ? referenceDateStr
    : '2026-12-02';
  const [y, m, d] = safeDate.split('-').map(Number);
  const ref = new Date(Date.UTC(y, m - 1, d));

  const fmt = (dt: Date) => {
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  };

  if (periodType === 'daily') {
    return {
      startDate: safeDate,
      endDate: safeDate,
      label: `Harian (${safeDate})`,
    };
  }

  if (periodType === 'weekly') {
    // Monday to Sunday containing reference date
    const day = ref.getUTCDay(); // 0=Sun..6=Sat
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(ref);
    monday.setUTCDate(ref.getUTCDate() + diffToMonday);
    const sunday = new Date(monday);
    sunday.setUTCDate(monday.getUTCDate() + 6);
    const startDate = fmt(monday);
    const endDate = fmt(sunday);
    return {
      startDate,
      endDate,
      label: `Mingguan (${startDate} s.d. ${endDate})`,
    };
  }

  if (periodType === 'monthly') {
    const first = new Date(Date.UTC(y, m - 1, 1));
    const last = new Date(Date.UTC(y, m, 0));
    const startDate = fmt(first);
    const endDate = fmt(last);
    const monthNames = [
      'Januari',
      'Februari',
      'Maret',
      'April',
      'Mei',
      'Juni',
      'Juli',
      'Agustus',
      'September',
      'Oktober',
      'November',
      'Desember',
    ];
    return {
      startDate,
      endDate,
      label: `Bulan ${monthNames[m - 1]} ${y}`,
    };
  }

  if (periodType === 'semester') {
    if (semester === 'Ganjil') {
      // Juli - Desember
      return {
        startDate: `${y}-07-01`,
        endDate: `${y}-12-31`,
        label: `Semester Ganjil ${y}`,
      };
    }
    // Januari - Juni
    return {
      startDate: `${y}-01-01`,
      endDate: `${y}-06-30`,
      label: `Semester Genap ${y}`,
    };
  }

  return {
    startDate: `${y}-01-01`,
    endDate: `${y}-12-31`,
    label: `Tahunan ${y}`,
  };
}

export interface TeacherSummaryInput {
  id: number;
  fullName: string;
  nip: string;
  position: string;
}

export interface AttendanceRecordInput {
  userId: number;
  date: string;
  status: AttendanceStatus | string;
  lateMinutes: number;
}

export interface TeacherRecapRow {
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
}

export function aggregateTeacherRecap(
  teachers: TeacherSummaryInput[],
  records: AttendanceRecordInput[],
  expectedWorkingDays: number
): TeacherRecapRow[] {
  const byTeacher = new Map<number, AttendanceRecordInput[]>();
  for (const r of records) {
    const list = byTeacher.get(r.userId) ?? [];
    list.push(r);
    byTeacher.set(r.userId, list);
  }

  return teachers.map((t) => {
    const list = byTeacher.get(t.id) ?? [];
    let hadir = 0;
    let terlambat = 0;
    let izin = 0;
    let sakit = 0;
    let dinasLuar = 0;
    let alpa = 0;
    let totalLateMinutes = 0;

    for (const rec of list) {
      switch (rec.status) {
        case 'HADIR':
          hadir++;
          break;
        case 'TERLAMBAT':
          terlambat++;
          totalLateMinutes += rec.lateMinutes || 0;
          break;
        case 'IZIN':
          izin++;
          break;
        case 'SAKIT':
          sakit++;
          break;
        case 'DINAS LUAR':
          dinasLuar++;
          break;
        case 'ALPA':
          alpa++;
          break;
      }
    }

    const totalEffectivePresent = hadir + terlambat + dinasLuar;
    const denominator = Math.max(1, expectedWorkingDays);
    const attendanceRatePercent = Math.min(
      100,
      Math.round((totalEffectivePresent / denominator) * 100)
    );

    return {
      teacherId: t.id,
      fullName: t.fullName,
      nip: t.nip,
      position: t.position,
      hadir,
      terlambat,
      izin,
      sakit,
      dinasLuar,
      alpa,
      totalLateMinutes,
      totalEffectivePresent,
      attendanceRatePercent,
    };
  });
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(username);
}
