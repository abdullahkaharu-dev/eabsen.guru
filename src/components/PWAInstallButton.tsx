import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          variant === 'header'
            ? 'inline-flex items-center gap-2 rounded-lg border border-[#C59B27]/50 bg-[#0F2647] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173663] whitespace-nowrap shrink-0 min-h-[40px]'
            : 'inline-flex items-center justify-center gap-2 rounded-lg border border-[#0F2647]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#0F2647] transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[44px]'
        }
      >
        {isInstallable ? (
          <Download className="h-4 w-4 text-[#C59B27]" />
        ) : (
          <Smartphone className="h-4 w-4 text-[#C59B27]" />
        )}
        <span>Pasang Aplikasi</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3
                  id="pwa-guide-title"
                  className="text-lg font-bold text-[#0F2647]"
                >
                  Pasang di Layar Utama HP / Laptop
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Jadikan Sistem Daftar Hadir Guru seperti aplikasi bawaan di perangkat Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Tutup panduan instalasi"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-slate-700">
              {isIOS ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <p className="font-semibold text-[#0F2647]">Pengguna iPhone / iPad (Safari):</p>
                  <ol className="list-decimal pl-5 space-y-1">
                    <li>
                      Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah atau atas Safari.
                    </li>
                    <li>
                      Gulir ke bawah lalu ketuk <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
                    </li>
                    <li>
                      Ketuk <strong>Tambah</strong> untuk menyimpan ikon aplikasi.
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <p className="font-semibold text-[#0F2647]">Android (Chrome) & Laptop:</p>
                  <ol className="list-decimal pl-5 space-y-1">
                    <li>
                      Buka menu browser (ikon titik tiga di pojok kanan atas Chrome).
                    </li>
                    <li>
                      Pilih <strong>Tambahkan ke Layar Utama</strong> atau <strong>Instal Aplikasi</strong>.
                    </li>
                    <li>
                      Konfirmasi <strong>Pasang</strong> agar ikon muncul di layar utama HP.
                    </li>
                  </ol>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg bg-[#0F2647] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173663] min-h-[44px]"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
