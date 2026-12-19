import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  CheckCircle2,
  Clock,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from 'lucide-react';
import type {
  ClassSubjectProgressItem,
  StudentProgressItem,
  TeacherProgressSummary,
} from '../lib/teacherProgress';

interface TeacherProgressDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  summary: TeacherProgressSummary | null;
  onNavigate?: (path: string) => void;
}

function getStatusText(status: TeacherProgressSummary['status']) {
  if (status === 'selesai') return { label: 'Selesai 100%', className: 'text-emerald-700' };
  if (status === 'proses') return { label: 'Dalam Proses', className: 'text-amber-700' };
  if (status === 'belum_diatur') return { label: 'Jadwal Belum Diatur', className: 'text-slate-500' };
  return { label: 'Belum Dimulai', className: 'text-rose-700' };
}

function getProgressBarColor(percent: number) {
  if (percent >= 100) return 'bg-emerald-600';
  if (percent >= 50) return 'bg-amber-500';
  return 'bg-rose-500';
}

function StudentStatusLabel({ student }: { student: StudentProgressItem }) {
  if (student.status === 'selesai') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {student.label}
      </span>
    );
  }
  if (student.status === 'perlu_koreksi_essay') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        {student.label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      {student.label}
    </span>
  );
}

function AssignmentDetailSection({
  item,
  defaultExpanded,
}: {
  item: ClassSubjectProgressItem;
  defaultExpanded: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [studentFilter, setStudentFilter] = useState<'all' | 'pending' | 'done'>('pending');

  const pendingCount = item.totalStudents - item.gradedStudents;
  const visibleStudents = item.students.filter((s) => {
    if (studentFilter === 'pending') return s.status !== 'selesai';
    if (studentFilter === 'done') return s.status === 'selesai';
    return true;
  });

  const effectiveFilter =
    studentFilter === 'pending' && pendingCount === 0 && item.totalStudents > 0
      ? 'all'
      : studentFilter;
  const finalStudents =
    effectiveFilter === 'all' ? item.students : visibleStudents;

  return (
    <div className="py-4">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-start sm:items-center justify-between gap-3 text-left group min-h-[44px]"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h4 className="text-sm sm:text-base font-semibold text-slate-900">
              {item.nama_kelas}
            </h4>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-sm font-medium text-slate-600">{item.nama_mapel}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-slate-500 tabular-nums">
            <span className={item.tpDone ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
              TP/CP: {item.tpDone ? `${item.tpCount} terinput` : 'Belum input'}
            </span>
            <span aria-hidden="true">·</span>
            <span className={item.penilaianDone ? 'text-emerald-700 font-medium' : 'text-slate-600 font-medium'}>
              Penilaian: {item.gradedStudents}/{item.totalStudents} siswa
            </span>
            <span aria-hidden="true">·</span>
            <span>{item.pairPercent}%</span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 pt-0.5 sm:pt-0">
          <span
            className={`text-xs font-semibold tabular-nums ${
              item.status === 'selesai'
                ? 'text-emerald-700'
                : item.status === 'proses'
                ? 'text-amber-700'
                : 'text-rose-700'
            }`}
          >
            {item.status === 'selesai'
              ? 'Selesai'
              : item.status === 'proses'
              ? 'Proses'
              : 'Belum'}
          </span>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-700" />
          )}
        </div>
      </button>

      <div className="mt-2.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${getProgressBarColor(item.pairPercent)}`}
          style={{ width: `${item.pairPercent}%` }}
        />
      </div>

      {expanded && (
        <div className="mt-4 space-y-4">
          {/* TP/CP Summary */}
          <div className="bg-slate-50 rounded-xl p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <p className="text-xs font-semibold text-slate-700">Input TP / CP Kelas</p>
              <span
                className={`text-xs font-semibold ${
                  item.tpDone ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {item.tpDone ? `${item.tpCount} Data` : 'Belum Ada'}
              </span>
            </div>
            {item.tpDone ? (
              <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                {item.tpTitles.slice(0, 6).map((title, idx) => (
                  <li key={`${item.key}-tp-${idx}`} className="leading-relaxed">
                    {title}
                  </li>
                ))}
                {item.tpTitles.length > 6 && (
                  <li className="text-slate-400 list-none -ml-4">
                    +{item.tpTitles.length - 6} TP/CP lainnya
                  </li>
                )}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">
                Belum ada TP / Capaian Pembelajaran untuk {item.nama_mapel} di kelas {item.nama_kelas}.
              </p>
            )}
          </div>

          {/* Pending Breakdown Text */}
          {item.totalStudents > 0 && pendingCount > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
              {item.pendingCounts.perluKoreksiEssay > 0 && (
                <span className="text-amber-700 font-medium">
                  Perlu Koreksi Essay: {item.pendingCounts.perluKoreksiEssay}
                </span>
              )}
              {item.pendingCounts.belumHarianTugas > 0 && (
                <span className="text-rose-700 font-medium">
                  Belum Harian/Tugas: {item.pendingCounts.belumHarianTugas}
                </span>
              )}
              {item.pendingCounts.belumProsesAkhir > 0 && (
                <span className="text-rose-700 font-medium">
                  Belum Nilai Akhir: {item.pendingCounts.belumProsesAkhir}
                </span>
              )}
              {item.pendingCounts.belumAdaNilai > 0 && (
                <span className="text-slate-600 font-medium">
                  Belum Ada Nilai: {item.pendingCounts.belumAdaNilai}
                </span>
              )}
            </div>
          )}

          {/* Student List */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <p className="text-xs font-semibold text-slate-700">
                Rincian Penilaian Siswa
                {item.ujianTitles.length > 0 && (
                  <span className="font-normal text-slate-500">
                    {' '}· {item.ujianTitles.join(', ')}
                  </span>
                )}
              </p>
              {item.totalStudents > 0 && (
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setStudentFilter('pending')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      effectiveFilter === 'pending'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Belum ({pendingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentFilter('done')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      effectiveFilter === 'done'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Selesai ({item.gradedStudents})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentFilter('all')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      effectiveFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semua ({item.totalStudents})
                  </button>
                </div>
              )}
            </div>

            {item.totalStudents === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                Belum ada siswa terdaftar di kelas {item.nama_kelas}.
              </p>
            ) : finalStudents.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                {effectiveFilter === 'pending'
                  ? 'Semua siswa pada kelas ini sudah selesai dinilai.'
                  : 'Belum ada siswa yang selesai dinilai pada kelas ini.'}
              </p>
            ) : (
              <>
                {/* Mobile Student Rows */}
                <div className="md:hidden divide-y divide-slate-100 border-t border-b border-slate-100">
                  {finalStudents.map((s) => (
                    <div key={`${item.key}-m-${s.id_siswa}`} className="py-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{s.nama_siswa}</p>
                        <div className="mt-0.5">
                          <StudentStatusLabel student={s} />
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                          Ujian: {s.nilai_asli ?? '-'} · Harian: {s.nilai_harian ?? '-'} · Tugas: {s.nilai_tugas ?? '-'}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="text-[11px] text-slate-400">Akhir</p>
                        <p className="text-sm font-semibold text-slate-900">
                          {s.nilai_katrol ?? '-'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Student Table */}
                <div className="hidden md:block overflow-x-auto border-t border-b border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 font-medium">
                        <th className="py-2 pr-3">Nama Siswa</th>
                        <th className="py-2 px-3">Status Penilaian</th>
                        <th className="py-2 px-3 text-right">Ujian</th>
                        <th className="py-2 px-3 text-right">Harian</th>
                        <th className="py-2 px-3 text-right">Tugas</th>
                        <th className="py-2 pl-3 text-right">Nilai Akhir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {finalStudents.map((s) => (
                        <tr key={`${item.key}-d-${s.id_siswa}`} className="hover:bg-slate-50">
                          <td className="py-2 pr-3 font-medium text-slate-900">
                            {s.nama_siswa}
                            {s.nis && (
                              <span className="ml-1.5 text-[11px] font-normal text-slate-400 tabular-nums">
                                {s.nis}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3">
                            <StudentStatusLabel student={s} />
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700 tabular-nums">
                            {s.nilai_asli ?? '-'}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700 tabular-nums">
                            {s.nilai_harian ?? '-'}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700 tabular-nums">
                            {s.nilai_tugas ?? '-'}
                          </td>
                          <td className="py-2 pl-3 text-right font-semibold text-slate-900 tabular-nums">
                            {s.nilai_katrol ?? '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function TeacherProgressDetailModal({
  isOpen,
  onClose,
  summary,
  onNavigate,
}: TeacherProgressDetailModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && summary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Detail Progres Tugas ${summary.nama}`}
            className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden shadow-xl"
          >
            {/* Header */}
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                  {summary.nama}
                </h3>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                  {summary.nip && <span className="tabular-nums">NIP: {summary.nip}</span>}
                  {summary.nip && summary.username && <span aria-hidden="true">·</span>}
                  {summary.username && <span>@{summary.username}</span>}
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${getStatusText(summary.status).className}`}>
                    {getStatusText(summary.status).label}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup Detail"
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-6">
              {/* Overall Summary Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 pb-5 border-b border-slate-200">
                <div>
                  <p className="text-xs font-medium text-slate-500">Total Progres Tugas</p>
                  <p className="text-3xl font-bold text-slate-900 mt-1 tabular-nums">
                    {summary.overallPercent}%
                  </p>
                  <div className="mt-2 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${getProgressBarColor(summary.overallPercent)}`}
                      style={{ width: `${summary.overallPercent}%` }}
                    />
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-500">Input TP / CP Tiap Kelas</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {summary.completedTpAssignments}/{summary.totalAssignments}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {summary.tpPercent}% kelas-mapel terinput (bobot 50%)
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-500">Penilaian Semua Siswa</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                    {summary.gradedStudentSlots}/{summary.totalStudentSlots}
                  </p>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {summary.penilaianPercent}% siswa selesai dinilai (bobot 50%)
                  </p>
                </div>
              </div>

              {/* Quick Actions for Teacher */}
              {onNavigate && summary.hasAssignments && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('input_cp');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    Buka Input CP <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('koreksi');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    Koreksi Essay
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate('katrol');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    Nilai Akhir
                  </button>
                </div>
              )}

              {/* Class & Subject Breakdown */}
              {!summary.hasAssignments ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-semibold text-slate-800">
                    Jadwal mengajar belum diatur
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    Tambahkan penugasan kelas dan mata pelajaran pada menu Data Guru agar progres TP/CP dan penilaian dapat dihitung otomatis.
                  </p>
                </div>
              ) : (
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 mb-3">
                    Progres per Kelas & Mata Pelajaran
                  </h4>
                  <div className="divide-y divide-slate-200">
                    {summary.assignments.map((item, idx) => (
                      <div key={item.key}>
                        <AssignmentDetailSection
                          item={item}
                          defaultExpanded={idx === 0 || (item.status !== 'selesai' && summary.assignments.length <= 3)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 flex justify-end shrink-0 bg-slate-50">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-5 py-2.5 min-h-[42px] rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-sm font-medium transition-colors"
              >
                Tutup
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
