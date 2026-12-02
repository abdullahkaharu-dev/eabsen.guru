import React, { useCallback, useEffect, useState } from 'react';
import { Check, X, XCircle } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { LeaveRequest } from '../../types/app';
import { StatusBadge } from '../StatusBadge';

interface AdminLeavesSectionProps {
  onNotify: (msg: string, isError?: boolean) => void;
}

interface LeaveRowItem {
  leave: LeaveRequest;
  teacher: {
    id: number;
    fullName: string;
    nip: string | null;
    position: string;
  };
}

export const AdminLeavesSection: React.FC<AdminLeavesSectionProps> = ({
  onNotify,
}) => {
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'ALL' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [items, setItems] = useState<LeaveRowItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [reviewModal, setReviewModal] = useState<{
    item: LeaveRowItem;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadLeaves = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ leaves: LeaveRowItem[] }>(
        `/api/admin/leaves?status=${statusFilter}`
      );
      setItems(res.leaves);
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memuat daftar pengajuan izin.',
        true
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter, onNotify]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/admin/leaves/${reviewModal.item.leave.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision: reviewModal.decision,
          reviewNotes,
        }),
      });
      onNotify(
        `Pengajuan ${reviewModal.item.leave.leaveType} dari ${reviewModal.item.teacher.fullName} telah ${
          reviewModal.decision === 'APPROVED' ? 'disetujui' : 'ditolak'
        }.`
      );
      setReviewModal(null);
      setReviewNotes('');
      await loadLeaves();
    } catch (err: unknown) {
      onNotify(
        err instanceof Error ? err.message : 'Gagal memproses verifikasi.',
        true
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#0F2647]">
            Verifikasi Pengajuan Izin, Sakit & Dinas Luar
          </h2>
          <p className="text-xs text-slate-600">
            Pengajuan yang disetujui otomatis tercatat ke daftar hadir pada tanggal tersebut.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { id: 'PENDING', label: 'Menunggu' },
              { id: 'APPROVED', label: 'Disetujui' },
              { id: 'REJECTED', label: 'Ditolak' },
              { id: 'ALL', label: 'Semua' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-[#0F2647] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 divide-y divide-slate-100">
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Memuat pengajuan...
          </p>
        ) : items.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            Tidak ada pengajuan pada kategori ini.
          </p>
        ) : (
          items.map((item) => (
            <div
              key={item.leave.id}
              className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    {item.teacher.fullName}
                  </span>
                  <StatusBadge status={item.leave.leaveType} />
                  <StatusBadge status={item.leave.status} />
                </div>
                <p className="text-xs text-slate-600">
                  Periode:{' '}
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {item.leave.startDate} s.d. {item.leave.endDate}
                  </span>
                  {item.teacher.position ? ` · ${item.teacher.position}` : ''}
                </p>
                <p className="text-sm text-slate-800">{item.leave.reason}</p>
                {item.leave.attachmentNote && (
                  <p className="text-xs text-slate-500">
                    Lampiran: {item.leave.attachmentNote}
                  </p>
                )}
                {item.leave.reviewNotes && (
                  <p className="text-xs font-medium text-slate-700">
                    Catatan Verifikasi: {item.leave.reviewNotes}
                  </p>
                )}
              </div>

              {item.leave.status === 'PENDING' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewModal({ item, decision: 'APPROVED' });
                      setReviewNotes('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 min-h-[40px]"
                  >
                    <Check className="h-4 w-4" />
                    <span>Setujui</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReviewModal({ item, decision: 'REJECTED' });
                      setReviewNotes('');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100 min-h-[40px]"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Tolak</span>
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {reviewModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-review-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="leave-review-title" className="text-lg font-bold text-[#0F2647]">
                  {reviewModal.decision === 'APPROVED'
                    ? 'Setujui Pengajuan'
                    : 'Tolak Pengajuan'}
                </h3>
                <p className="text-xs text-slate-600">
                  {reviewModal.item.teacher.fullName} · {reviewModal.item.leave.leaveType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                aria-label="Tutup modal verifikasi"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmReview} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="review-notes"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Catatan Admin (Opsional)
                </label>
                <textarea
                  id="review-notes"
                  rows={3}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Catatan persetujuan atau alasan penolakan..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReviewModal(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`rounded-lg px-5 py-2 text-sm font-bold text-white ${
                    reviewModal.decision === 'APPROVED'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-red-700 hover:bg-red-800'
                  }`}
                >
                  {submitting ? 'Memproses...' : 'Konfirmasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
