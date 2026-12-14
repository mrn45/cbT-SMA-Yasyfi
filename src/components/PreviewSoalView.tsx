import { useState, useEffect, useMemo } from 'react';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useApp } from '../lib/context';
import {
  FileText,
  BookOpen,
  ExternalLink,
  RefreshCw,
  Maximize2,
  Minimize2,
  KeyRound,
  AlertCircle,
  Clock,
  CheckCircle2,
  Layers,
  GraduationCap,
} from 'lucide-react';
import {
  filterExamsForTeacherPreview,
  getTeacherAllowedClasses,
  getTeacherTaughtMapelIds,
  KelasRecord,
  MapelRecord,
  resolveExamSoalSource,
  UjianPreviewRecord,
} from '../lib/previewSoal';
import { parseOptionList, resolveExamScoringConfig, resolveQuestionType } from '../lib/examGrading';

export default function PreviewSoalView() {
  const { user } = useApp();
  const [ujianList, setUjianList] = useState<UjianPreviewRecord[]>([]);
  const [kelasList, setKelasList] = useState<KelasRecord[]>([]);
  const [mapelList, setMapelList] = useState<MapelRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedKelasId, setSelectedKelasId] = useState('');
  const [selectedUjianId, setSelectedUjianId] = useState('');
  const [showKunciPanel, setShowKunciPanel] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [iframeNonce, setIframeNonce] = useState(0);

  useEffect(() => {
    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 3) setLoading(false);
    };

    const unsubUjian = onSnapshot(
      query(collection(db, 'ujian')),
      (snap) => {
        setUjianList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        markLoaded();
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'ujian');
      }
    );

    const unsubKelas = onSnapshot(
      query(collection(db, 'kelas')),
      (snap) => {
        setKelasList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        markLoaded();
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'kelas');
      }
    );

    const unsubMapel = onSnapshot(
      query(collection(db, 'mapel')),
      (snap) => {
        setMapelList(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
        markLoaded();
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'mapel');
      }
    );

    return () => {
      unsubUjian();
      unsubKelas();
      unsubMapel();
    };
  }, []);

  const mengajar = user?.role === 'Pengawas' ? user.mengajar : undefined;

  const mapelMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of mapelList) {
      map.set(String(m.id), m.nama || m.id);
    }
    return map;
  }, [mapelList]);

  const allowedClasses = useMemo(
    () => getTeacherAllowedClasses(mengajar, kelasList),
    [mengajar, kelasList]
  );

  // Auto-select first allowed class
  useEffect(() => {
    if (allowedClasses.length === 0) {
      if (selectedKelasId !== '') setSelectedKelasId('');
      return;
    }
    const stillValid = allowedClasses.some((k) => String(k.id) === String(selectedKelasId));
    if (!stillValid) {
      setSelectedKelasId(String(allowedClasses[0].id));
    }
  }, [allowedClasses, selectedKelasId]);

  const taughtSubjectsLabel = useMemo(() => {
    const { isAll, mapelIds } = getTeacherTaughtMapelIds(mengajar, selectedKelasId || undefined);
    if (isAll) return 'Semua Mata Pelajaran';
    if (mapelIds.length === 0) return 'Belum ada mata pelajaran diampu';
    return mapelIds.map((id) => mapelMap.get(id) || id).join(', ');
  }, [mengajar, selectedKelasId, mapelMap]);

  const filteredExams = useMemo(
    () => filterExamsForTeacherPreview(ujianList, mengajar, selectedKelasId),
    [ujianList, mengajar, selectedKelasId]
  );

  // Keep selected exam valid when class or exam list changes
  useEffect(() => {
    if (filteredExams.length === 0) {
      if (selectedUjianId !== '') setSelectedUjianId('');
      return;
    }
    const stillValid = filteredExams.some((u) => u.id === selectedUjianId);
    if (!stillValid) {
      setSelectedUjianId(filteredExams[0].id);
    }
  }, [filteredExams, selectedUjianId]);

  const selectedExam = useMemo(
    () => filteredExams.find((u) => u.id === selectedUjianId) || null,
    [filteredExams, selectedUjianId]
  );

  const selectedKelasName = useMemo(() => {
    const found = allowedClasses.find((k) => String(k.id) === String(selectedKelasId));
    return found?.nama || selectedKelasId || '-';
  }, [allowedClasses, selectedKelasId]);

  const soalSource = useMemo(
    () => resolveExamSoalSource(selectedExam, selectedKelasId),
    [selectedExam, selectedKelasId]
  );

  const scoringConfig = useMemo(
    () => resolveExamScoringConfig(selectedExam as Record<string, any> | null, selectedKelasId),
    [selectedExam, selectedKelasId]
  );

  const pgCount = Number(selectedExam?.jml_soal) || 0;
  const essayCount = Number(selectedExam?.jml_essay) || 0;
  const durasiMenit = Number(selectedExam?.durasi_menit ?? selectedExam?.durasi) || 0;
  const namaMapelExam = selectedExam
    ? mapelMap.get(String(selectedExam.id_mapel)) || selectedExam.id_mapel
    : '-';

  const kunciRows = useMemo(() => {
    if (!selectedExam || pgCount <= 0) return [];
    return Array.from({ length: pgCount }, (_, idx) => {
      const nomor = idx + 1;
      const tipe = resolveQuestionType(selectedExam, selectedKelasId, nomor);
      const rawKey = scoringConfig.kunciJawaban[nomor] ?? scoringConfig.kunciJawaban[String(nomor)];
      const keyList = parseOptionList(rawKey);
      const bobot =
        Number(scoringConfig.bobotJawaban[nomor] ?? scoringConfig.bobotJawaban[String(nomor)]) || 1;
      return {
        nomor,
        tipe,
        kunci: keyList.length > 0 ? keyList.join(', ') : '-',
        bobot,
      };
    });
  }, [selectedExam, selectedKelasId, pgCount, scoringConfig]);

  const configuredKeyCount = useMemo(
    () => kunciRows.filter((r) => r.kunci !== '-').length,
    [kunciRows]
  );

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden'
          : 'bg-white rounded-3xl shadow-xl shadow-slate-200/40 border border-slate-100 overflow-hidden w-full max-w-6xl'
      }
    >
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-violet-600 to-indigo-600 px-4 sm:px-6 md:px-8 py-5 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 shrink-0">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2.5 sm:gap-3">
            <BookOpen className="w-6 h-6 sm:w-7 sm:h-7 shrink-0" />
            <span>Preview Soal</span>
          </h2>
          <p className="text-violet-100 font-medium text-xs sm:text-sm mt-1 flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 shrink-0" />
              Materi Diampu:
            </span>
            <span className="font-bold text-white">{taughtSubjectsLabel}</span>
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 shrink-0 w-full lg:w-auto">
          {/* Pemilihan Kelas */}
          <div className="flex items-center bg-white/15 px-3 py-2 rounded-xl border border-white/25 min-w-0">
            <label htmlFor="preview-kelas-select" className="text-xs font-bold text-violet-100 mr-2 shrink-0">
              Kelas:
            </label>
            <select
              id="preview-kelas-select"
              aria-label="Pilih Kelas"
              value={selectedKelasId}
              onChange={(e) => setSelectedKelasId(e.target.value)}
              disabled={allowedClasses.length === 0}
              className="bg-transparent text-white font-bold text-sm outline-none py-0.5 pr-2 cursor-pointer flex-1 min-w-0"
            >
              {allowedClasses.length === 0 ? (
                <option value="" className="text-slate-800">
                  Tidak ada kelas
                </option>
              ) : (
                allowedClasses.map((k) => (
                  <option key={k.id} value={k.id} className="text-slate-800">
                    {k.nama || k.id}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Pemilihan Ujian / Naskah */}
          {filteredExams.length > 0 && (
            <div className="flex items-center bg-white/15 px-3 py-2 rounded-xl border border-white/25 min-w-0">
              <label htmlFor="preview-ujian-select" className="text-xs font-bold text-violet-100 mr-2 shrink-0">
                Ujian:
              </label>
              <select
                id="preview-ujian-select"
                aria-label="Pilih Ujian"
                value={selectedUjianId}
                onChange={(e) => setSelectedUjianId(e.target.value)}
                className="bg-transparent text-white font-bold text-sm outline-none py-0.5 pr-2 cursor-pointer w-full sm:max-w-[240px] min-w-0"
              >
                {filteredExams.map((u) => {
                  const mName = mapelMap.get(String(u.id_mapel)) || '';
                  return (
                    <option key={u.id} value={u.id} className="text-slate-800">
                      {u.judul}
                      {mName ? ` (${mName})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Quick Class Selector Bar */}
      {allowedClasses.length > 0 && (
        <div className="px-4 sm:px-6 md:px-8 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Pilihan cepat kelas">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-1">
              Pilih Kelas:
            </span>
            {allowedClasses.map((k) => {
              const isActive = String(k.id) === String(selectedKelasId);
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setSelectedKelasId(String(k.id))}
                  aria-pressed={isActive}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-violet-600 text-white border-violet-600 shadow-sm shadow-violet-200'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-violet-50 hover:text-violet-700 hover:border-violet-200'
                  }`}
                >
                  {k.nama || k.id}
                </button>
              );
            })}
          </div>

          {selectedExam && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowKunciPanel((prev) => !prev)}
                aria-expanded={showKunciPanel}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  showKunciPanel
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                {showKunciPanel ? 'Tutup Kunci & Tipe' : 'Kunci & Tipe Soal'}
              </button>

              {soalSource.embedUrl && (
                <button
                  type="button"
                  onClick={() => setIframeNonce((n) => n + 1)}
                  aria-label="Muat ulang preview soal"
                  className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Muat Ulang
                </button>
              )}

              {soalSource.openUrl && (
                <a
                  href={soalSource.openUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka Dokumen
                </a>
              )}

              <button
                type="button"
                onClick={() => setIsFullscreen((prev) => !prev)}
                aria-label={isFullscreen ? 'Keluar layar penuh' : 'Perbesar layar penuh'}
                className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 bg-slate-900 text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    Keluar
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    Layar Penuh
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Body */}
      <div
        className={
          isFullscreen
            ? 'flex-1 p-3 sm:p-4 md:p-5 bg-slate-50 flex flex-col overflow-y-auto lg:overflow-hidden gap-4'
            : 'p-3 sm:p-5 md:p-6 bg-slate-50/60 flex flex-col gap-4 sm:gap-5'
        }
      >
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 py-16 sm:py-20 text-center">
            <RefreshCw className="w-8 h-8 text-violet-500 animate-spin mx-auto mb-3" />
            <p className="text-slate-500 font-semibold text-sm">Memuat daftar soal...</p>
          </div>
        ) : allowedClasses.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 py-16 sm:py-20 px-5 text-center">
            <AlertCircle className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-slate-800 font-bold text-base">Belum Ada Kelas Diampu</h3>
            <p className="text-slate-500 text-sm mt-1 max-w-md mx-auto">
              Akun guru ini belum memiliki pengaturan kelas mengajar. Hubungi Admin untuk mengatur data mengajar Anda.
            </p>
          </div>
        ) : !selectedExam ? (
          <div className="bg-white rounded-2xl border border-slate-200 py-16 sm:py-20 px-5 text-center">
            <FileText className="w-14 h-14 text-slate-300 mx-auto mb-3" />
            <h3 className="text-slate-800 font-bold text-base">
              Belum Ada Soal untuk {selectedKelasName}
            </h3>
            <p className="text-slate-500 text-sm mt-1 max-w-md mx-auto">
              Tidak ditemukan naskah ujian untuk mata pelajaran yang Anda ampu ({taughtSubjectsLabel}) pada {selectedKelasName}.
            </p>
          </div>
        ) : (
          <>
            {/* Exam Summary Strip */}
            <div className="bg-white rounded-2xl border border-slate-200 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                      {selectedExam.judul}
                    </h3>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                        selectedExam.status === 'Aktif'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {selectedExam.status || 'Draft'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">
                    {namaMapelExam} • <span className="font-bold text-slate-700">{selectedKelasName}</span>
                    {soalSource.sourceType === 'kelas'
                      ? ` • Naskah khusus ${selectedKelasName}`
                      : soalSource.sourceType === 'utama'
                      ? ' • Naskah utama'
                      : ' • Naskah belum diunggah'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-4 text-xs font-semibold text-slate-600 flex-wrap">
                <span className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg">
                  <Layers className="w-3.5 h-3.5 text-violet-500" />
                  {pgCount} PG{essayCount > 0 ? ` + ${essayCount} Essay` : ''} ({selectedExam.jml_opsi || 4} Opsi)
                </span>
                {durasiMenit > 0 && (
                  <span className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg">
                    <Clock className="w-3.5 h-3.5 text-indigo-500" />
                    {durasiMenit} Menit
                  </span>
                )}
                {selectedExam.nilai_kkm !== undefined && (
                  <span className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 text-emerald-700 px-2.5 py-1 rounded-lg">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    KKTP {selectedExam.nilai_kkm}
                  </span>
                )}
              </div>
            </div>

            {/* Viewer + Optional Kunci/Tipe Side Panel */}
            <div
              className={`flex flex-col lg:flex-row gap-4 ${
                isFullscreen ? 'flex-1 lg:min-h-0' : 'lg:h-[68vh] lg:min-h-[540px]'
              }`}
            >
              {/* Embedded Naskah Soal Viewer */}
              <div className="flex-1 bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col h-[58vh] min-h-[380px] lg:h-auto lg:min-h-[420px]">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-violet-600" />
                    Naskah Soal — {selectedKelasName}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 truncate max-w-[260px]">
                    {namaMapelExam}
                  </span>
                </div>

                {soalSource.embedUrl ? (
                  <div className="flex-1 bg-slate-100 relative">
                    <iframe
                      key={`${selectedExam.id}-${selectedKelasId}-${iframeNonce}`}
                      src={soalSource.embedUrl}
                      title={`Preview Naskah Soal ${selectedExam.judul} ${selectedKelasName}`}
                      className="w-full h-full border-0 bg-white"
                      allow="autoplay"
                    />
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50/70">
                    <AlertCircle className="w-12 h-12 text-amber-400 mb-3" />
                    <h4 className="font-bold text-slate-800 text-base">
                      File Naskah Soal Belum Tersedia
                    </h4>
                    <p className="text-slate-500 text-sm mt-1 max-w-md">
                      Admin belum mengunggah file PDF atau tautan soal untuk{' '}
                      <span className="font-semibold text-slate-700">{selectedExam.judul}</span> pada{' '}
                      <span className="font-semibold text-slate-700">{selectedKelasName}</span>.
                    </p>
                  </div>
                )}
              </div>

              {/* Optional Kunci & Struktur Soal Panel */}
              {showKunciPanel && (
                <aside
                  aria-label="Kunci dan Tipe Soal"
                  className="w-full lg:w-80 bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden shrink-0 max-h-[420px] lg:max-h-none"
                >
                  <div className="px-4 py-3 bg-amber-50/70 border-b border-amber-200/70 shrink-0">
                    <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-amber-600" />
                      Kunci & Tipe Soal ({selectedKelasName})
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {configuredKeyCount} dari {pgCount} soal PG sudah memiliki kunci jawaban.
                    </p>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
                    {kunciRows.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-8">
                        Tidak ada soal pilihan ganda pada ujian ini.
                      </p>
                    ) : (
                      kunciRows.map((item) => (
                        <div
                          key={item.nomor}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold flex items-center justify-center">
                              {item.nomor}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                item.tipe === 'PG_KOMPLEK'
                                  ? 'bg-indigo-100 text-indigo-700'
                                  : 'bg-slate-200/70 text-slate-600'
                              }`}
                            >
                              {item.tipe === 'PG_KOMPLEK' ? 'PG Komplek' : 'PG'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={`font-black px-2 py-0.5 rounded-md ${
                                item.kunci !== '-'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-400'
                              }`}
                            >
                              {item.kunci}
                            </span>
                            <span className="text-[10px] text-slate-400 font-semibold">
                              bobot {item.bobot}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </aside>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
