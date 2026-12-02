import { and, asc, desc, eq, gte, lte, or } from 'drizzle-orm';
import { db } from './index.ts';
import {
  attendanceRecords,
  auditLogs,
  institutionSettings,
  leaveRequests,
  sessions,
  specialSchedules,
  users,
  workSchedules,
} from './schema.ts';

export type SafeUser = Omit<typeof users.$inferSelect, 'passwordHash'>;

export function sanitizeUser(user: typeof users.$inferSelect): SafeUser {
  const { passwordHash: _omitted, ...safe } = user;
  return safe;
}

export async function ensureBaseConfig() {
  try {
    const inst = await db.select().from(institutionSettings).limit(1);
    if (inst.length === 0) {
      await db.insert(institutionSettings).values({
        appName: 'SISTEM INFORMASI DAFTAR HADIR GURU',
        schoolName: 'MIS AL-AWWALIYAH KARYAMUKTI',
        address: 'Karyamukti, Kecamatan Mootilango, Kabupaten Gorontalo',
        academicYear: '2026/2027',
        semester: 'Ganjil',
        principalName: 'Kepala Madrasah',
      });
    }

    const sched = await db.select().from(workSchedules).limit(1);
    if (sched.length === 0) {
      await db.insert(workSchedules).values({
        checkInTime: '07:00',
        lateToleranceMinutes: 15,
        checkOutTime: '14:00',
        workDays: '1,2,3,4,5,6',
        timezone: 'Asia/Makassar',
      });
    }
  } catch (error) {
    console.error('Database query failed in ensureBaseConfig:', error);
    throw new Error('Gagal memuat konfigurasi dasar madrasah.', { cause: error });
  }
}

export async function getInstitutionSettings() {
  try {
    await ensureBaseConfig();
    const rows = await db.select().from(institutionSettings).orderBy(asc(institutionSettings.id)).limit(1);
    return rows[0];
  } catch (error) {
    console.error('Database query failed in getInstitutionSettings:', error);
    throw new Error('Gagal mengambil identitas lembaga.', { cause: error });
  }
}

export async function updateInstitutionSettings(
  data: Partial<Omit<typeof institutionSettings.$inferInsert, 'id' | 'updatedAt'>>
) {
  try {
    const current = await getInstitutionSettings();
    const updated = await db
      .update(institutionSettings)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(institutionSettings.id, current.id))
      .returning();
    return updated[0];
  } catch (error) {
    console.error('Database query failed in updateInstitutionSettings:', error);
    throw new Error('Gagal memperbarui identitas lembaga.', { cause: error });
  }
}

export async function getWorkSchedule() {
  try {
    await ensureBaseConfig();
    const rows = await db.select().from(workSchedules).orderBy(asc(workSchedules.id)).limit(1);
    return rows[0];
  } catch (error) {
    console.error('Database query failed in getWorkSchedule:', error);
    throw new Error('Gagal mengambil pengaturan jam kerja.', { cause: error });
  }
}

export async function updateWorkSchedule(
  data: Partial<Omit<typeof workSchedules.$inferInsert, 'id' | 'updatedAt'>>
) {
  try {
    const current = await getWorkSchedule();
    const updated = await db
      .update(workSchedules)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(workSchedules.id, current.id))
      .returning();
    return updated[0];
  } catch (error) {
    console.error('Database query failed in updateWorkSchedule:', error);
    throw new Error('Gagal memperbarui jam kerja.', { cause: error });
  }
}

export async function listSpecialSchedules() {
  try {
    return await db.select().from(specialSchedules).orderBy(asc(specialSchedules.startDate));
  } catch (error) {
    console.error('Database query failed in listSpecialSchedules:', error);
    throw new Error('Gagal mengambil daftar hari libur dan jadwal khusus.', { cause: error });
  }
}

export async function createSpecialSchedule(
  data: typeof specialSchedules.$inferInsert
) {
  try {
    const inserted = await db.insert(specialSchedules).values(data).returning();
    return inserted[0];
  } catch (error) {
    console.error('Database query failed in createSpecialSchedule:', error);
    throw new Error('Gagal menyimpan jadwal khusus / kalender akademik.', { cause: error });
  }
}

export async function deleteSpecialSchedule(id: number) {
  try {
    const deleted = await db
      .delete(specialSchedules)
      .where(eq(specialSchedules.id, id))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    console.error('Database query failed in deleteSpecialSchedule:', error);
    throw new Error('Gagal menghapus jadwal khusus.', { cause: error });
  }
}

export async function countAdmins(): Promise<number> {
  try {
    const admins = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'admin'));
    return admins.length;
  } catch (error) {
    console.error('Database query failed in countAdmins:', error);
    throw new Error('Gagal memeriksa konfigurasi admin.', { cause: error });
  }
}

export async function findUserByUsername(username: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.username, username))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in findUserByUsername:', error);
    throw new Error('Gagal mencari akun pengguna.', { cause: error });
  }
}

export async function findUserById(id: number) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in findUserById:', error);
    throw new Error('Gagal mengambil data pengguna.', { cause: error });
  }
}

export async function findUserByUidOrEmail(uid: string, email?: string | null) {
  try {
    const condition = email
      ? or(eq(users.uid, uid), eq(users.email, email))
      : eq(users.uid, uid);
    const rows = await db.select().from(users).where(condition).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in findUserByUidOrEmail:', error);
    throw new Error('Gagal mencari akun Google.', { cause: error });
  }
}

export async function createUserAccount(data: typeof users.$inferInsert) {
  try {
    const inserted = await db.insert(users).values(data).returning();
    return inserted[0];
  } catch (error) {
    console.error('Database query failed in createUserAccount:', error);
    throw new Error('Gagal membuat akun pengguna baru.', { cause: error });
  }
}

export async function updateUserAccount(
  id: number,
  data: Partial<Omit<typeof users.$inferInsert, 'id' | 'createdAt'>>
) {
  try {
    const updated = await db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database query failed in updateUserAccount:', error);
    throw new Error('Gagal memperbarui data pengguna.', { cause: error });
  }
}

export async function listTeachers(includeInactive = true) {
  try {
    const condition = includeInactive
      ? eq(users.role, 'guru')
      : and(eq(users.role, 'guru'), eq(users.isActive, true));
    const rows = await db
      .select()
      .from(users)
      .where(condition)
      .orderBy(asc(users.fullName));
    return rows.map(sanitizeUser);
  } catch (error) {
    console.error('Database query failed in listTeachers:', error);
    throw new Error('Gagal mengambil daftar guru.', { cause: error });
  }
}

export async function listAllUsersSafe() {
  try {
    const rows = await db.select().from(users).orderBy(asc(users.role), asc(users.fullName));
    return rows.map(sanitizeUser);
  } catch (error) {
    console.error('Database query failed in listAllUsersSafe:', error);
    throw new Error('Gagal mengambil daftar seluruh pengguna.', { cause: error });
  }
}

export async function createSessionRecord(
  tokenHash: string,
  userId: number,
  expiresAt: Date
) {
  try {
    await db.insert(sessions).values({
      tokenHash,
      userId,
      expiresAt,
    });
  } catch (error) {
    console.error('Database query failed in createSessionRecord:', error);
    throw new Error('Gagal membuat sesi login.', { cause: error });
  }
}

export async function findSessionWithUser(tokenHash: string) {
  try {
    const rows = await db
      .select({
        session: sessions,
        user: users,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(eq(sessions.tokenHash, tokenHash))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in findSessionWithUser:', error);
    throw new Error('Gagal memverifikasi sesi.', { cause: error });
  }
}

export async function deleteSessionByHash(tokenHash: string) {
  try {
    await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  } catch (error) {
    console.error('Database query failed in deleteSessionByHash:', error);
  }
}

export async function deleteSessionsByUserId(userId: number) {
  try {
    await db.delete(sessions).where(eq(sessions.userId, userId));
  } catch (error) {
    console.error('Database query failed in deleteSessionsByUserId:', error);
  }
}

export async function findAttendanceByUserAndDate(userId: number, dateStr: string) {
  try {
    const rows = await db
      .select()
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.userId, userId), eq(attendanceRecords.date, dateStr)))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in findAttendanceByUserAndDate:', error);
    throw new Error('Gagal memeriksa data kehadiran hari ini.', { cause: error });
  }
}

export async function insertAttendanceRecord(
  data: typeof attendanceRecords.$inferInsert
) {
  try {
    const inserted = await db.insert(attendanceRecords).values(data).returning();
    return inserted[0];
  } catch (error: unknown) {
    const pgErr = error as { code?: string };
    if (pgErr?.code === '23505') {
      throw new Error('DUPLICATE_ATTENDANCE');
    }
    console.error('Database query failed in insertAttendanceRecord:', error);
    throw new Error('Gagal menyimpan catatan kehadiran.', { cause: error });
  }
}

export async function updateAttendanceRecord(
  id: number,
  data: Partial<Omit<typeof attendanceRecords.$inferInsert, 'id' | 'createdAt'>>
) {
  try {
    const updated = await db
      .update(attendanceRecords)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(attendanceRecords.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database query failed in updateAttendanceRecord:', error);
    throw new Error('Gagal memperbarui catatan kehadiran.', { cause: error });
  }
}

export async function upsertAttendanceRecord(
  data: typeof attendanceRecords.$inferInsert
) {
  try {
    const result = await db
      .insert(attendanceRecords)
      .values(data)
      .onConflictDoUpdate({
        target: [attendanceRecords.userId, attendanceRecords.date],
        set: {
          checkInAt: data.checkInAt,
          checkInTimeStr: data.checkInTimeStr,
          checkOutAt: data.checkOutAt,
          checkOutTimeStr: data.checkOutTimeStr,
          status: data.status,
          lateMinutes: data.lateMinutes ?? 0,
          notes: data.notes ?? '',
          correctionReason: data.correctionReason ?? '',
          correctedByUserId: data.correctedByUserId ?? null,
          correctedAt: data.correctedAt ?? null,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database query failed in upsertAttendanceRecord:', error);
    throw new Error('Gagal memperbarui catatan kehadiran.', { cause: error });
  }
}

export async function listUserAttendanceHistory(
  userId: number,
  startDate?: string,
  endDate?: string
) {
  try {
    const conditions = [eq(attendanceRecords.userId, userId)];
    if (startDate) conditions.push(gte(attendanceRecords.date, startDate));
    if (endDate) conditions.push(lte(attendanceRecords.date, endDate));

    return await db
      .select()
      .from(attendanceRecords)
      .where(and(...conditions))
      .orderBy(desc(attendanceRecords.date))
      .limit(180);
  } catch (error) {
    console.error('Database query failed in listUserAttendanceHistory:', error);
    throw new Error('Gagal mengambil riwayat kehadiran.', { cause: error });
  }
}

export async function listAttendanceByDateRange(
  startDate: string,
  endDate: string,
  teacherId?: number
) {
  try {
    const conditions = [
      gte(attendanceRecords.date, startDate),
      lte(attendanceRecords.date, endDate),
    ];
    if (teacherId) conditions.push(eq(attendanceRecords.userId, teacherId));

    return await db
      .select({
        record: attendanceRecords,
        teacher: {
          id: users.id,
          fullName: users.fullName,
          nip: users.nip,
          position: users.position,
          username: users.username,
        },
      })
      .from(attendanceRecords)
      .innerJoin(users, eq(attendanceRecords.userId, users.id))
      .where(and(...conditions))
      .orderBy(desc(attendanceRecords.date), asc(users.fullName));
  } catch (error) {
    console.error('Database query failed in listAttendanceByDateRange:', error);
    throw new Error('Gagal mengambil data kehadiran pada rentang tanggal tersebut.', {
      cause: error,
    });
  }
}

export async function createLeaveRequest(data: typeof leaveRequests.$inferInsert) {
  try {
    const inserted = await db.insert(leaveRequests).values(data).returning();
    return inserted[0];
  } catch (error) {
    console.error('Database query failed in createLeaveRequest:', error);
    throw new Error('Gagal mengajukan permohonan izin/sakit.', { cause: error });
  }
}

export async function listMyLeaveRequests(userId: number) {
  try {
    return await db
      .select()
      .from(leaveRequests)
      .where(eq(leaveRequests.userId, userId))
      .orderBy(desc(leaveRequests.createdAt))
      .limit(60);
  } catch (error) {
    console.error('Database query failed in listMyLeaveRequests:', error);
    throw new Error('Gagal mengambil daftar pengajuan izin Anda.', { cause: error });
  }
}

export async function listAllLeaveRequests(statusFilter?: string) {
  try {
    const query = db
      .select({
        leave: leaveRequests,
        teacher: {
          id: users.id,
          fullName: users.fullName,
          nip: users.nip,
          position: users.position,
        },
      })
      .from(leaveRequests)
      .innerJoin(users, eq(leaveRequests.userId, users.id));

    if (statusFilter && statusFilter !== 'ALL') {
      return await query
        .where(eq(leaveRequests.status, statusFilter))
        .orderBy(desc(leaveRequests.createdAt));
    }

    return await query.orderBy(desc(leaveRequests.createdAt));
  } catch (error) {
    console.error('Database query failed in listAllLeaveRequests:', error);
    throw new Error('Gagal mengambil data pengajuan izin.', { cause: error });
  }
}

export async function findLeaveRequestById(id: number) {
  try {
    const rows = await db
      .select()
      .from(leaveRequests)
      .where(eq(leaveRequests.id, id))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in findLeaveRequestById:', error);
    throw new Error('Gagal mencari pengajuan izin.', { cause: error });
  }
}

export async function updateLeaveRequestReview(
  id: number,
  data: {
    status: string;
    reviewedByUserId: number;
    reviewNotes: string;
    reviewedAt: Date;
  }
) {
  try {
    const updated = await db
      .update(leaveRequests)
      .set(data)
      .where(eq(leaveRequests.id, id))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database query failed in updateLeaveRequestReview:', error);
    throw new Error('Gagal memverifikasi pengajuan izin.', { cause: error });
  }
}

export async function writeAuditLog(data: typeof auditLogs.$inferInsert) {
  try {
    await db.insert(auditLogs).values(data);
  } catch (error) {
    console.error('Database query failed in writeAuditLog:', error);
  }
}

export async function listAuditLogs(limitCount = 120) {
  try {
    return await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(limitCount);
  } catch (error) {
    console.error('Database query failed in listAuditLogs:', error);
    throw new Error('Gagal mengambil catatan audit log.', { cause: error });
  }
}

export async function exportFullBackup() {
  try {
    const [inst, sched, specials, userList, records, leaves, logs] = await Promise.all([
      getInstitutionSettings(),
      getWorkSchedule(),
      listSpecialSchedules(),
      listAllUsersSafe(),
      db.select().from(attendanceRecords).orderBy(desc(attendanceRecords.date)),
      db.select().from(leaveRequests).orderBy(desc(leaveRequests.createdAt)),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(500),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      version: 1,
      institutionSettings: inst,
      workSchedule: sched,
      specialSchedules: specials,
      users: userList,
      attendanceRecords: records,
      leaveRequests: leaves,
      auditLogs: logs,
    };
  } catch (error) {
    console.error('Database query failed in exportFullBackup:', error);
    throw new Error('Gagal mencadangkan data database.', { cause: error });
  }
}
