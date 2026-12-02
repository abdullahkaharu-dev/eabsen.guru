import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  username: text('username').notNull().unique(),
  email: text('email').default(''),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('guru'), // 'admin' | 'guru'
  fullName: text('full_name').notNull(),
  nip: text('nip').default(''),
  position: text('position').notNull().default('Guru Madrasah'),
  phone: text('phone').default(''),
  avatarUrl: text('avatar_url').default(''),
  isActive: boolean('is_active').notNull().default(true),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const institutionSettings = pgTable('institution_settings', {
  id: serial('id').primaryKey(),
  appName: text('app_name').notNull().default('SISTEM INFORMASI DAFTAR HADIR GURU'),
  schoolName: text('school_name').notNull().default('MIS AL-AWWALIYAH KARYAMUKTI'),
  address: text('address').notNull().default('Karyamukti, Kecamatan Mootilango, Kabupaten Gorontalo'),
  academicYear: text('academic_year').notNull().default('2026/2027'),
  semester: text('semester').notNull().default('Ganjil'),
  npsn: text('npsn').default(''),
  principalName: text('principal_name').notNull().default('Kepala Madrasah'),
  principalNip: text('principal_nip').default(''),
  logoDataUrl: text('logo_data_url').default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const workSchedules = pgTable('work_schedules', {
  id: serial('id').primaryKey(),
  checkInTime: text('check_in_time').notNull().default('07:00'),
  lateToleranceMinutes: integer('late_tolerance_minutes').notNull().default(15),
  checkOutTime: text('check_out_time').notNull().default('14:00'),
  workDays: text('work_days').notNull().default('1,2,3,4,5,6'), // 0=Min, 1=Sen ... 6=Sab
  timezone: text('timezone').notNull().default('Asia/Makassar'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const specialSchedules = pgTable('special_schedules', {
  id: serial('id').primaryKey(),
  startDate: text('start_date').notNull(), // YYYY-MM-DD
  endDate: text('end_date').notNull(), // YYYY-MM-DD
  title: text('title').notNull(),
  type: text('type').notNull().default('holiday'), // 'holiday' | 'special_schedule' | 'academic_event'
  customCheckIn: text('custom_check_in').default(''),
  customCheckOut: text('custom_check_out').default(''),
  customToleranceMinutes: integer('custom_tolerance_minutes'),
  notes: text('notes').default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const attendanceRecords = pgTable(
  'attendance_records',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    date: text('date').notNull(), // YYYY-MM-DD in Asia/Makassar (WITA)
    checkInAt: timestamp('check_in_at', { withTimezone: true }),
    checkInTimeStr: text('check_in_time_str'),
    checkOutAt: timestamp('check_out_at', { withTimezone: true }),
    checkOutTimeStr: text('check_out_time_str'),
    status: text('status').notNull().default('HADIR'), // HADIR | TERLAMBAT | IZIN | SAKIT | DINAS LUAR | ALPA
    lateMinutes: integer('late_minutes').notNull().default(0),
    notes: text('notes').default(''),
    correctionReason: text('correction_reason').default(''),
    correctedByUserId: integer('corrected_by_user_id'),
    correctedAt: timestamp('corrected_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('attendance_user_date_idx').on(table.userId, table.date),
  ]
);

export const leaveRequests = pgTable('leave_requests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  leaveType: text('leave_type').notNull(), // 'IZIN' | 'SAKIT' | 'DINAS LUAR'
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  reason: text('reason').notNull(),
  attachmentNote: text('attachment_note').default(''),
  status: text('status').notNull().default('PENDING'), // 'PENDING' | 'APPROVED' | 'REJECTED'
  reviewedByUserId: integer('reviewed_by_user_id'),
  reviewNotes: text('review_notes').default(''),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id'),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').default(''),
  details: text('details').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable('sessions', {
  id: serial('id').primaryKey(),
  tokenHash: text('token_hash').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
