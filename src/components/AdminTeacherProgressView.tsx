import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronRight, RefreshCw, Search, ClipboardCheck } from 'lucide-react';
import { loadAllTeachersProgress } from '../lib/loadTeacherProgress';
import type { TeacherProgressStatus, TeacherProgressSummary } from '../lib/teacherProgress';
import { TeacherProgressDetailModal } from './TeacherProgressDetailModal';

type FilterStatus = 'all' | TeacherProgressStatus;

function getProgressBarColor(percent: number) {
  if (percent >= 100) return 'bg-emerald-600';
  if (percent >= 50) return 'bg-amber-500';
  return 'bg-rose-500';
}

function getStatusMeta(status: TeacherProgressStatus) {
  if (status === 'selesai') return { label: 'Selesai 100%', textClass: 'text-emerald-700' };
  if (status === 'proses') return { label: 'Dalam Proses', textClass: 'text-amber-700' };
  if (status === 'belum_diatur') return { label: 'Belum Diatur', textClass: 'text-slate-500' };
  return { label: 'Belum Dimulai', textClass: 'text-rose-700' };
}

export function AdminTeacherProgressView() {
  const [teachers, setTeachers] = useState<TeacherProgressSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [selectedTeacher, setSelectedTeacher] = useState<TeacherProgressSummary | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await loadAllTeachersProgress();
      setTeachers(list);
      setSelectedTeacher((prev) =>
        prev ? list.find((t) => t.id_guru === prev.id_guru) || null : null
      );
    } catch (err) {
      console.error('Gagal memuat progres tugas semua guru:', err);
      setError('Gagal memuat data progres tugas guru dari database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const stats = useMemo(() => {
    const total = teachers.length;
    const selesai = teachers.filter((t) => t.status === 'selesai').length;
    const proses = teachers.filter((t) => t.status === 'proses').length;
    const belum = teachers.filter((t) => t.status === 'belum').length;
    const belumDiatur = teachers.filter((t) => t.status === 'belum_diatur').length;
    const assigned = teachers.filter((t) => t.hasAssignments);
    const average =
      assigned.length > 0
        ? Math.floor(assigned.reduce((acc, t) => acc + t.overallPercent, 0) / assigned.length)
        : 0;
    return { total, selesai, proses, belum, belumDiatur, average };
  }, [teachers]);

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teachers.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.nama.toLowerCase().includes(q) ||
        t.nip.toLowerCase().includes(q) ||
        t.username.toLowerCase().includes(q)
      );
    });
  }, [teachers, searchQuery, statusFilter]);

  const filterOptions: Array<{ id: FilterStatus; label: string; count: number }> = [
    { id: 'all', label: 'Semua', count: stats.total },
    { id: 'selesai', label: 'Selesai 100%', count: stats.selesai },
    { id: 'proses', label: 'Dalam Proses', count: stats.proses },
    { id: 'belum', label: 'Belum Dimulai', count: stats.belum },
    { id: 'belum_diatur', label: 'Belum Diatur', count: stats.belumDiatur },
  ];

  return (
    <div className="w-full max-w-6xl space-y-5 sm:space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Progres Tugas Guru
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Pantau kelengkapan input TP/CP tiap kelas dan penilaian seluruh siswa. Klik nama guru untuk melihat detail.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchAll}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Segarkan Data
        </button>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Total Guru</p>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums">
            {loading ? '-' : stats.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Selesai 100%</p>
          <p className="text-2xl sm:text-3xl font-bold text-emerald-700 mt-1 tabular-nums">
            {loading ? '-' : stats.selesai}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Dalam Proses</p>
          <p className="text-2xl sm:text-3xl font-bold text-amber-600 mt-1 tabular-nums">
            {loading ? '-' : stats.proses}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Rata-rata Progres</p>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1 tabular-nums">
            {loading ? '-' : `${stats.average}%`}
          </p>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative w-full lg:max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama guru, NIP, username..."
            className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 min-h-[42px] text-sm text-slate-900 outline-none focus:border-violet-500 transition-colors"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto max-w-full">
          {filterOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setStatusFilter(opt.id)}
              className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === opt.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label} ({opt.count})
            </button>
          ))}
        </div>
      </div>

      {/* Data Container */}
      <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl overflow-hidden">
        {loading && teachers.length === 0 ? (
          <div className="p-5 sm:p-6 space-y-4 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 last:border-b-0">
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-slate-200 rounded w-48" />
                  <div className="h-3 bg-slate-100 rounded w-32" />
                </div>
                <div className="h-2.5 bg-slate-100 rounded-full w-32 hidden sm:block" />
                <div className="h-5 bg-slate-200 rounded w-12" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-rose-600">{error}</p>
            <button
              type="button"
              onClick={fetchAll}
              className="px-4 py-2 min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Coba Lagi
            </button>
          </div>
        ) : filteredTeachers.length === 0 ? (
          <div className="p-10 sm:p-14 text-center">
            <ClipboardCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-800">
              {teachers.length === 0
                ? 'Belum ada data guru'
                : 'Tidak ada guru yang cocok dengan filter'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {teachers.length === 0
                ? 'Tambahkan data guru terlebih dahulu di menu Data Guru.'
                : 'Ubah kata kunci pencarian atau pilih filter status lainnya.'}
            </p>
            {(searchQuery || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="mt-4 px-4 py-2 min-h-[40px] rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium transition-colors"
              >
                Reset Filter
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredTeachers.map((t) => {
                const statusMeta = getStatusMeta(t.status);
                return (
                  <button
                    key={t.id_guru}
                    type="button"
                    onClick={() => setSelectedTeacher(t)}
                    className="w-full p-4 text-left hover:bg-slate-50 transition-colors flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{t.nama}</p>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {t.nip ? `NIP ${t.nip} · ` : ''}
                          {t.hasAssignments ? `${t.totalAssignments} kelas-mapel` : 'Belum ada jadwal'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-lg font-bold text-slate-900 tabular-nums">
                          {t.overallPercent}%
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </div>

                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${getProgressBarColor(t.overallPercent)}`}
                        style={{ width: `${t.overallPercent}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                      <span>
                        TP/CP {t.completedTpAssignments}/{t.totalAssignments} · Siswa {t.gradedStudentSlots}/{t.totalStudentSlots}
                      </span>
                      <span className={`font-semibold ${statusMeta.textClass}`}>
                        {statusMeta.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500">
                    <th className="py-3.5 px-5">Nama Guru</th>
                    <th className="py-3.5 px-4 text-right">Kelas-Mapel</th>
                    <th className="py-3.5 px-4 text-right">Input TP/CP</th>
                    <th className="py-3.5 px-4 text-right">Penilaian Siswa</th>
                    <th className="py-3.5 px-4 w-48">Progres Total</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTeachers.map((t) => {
                    const statusMeta = getStatusMeta(t.status);
                    return (
                      <tr
                        key={t.id_guru}
                        onClick={() => setSelectedTeacher(t)}
                        className="hover:bg-slate-50 cursor-pointer transition-colors group"
                      >
                        <td className="py-3.5 px-5">
                          <p className="font-semibold text-slate-900 group-hover:text-violet-700 transition-colors">
                            {t.nama}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                            {t.nip ? `NIP: ${t.nip}` : 'NIP belum diisi'}
                            {t.username ? ` · @${t.username}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right text-slate-700 tabular-nums">
                          {t.totalAssignments}
                        </td>
                        <td className="py-3.5 px-4 text-right text-slate-700 tabular-nums">
                          {t.hasAssignments
                            ? `${t.completedTpAssignments}/${t.totalAssignments} (${t.tpPercent}%)`
                            : '-'}
                        </td>
                        <td className="py-3.5 px-4 text-right text-slate-700 tabular-nums">
                          {t.hasAssignments
                            ? `${t.gradedStudentSlots}/${t.totalStudentSlots} (${t.penilaianPercent}%)`
                            : '-'}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${getProgressBarColor(t.overallPercent)}`}
                                style={{ width: `${t.overallPercent}%` }}
                              />
                            </div>
                            <span className="text-xs font-bold text-slate-900 tabular-nums w-9 text-right">
                              {t.overallPercent}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`text-xs font-semibold ${statusMeta.textClass}`}>
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 group-hover:text-violet-800">
                            Lihat
                            <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <TeacherProgressDetailModal
        isOpen={Boolean(selectedTeacher)}
        onClose={() => setSelectedTeacher(null)}
        summary={selectedTeacher}
      />
    </div>
  );
}
