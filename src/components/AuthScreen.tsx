import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, User, UserCheck } from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest, setInMemoryAuthToken } from '../lib/api';
import type { InstitutionSettings, ServerTimeParts, UserProfile } from '../types/app';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  institution: InstitutionSettings;
  needsInitialAdmin: boolean;
  hasBootstrapPasscode: boolean;
  serverTime: ServerTimeParts;
  onAuthenticated: (user: UserProfile) => void;
}

const DEFAULT_CREST = '/src/assets/images/madrasah_emblem_crest_1796231697763.jpg';
const CAMPUS_HERO = '/src/assets/images/madrasah_campus_hero_1796231699467.jpg';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  institution,
  needsInitialAdmin,
  hasBootstrapPasscode,
  serverTime,
  onAuthenticated,
}) => {
  // Login state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // First-run Admin Setup state
  const [adminFullName, setAdminFullName] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminNip, setAdminNip] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState('');
  const [bootstrapPasscode, setBootstrapPasscode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [crestError, setCrestError] = useState(false);
  const [heroError, setHeroError] = useState(false);

  const logoSrc = institution.logoDataUrl?.trim() || DEFAULT_CREST;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setInMemoryAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (adminPassword !== adminPasswordConfirm) {
      setErrorMsg('Konfirmasi password Admin tidak cocok.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/setup-admin',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: adminFullName,
            username: adminUsername,
            email: adminEmail,
            nip: adminNip,
            password: adminPassword,
            bootstrapPasscode: hasBootstrapPasscode ? bootstrapPasscode : undefined,
          }),
        }
      );
      setInMemoryAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat akun Admin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await apiRequest<{ token: string; user: UserProfile }>(
        '/api/auth/firebase',
        {
          method: 'POST',
          body: JSON.stringify({ idToken }),
        }
      );
      setInMemoryAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Login dengan akun Google dibatalkan atau gagal.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] lg:grid lg:grid-cols-12">
      {/* Left Institutional Showcase Panel */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#0F2647] text-white lg:col-span-6 xl:col-span-7">
        {!heroError && (
          <img
            src={CAMPUS_HERO}
            alt="Lingkungan Madrasah"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#09182E] via-[#0F2647]/80 to-[#0F2647]/65" />

        <div className="relative z-10 flex items-center justify-between gap-4 px-6 py-6 sm:px-10">
          <div className="flex items-center gap-3.5">
            {!crestError ? (
              <img
                src={logoSrc}
                alt={`Logo ${institution.schoolName}`}
                referrerPolicy="no-referrer"
                onError={() => setCrestError(true)}
                className="h-12 w-12 rounded-xl border border-[#C59B27]/60 bg-white object-contain p-1 shadow-sm"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#C59B27]/60 bg-[#173663] text-[#C59B27]">
                <ShieldCheck className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-wider text-[#E5C158]">
                {institution.academicYear} · Semester {institution.semester}
              </p>
              <h2 className="truncate text-base font-bold text-white">
                {institution.schoolName}
              </h2>
            </div>
          </div>

          <PWAInstallButton variant="header" />
        </div>

        <div className="relative z-10 px-6 py-10 sm:px-10 lg:py-16">
          <p className="text-xs font-semibold tracking-widest text-[#E5C158]">
            PORTAL KEHADIRAN DIGITAL
          </p>
          <h1 className="mt-3 max-w-xl text-3xl font-extrabold leading-tight tracking-tight text-white [text-wrap:balance] sm:text-4xl">
            {institution.appName}
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-200 sm:text-base">
            Pencatatan kehadiran guru secara real-time mengikuti waktu server WITA, pengajuan
            izin terverifikasi, serta penyusunan laporan resmi PDF dan Excel.
          </p>

          <div className="mt-8 grid max-w-lg grid-cols-2 gap-4 border-t border-white/15 pt-6">
            <div>
              <p className="text-xs text-slate-300">Waktu Server Resmi (WITA)</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#E5C158] tabular-nums">
                {serverTime.timeStr}
              </p>
              <p className="mt-0.5 text-xs text-slate-300">{serverTime.displayDate}</p>
            </div>
            <div>
              <p className="text-xs text-slate-300">Alamat Lembaga</p>
              <p className="mt-1 text-sm font-medium leading-snug text-white">
                {institution.address}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Right Authentication / First-Run Admin Setup Panel */}
      <main className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:col-span-6 xl:col-span-5">
        <div className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          {needsInitialAdmin ? (
            <>
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0F2647] text-[#E5C158]">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#0F2647]">
                    Konfigurasi Admin Pertama
                  </h2>
                  <p className="text-xs text-slate-600">
                    Buat akun Administrator pertama secara aman sebelum digunakan guru.
                  </p>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
                >
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSetupAdmin} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="setup-fullname"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Nama Lengkap Admin
                  </label>
                  <input
                    id="setup-fullname"
                    type="text"
                    required
                    minLength={3}
                    value={adminFullName}
                    onChange={(e) => setAdminFullName(e.target.value)}
                    placeholder="Contoh: Abdullah Kaharu, S.Pd.I"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F2647] focus:outline-none focus:ring-2 focus:ring-[#0F2647]/20"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="setup-username"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Username
                    </label>
                    <input
                      id="setup-username"
                      type="text"
                      required
                      minLength={3}
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder="admin.madrasah"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F2647] focus:outline-none focus:ring-2 focus:ring-[#0F2647]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="setup-nip"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      NIP / PegID (Opsional)
                    </label>
                    <input
                      id="setup-nip"
                      type="text"
                      value={adminNip}
                      onChange={(e) => setAdminNip(e.target.value)}
                      placeholder="19850101..."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F2647] focus:outline-none focus:ring-2 focus:ring-[#0F2647]/20"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="setup-email"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Email Google (Opsional untuk Login Google)
                  </label>
                  <input
                    id="setup-email"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@madrasah.sch.id"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F2647] focus:outline-none focus:ring-2 focus:ring-[#0F2647]/20"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="setup-password"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Password (Min. 8)
                    </label>
                    <input
                      id="setup-password"
                      type="password"
                      required
                      minLength={8}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F2647] focus:outline-none focus:ring-2 focus:ring-[#0F2647]/20"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="setup-password-confirm"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Ulangi Password
                    </label>
                    <input
                      id="setup-password-confirm"
                      type="password"
                      required
                      minLength={8}
                      value={adminPasswordConfirm}
                      onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                      placeholder="Konfirmasi password"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F2647] focus:outline-none focus:ring-2 focus:ring-[#0F2647]/20"
                    />
                  </div>
                </div>

                {hasBootstrapPasscode && (
                  <div>
                    <label
                      htmlFor="setup-passcode"
                      className="block text-sm font-semibold text-slate-700"
                    >
                      Kode Otorisasi Setup
                    </label>
                    <input
                      id="setup-passcode"
                      type="password"
                      required
                      value={bootstrapPasscode}
                      onChange={(e) => setBootstrapPasscode(e.target.value)}
                      placeholder="Masukkan kode dari konfigurasi server"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F2647] focus:outline-none focus:ring-2 focus:ring-[#0F2647]/20"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F2647] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#173663] disabled:opacity-60 min-h-[48px]"
                >
                  <KeyRound className="h-4 w-4 text-[#E5C158]" />
                  <span>
                    {submitting
                      ? 'Menyimpan Konfigurasi...'
                      : 'Buat Akun Admin & Masuk'}
                  </span>
                </button>
              </form>
            </>
          ) : (
            <>
              <div>
                <h2 className="text-2xl font-bold text-[#0F2647]">Masuk ke Akun</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Masukkan username dan password yang diberikan oleh Admin Madrasah.
                </p>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
                >
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Username
                  </label>
                  <div className="relative mt-1.5">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-username"
                      type="text"
                      required
                      autoComplete="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username Anda"
                      className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 focus:border-[#0F2647] focus:outline-none focus:ring-2 focus:ring-[#0F2647]/20 min-h-[44px]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password Anda"
                      className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-11 text-sm text-slate-900 focus:border-[#0F2647] focus:outline-none focus:ring-2 focus:ring-[#0F2647]/20 min-h-[44px]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F2647] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#173663] disabled:opacity-60 min-h-[48px]"
                >
                  <UserCheck className="h-4 w-4 text-[#E5C158]" />
                  <span>{submitting ? 'Memproses...' : 'Masuk'}</span>
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-xs font-medium text-slate-500">atau</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 min-h-[44px]"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Masuk dengan Google</span>
              </button>

              <p className="mt-5 text-center text-xs text-slate-500">
                Lupa password? Hubungi Admin Madrasah untuk pemulihan akun.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
