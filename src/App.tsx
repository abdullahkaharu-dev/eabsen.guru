import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthScreen } from './components/AuthScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TeacherDashboard } from './components/TeacherDashboard';
import { apiRequest, setInMemoryAuthToken } from './lib/api';
import type {
  InstitutionSettings,
  ServerTimeParts,
  UserProfile,
} from './types/app';

interface BootstrapResponse {
  needsInitialAdmin: boolean;
  hasBootstrapPasscode: boolean;
  currentUser: UserProfile | null;
  institution: InstitutionSettings;
  serverTime: ServerTimeParts;
}

interface MeResponse {
  user: UserProfile;
  institution: InstitutionSettings;
  serverTime: ServerTimeParts;
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [institution, setInstitution] = useState<InstitutionSettings | null>(null);
  const [serverTime, setServerTime] = useState<ServerTimeParts | null>(null);
  const [needsInitialAdmin, setNeedsInitialAdmin] = useState(false);
  const [hasBootstrapPasscode, setHasBootstrapPasscode] = useState(false);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const boot = await apiRequest<BootstrapResponse>('/api/public/bootstrap-info');
      setInstitution(boot.institution);
      setServerTime(boot.serverTime);
      setNeedsInitialAdmin(boot.needsInitialAdmin);
      setHasBootstrapPasscode(boot.hasBootstrapPasscode);
      setUser(boot.currentUser ?? null);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke server aplikasi.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const handleAuthenticated = async (loggedInUser: UserProfile) => {
    setUser(loggedInUser);
    setNeedsInitialAdmin(false);
    try {
      const me = await apiRequest<MeResponse>('/api/auth/me');
      setUser(me.user);
      setInstitution(me.institution);
      setServerTime(me.serverTime);
    } catch {
      // already have loggedInUser
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // proceed with client sign-out
    }
    setInMemoryAuthToken(null);
    setUser(null);
    await loadSession();
  };

  if (loading || !institution || !serverTime) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 text-center">
        {errorMsg ? (
          <div className="max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-sm">
            <h1 className="text-lg font-bold text-[#0F2647]">
              Koneksi Server Bermasalah
            </h1>
            <p className="mt-2 text-sm text-slate-600">{errorMsg}</p>
            <button
              type="button"
              onClick={loadSession}
              className="mt-4 rounded-lg bg-[#0F2647] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#173663]"
            >
              Coba Lagi
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-[#0F2647]" />
            <p className="text-sm font-medium text-slate-600">
              Memuat Sistem Daftar Hadir Guru...
            </p>
          </div>
        )}
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <AuthScreen
          institution={institution}
          needsInitialAdmin={needsInitialAdmin}
          hasBootstrapPasscode={hasBootstrapPasscode}
          serverTime={serverTime}
          onAuthenticated={handleAuthenticated}
        />
      ) : user.role === 'admin' ? (
        <AdminDashboard
          user={user}
          institution={institution}
          initialServerTime={serverTime}
          onInstitutionUpdated={(inst) => setInstitution(inst)}
          onLogout={handleLogout}
        />
      ) : (
        <TeacherDashboard
          user={user}
          institution={institution}
          initialServerTime={serverTime}
          onLogout={handleLogout}
          onUserUpdated={(updated) => setUser(updated)}
        />
      )}
      <OfflineIndicator />
    </>
  );
}
