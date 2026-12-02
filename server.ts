import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import {
  aggregateTeacherRecap,
  computePeriodDateRange,
  enumerateDatesInRange,
  evaluateCheckInStatus,
  getWitaDateTimeParts,
  isValidUsername,
  normalizeUsername,
  resolveEffectiveSchedule,
  validateDateYYYYMMDD,
  validateTimeHHmm,
  type AttendanceStatus,
  type ReportPeriodType,
} from './src/lib/attendance-rules.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  constantTimeStringEquals,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from './src/lib/password.ts';
import {
  countAdmins,
  createLeaveRequest,
  createSessionRecord,
  createSpecialSchedule,
  createUserAccount,
  deleteSessionByHash,
  deleteSessionsByUserId,
  deleteSpecialSchedule,
  exportFullBackup,
  findAttendanceByUserAndDate,
  findLeaveRequestById,
  findSessionWithUser,
  findUserById,
  findUserByUidOrEmail,
  findUserByUsername,
  getInstitutionSettings,
  getWorkSchedule,
  insertAttendanceRecord,
  listAllLeaveRequests,
  listAttendanceByDateRange,
  listAuditLogs,
  listMyLeaveRequests,
  listSpecialSchedules,
  listTeachers,
  listUserAttendanceHistory,
  sanitizeUser,
  updateAttendanceRecord,
  updateInstitutionSettings,
  updateLeaveRequestReview,
  updateUserAccount,
  updateWorkSchedule,
  upsertAttendanceRecord,
  writeAuditLog,
  type SafeUser,
} from './src/db/repository.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_COOKIE_NAME = 'absensi_sid';
const VALID_STATUSES: AttendanceStatus[] = [
  'HADIR',
  'TERLAMBAT',
  'IZIN',
  'SAKIT',
  'DINAS LUAR',
  'ALPA',
];

interface AuthenticatedRequest extends Request {
  currentUser?: SafeUser;
  authMethod?: 'bearer' | 'cookie' | 'firebase';
  sessionTokenHash?: string;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = decodeURIComponent(part.slice(0, idx).trim());
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  return (
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    (typeof req.headers.origin === 'string' && req.headers.origin.startsWith('https://'))
  );
}

function setSessionCookie(req: Request, res: Response, rawToken: string) {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (isSecure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const isSecure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isSecure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : null;

    if (bearerToken) {
      // Check if Firebase ID Token (JWT format with 2 dots)
      if (bearerToken.split('.').length === 3) {
        const decoded = await adminAuth.verifyIdToken(bearerToken);
        const dbUser = await findUserByUidOrEmail(decoded.uid, decoded.email ?? null);
        if (!dbUser) {
          return res.status(403).json({
            error: 'Akun Google Anda belum terdaftar dalam sistem madrasah.',
          });
        }
        if (!dbUser.isActive) {
          return res.status(403).json({
            error: 'Akun Anda telah dinonaktifkan oleh Admin.',
          });
        }
        req.currentUser = sanitizeUser(dbUser);
        req.authMethod = 'firebase';
        return next();
      }

      const tokenHash = hashSessionToken(bearerToken);
      const found = await findSessionWithUser(tokenHash);
      if (!found || found.session.expiresAt.getTime() < Date.now()) {
        return res.status(401).json({ error: 'Sesi telah berakhir. Silakan masuk kembali.' });
      }
      if (!found.user.isActive) {
        return res.status(403).json({ error: 'Akun Anda telah dinonaktifkan oleh Admin.' });
      }
      req.currentUser = sanitizeUser(found.user);
      req.authMethod = 'bearer';
      req.sessionTokenHash = tokenHash;
      return next();
    }

    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME];
    if (!cookieToken) {
      return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
    }

    // CSRF protection on mutating routes when authenticated via cookie
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const requestedWith = req.headers['x-requested-with'];
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const originMatchesHost =
        typeof origin === 'string' &&
        typeof host === 'string' &&
        origin.includes(host.split(',')[0].trim());

      if (requestedWith !== 'XMLHttpRequest' && !originMatchesHost) {
        return res.status(403).json({ error: 'Permintaan tidak valid (verifikasi origin gagal).' });
      }
    }

    const tokenHash = hashSessionToken(cookieToken);
    const found = await findSessionWithUser(tokenHash);
    if (!found || found.session.expiresAt.getTime() < Date.now()) {
      return res.status(401).json({ error: 'Sesi telah berakhir. Silakan masuk kembali.' });
    }
    if (!found.user.isActive) {
      return res.status(403).json({ error: 'Akun Anda telah dinonaktifkan oleh Admin.' });
    }

    req.currentUser = sanitizeUser(found.user);
    req.authMethod = 'cookie';
    req.sessionTokenHash = tokenHash;
    return next();
  } catch (error) {
    console.error('Authentication error:', error);
    return res.status(401).json({ error: 'Autentikasi gagal. Silakan masuk kembali.' });
  }
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.currentUser || req.currentUser.role !== 'admin') {
    return res.status(403).json({
      error: 'Akses ditolak. Fitur ini hanya tersedia untuk Admin Madrasah.',
    });
  }
  return next();
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      serverTimeWita: getWitaDateTimeParts(new Date()),
    });
  });

  app.get('/api/public/bootstrap-info', async (req: AuthenticatedRequest, res) => {
    try {
      let currentUser: SafeUser | null = null;
      const authHeader = req.headers.authorization;
      const bearerToken =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.slice(7).trim()
          : null;
      const cookies = parseCookies(req.headers.cookie);
      const tokenToCheck = bearerToken || cookies[SESSION_COOKIE_NAME] || null;

      if (tokenToCheck && tokenToCheck.split('.').length !== 3) {
        const found = await findSessionWithUser(hashSessionToken(tokenToCheck));
        if (
          found &&
          found.session.expiresAt.getTime() >= Date.now() &&
          found.user.isActive
        ) {
          currentUser = sanitizeUser(found.user);
        }
      }

      const [adminCount, institution, workSchedule] = await Promise.all([
        countAdmins(),
        getInstitutionSettings(),
        getWorkSchedule(),
      ]);
      res.json({
        needsInitialAdmin: adminCount === 0,
        hasBootstrapPasscode: Boolean(
          process.env.ADMIN_BOOTSTRAP_PASSCODE &&
            process.env.ADMIN_BOOTSTRAP_PASSCODE.trim().length > 0
        ),
        currentUser,
        institution,
        workSchedule,
        serverTime: getWitaDateTimeParts(new Date()),
      });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Gagal memuat informasi sistem.' });
    }
  });

  // First-run secure Admin account creation
  app.post('/api/auth/setup-admin', async (req, res) => {
    try {
      const adminCount = await countAdmins();
      if (adminCount > 0) {
        return res.status(409).json({
          error: 'Akun Admin pertama sudah dibuat. Silakan login menggunakan akun yang tersedia.',
        });
      }

      const configuredPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
      if (configuredPasscode) {
        const providedPasscode = String(req.body?.bootstrapPasscode ?? '');
        if (!constantTimeStringEquals(providedPasscode, configuredPasscode)) {
          return res.status(403).json({
            error: 'Kode otorisasi setup Admin tidak valid.',
          });
        }
      }

      const fullName = String(req.body?.fullName ?? '').trim();
      const username = normalizeUsername(String(req.body?.username ?? ''));
      const password = String(req.body?.password ?? '');
      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const nip = String(req.body?.nip ?? '').trim();

      if (fullName.length < 3 || fullName.length > 100) {
        return res.status(400).json({ error: 'Nama lengkap Admin minimal 3 karakter.' });
      }
      if (!isValidUsername(username)) {
        return res.status(400).json({
          error: 'Username harus 3-32 karakter (huruf kecil, angka, titik, atau garis bawah).',
        });
      }
      if (password.length < 8) {
        return res.status(400).json({
          error: 'Password Admin minimal 8 karakter demi keamanan.',
        });
      }

      const existingUsername = await findUserByUsername(username);
      if (existingUsername) {
        return res.status(409).json({ error: 'Username sudah digunakan.' });
      }

      const created = await createUserAccount({
        username,
        email,
        passwordHash: hashPassword(password),
        role: 'admin',
        fullName,
        nip,
        position: 'Administrator Madrasah',
        isActive: true,
        mustChangePassword: false,
      });

      const rawToken = generateSessionToken();
      const tokenHash = hashSessionToken(rawToken);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await createSessionRecord(tokenHash, created.id, expiresAt);

      await writeAuditLog({
        actorUserId: created.id,
        actorName: created.fullName,
        actorRole: 'admin',
        action: 'SETUP_ADMIN',
        targetType: 'user',
        targetId: String(created.id),
        details: `Konfigurasi akun Admin pertama (${created.username}) selesai dilakukan.`,
      });

      setSessionCookie(req, res, rawToken);
      res.status(201).json({
        token: rawToken,
        user: sanitizeUser(created),
      });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Gagal membuat akun Admin pertama.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const username = normalizeUsername(String(req.body?.username ?? ''));
      const password = String(req.body?.password ?? '');

      if (!username || !password) {
        return res.status(400).json({ error: 'Username dan password wajib diisi.' });
      }

      const user = await findUserByUsername(username);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ error: 'Username atau password salah.' });
      }

      if (!user.isActive) {
        return res.status(403).json({
          error: 'Akun Anda sedang dinonaktifkan. Hubungi Admin Madrasah.',
        });
      }

      const rawToken = generateSessionToken();
      const tokenHash = hashSessionToken(rawToken);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await createSessionRecord(tokenHash, user.id, expiresAt);

      await writeAuditLog({
        actorUserId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        action: 'LOGIN',
        targetType: 'session',
        targetId: String(user.id),
        details: `${user.fullName} berhasil masuk ke aplikasi.`,
      });

      setSessionCookie(req, res, rawToken);
      res.json({
        token: rawToken,
        user: sanitizeUser(user),
      });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Terjadi kesalahan saat masuk.' });
    }
  });

  app.post('/api/auth/firebase', async (req, res) => {
    try {
      const idToken = String(req.body?.idToken ?? '');
      if (!idToken) {
        return res.status(400).json({ error: 'Token Google tidak ditemukan.' });
      }

      const decoded = await adminAuth.verifyIdToken(idToken);
      const email = (decoded.email ?? '').trim().toLowerCase();
      let user = await findUserByUidOrEmail(decoded.uid, email || null);

      if (!user) {
        // Only allow initial admin claim via Google if zero admins exist and no passcode blocks it
        const adminCount = await countAdmins();
        const hasPasscode = Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim());
        if (adminCount === 0 && !hasPasscode) {
          const baseUsername = normalizeUsername(
            (email.split('@')[0] || 'admin').replace(/[^a-z0-9._-]/g, '')
          ).slice(0, 24) || 'admin';
          user = await createUserAccount({
            uid: decoded.uid,
            username: baseUsername,
            email,
            role: 'admin',
            fullName: decoded.name || email || 'Administrator Madrasah',
            position: 'Administrator Madrasah',
            avatarUrl: decoded.picture || '',
            isActive: true,
            mustChangePassword: false,
          });
          await writeAuditLog({
            actorUserId: user.id,
            actorName: user.fullName,
            actorRole: 'admin',
            action: 'SETUP_ADMIN_GOOGLE',
            targetType: 'user',
            targetId: String(user.id),
            details: `Admin pertama diklaim melalui Google Sign-In (${email}).`,
          });
        } else {
          return res.status(403).json({
            error:
              'Email Google Anda belum terdaftar. Minta Admin Madrasah menambahkan email Anda di akun guru.',
          });
        }
      } else {
        if (!user.isActive) {
          return res.status(403).json({
            error: 'Akun Anda sedang dinonaktifkan oleh Admin Madrasah.',
          });
        }
        if (!user.uid) {
          user =
            (await updateUserAccount(user.id, {
              uid: decoded.uid,
              avatarUrl: user.avatarUrl || decoded.picture || '',
            })) ?? user;
        }
      }

      const rawToken = generateSessionToken();
      const tokenHash = hashSessionToken(rawToken);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await createSessionRecord(tokenHash, user.id, expiresAt);

      setSessionCookie(req, res, rawToken);
      res.json({
        token: rawToken,
        user: sanitizeUser(user),
      });
    } catch (error: unknown) {
      const err = error as Error;
      console.error('Firebase auth route error:', err);
      res.status(401).json({ error: 'Verifikasi akun Google gagal.' });
    }
  });

  app.get('/api/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const [institution, workSchedule] = await Promise.all([
        getInstitutionSettings(),
        getWorkSchedule(),
      ]);
      res.json({
        user: req.currentUser,
        institution,
        workSchedule,
        serverTime: getWitaDateTimeParts(new Date()),
      });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Gagal memuat profil pengguna.' });
    }
  });

  app.post('/api/auth/logout', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.sessionTokenHash) {
      await deleteSessionByHash(req.sessionTokenHash);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post(
    '/api/auth/change-password',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = req.currentUser!.id;
        const currentPassword = String(req.body?.currentPassword ?? '');
        const newPassword = String(req.body?.newPassword ?? '');

        if (newPassword.length < 6) {
          return res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
        }

        const fullUser = await findUserById(userId);
        if (!fullUser) {
          return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
        }

        if (fullUser.passwordHash && !fullUser.mustChangePassword) {
          if (!verifyPassword(currentPassword, fullUser.passwordHash)) {
            return res.status(400).json({ error: 'Password saat ini tidak sesuai.' });
          }
        }

        await updateUserAccount(userId, {
          passwordHash: hashPassword(newPassword),
          mustChangePassword: false,
        });

        await writeAuditLog({
          actorUserId: userId,
          actorName: fullUser.fullName,
          actorRole: fullUser.role,
          action: 'UBAH_PASSWORD',
          targetType: 'user',
          targetId: String(userId),
          details: `${fullUser.fullName} memperbarui password akunnya.`,
        });

        res.json({ ok: true, message: 'Password berhasil diperbarui.' });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal mengubah password.' });
      }
    }
  );

  // ==================== GURU: ATTENDANCE & LEAVE ====================

  app.get(
    '/api/attendance/today',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const wita = getWitaDateTimeParts(new Date());
        const [schedule, specials, record, leaves] = await Promise.all([
          getWorkSchedule(),
          listSpecialSchedules(),
          findAttendanceByUserAndDate(req.currentUser!.id, wita.dateStr),
          listMyLeaveRequests(req.currentUser!.id),
        ]);

        const effectiveSchedule = resolveEffectiveSchedule(
          wita.dateStr,
          schedule,
          specials
        );
        const activeLeaveToday =
          leaves.find(
            (l) =>
              l.startDate <= wita.dateStr &&
              wita.dateStr <= l.endDate &&
              l.status !== 'REJECTED'
          ) ?? null;

        res.json({
          serverTime: wita,
          effectiveSchedule,
          record,
          activeLeaveToday,
        });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal memuat status absensi hari ini.' });
      }
    }
  );

  app.post(
    '/api/attendance/check-in',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const now = new Date();
        const wita = getWitaDateTimeParts(now);
        const [schedule, specials] = await Promise.all([
          getWorkSchedule(),
          listSpecialSchedules(),
        ]);

        const effective = resolveEffectiveSchedule(wita.dateStr, schedule, specials);
        if (effective.isHoliday) {
          return res.status(400).json({
            error: `Hari ini tercatat sebagai hari libur (${effective.holidayTitle}). Absensi tidak diperlukan.`,
          });
        }
        if (!effective.isWorkingDay) {
          return res.status(400).json({
            error: 'Hari ini bukan hari kerja terjadwal. Hubungi Admin jika ada jadwal khusus.',
          });
        }

        const existing = await findAttendanceByUserAndDate(
          req.currentUser!.id,
          wita.dateStr
        );
        if (existing) {
          return res.status(409).json({
            error: existing.checkInTimeStr
              ? `Anda sudah melakukan Absen Datang hari ini pada pukul ${existing.checkInTimeStr} WITA.`
              : `Kehadiran Anda hari ini sudah tercatat dengan status ${existing.status}.`,
          });
        }

        const evaluation = evaluateCheckInStatus(wita.timeStr, effective);
        const notes = String(req.body?.notes ?? '').trim().slice(0, 200);

        const created = await insertAttendanceRecord({
          userId: req.currentUser!.id,
          date: wita.dateStr,
          checkInAt: now,
          checkInTimeStr: wita.timeStr,
          status: evaluation.status,
          lateMinutes: evaluation.lateMinutes,
          notes,
        });

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: req.currentUser!.role,
          action: 'ABSEN_DATANG',
          targetType: 'attendance',
          targetId: String(created.id),
          details: `Absen datang pukul ${wita.timeStr} WITA (${evaluation.status}${
            evaluation.lateMinutes > 0 ? `, terlambat ${evaluation.lateMinutes} menit` : ''
          }).`,
        });

        res.status(201).json({
          record: created,
          serverTime: wita,
          message:
            evaluation.status === 'HADIR'
              ? `Absen Datang berhasil dicatat pada ${wita.timeStr} WITA (Tepat Waktu).`
              : `Absen Datang berhasil dicatat pada ${wita.timeStr} WITA (Terlambat ${evaluation.lateMinutes} menit).`,
        });
      } catch (error: unknown) {
        const err = error as Error;
        if (err.message === 'DUPLICATE_ATTENDANCE') {
          return res.status(409).json({
            error: 'Absensi datang untuk hari ini sudah tercatat sebelumnya.',
          });
        }
        res.status(500).json({ error: err.message || 'Gagal mencatat Absen Datang.' });
      }
    }
  );

  app.post(
    '/api/attendance/check-out',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const now = new Date();
        const wita = getWitaDateTimeParts(now);

        const existing = await findAttendanceByUserAndDate(
          req.currentUser!.id,
          wita.dateStr
        );
        if (!existing || !existing.checkInAt) {
          return res.status(400).json({
            error: 'Anda belum melakukan Absen Datang hari ini. Silakan Absen Datang terlebih dahulu.',
          });
        }

        if (existing.checkOutAt) {
          return res.status(409).json({
            error: `Anda sudah melakukan Absen Pulang hari ini pada pukul ${existing.checkOutTimeStr} WITA.`,
          });
        }

        const updated = await updateAttendanceRecord(existing.id, {
          checkOutAt: now,
          checkOutTimeStr: wita.timeStr,
        });

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: req.currentUser!.role,
          action: 'ABSEN_PULANG',
          targetType: 'attendance',
          targetId: String(existing.id),
          details: `Absen pulang pukul ${wita.timeStr} WITA.`,
        });

        res.json({
          record: updated,
          serverTime: wita,
          message: `Absen Pulang berhasil dicatat pada ${wita.timeStr} WITA.`,
        });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal mencatat Absen Pulang.' });
      }
    }
  );

  app.get(
    '/api/attendance/my-history',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const startDate =
          typeof req.query.startDate === 'string' &&
          validateDateYYYYMMDD(req.query.startDate)
            ? req.query.startDate
            : undefined;
        const endDate =
          typeof req.query.endDate === 'string' &&
          validateDateYYYYMMDD(req.query.endDate)
            ? req.query.endDate
            : undefined;

        const records = await listUserAttendanceHistory(
          req.currentUser!.id,
          startDate,
          endDate
        );
        res.json({ records });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal mengambil riwayat kehadiran.' });
      }
    }
  );

  app.get('/api/leaves/my', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const leaves = await listMyLeaveRequests(req.currentUser!.id);
      res.json({ leaves });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Gagal mengambil daftar pengajuan izin.' });
    }
  });

  app.post('/api/leaves', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const leaveType = String(req.body?.leaveType ?? '').toUpperCase();
      const startDate = String(req.body?.startDate ?? '');
      const endDate = String(req.body?.endDate ?? '');
      const reason = String(req.body?.reason ?? '').trim();
      const attachmentNote = String(req.body?.attachmentNote ?? '').trim().slice(0, 250);

      if (!['IZIN', 'SAKIT', 'DINAS LUAR'].includes(leaveType)) {
        return res.status(400).json({ error: 'Jenis pengajuan harus IZIN, SAKIT, atau DINAS LUAR.' });
      }
      if (!validateDateYYYYMMDD(startDate) || !validateDateYYYYMMDD(endDate)) {
        return res.status(400).json({ error: 'Format tanggal tidak valid.' });
      }
      if (startDate > endDate) {
        return res.status(400).json({
          error: 'Tanggal selesai tidak boleh lebih awal dari tanggal mulai.',
        });
      }
      if (reason.length < 5) {
        return res.status(400).json({ error: 'Alasan pengajuan minimal 5 karakter.' });
      }

      const created = await createLeaveRequest({
        userId: req.currentUser!.id,
        leaveType,
        startDate,
        endDate,
        reason,
        attachmentNote,
        status: 'PENDING',
      });

      await writeAuditLog({
        actorUserId: req.currentUser!.id,
        actorName: req.currentUser!.fullName,
        actorRole: req.currentUser!.role,
        action: 'AJUKAN_IZIN',
        targetType: 'leave_request',
        targetId: String(created.id),
        details: `Mengajukan ${leaveType} tanggal ${startDate} s.d. ${endDate}: ${reason}`,
      });

      res.status(201).json({ leave: created });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Gagal mengirim pengajuan izin.' });
    }
  });

  // ==================== ADMIN ROUTES ====================

  app.get(
    '/api/admin/dashboard',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const wita = getWitaDateTimeParts(new Date());
        const targetDate =
          typeof req.query.date === 'string' && validateDateYYYYMMDD(req.query.date)
            ? req.query.date
            : wita.dateStr;
        const search = String(req.query.search ?? '').trim().toLowerCase();
        const statusFilter = String(req.query.status ?? 'ALL').toUpperCase();

        const [teachers, dayRows, schedule, specials, pendingLeaves] =
          await Promise.all([
            listTeachers(false),
            listAttendanceByDateRange(targetDate, targetDate),
            getWorkSchedule(),
            listSpecialSchedules(),
            listAllLeaveRequests('PENDING'),
          ]);

        const effectiveSchedule = resolveEffectiveSchedule(
          targetDate,
          schedule,
          specials
        );

        const recordByUserId = new Map(
          dayRows.map((row) => [row.record.userId, row.record])
        );

        let hadirCount = 0;
        let terlambatCount = 0;
        let izinCount = 0;
        let sakitCount = 0;
        let dinasLuarCount = 0;
        let alpaCount = 0;
        let belumAbsenCount = 0;
        let sudahPulangCount = 0;

        const allDailyRows = teachers.map((teacher) => {
          const rec = recordByUserId.get(teacher.id) ?? null;
          const computedStatus = rec ? rec.status : 'BELUM ABSEN';

          if (computedStatus === 'HADIR') hadirCount++;
          else if (computedStatus === 'TERLAMBAT') terlambatCount++;
          else if (computedStatus === 'IZIN') izinCount++;
          else if (computedStatus === 'SAKIT') sakitCount++;
          else if (computedStatus === 'DINAS LUAR') dinasLuarCount++;
          else if (computedStatus === 'ALPA') alpaCount++;
          else belumAbsenCount++;

          if (rec?.checkOutAt || rec?.checkOutTimeStr) {
            sudahPulangCount++;
          }

          return {
            teacherId: teacher.id,
            fullName: teacher.fullName,
            nip: teacher.nip,
            position: teacher.position,
            avatarUrl: teacher.avatarUrl,
            date: targetDate,
            recordId: rec?.id ?? null,
            checkInTimeStr: rec?.checkInTimeStr ?? null,
            checkOutTimeStr: rec?.checkOutTimeStr ?? null,
            status: computedStatus,
            lateMinutes: rec?.lateMinutes ?? 0,
            notes: rec?.notes ?? '',
            correctionReason: rec?.correctionReason ?? '',
          };
        });

        const filteredRows = allDailyRows.filter((row) => {
          const matchesSearch =
            !search ||
            row.fullName.toLowerCase().includes(search) ||
            (row.nip ?? '').toLowerCase().includes(search) ||
            row.position.toLowerCase().includes(search);
          const matchesStatus =
            statusFilter === 'ALL' || row.status === statusFilter;
          return matchesSearch && matchesStatus;
        });

        res.json({
          date: targetDate,
          serverTime: wita,
          effectiveSchedule,
          summary: {
            totalTeachers: teachers.length,
            hadirCount,
            terlambatCount,
            izinCount,
            sakitCount,
            dinasLuarCount,
            alpaCount,
            belumAbsenCount,
            sudahPulangCount,
            pendingLeavesCount: pendingLeaves.length,
          },
          rows: filteredRows,
        });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal memuat dashboard Admin.' });
      }
    }
  );

  app.post(
    '/api/admin/attendance/correct',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const userId = Number(req.body?.userId);
        const date = String(req.body?.date ?? '');
        const status = String(req.body?.status ?? '').toUpperCase() as AttendanceStatus;
        const checkInTimeStr = String(req.body?.checkInTimeStr ?? '').trim();
        const checkOutTimeStr = String(req.body?.checkOutTimeStr ?? '').trim();
        const notes = String(req.body?.notes ?? '').trim().slice(0, 300);
        const correctionReason = String(req.body?.correctionReason ?? '').trim();

        if (!Number.isInteger(userId) || userId <= 0) {
          return res.status(400).json({ error: 'ID guru tidak valid.' });
        }
        if (!validateDateYYYYMMDD(date)) {
          return res.status(400).json({ error: 'Format tanggal tidak valid.' });
        }
        if (!VALID_STATUSES.includes(status)) {
          return res.status(400).json({ error: 'Status kehadiran tidak valid.' });
        }
        if (correctionReason.length < 3) {
          return res.status(400).json({
            error: 'Alasan koreksi wajib diisi (minimal 3 karakter) untuk audit log.',
          });
        }

        const teacher = await findUserById(userId);
        if (!teacher) {
          return res.status(404).json({ error: 'Data guru tidak ditemukan.' });
        }

        const normalizeTime = (t: string) => {
          if (!t) return null;
          if (/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return `${t}:00`;
          if (/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(t)) return t;
          return 'INVALID';
        };

        const normIn = normalizeTime(checkInTimeStr);
        const normOut = normalizeTime(checkOutTimeStr);
        if (normIn === 'INVALID' || normOut === 'INVALID') {
          return res.status(400).json({ error: 'Format jam harus HH:mm atau HH:mm:ss.' });
        }

        const existing = await findAttendanceByUserAndDate(userId, date);
        let lateMinutes = 0;
        if (status === 'TERLAMBAT' && normIn) {
          const schedule = await getWorkSchedule();
          const specials = await listSpecialSchedules();
          const eff = resolveEffectiveSchedule(date, schedule, specials);
          lateMinutes = evaluateCheckInStatus(normIn, eff).lateMinutes || 1;
        }

        const now = new Date();
        const saved = await upsertAttendanceRecord({
          userId,
          date,
          checkInAt: normIn ? existing?.checkInAt ?? now : null,
          checkInTimeStr: normIn,
          checkOutAt: normOut ? existing?.checkOutAt ?? now : null,
          checkOutTimeStr: normOut,
          status,
          lateMinutes,
          notes,
          correctionReason,
          correctedByUserId: req.currentUser!.id,
          correctedAt: now,
        });

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'KOREKSI_ABSENSI',
          targetType: 'attendance',
          targetId: String(saved.id),
          details: `Koreksi absensi ${teacher.fullName} tanggal ${date} menjadi ${status} (Datang: ${
            normIn ?? '-'
          }, Pulang: ${normOut ?? '-'}). Alasan: ${correctionReason}`,
        });

        res.json({ record: saved, message: 'Data kehadiran berhasil dikoreksi.' });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal mengoreksi data kehadiran.' });
      }
    }
  );

  // Teacher Management
  app.get(
    '/api/admin/teachers',
    requireAuth,
    requireAdmin,
    async (_req, res) => {
      try {
        const teachers = await listTeachers(true);
        res.json({ teachers });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal memuat daftar guru.' });
      }
    }
  );

  app.post(
    '/api/admin/teachers',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const fullName = String(req.body?.fullName ?? '').trim();
        const username = normalizeUsername(String(req.body?.username ?? ''));
        const password = String(req.body?.password ?? '');
        const nip = String(req.body?.nip ?? '').trim();
        const position = String(req.body?.position ?? 'Guru Kelas').trim() || 'Guru Kelas';
        const phone = String(req.body?.phone ?? '').trim();
        const email = String(req.body?.email ?? '').trim().toLowerCase();
        const avatarUrl = String(req.body?.avatarUrl ?? '').trim();

        if (fullName.length < 3) {
          return res.status(400).json({ error: 'Nama guru minimal 3 karakter.' });
        }
        if (!isValidUsername(username)) {
          return res.status(400).json({
            error: 'Username guru harus 3-32 karakter (huruf kecil, angka, titik, _ atau -).',
          });
        }
        if (password.length < 6) {
          return res.status(400).json({ error: 'Password awal minimal 6 karakter.' });
        }
        if (
          avatarUrl &&
          !avatarUrl.startsWith('data:image/') &&
          !avatarUrl.startsWith('/')
        ) {
          return res.status(400).json({ error: 'Format foto tidak valid.' });
        }

        const existing = await findUserByUsername(username);
        if (existing) {
          return res.status(409).json({ error: 'Username sudah dipakai pengguna lain.' });
        }

        const created = await createUserAccount({
          username,
          email,
          passwordHash: hashPassword(password),
          role: 'guru',
          fullName,
          nip,
          position,
          phone,
          avatarUrl,
          isActive: true,
          mustChangePassword: true,
        });

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'CREATE_GURU',
          targetType: 'user',
          targetId: String(created.id),
          details: `Menambahkan akun guru baru: ${created.fullName} (${created.username}).`,
        });

        res.status(201).json({ teacher: sanitizeUser(created) });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal membuat akun guru.' });
      }
    }
  );

  app.patch(
    '/api/admin/teachers/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'ID guru tidak valid.' });
        }

        const target = await findUserById(id);
        if (!target || target.role !== 'guru') {
          return res.status(404).json({ error: 'Akun guru tidak ditemukan.' });
        }

        const patch: Partial<Parameters<typeof updateUserAccount>[1]> = {};
        if (typeof req.body?.fullName === 'string' && req.body.fullName.trim().length >= 3) {
          patch.fullName = req.body.fullName.trim();
        }
        if (typeof req.body?.nip === 'string') patch.nip = req.body.nip.trim();
        if (typeof req.body?.position === 'string' && req.body.position.trim()) {
          patch.position = req.body.position.trim();
        }
        if (typeof req.body?.phone === 'string') patch.phone = req.body.phone.trim();
        if (typeof req.body?.email === 'string') {
          patch.email = req.body.email.trim().toLowerCase();
        }
        if (typeof req.body?.avatarUrl === 'string') {
          const av = req.body.avatarUrl.trim();
          if (!av || av.startsWith('data:image/') || av.startsWith('/')) {
            patch.avatarUrl = av;
          }
        }
        if (typeof req.body?.isActive === 'boolean') {
          patch.isActive = req.body.isActive;
          if (!req.body.isActive) {
            await deleteSessionsByUserId(id);
          }
        }

        const updated = await updateUserAccount(id, patch);

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'UPDATE_GURU',
          targetType: 'user',
          targetId: String(id),
          details: `Memperbarui profil/status guru ${target.fullName} (Aktif: ${updated?.isActive}).`,
        });

        res.json({ teacher: updated ? sanitizeUser(updated) : null });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal memperbarui akun guru.' });
      }
    }
  );

  app.post(
    '/api/admin/teachers/:id/reset-password',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = Number(req.params.id);
        const newPassword = String(req.body?.newPassword ?? '');
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'ID guru tidak valid.' });
        }
        if (newPassword.length < 6) {
          return res.status(400).json({ error: 'Password pemulihan minimal 6 karakter.' });
        }

        const target = await findUserById(id);
        if (!target || target.role !== 'guru') {
          return res.status(404).json({ error: 'Akun guru tidak ditemukan.' });
        }

        await updateUserAccount(id, {
          passwordHash: hashPassword(newPassword),
          mustChangePassword: true,
          isActive: true,
        });
        await deleteSessionsByUserId(id);

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'RESET_PASSWORD',
          targetType: 'user',
          targetId: String(id),
          details: `Pemulihan/reset password akun guru ${target.fullName} (${target.username}) oleh Admin.`,
        });

        res.json({
          ok: true,
          message: `Password akun ${target.fullName} berhasil direset.`,
        });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal mereset password guru.' });
      }
    }
  );

  // Schedule & Academic Calendar
  app.get('/api/admin/schedule', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [workSchedule, specialSchedules] = await Promise.all([
        getWorkSchedule(),
        listSpecialSchedules(),
      ]);
      res.json({ workSchedule, specialSchedules });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Gagal memuat jadwal kerja.' });
    }
  });

  app.put(
    '/api/admin/schedule',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const checkInTime = String(req.body?.checkInTime ?? '');
        const checkOutTime = String(req.body?.checkOutTime ?? '');
        const lateToleranceMinutes = Number(req.body?.lateToleranceMinutes ?? 15);
        const workDays = String(req.body?.workDays ?? '1,2,3,4,5,6').trim();

        if (!validateTimeHHmm(checkInTime) || !validateTimeHHmm(checkOutTime)) {
          return res.status(400).json({ error: 'Format jam masuk/pulang harus HH:mm.' });
        }
        if (
          !Number.isInteger(lateToleranceMinutes) ||
          lateToleranceMinutes < 0 ||
          lateToleranceMinutes > 180
        ) {
          return res.status(400).json({
            error: 'Toleransi keterlambatan harus antara 0 hingga 180 menit.',
          });
        }

        const updated = await updateWorkSchedule({
          checkInTime,
          checkOutTime,
          lateToleranceMinutes,
          workDays,
          timezone: 'Asia/Makassar',
        });

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'UPDATE_SCHEDULE',
          targetType: 'work_schedule',
          targetId: String(updated.id),
          details: `Jam kerja diubah: Masuk ${checkInTime}, Toleransi ${lateToleranceMinutes} menit, Pulang ${checkOutTime}, Hari kerja [${workDays}].`,
        });

        res.json({ workSchedule: updated });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal menyimpan jam kerja.' });
      }
    }
  );

  app.post(
    '/api/admin/special-schedules',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const startDate = String(req.body?.startDate ?? '');
        const endDate = String(req.body?.endDate ?? startDate);
        const title = String(req.body?.title ?? '').trim();
        const type = String(req.body?.type ?? 'holiday');
        const customCheckIn = String(req.body?.customCheckIn ?? '').trim();
        const customCheckOut = String(req.body?.customCheckOut ?? '').trim();
        const customToleranceMinutes =
          req.body?.customToleranceMinutes !== undefined &&
          req.body?.customToleranceMinutes !== ''
            ? Number(req.body.customToleranceMinutes)
            : null;
        const notes = String(req.body?.notes ?? '').trim();

        if (!validateDateYYYYMMDD(startDate) || !validateDateYYYYMMDD(endDate)) {
          return res.status(400).json({ error: 'Format tanggal tidak valid.' });
        }
        if (startDate > endDate) {
          return res.status(400).json({ error: 'Tanggal selesai tidak valid.' });
        }
        if (title.length < 2) {
          return res.status(400).json({ error: 'Nama kegiatan/libur wajib diisi.' });
        }
        if (!['holiday', 'special_schedule', 'academic_event'].includes(type)) {
          return res.status(400).json({ error: 'Tipe kalender tidak valid.' });
        }
        if (
          type === 'special_schedule' &&
          ((customCheckIn && !validateTimeHHmm(customCheckIn)) ||
            (customCheckOut && !validateTimeHHmm(customCheckOut)))
        ) {
          return res.status(400).json({ error: 'Format jam khusus harus HH:mm.' });
        }

        const created = await createSpecialSchedule({
          startDate,
          endDate,
          title,
          type,
          customCheckIn,
          customCheckOut,
          customToleranceMinutes,
          notes,
        });

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'ADD_SPECIAL_SCHEDULE',
          targetType: 'special_schedule',
          targetId: String(created.id),
          details: `Menambahkan ${type}: "${title}" (${startDate} s.d. ${endDate}).`,
        });

        res.status(201).json({ specialSchedule: created });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal menambah kalender akademik.' });
      }
    }
  );

  app.delete(
    '/api/admin/special-schedules/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'ID tidak valid.' });
        }
        const removed = await deleteSpecialSchedule(id);
        if (!removed) {
          return res.status(404).json({ error: 'Data kalender tidak ditemukan.' });
        }

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'DELETE_SPECIAL_SCHEDULE',
          targetType: 'special_schedule',
          targetId: String(id),
          details: `Menghapus entri kalender "${removed.title}".`,
        });

        res.json({ ok: true });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal menghapus kalender.' });
      }
    }
  );

  // Leave Requests Review
  app.get('/api/admin/leaves', requireAuth, requireAdmin, async (req, res) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL';
      const leaves = await listAllLeaveRequests(status);
      res.json({ leaves });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Gagal memuat daftar pengajuan izin.' });
    }
  });

  app.post(
    '/api/admin/leaves/:id/review',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const id = Number(req.params.id);
        const decision = String(req.body?.decision ?? '').toUpperCase();
        const reviewNotes = String(req.body?.reviewNotes ?? '').trim().slice(0, 300);

        if (!Number.isInteger(id) || id <= 0) {
          return res.status(400).json({ error: 'ID pengajuan tidak valid.' });
        }
        if (!['APPROVED', 'REJECTED'].includes(decision)) {
          return res.status(400).json({ error: 'Keputusan harus APPROVED atau REJECTED.' });
        }

        const leave = await findLeaveRequestById(id);
        if (!leave) {
          return res.status(404).json({ error: 'Pengajuan tidak ditemukan.' });
        }

        const now = new Date();
        const updated = await updateLeaveRequestReview(id, {
          status: decision,
          reviewedByUserId: req.currentUser!.id,
          reviewNotes,
          reviewedAt: now,
        });

        if (decision === 'APPROVED') {
          const [schedule, specials] = await Promise.all([
            getWorkSchedule(),
            listSpecialSchedules(),
          ]);
          const dates = enumerateDatesInRange(leave.startDate, leave.endDate, 60);
          for (const dt of dates) {
            const eff = resolveEffectiveSchedule(dt, schedule, specials);
            if (!eff.isHoliday && eff.isWorkingDay) {
              await upsertAttendanceRecord({
                userId: leave.userId,
                date: dt,
                status: leave.leaveType,
                lateMinutes: 0,
                notes: `${leave.leaveType}: ${leave.reason}`,
                correctionReason: `Disetujui dari pengajuan #${leave.id}`,
                correctedByUserId: req.currentUser!.id,
                correctedAt: now,
              });
            }
          }
        }

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'VERIFIKASI_IZIN',
          targetType: 'leave_request',
          targetId: String(id),
          details: `Pengajuan #${id} (${leave.leaveType}, ${leave.startDate} s.d. ${leave.endDate}) ${
            decision === 'APPROVED' ? 'DISETUJUI' : 'DITOLAK'
          }. Catatan: ${reviewNotes || '-'}`,
        });

        res.json({ leave: updated });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal memverifikasi pengajuan.' });
      }
    }
  );

  // Institution Settings
  app.get('/api/admin/settings', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const institution = await getInstitutionSettings();
      res.json({ institution });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Gagal memuat identitas lembaga.' });
    }
  });

  app.put(
    '/api/admin/settings',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const appName = String(req.body?.appName ?? '').trim();
        const schoolName = String(req.body?.schoolName ?? '').trim();
        const address = String(req.body?.address ?? '').trim();
        const academicYear = String(req.body?.academicYear ?? '').trim();
        const semester = String(req.body?.semester ?? '').trim();
        const npsn = String(req.body?.npsn ?? '').trim();
        const principalName = String(req.body?.principalName ?? '').trim();
        const principalNip = String(req.body?.principalNip ?? '').trim();
        const logoDataUrl = String(req.body?.logoDataUrl ?? '').trim();

        if (!schoolName || !address || !academicYear) {
          return res.status(400).json({
            error: 'Nama lembaga, alamat, dan tahun pelajaran wajib diisi.',
          });
        }
        if (
          logoDataUrl &&
          !logoDataUrl.startsWith('data:image/') &&
          !logoDataUrl.startsWith('/')
        ) {
          return res.status(400).json({ error: 'Format logo tidak valid.' });
        }
        if (logoDataUrl.length > 2_000_000) {
          return res.status(400).json({ error: 'Ukuran file logo terlalu besar (maks 1.5MB).' });
        }

        const updated = await updateInstitutionSettings({
          appName: appName || 'SISTEM INFORMASI DAFTAR HADIR GURU',
          schoolName,
          address,
          academicYear,
          semester: semester || 'Ganjil',
          npsn,
          principalName: principalName || 'Kepala Madrasah',
          principalNip,
          logoDataUrl,
        });

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'UPDATE_INSTITUTION',
          targetType: 'institution_settings',
          targetId: String(updated.id),
          details: `Identitas lembaga diperbarui: ${schoolName} (${academicYear}).`,
        });

        res.json({ institution: updated });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal menyimpan identitas lembaga.' });
      }
    }
  );

  // Reports
  app.get('/api/admin/reports', requireAuth, requireAdmin, async (req, res) => {
    try {
      const wita = getWitaDateTimeParts(new Date());
      const periodType = (
        ['daily', 'weekly', 'monthly', 'semester', 'yearly'].includes(
          String(req.query.periodType ?? '')
        )
          ? String(req.query.periodType)
          : 'monthly'
      ) as ReportPeriodType;
      const referenceDate =
        typeof req.query.referenceDate === 'string' &&
        validateDateYYYYMMDD(req.query.referenceDate)
          ? req.query.referenceDate
          : wita.dateStr;
      const semester =
        req.query.semester === 'Genap' ? 'Genap' : ('Ganjil' as 'Ganjil' | 'Genap');
      const teacherId =
        req.query.teacherId && Number(req.query.teacherId) > 0
          ? Number(req.query.teacherId)
          : undefined;

      const [institution, schedule, specials, allTeachers] = await Promise.all([
        getInstitutionSettings(),
        getWorkSchedule(),
        listSpecialSchedules(),
        listTeachers(false),
      ]);

      const period = computePeriodDateRange(periodType, referenceDate, semester);
      const effectiveEndForWorkdays =
        period.endDate > wita.dateStr && period.startDate <= wita.dateStr
          ? wita.dateStr
          : period.endDate;

      const candidateDates = enumerateDatesInRange(
        period.startDate,
        effectiveEndForWorkdays
      );
      let workingDaysCount = 0;
      for (const dt of candidateDates) {
        const eff = resolveEffectiveSchedule(dt, schedule, specials);
        if (eff.isWorkingDay && !eff.isHoliday) {
          workingDaysCount++;
        }
      }
      workingDaysCount = Math.max(1, workingDaysCount);

      const records = await listAttendanceByDateRange(
        period.startDate,
        period.endDate,
        teacherId
      );

      const targetTeachers = teacherId
        ? allTeachers.filter((t) => t.id === teacherId)
        : allTeachers;

      const recap = aggregateTeacherRecap(
        targetTeachers.map((t) => ({
          id: t.id,
          fullName: t.fullName,
          nip: t.nip ?? '',
          position: t.position,
        })),
        records.map((r) => ({
          userId: r.record.userId,
          date: r.record.date,
          status: r.record.status,
          lateMinutes: r.record.lateMinutes,
        })),
        workingDaysCount
      );

      res.json({
        institution,
        period,
        workingDaysCount,
        records: records.map((r) => ({
          id: r.record.id,
          date: r.record.date,
          userId: r.record.userId,
          fullName: r.teacher.fullName,
          nip: r.teacher.nip ?? '',
          position: r.teacher.position,
          checkInTimeStr: r.record.checkInTimeStr ?? '-',
          checkOutTimeStr: r.record.checkOutTimeStr ?? '-',
          status: r.record.status,
          lateMinutes: r.record.lateMinutes,
          notes: r.record.notes ?? '',
          correctionReason: r.record.correctionReason ?? '',
        })),
        recap,
      });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Gagal menyusun laporan kehadiran.' });
    }
  });

  // Audit Logs & Backup
  app.get('/api/admin/audit-logs', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const logs = await listAuditLogs(150);
      res.json({ logs });
    } catch (error: unknown) {
      const err = error as Error;
      res.status(500).json({ error: err.message || 'Gagal memuat audit log.' });
    }
  });

  app.get(
    '/api/admin/backup',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const dump = await exportFullBackup();
        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'EXPORT_BACKUP',
          targetType: 'database',
          targetId: 'full',
          details: 'Mengekspor file cadangan (backup) lengkap database madrasah.',
        });
        res.json(dump);
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal mengekspor cadangan.' });
      }
    }
  );

  app.post(
    '/api/admin/restore',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res) => {
      try {
        const backup = req.body;
        if (!backup || typeof backup !== 'object' || backup.version !== 1) {
          return res.status(400).json({ error: 'Format file cadangan tidak valid.' });
        }

        if (backup.institutionSettings?.schoolName) {
          await updateInstitutionSettings({
            appName: String(backup.institutionSettings.appName || 'SISTEM INFORMASI DAFTAR HADIR GURU'),
            schoolName: String(backup.institutionSettings.schoolName),
            address: String(backup.institutionSettings.address || ''),
            academicYear: String(backup.institutionSettings.academicYear || '2026/2027'),
            semester: String(backup.institutionSettings.semester || 'Ganjil'),
            npsn: String(backup.institutionSettings.npsn || ''),
            principalName: String(backup.institutionSettings.principalName || 'Kepala Madrasah'),
            principalNip: String(backup.institutionSettings.principalNip || ''),
          });
        }

        if (
          backup.workSchedule?.checkInTime &&
          validateTimeHHmm(String(backup.workSchedule.checkInTime)) &&
          validateTimeHHmm(String(backup.workSchedule.checkOutTime))
        ) {
          await updateWorkSchedule({
            checkInTime: String(backup.workSchedule.checkInTime),
            checkOutTime: String(backup.workSchedule.checkOutTime),
            lateToleranceMinutes: Number(backup.workSchedule.lateToleranceMinutes ?? 15),
            workDays: String(backup.workSchedule.workDays || '1,2,3,4,5,6'),
          });
        }

        let restoredAttendanceCount = 0;
        if (Array.isArray(backup.attendanceRecords)) {
          for (const rec of backup.attendanceRecords) {
            if (
              rec &&
              Number.isInteger(rec.userId) &&
              validateDateYYYYMMDD(String(rec.date)) &&
              VALID_STATUSES.includes(rec.status)
            ) {
              const targetUser = await findUserById(rec.userId);
              if (targetUser) {
                await upsertAttendanceRecord({
                  userId: rec.userId,
                  date: rec.date,
                  checkInAt: rec.checkInAt ? new Date(rec.checkInAt) : null,
                  checkInTimeStr: rec.checkInTimeStr ?? null,
                  checkOutAt: rec.checkOutAt ? new Date(rec.checkOutAt) : null,
                  checkOutTimeStr: rec.checkOutTimeStr ?? null,
                  status: rec.status,
                  lateMinutes: Number(rec.lateMinutes ?? 0),
                  notes: String(rec.notes ?? ''),
                  correctionReason: String(rec.correctionReason ?? ''),
                });
                restoredAttendanceCount++;
              }
            }
          }
        }

        await writeAuditLog({
          actorUserId: req.currentUser!.id,
          actorName: req.currentUser!.fullName,
          actorRole: 'admin',
          action: 'RESTORE_BACKUP',
          targetType: 'database',
          targetId: 'restore',
          details: `Memulihkan cadangan konfigurasi & ${restoredAttendanceCount} catatan kehadiran.`,
        });

        res.json({
          ok: true,
          message: `Pemulihan selesai (${restoredAttendanceCount} data kehadiran dipulihkan).`,
        });
      } catch (error: unknown) {
        const err = error as Error;
        res.status(500).json({ error: err.message || 'Gagal memulihkan file cadangan.' });
      }
    }
  );

  // Vite dev middleware vs Production static serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
