import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { Ujian } from '../types';
import { useApp } from '../lib/context';
import { api } from '../lib/api';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatTime } from '../lib/utils';
import { toast } from './ui/Toast';
import { FileText, Send, AlertTriangle, Cloud, RefreshCw, Check, Clock, Lock, Unlock } from 'lucide-react';
import localforage from 'localforage';
import { parseOptionList, resolveQuestionType, toggleComplexOption } from '../lib/examGrading';
import { computeExamTimerState, parseLocalDateTimeMs, resolveExamStartTimeMs } from '../lib/examTimer';

const getEmbedUrl = (url: string) => {
  if (!url) return '';
  if (url.includes('drive.google.com')) {
    const match = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
      return `https://drive.google.com/file/d/${match[1]}/preview`;
    }
  }
  return url;
};

const readStoredStartMs = (storageKey: string): number | null => {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
};

const writeStoredStartMs = (storageKey: string, value: number) => {
  try {
    window.localStorage.setItem(storageKey, String(value));
  } catch {
    // Ignore storage quota/privacy mode failures
  }
};

const clearStoredStartMs = (storageKey: string) => {
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // Ignore
  }
};

export function ExamRoom({ exam, onComplete }: { exam: Ujian, onComplete: () => void }) {
  const { user } = useApp();
  const [liveExam, setLiveExam] = useState<Ujian>(() => ({
    ...exam,
    durasi: Number(exam.durasi_menit ?? exam.durasi) || 0,
    min_kumpul: Number(exam.min_kumpul ?? exam.minimal_waktu) || 0,
  }));

  const startStorageKey = `exam_start_${exam.id}_${user?.id_siswa || 'anon'}`;

  const [startTimeMs, setStartTimeMs] = useState<number>(() => {
    const now = Date.now();
    const initialDurasi = Number(exam.durasi_menit ?? exam.durasi) || 0;
    const initialMinKumpul = Number(exam.min_kumpul ?? exam.minimal_waktu) || 0;
    const candidateStudentStart =
      exam.waktu_mulai_siswa ?? readStoredStartMs(startStorageKey);
    const resolved = resolveExamStartTimeMs(
      {
        waktuMulai: exam.waktu_mulai,
        durasiMenit: initialDurasi,
        minKumpulMenit: initialMinKumpul,
        studentStartTimeMs: candidateStudentStart,
      },
      now
    );
    writeStoredStartMs(startStorageKey, resolved);
    return resolved;
  });

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const answersRef = useRef<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const hasAutoSubmittedRef = useRef(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const violationCountRef = useRef(0);
  const [unansweredList, setUnansweredList] = useState<number[]>([]);

  // Subscribe to real-time exam config changes (durasi_menit, min_kumpul, waktu_mulai)
  useEffect(() => {
    if (!exam?.id) return;
    const examRef = doc(db, 'ujian', exam.id);
    const unsub = onSnapshot(
      examRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, any>;
        const nextDurasi = Number(data.durasi_menit ?? data.durasi) || 0;
        const nextMinKumpul = Number(data.min_kumpul ?? data.minimal_waktu) || 0;
        const nextWaktuMulai = data.waktu_mulai ?? exam.waktu_mulai;

        setLiveExam((prev) => ({
          ...prev,
          ...data,
          id: snap.id,
          durasi: nextDurasi,
          min_kumpul: nextMinKumpul,
          waktu_mulai: nextWaktuMulai,
          jml_soal: Number(data.jml_soal ?? prev.jml_soal) || 0,
          jml_essay: Number(data.jml_essay ?? prev.jml_essay) || 0,
          jml_opsi: Number(data.jml_opsi ?? prev.jml_opsi) || 4,
          jawaban_sementara: prev.jawaban_sementara,
          waktu_mulai_siswa: prev.waktu_mulai_siswa,
        }));

        // Re-sync startTimeMs only if admin adjusted waktu_mulai into a live scheduled window
        const scheduledMs = parseLocalDateTimeMs(nextWaktuMulai);
        const totalMs = Math.round(Math.max(0, nextDurasi) * 60 * 1000);
        const now = Date.now();
        if (
          scheduledMs !== null &&
          totalMs > 0 &&
          now >= scheduledMs &&
          now < scheduledMs + totalMs
        ) {
          setStartTimeMs((prevStart) => {
            if (prevStart === scheduledMs) return prevStart;
            writeStoredStartMs(startStorageKey, scheduledMs);
            return scheduledMs;
          });
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, `ujian/${exam.id}`);
        } catch {
          // Structured context already logged
        }
      }
    );
    return () => unsub();
  }, [exam?.id, exam.waktu_mulai, startStorageKey]);

  // Single wall-clock ticker driving BOTH exam countdown & submit-unlock countdown in exact lockstep
  useEffect(() => {
    const syncClock = () => setNowMs(Date.now());
    syncClock();
    const intervalId = window.setInterval(syncClock, 250);
    const handleWake = () => syncClock();

    document.addEventListener('visibilitychange', handleWake);
    window.addEventListener('focus', handleWake);
    window.addEventListener('pageshow', handleWake);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('focus', handleWake);
      window.removeEventListener('pageshow', handleWake);
    };
  }, []);

  const timerState = useMemo(
    () =>
      computeExamTimerState(
        startTimeMs,
        liveExam.durasi,
        liveExam.min_kumpul ?? 0,
        nowMs
      ),
    [startTimeMs, liveExam.durasi, liveExam.min_kumpul, nowMs]
  );

  const {
    timeLeftSec: timeLeft,
    submitLockLeftSec: submitLockLeft,
    minSubmitSec,
    canSubmit,
    isTimeUp,
  } = timerState;

  // Sync answersRef with answers state
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    submittingRef.current = submitting;
  }, [submitting]);

  const forceSubmit = useCallback(
    async (
      reason: string = 'Waktu habis, jawaban terkirim otomatis!',
      options?: { forced?: boolean }
    ) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      const res = await api.call('submit_ujian', {
        id_ujian: liveExam.id,
        id_siswa: user?.id_siswa,
        id_kelas: user?.id_kelas,
        jawaban: answersRef.current,
        jml_essay: liveExam.jml_essay,
        forced: Boolean(options?.forced),
      });
      if (res.success) {
        localforage.removeItem(`exam_${liveExam.id}_${user?.id_siswa}`);
        clearStoredStartMs(startStorageKey);
        toast(reason, 'info');
        onComplete();
      } else {
        toast('Gagal mengumpulkan: ' + res.message, 'error');
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [liveExam.id, liveExam.jml_essay, onComplete, startStorageKey, user?.id_kelas, user?.id_siswa]
  );

  // Real-time listener for Live Monitor "Selesai Paksa" so student screen finishes immediately
  useEffect(() => {
    if (!exam?.id || !user?.id_siswa) return;
    const progQuery = query(
      collection(db, 'progres'),
      where('id_ujian', '==', exam.id),
      where('id_siswa', '==', user.id_siswa)
    );
    const unsub = onSnapshot(
      progQuery,
      (snap) => {
        if (snap.empty) return;
        const isForced = snap.docs.some((d) => {
          const pd = d.data();
          return Boolean(pd.force_submit) || pd.status === 'Dipaksa Selesai';
        });
        if (isForced && !hasAutoSubmittedRef.current) {
          hasAutoSubmittedRef.current = true;
          forceSubmit(
            'Ujian Anda diselesaikan paksa oleh Pengawas. Semua jawaban telah tersimpan ke Nilai Akhir.',
            { forced: true }
          );
        }
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'progres');
        } catch {
          // Structured context already logged
        }
      }
    );
    return () => unsub();
  }, [exam?.id, user?.id_siswa, forceSubmit]);

  // Trigger auto-submit cleanly once when exam duration reaches 0
  useEffect(() => {
    if (isTimeUp && !hasAutoSubmittedRef.current) {
      hasAutoSubmittedRef.current = true;
      forceSubmit('Waktu habis, jawaban terkirim otomatis!');
    }
  }, [isTimeUp, forceSubmit]);

  // Derive questions based strictly on exam structure info for this lightweight replica
  const pgQuestions = Array.from({ length: liveExam.jml_soal }, (_, i) => {
    const nomor = i + 1;
    return {
      id: `Soal${nomor}`,
      nomor,
      tipe: resolveQuestionType(liveExam, user?.id_kelas, nomor),
    };
  });
  const essayQuestions = Array.from({ length: liveExam.jml_essay }, (_, i) => ({
    id: `essay_${i + 1}`,
    nomor: liveExam.jml_soal + i + 1,
  }));

  const options = liveExam.jml_opsi === 4 ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C', 'D', 'E'];
  const totalQuestions = liveExam.jml_soal + liveExam.jml_essay;
  const answeredCount = Object.keys(answers).filter(k => answers[k] && answers[k].trim() !== '').length;
  const progressPercent = Math.round((answeredCount / totalQuestions) * 100) || 0;

  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Sync progress and answers auto-save to server real-time with debounce (autosave)
  useEffect(() => {
    if (liveExam?.id && user?.id_siswa) {
      setSavingState('saving');
      const handler = setTimeout(() => {
        api.call('sync_progres', {
          id_ujian: liveExam.id,
          id_siswa: user.id_siswa,
          terjawab: answeredCount,
          jawaban: answers
        }).then(res => {
          if (res && res.force_submit) {
            forceSubmit(
              'Ujian Anda diselesaikan paksa oleh Pengawas. Semua jawaban telah tersimpan ke Nilai Akhir.',
              { forced: true }
            );
            return;
          }
          if (res && res.success) {
            setSavingState('saved');
          } else {
            setSavingState('error');
          }
        }).catch(err => {
          console.warn("Failed to sync progress and auto-save answers:", err);
          setSavingState('error');
        });
      }, 1000); // 1s debounce to protect Firestore write limits from rapid keystrokes/clicks
      return () => clearTimeout(handler);
    }
  }, [answeredCount, answers, forceSubmit, liveExam?.id, user?.id_siswa]);

  // Load cached answers merged with server ones
  useEffect(() => {
    if (exam?.id && user?.id_siswa) {
      const key = `exam_${exam.id}_${user.id_siswa}`;
      const serverVal = exam.jawaban_sementara || {};
      
      localforage.getItem<Record<string, string>>(key).then(cachedVal => {
        // Merge so we never lose anything (local storage is fallback if newer (e.g. offline edits))
        const mergedAnswers = { ...serverVal, ...(cachedVal || {}) };
        setAnswers(mergedAnswers);
      }).catch(err => {
        console.warn('Failed loading local cache, falling back to server:', err);
        setAnswers(serverVal);
      });
    }
  }, [exam?.id, user?.id_siswa]);

  useEffect(() => {
    // Focus Mode Setup (No Camera)
    const handleViolation = (message: string) => {
      violationCountRef.current += 1;
      if (violationCountRef.current > 3) {
        forceSubmit('Anda melanggar aturan lebih dari 3 kali. Ujian dihentikan otomatis!');
      } else {
        toast(`Peringatan ${violationCountRef.current}: ${message}`, 'error');
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handleViolation('Anda terdeteksi keluar dari layar ujian tab/aplikasi!');
      }
    };
    
    const handleBlur = () => {
      setTimeout(() => {
        if (document.activeElement && document.activeElement.tagName === 'IFRAME') {
          return;
        }
        handleViolation('Anda terdeteksi mengklik di luar browser atau tab ujian!');
      }, 0);
    };

    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    
    return () => {
      window.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
    };
  }, [forceSubmit]);

  const handleAnswer = (id: string, val: string) => {
    setAnswers(prev => {
      const updated = { ...prev, [id]: val };
      if (liveExam?.id && user?.id_siswa) {
        localforage.setItem(`exam_${liveExam.id}_${user.id_siswa}`, updated).catch(err => console.warn(err));
      }
      return updated;
    });
  };

  const handleComplexAnswer = (id: string, opt: string) => {
    setAnswers(prev => {
      const nextVal = toggleComplexOption(prev[id], opt);
      const updated = { ...prev, [id]: nextVal };
      if (liveExam?.id && user?.id_siswa) {
        localforage.setItem(`exam_${liveExam.id}_${user.id_siswa}`, updated).catch(err => console.warn(err));
      }
      return updated;
    });
  };

  const handleSubmit = async () => {
    const latestTimer = computeExamTimerState(
      startTimeMs,
      liveExam.durasi,
      liveExam.min_kumpul ?? 0,
      Date.now()
    );

    if (!latestTimer.canSubmit) {
      toast(
        `Belum mencapai batas minimal waktu kumpul (${formatTime(latestTimer.submitLockLeftSec)} lagi)`,
        'warning'
      );
      return;
    }

    const unanswered: number[] = [];
    pgQuestions.forEach(q => {
      if (!answers[q.id] || answers[q.id].trim() === '') unanswered.push(q.nomor);
    });
    essayQuestions.forEach(q => {
      if (!answers[q.id] || answers[q.id].trim() === '') unanswered.push(q.nomor);
    });
    setUnansweredList(unanswered);

    setShowConfirm(true);
  };

  const confirmSubmit = async () => {
    if (submittingRef.current) return;
    setShowConfirm(false);
    submittingRef.current = true;
    setSubmitting(true);
    const res = await api.call('submit_ujian', {
      id_ujian: liveExam.id,
      id_siswa: user?.id_siswa,
      id_kelas: user?.id_kelas,
      jawaban: answers,
      jml_essay: liveExam.jml_essay
    });
    if (res.success) {
      localforage.removeItem(`exam_${liveExam.id}_${user?.id_siswa}`);
      clearStoredStartMs(startStorageKey);
      toast("Lembar jawaban berhasil dikumpulkan", "success");
      onComplete();
    } else {
      toast("Gagal mengumpulkan: " + res.message, "error");
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col lg:flex-row gap-2 lg:gap-4 p-2 lg:p-4 overflow-hidden">
      
      {/* PDF View (Mocked with IFrame using Data URL) */}
      <div className="w-full h-[45vh] lg:h-auto lg:flex-1 lg:flex-[3] bg-slate-50 rounded-2xl border border-slate-200 shadow-none flex flex-col overflow-hidden shrink-0">
        <div className="bg-white border-b border-slate-200 text-slate-900 px-3 sm:px-4 py-2.5 sm:py-3 flex justify-between items-center shrink-0">
          <span className="font-semibold text-xs sm:text-sm flex items-center"><FileText className="w-4 h-4 text-violet-500 mr-2" /> NASKAH SOAL</span>
          <div className="text-[10px] sm:text-xs bg-slate-100 px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg border border-slate-200 text-slate-500 truncate max-w-[150px] sm:max-w-none">
            {liveExam.judul}
          </div>
        </div>
        <div className="flex-1 bg-slate-50 flex items-center justify-center p-1.5 sm:p-2 relative overflow-hidden">
          {(() => {
            const targetPdf = (liveExam.link_soal_kelas && user?.id_kelas && liveExam.link_soal_kelas[user.id_kelas])
              ? liveExam.link_soal_kelas[user.id_kelas]
              : liveExam.file_pdf;
            const embedUrl = getEmbedUrl(targetPdf || '');
            if (!embedUrl) {
              return (
                <div className="w-full h-full bg-white rounded-xl border border-dashed border-slate-200 flex flex-col items-center justify-center text-slate-400 gap-2 p-6 text-center">
                  <FileText className="w-10 h-10 text-slate-300" />
                  <p className="text-sm font-medium text-slate-500">Naskah soal belum tersedia.</p>
                </div>
              );
            }
            return (
              <iframe 
                src={embedUrl} 
                className="w-full h-full bg-white rounded-xl shadow-inner border-0"
                title="Naskah Soal"
              />
            );
          })()}
        </div>
      </div>

      {/* Control Panel & LJK */}
      <div className="flex-1 w-full lg:w-[420px] lg:flex-none bg-white rounded-2xl border border-slate-200 shadow-none flex flex-col overflow-hidden relative shrink-0">
        <div className="bg-white border-b border-slate-200 text-slate-900 p-3 sm:p-5 shrink-0 flex flex-col gap-3 relative z-10 sticky top-0">
          <div className="flex justify-between items-start gap-2">
            <div>
              <h4 className="font-semibold text-violet-500 tracking-tight text-base sm:text-lg">LJK DIGITAL</h4>
              {/* Cloud Auto-save Status Indicator */}
              <div className="flex items-center gap-1.5 text-[10px] mt-0.5 text-slate-400">
                {savingState === 'saving' && (
                  <>
                    <RefreshCw className="w-3 h-3 text-violet-400 animate-spin" />
                    <span className="font-medium text-slate-400">Menyimpan...</span>
                  </>
                )}
                {savingState === 'saved' && (
                  <>
                    <Cloud className="w-3 h-3 text-emerald-500" />
                    <span className="font-semibold text-emerald-600">Simpan cloud aktif</span>
                  </>
                )}
                {savingState === 'error' && (
                  <>
                    <AlertTriangle className="w-3 h-3 text-red-500 animate-pulse" />
                    <span className="font-semibold text-red-500 font-mono">Auto-save error</span>
                  </>
                )}
                {savingState === 'idle' && (
                  <>
                    <Cloud className="w-3 h-3 text-slate-400" />
                    <span>Auto-save cloud aktif</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-col items-end">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-0.5">
                <Clock className="w-3 h-3" /> Sisa Waktu
              </span>
              <div
                data-testid="exam-time-left"
                className={`px-3 sm:px-3.5 py-1 rounded-xl font-mono text-base sm:text-lg font-bold border tabular-nums ${
                  timeLeft < 300
                    ? 'bg-red-500/15 text-red-600 border-red-500/40 animate-pulse'
                    : 'bg-slate-100 text-slate-800 border-slate-200'
                }`}
              >
                {formatTime(timeLeft)}
              </div>
            </div>
          </div>

          {/* Synchronized Submit Unlock Countdown Bar */}
          {minSubmitSec > 0 && (
            <div
              data-testid={canSubmit ? 'submit-unlocked' : 'submit-lock-banner'}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                canSubmit
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              <span className="flex items-center gap-1.5 font-semibold">
                {canSubmit ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Boleh Kumpul Jawaban
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Boleh Kumpul Dalam
                  </>
                )}
              </span>
              <span
                data-testid="submit-lock-left"
                className={`font-mono font-bold tabular-nums px-2 py-0.5 rounded-md ${
                  canSubmit
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {canSubmit ? 'Dibuka' : formatTime(submitLockLeft)}
              </span>
            </div>
          )}
          
          <div className="flex flex-col gap-1.5 sm:gap-2">
            <div className="flex justify-between text-[10px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <span>Progres</span>
              <span>{answeredCount} / {totalQuestions} Terjawab</span>
            </div>
            <div className="w-full bg-slate-100 rounded-full h-2 sm:h-2.5 shadow-inner overflow-hidden">
              <div className="bg-violet-500 h-2 sm:h-2.5 rounded-full smooth-transition" style={{ width: `${progressPercent}%` }}></div>
            </div>
          </div>

          <button 
            onClick={handleSubmit}
            disabled={submitting}
            className={`w-full font-medium py-2.5 sm:py-3 rounded-xl flex justify-center items-center gap-2 btn-touch text-sm sm:text-base transition-colors ${
              canSubmit
                ? 'bg-violet-600 text-white hover:bg-violet-700'
                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
            }`}
          >
            {submitting ? (
              'Memproses...'
            ) : canSubmit ? (
              <>
                <Send className="w-4 h-4" /> Kumpulkan Jawaban
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" /> Kumpul Dibuka Dalam{' '}
                <span className="font-mono font-bold tabular-nums">{formatTime(submitLockLeft)}</span>
              </>
            )}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4 custom-scrollbar bg-slate-50 relative shadow-inner">
          <div className="space-y-3">
            {/* PG & PG Komplek */}
            {pgQuestions.map((q) => {
              const isKomplek = q.tipe === 'PG_KOMPLEK';
              const selectedOptions = isKomplek ? parseOptionList(answers[q.id]) : [];
              return (
                <div
                  key={q.id}
                  className={`bg-white p-3 sm:p-3.5 rounded-2xl border shadow-none flex flex-col gap-2 hover:border-violet-500 smooth-transition ${
                    isKomplek ? 'border-amber-200/90' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div className="flex flex-col items-center gap-1 shrink-0 w-16 sm:w-20">
                      <span className="font-semibold bg-slate-200 border border-slate-200 px-2 sm:px-3 py-1.5 rounded-xl text-xs w-full text-center text-slate-700">
                        No. {q.nomor}
                      </span>
                      {isKomplek && (
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-700 border border-amber-200 w-full text-center">
                          PG Komplek
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1.5 sm:gap-2 flex-wrap flex-1 justify-around sm:justify-start">
                      {options.map((opt) => {
                        if (isKomplek) {
                          const isChecked = selectedOptions.includes(opt);
                          return (
                            <label key={opt} className="relative cursor-pointer flex group">
                              <input
                                type="checkbox"
                                name={`${q.id}_${opt}`}
                                value={opt}
                                aria-label={`No ${q.nomor} opsi ${opt} (PG Komplek)`}
                                className="sr-only"
                                checked={isChecked}
                                onChange={() => handleComplexAnswer(q.id, opt)}
                              />
                              <div
                                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center font-bold text-xs sm:text-sm smooth-transition relative ${
                                  isChecked
                                    ? 'bg-violet-600 text-white border-transparent shadow-[0_0_12px_rgba(139,92,246,0.45)] scale-105'
                                    : 'bg-slate-50 text-slate-500 border-slate-200 group-hover:border-violet-500'
                                }`}
                              >
                                {opt}
                                {isChecked && (
                                  <Check className="w-2.5 h-2.5 absolute top-0.5 right-0.5 stroke-[3]" />
                                )}
                              </div>
                            </label>
                          );
                        }
                        return (
                          <label key={opt} className="relative cursor-pointer flex group">
                            <input 
                              type="radio" 
                              name={q.id} 
                              value={opt} 
                              aria-label={`No ${q.nomor} opsi ${opt}`}
                              className="absolute opacity-0 w-0 h-0 radio-ljk"
                              checked={answers[q.id] === opt}
                              onChange={() => handleAnswer(q.id, opt)}
                            />
                            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-slate-200 flex items-center justify-center font-bold text-xs sm:text-sm group-hover:border-violet-500 smooth-transition bg-slate-50 text-slate-500">
                              {opt}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  {isKomplek && (
                    <div className="flex items-center justify-between text-[10px] text-amber-700 bg-amber-50/70 px-2.5 py-1 rounded-lg border border-amber-100">
                      <span className="font-medium">Pilih lebih dari satu jawaban benar</span>
                      <span className="font-bold font-mono">
                        {selectedOptions.length > 0 ? selectedOptions.join(', ') : 'Belum dipilih'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Essay */}
            {essayQuestions.map((q) => (
              <div key={q.id} className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-none mb-3">
                <span className="font-semibold bg-violet-500/10 text-violet-400 border border-violet-500/20 px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[10px] sm:text-xs inline-block">
                  Essay No. {q.nomor}
                </span>
                <textarea 
                  className="w-full h-24 sm:h-28 bg-slate-50 border border-slate-200 mt-3 sm:mt-4 p-2.5 sm:p-3 rounded-xl font-medium text-xs sm:text-sm text-slate-700 outline-none focus:border-violet-500 focus:bg-white resize-none custom-scrollbar smooth-transition"
                  placeholder="Ketik jawaban essay di sini..."
                  value={answers[q.id] || ''}
                  onChange={(e) => handleAnswer(q.id, e.target.value)}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {showConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-3xl p-8 w-full max-w-sm shadow-2xl overflow-hidden relative text-center">
            <div className="w-16 h-16 bg-amber-100 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">
              {unansweredList.length > 0 ? "Ada Soal Kosong!" : "Selesai Ujian?"}
            </h3>
            <div className="text-sm text-slate-500 mb-8 mt-2">
              {unansweredList.length > 0 ? (
                <div className="text-left bg-red-50 p-3 rounded-xl border border-red-100">
                  <p className="mb-2 text-red-600 font-semibold text-center">Terdapat {unansweredList.length} soal yang belum dijawab!</p>
                  <p className="text-xs text-red-500 text-center mb-1">Nomor soal:</p>
                  <p className="font-mono text-sm text-center text-red-700 font-bold overflow-hidden text-ellipsis px-2 max-h-20 custom-scrollbar overflow-y-auto">{unansweredList.join(', ')}</p>
                  <p className="text-xs text-center text-slate-500 mt-4">Apakah Anda yakin tetap ingin mengumpulkan?</p>
                </div>
              ) : (
                "Pastikan semua jawaban LJK sudah terisi dengan benar. LJK akan disubmit dan tidak dapat diubah lagi."
              )}
            </div>
            <div className="flex gap-3">
              <button 
                onClick={() => setShowConfirm(false)}
                className="flex-1 px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl btn-touch transition-colors text-sm"
                disabled={submitting}
              >
                Kembali
              </button>
              <button 
                onClick={confirmSubmit}
                className="flex-1 px-4 py-3 bg-violet-600 hover:bg-violet-700 text-white font-semibold rounded-xl btn-touch transition-colors shadow-lg text-sm"
                disabled={submitting}
              >
                Tetap Kumpulkan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auto Submit Warning Header */}
      {timeLeft <= 10 && timeLeft > 0 && !showConfirm && (
        <div className="fixed top-8 left-1/2 -translate-x-1/2 z-[70] bg-red-600 text-white px-6 py-4 rounded-2xl shadow-2xl flex items-center gap-4 animate-pulse pointer-events-none border-2 border-red-400">
           <AlertTriangle className="w-8 h-8 opacity-90" />
           <div className="flex flex-col items-start gap-0.5">
              <p className="text-[10px] sm:text-xs font-bold uppercase tracking-widest opacity-90">Auto Kumpul</p>
              <p className="text-xl sm:text-3xl font-black">{timeLeft} Detik</p>
           </div>
        </div>
      )}

    </div>
  );
}
