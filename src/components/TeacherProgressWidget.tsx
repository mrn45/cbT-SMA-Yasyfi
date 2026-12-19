import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { useApp } from '../lib/context';
import { loadSingleTeacherProgress } from '../lib/loadTeacherProgress';
import type { TeacherProgressSummary } from '../lib/teacherProgress';
import { TeacherProgressDetailModal } from './TeacherProgressDetailModal';

function getProgressBarColor(percent: number) {
  if (percent >= 100) return 'bg-emerald-600';
  if (percent >= 50) return 'bg-amber-500';
  return 'bg-rose-500';
}

function getStatusMeta(status: TeacherProgressSummary['status']) {
  if (status === 'selesai') return { label: 'Selesai 100%', textClass: 'text-emerald-700' };
  if (status === 'proses') return { label: 'Dalam Proses', textClass: 'text-amber-700' };
  if (status === 'belum_diatur') return { label: 'Jadwal Belum Diatur', textClass: 'text-slate-500' };
  return { label: 'Belum Dimulai', textClass: 'text-rose-700' };
}

export function TeacherProgressWidget({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useApp();
  const [summary, setSummary] = useState<TeacherProgressSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const fetchProgress = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const result = await loadSingleTeacherProgress({
        id: user.id,
        nama: user.nama,
        username: user.username,
        mengajar: user.mengajar,
      });
      setSummary(result);
    } catch (err) {
      console.error('Gagal memuat progres tugas guru:', err);
      setError('Gagal memuat progres tugas guru. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchProgress();
  }, [fetchProgress]);

  if (loading && !summary) {
    return (
      <div className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2rem] p-5 sm:p-6 animate-pulse">
        <div className="flex justify-between items-start gap-4">
          <div className="space-y-2 flex-1">
            <div className="h-4 bg-slate-200 rounded w-40" />
            <div className="h-3 bg-slate-100 rounded w-64 max-w-full" />
          </div>
          <div className="h-9 bg-slate-200 rounded w-16" />
        </div>
        <div className="h-2.5 bg-slate-100 rounded-full w-full mt-5" />
        <div className="grid grid-cols-2 gap-4 mt-4">
          <div className="h-10 bg-slate-100 rounded-xl" />
          <div className="h-10 bg-slate-100 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2rem] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">Progres Tugas Guru</h4>
          <p className="text-xs text-rose-600 mt-1">{error}</p>
        </div>
        <button
          type="button"
          onClick={fetchProgress}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Muat Ulang
        </button>
      </div>
    );
  }

  if (!summary) return null;

  const statusMeta = getStatusMeta(summary.status);

  return (
    <>
      <div className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2rem] overflow-hidden">
        <button
          type="button"
          onClick={() => setDetailOpen(true)}
          className="w-full p-5 sm:p-6 lg:p-7 text-left hover:bg-slate-50/70 transition-colors cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-inset"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h4 className="text-base sm:text-lg font-bold text-slate-900">
                  Progres Tugas Guru
                </h4>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className={`text-xs font-semibold ${statusMeta.textClass}`}>
                  {statusMeta.label}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                {summary.hasAssignments
                  ? 'Selesaikan input TP/CP tiap kelas dan penilaian seluruh siswa untuk mencapai 100%. Klik untuk melihat detail.'
                  : 'Penugasan kelas dan mata pelajaran belum diatur oleh Admin.'}
              </p>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
              <span className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 tabular-nums">
                {summary.overallPercent}%
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 group-hover:text-violet-800 whitespace-nowrap shrink-0">
                Detail
                <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </div>
          </div>

          <div className="mt-4 h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${getProgressBarColor(summary.overallPercent)}`}
              style={{ width: `${summary.overallPercent}%` }}
            />
          </div>

          {summary.hasAssignments && (
            <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-6">
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="text-slate-600">Input TP / CP Tiap Kelas</span>
                <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                  {summary.completedTpAssignments}/{summary.totalAssignments} ({summary.tpPercent}%)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="text-slate-600">Penilaian Semua Siswa</span>
                <span className="font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                  {summary.gradedStudentSlots}/{summary.totalStudentSlots} ({summary.penilaianPercent}%)
                </span>
              </div>
            </div>
          )}
        </button>
      </div>

      <TeacherProgressDetailModal
        isOpen={detailOpen}
        onClose={() => setDetailOpen(false)}
        summary={summary}
        onNavigate={onNavigate}
      />
    </>
  );
}
