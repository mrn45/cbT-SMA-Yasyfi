import { useState, useEffect, useMemo } from 'react';
import { collection, query, where, updateDoc, doc, onSnapshot, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { api } from '../lib/api';
import {
  Scale,
  AlertCircle,
  Save,
  CheckCircle,
  Sparkles,
  ArrowRight,
  SlidersHorizontal,
  Info,
} from 'lucide-react';
import { useApp } from '../lib/context';
import {
  applyMassalNilaiAkhir,
  calculateClassKatrol,
  hasHarianAndTugas,
  parseOptionalScore,
  resolveCurrentNilaiAkhir,
  validateKatrolRange,
  KatrolRowInput,
} from '../lib/katrolKelas';

type KatrolMode = 'massal' | 'individu' | 'katrol_kelas';

export default function KatrolNilaiAsli() {
  const { user } = useApp();
  const [ujianList, setUjianList] = useState<any[]>([]);
  const [siswaList, setSiswaList] = useState<any[]>([]);
  const [kelasList, setKelasList] = useState<any[]>([]);
  const [selectedUjian, setSelectedUjian] = useState('');
  const [selectedKelas, setSelectedKelas] = useState('ALL');
  const [nilaiList, setNilaiList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [katrolType, setKatrolType] = useState<'tambah' | 'persen'>('tambah');
  const [katrolValue, setKatrolValue] = useState(10);
  const [targetMin, setTargetMin] = useState('75');
  const [targetMax, setTargetMax] = useState('95');
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [katrolMode, setKatrolMode] = useState<KatrolMode>('massal');
  const [editingNilai, setEditingNilai] = useState<Record<string, string>>({});

  useEffect(() => {
    const uQ = query(collection(db, 'ujian'));
    const unsubU = onSnapshot(
      uQ,
      (snap) => {
        let exams = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (user?.role === 'Pengawas' && user.mengajar && Array.isArray(user.mengajar)) {
          const allowedMapel = user.mengajar.map((m) => m.id_mapel);
          const isAllMapel = allowedMapel.includes('ALL');
          if (!isAllMapel) {
            exams = exams.filter((ex: any) => allowedMapel.includes(ex.id_mapel));
          }
        }
        setUjianList(exams);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'ujian')
    );

    const sQ = query(collection(db, 'siswa'));
    const unsubS = onSnapshot(
      sQ,
      (snap) => {
        setSiswaList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'siswa')
    );

    const kQ = query(collection(db, 'kelas'));
    const unsubK = onSnapshot(
      kQ,
      (snap) => {
        let kelasData = snap.docs.map((d) => ({ id: String(d.id), ...d.data() }));
        if (user?.role === 'Pengawas' && user.mengajar && Array.isArray(user.mengajar)) {
          const allowedKelas = user.mengajar.map((m) => String(m.id_kelas));
          const isAllKelas = allowedKelas.includes('ALL');
          if (!isAllKelas) {
            kelasData = kelasData.filter((k: any) => allowedKelas.includes(String(k.id)));
          }
        }
        setKelasList(kelasData);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'kelas')
    );

    return () => {
      unsubU();
      unsubS();
      unsubK();
    };
  }, [user]);

  useEffect(() => {
    if (!selectedUjian) {
      setNilaiList([]);
      return;
    }
    const nQ = query(collection(db, 'nilai'), where('id_ujian', '==', selectedUjian));
    const unsubN = onSnapshot(
      nQ,
      (snap) => {
        setNilaiList(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'nilai')
    );
    return () => unsubN();
  }, [selectedUjian]);

  const siswaMap = useMemo(() => {
    const map = new Map<string, any>();
    for (const s of siswaList) {
      map.set(String(s.id), s);
      if (s.nis) map.set(String(s.nis), s);
      if (s.username) map.set(String(s.username), s);
    }
    return map;
  }, [siswaList]);

  const kelasMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const k of kelasList) {
      map.set(String(k.id), k.nama || String(k.id));
    }
    return map;
  }, [kelasList]);

  const selectedExamObj = useMemo(
    () => ujianList.find((u) => u.id === selectedUjian),
    [ujianList, selectedUjian]
  );

  // Include ALL permitted students across ALL classes (never hide a class when harian/tugas is empty)
  const enrichedNilai = useMemo(() => {
    const mengajar = user?.mengajar;
    const restrictKelas =
      user?.role === 'Pengawas' &&
      Array.isArray(mengajar) &&
      !mengajar.some((m) => String(m.id_kelas) === 'ALL');
    const allowedKelasIds = restrictKelas
      ? new Set(mengajar.map((m) => String(m.id_kelas)))
      : null;

    return nilaiList
      .map((n) => {
        const sInfo = siswaMap.get(String(n.id_siswa)) || { nama: n.id_siswa, id_kelas: '' };
        const id_kelas = sInfo.id_kelas !== undefined && sInfo.id_kelas !== null && String(sInfo.id_kelas).trim() !== ''
          ? String(sInfo.id_kelas)
          : '__TANPA_KELAS__';
        const namaKelas =
          id_kelas === '__TANPA_KELAS__'
            ? 'Tanpa Kelas'
            : kelasMap.get(id_kelas) || id_kelas;
        const ready = hasHarianAndTugas(n);
        const nilaiUjian = Number(n.nilai_asli ?? 0);
        const nilaiHarian = parseOptionalScore(n.nilai_harian);
        const nilaiTugas = parseOptionalScore(n.nilai_tugas);
        const nilaiAkhir = resolveCurrentNilaiAkhir(n);

        return {
          raw: n,
          row: {
            id: n.id,
            id_siswa: String(n.id_siswa),
            namaSiswa: sInfo.nama || String(n.id_siswa),
            id_kelas,
            namaKelas,
            nilaiUjian,
            nilaiHarian,
            nilaiTugas,
            nilaiAkhir,
            hasHarianTugas: ready,
            status: n.status || '-',
          } as KatrolRowInput,
        };
      })
      .filter((item) => {
        if (allowedKelasIds && item.row.id_kelas !== '__TANPA_KELAS__') {
          return allowedKelasIds.has(item.row.id_kelas);
        }
        return true;
      })
      .sort((a, b) => {
        const cmpKelas = a.row.namaKelas.localeCompare(b.row.namaKelas, 'id', { numeric: true });
        if (cmpKelas !== 0) return cmpKelas;
        return a.row.namaSiswa.localeCompare(b.row.namaSiswa, 'id');
      });
  }, [nilaiList, siswaMap, kelasMap, user]);

  // Show ALL permitted classes from master kelasList (filtered by exam target class if not ALL) + any class present in nilai
  const availableKelasOptions = useMemo(() => {
    const map = new Map<string, string>();
    const examKelas = selectedExamObj ? String(selectedExamObj.id_kelas || 'ALL') : 'ALL';

    for (const k of kelasList) {
      const kId = String(k.id);
      if (examKelas === 'ALL' || examKelas === kId) {
        map.set(kId, k.nama || kId);
      }
    }
    for (const item of enrichedNilai) {
      map.set(item.row.id_kelas, item.row.namaKelas);
    }

    return Array.from(map.entries())
      .map(([id, nama]) => ({ id, nama }))
      .sort((a, b) => a.nama.localeCompare(b.nama, 'id', { numeric: true }));
  }, [kelasList, enrichedNilai, selectedExamObj]);

  // Keep selectedKelas valid when exam changes
  useEffect(() => {
    if (
      selectedKelas !== 'ALL' &&
      availableKelasOptions.length > 0 &&
      !availableKelasOptions.some((k) => k.id === selectedKelas)
    ) {
      setSelectedKelas('ALL');
    }
  }, [availableKelasOptions, selectedKelas]);

  const filteredItems = useMemo(() => {
    if (selectedKelas === 'ALL') return enrichedNilai;
    return enrichedNilai.filter((item) => item.row.id_kelas === selectedKelas);
  }, [enrichedNilai, selectedKelas]);

  const missingKomponenCount = useMemo(
    () => filteredItems.filter((item) => !item.row.hasHarianTugas).length,
    [filteredItems]
  );

  const rangeValidation = useMemo(
    () => validateKatrolRange(targetMin, targetMax),
    [targetMin, targetMax]
  );

  const katrolKelasResult = useMemo(() => {
    if (!rangeValidation.valid) {
      return { previews: [], summaries: [] };
    }
    return calculateClassKatrol(
      filteredItems.map((i) => i.row),
      Number(targetMin),
      Number(targetMax)
    );
  }, [filteredItems, rangeValidation.valid, targetMin, targetMax]);

  const previewMap = useMemo(() => {
    const map = new Map<string, (typeof katrolKelasResult.previews)[number]>();
    for (const p of katrolKelasResult.previews) {
      map.set(p.id, p);
    }
    return map;
  }, [katrolKelasResult.previews]);

  // Penyesuaian Massal: adjusts ONLY nilai_katrol (Nilai Akhir), preserving nilai_asli/harian/tugas
  const handleApplyKatrol = async () => {
    if (filteredItems.length === 0) return;
    setLoading(true);
    setSuccessMsg('');
    setErrorMsg('');
    try {
      const batch = writeBatch(db);
      filteredItems.forEach(({ row }) => {
        const newNilaiAkhir = applyMassalNilaiAkhir(row.nilaiAkhir, katrolType, Number(katrolValue));
        batch.update(doc(db, 'nilai', row.id), {
          nilai_katrol: newNilaiAkhir,
        });
      });

      await batch.commit();
      if (user) {
        api.call('add_activity_log', {
          id_user: user.id,
          nama_user: user.nama,
          role: user.role,
          aktivitas: `Penyesuaian massal nilai akhir (${katrolType === 'tambah' ? '+' + katrolValue + ' poin' : '+' + katrolValue + '%'}) untuk ${filteredItems.length} peserta`,
        });
      }
      setSuccessMsg(`Berhasil menyesuaikan nilai akhir untuk ${filteredItems.length} peserta.`);
      setTimeout(() => setSuccessMsg(''), 5000);
    } catch (err) {
      setErrorMsg('Gagal memproses penyesuaian nilai akhir massal. Silakan coba lagi.');
      try {
        handleFirestoreError(err, OperationType.UPDATE, 'nilai');
      } catch {
        // Structured context already logged
      }
    }
    setLoading(false);
  };

  // Katrol Nilai Kelas: scales ONLY nilai_katrol (Nilai Akhir) per class, preserving nilai_asli/harian/tugas
  const handleApplyKatrolKelas = async () => {
    setErrorMsg('');
    setSuccessMsg('');

    if (!rangeValidation.valid) {
      setErrorMsg(rangeValidation.error || 'Rentang nilai tidak valid.');
      return;
    }
    if (katrolKelasResult.previews.length === 0) {
      setErrorMsg('Tidak ada data nilai akhir yang siap dikatrol pada kelas yang dipilih.');
      return;
    }

    setLoading(true);
    try {
      const batch = writeBatch(db);
      katrolKelasResult.previews.forEach((p) => {
        batch.update(doc(db, 'nilai', p.id), {
          nilai_katrol: p.nilaiBaru,
        });
      });

      await batch.commit();

      const kelasLabel =
        selectedKelas === 'ALL'
          ? `${katrolKelasResult.summaries.length} kelas (dihitung per kelas)`
          : availableKelasOptions.find((k) => k.id === selectedKelas)?.nama || selectedKelas;

      if (user) {
        api.call('add_activity_log', {
          id_user: user.id,
          nama_user: user.nama,
          role: user.role,
          aktivitas: `Katrol nilai akhir sempurna rentang ${targetMin}–${targetMax} pada ${kelasLabel} (${katrolKelasResult.previews.length} peserta)`,
        });
      }

      setSuccessMsg(
        `Berhasil menerapkan katrol nilai akhir sempurna (${targetMin}–${targetMax}) pada ${kelasLabel} untuk ${katrolKelasResult.previews.length} peserta.`
      );
      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err) {
      setErrorMsg('Gagal menyimpan hasil katrol nilai akhir kelas. Silakan coba lagi.');
      try {
        handleFirestoreError(err, OperationType.UPDATE, 'nilai');
      } catch {
        // Structured context already logged
      }
    }
    setLoading(false);
  };

  const handleEditNilai = (id: string, val: string) => {
    setEditingNilai((prev) => ({ ...prev, [id]: val }));
  };

  // Penyesuaian Individu: adjusts ONLY nilai_katrol (Nilai Akhir), preserving nilai_asli/harian/tugas
  const saveIndividual = async (row: KatrolRowInput) => {
    const valStr = editingNilai[row.id];
    if (valStr === undefined) return;
    let newNilaiAkhir = parseInt(valStr, 10);
    if (isNaN(newNilaiAkhir)) return;
    newNilaiAkhir = Math.max(0, Math.min(100, newNilaiAkhir));

    setLoading(true);
    setErrorMsg('');
    try {
      await updateDoc(doc(db, 'nilai', row.id), {
        nilai_katrol: newNilaiAkhir,
      });
      setSuccessMsg(`Berhasil memperbarui nilai akhir untuk ${row.namaSiswa}.`);
      setTimeout(() => setSuccessMsg(''), 3000);
      setEditingNilai((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
    } catch (err) {
      setErrorMsg('Gagal menyimpan perubahan nilai akhir peserta.');
      try {
        handleFirestoreError(err, OperationType.UPDATE, `nilai/${row.id}`);
      } catch {
        // Structured context already logged
      }
    }
    setLoading(false);
  };

  return (
    <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/40 border border-slate-100 overflow-hidden w-full max-w-6xl">
      <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-4 sm:px-6 md:px-8 py-5 sm:py-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2.5 sm:gap-3">
            <Scale className="w-6 h-6 sm:w-7 sm:h-7 shrink-0" />
            <span>Penyesuaian Nilai Akhir</span>
          </h2>
          <p className="text-emerald-100 font-medium text-xs sm:text-sm mt-1">
            Penyesuaian nilai akhir (yang sudah diinput nilai harian &amp; tugas) tanpa mengubah nilai ujian asli
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex bg-white/10 p-1.5 rounded-xl border border-white/20">
            <select
              aria-label="Pilih Ujian"
              value={selectedUjian}
              onChange={(e) => {
                setSelectedUjian(e.target.value);
                setSelectedKelas('ALL');
                setEditingNilai({});
                setSuccessMsg('');
                setErrorMsg('');
              }}
              className="bg-transparent text-white font-bold outline-none px-3 py-2 cursor-pointer w-full md:w-auto"
            >
              <option value="" className="text-slate-800">
                -- Pilih Ujian --
              </option>
              {ujianList.map((ex: any) => (
                <option key={ex.id} value={ex.id} className="text-slate-800">
                  {ex.judul}
                </option>
              ))}
            </select>
          </div>

          {selectedUjian && availableKelasOptions.length > 0 && (
            <div className="flex bg-white/10 p-1.5 rounded-xl border border-white/20">
              <select
                aria-label="Filter Kelas"
                value={selectedKelas}
                onChange={(e) => {
                  setSelectedKelas(e.target.value);
                  setSuccessMsg('');
                  setErrorMsg('');
                }}
                className="bg-transparent text-white font-bold outline-none px-3 py-2 cursor-pointer w-full md:w-auto"
              >
                <option value="ALL" className="text-slate-800">
                  Semua Kelas
                </option>
                {availableKelasOptions.map((k) => (
                  <option key={k.id} value={k.id} className="text-slate-800">
                    {k.nama}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-6 md:p-8 bg-slate-50/50 min-h-[400px] sm:min-h-[500px]">
        {!selectedUjian ? (
          <div className="text-center py-16 sm:py-20 px-4 bg-white rounded-2xl border border-slate-200">
            <Scale className="w-14 h-14 sm:w-16 sm:h-16 text-slate-300 mx-auto mb-4" />
            <p className="text-slate-500 font-bold text-sm sm:text-base">
              Silahkan pilih ujian di atas untuk menyesuaikan nilai akhir siswa.
            </p>
          </div>
        ) : enrichedNilai.length === 0 ? (
          <div className="text-center py-16 sm:py-20 px-4 bg-white rounded-2xl border border-slate-200">
            <AlertCircle className="w-14 h-14 sm:w-16 sm:h-16 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 font-bold text-sm sm:text-base">Belum ada data nilai untuk ujian ini.</p>
          </div>
        ) : (
          <div className="space-y-5 sm:space-y-6">
            {missingKomponenCount > 0 && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-2xl text-xs sm:text-sm flex items-start gap-3">
                <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  <span className="font-bold">{missingKomponenCount} siswa</span> belum memiliki input Nilai Harian &amp; Tugas (ditandai <span className="font-bold">—</span>). Nilai Akhir yang digunakan saat ini tetap terbaca dari data Nilai Akhir tersimpan; Anda dapat melengkapi Harian &amp; Tugas di menu <span className="font-bold">Nilai Akhir</span> bila diperlukan.
                </p>
              </div>
            )}

            <div
              role="tablist"
              aria-label="Mode Penyesuaian Nilai Akhir"
              className="flex border-b border-slate-200 mb-4 sm:mb-6 gap-4 sm:gap-6 overflow-x-auto whitespace-nowrap custom-scrollbar"
            >
              <button
                type="button"
                role="tab"
                aria-selected={katrolMode === 'massal'}
                onClick={() => {
                  setKatrolMode('massal');
                  setErrorMsg('');
                }}
                className={`pb-3 font-semibold text-sm transition-colors cursor-pointer ${
                  katrolMode === 'massal'
                    ? 'border-b-2 border-emerald-600 text-emerald-600'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Penyesuaian Massal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={katrolMode === 'individu'}
                onClick={() => {
                  setKatrolMode('individu');
                  setErrorMsg('');
                }}
                className={`pb-3 font-semibold text-sm transition-colors cursor-pointer ${
                  katrolMode === 'individu'
                    ? 'border-b-2 border-emerald-600 text-emerald-600'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                Penyesuaian Individu
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={katrolMode === 'katrol_kelas'}
                onClick={() => {
                  setKatrolMode('katrol_kelas');
                  setErrorMsg('');
                }}
                className={`pb-3 font-semibold text-sm transition-colors cursor-pointer flex items-center gap-1.5 ${
                  katrolMode === 'katrol_kelas'
                    ? 'border-b-2 border-emerald-600 text-emerald-600'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                Katrol Nilai Kelas
              </button>
            </div>

            {katrolMode === 'massal' ? (
              <div className="bg-white p-4 sm:p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center gap-4">
                <div className="flex-1">
                  <h3 className="font-bold text-slate-800 mb-1">Penyesuaian Massal Nilai Akhir</h3>
                  <p className="text-slate-500 text-xs sm:text-sm">
                    Tambahkan poin atau persentase langsung ke Nilai Akhir seluruh siswa yang tampil (nilai ujian, harian, dan tugas tetap utuh).
                  </p>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap gap-2 w-full lg:w-auto">
                  <select
                    aria-label="Tipe Penyesuaian Massal"
                    value={katrolType}
                    onChange={(e) => setKatrolType(e.target.value as 'tambah' | 'persen')}
                    className="bg-slate-50 border border-slate-200 text-slate-700 h-11 px-3 sm:px-4 rounded-xl outline-none text-sm font-semibold focus:border-emerald-500 flex-1 sm:flex-initial"
                  >
                    <option value="tambah">+ Tambah Poin</option>
                    <option value="persen">+ Persentase (%)</option>
                  </select>

                  <input
                    aria-label="Jumlah Penambahan"
                    type="number"
                    value={katrolValue}
                    onChange={(e) => setKatrolValue(Number(e.target.value))}
                    className="bg-slate-50 border border-slate-200 text-slate-700 h-11 w-20 sm:w-24 px-3 rounded-xl outline-none text-sm font-semibold focus:border-emerald-500 text-center"
                  />

                  <button
                    type="button"
                    onClick={handleApplyKatrol}
                    disabled={loading || filteredItems.length === 0}
                    className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white h-11 px-6 rounded-xl flex items-center justify-center shrink-0 shadow-sm font-bold gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-4 h-4" /> {loading ? 'Memproses...' : 'Terapkan'}
                  </button>
                </div>
              </div>
            ) : katrolMode === 'individu' ? (
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <h3 className="font-bold text-slate-800 mb-1">Penyesuaian Individu Nilai Akhir</h3>
                <p className="text-slate-500 text-sm">
                  Ubah dan simpan Nilai Akhir peserta secara individu langsung pada kolom Nilai Akhir di tabel (nilai ujian, harian, dan tugas tidak berubah).
                </p>
              </div>
            ) : (
              <div className="bg-white p-6 rounded-2xl border border-emerald-200 shadow-sm space-y-5">
                <div className="space-y-3">
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2">
                      <SlidersHorizontal className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span>Katrol Nilai Akhir Sempurna (Per Kelas)</span>
                    </h3>
                    <p className="text-slate-500 text-sm mt-1">
                      Menyesuaikan Nilai Akhir seluruh siswa dalam satu kelas secara proporsional dari nilai terendah hingga nilai terbesar yang diinginkan tanpa mengubah nilai ujian.
                    </p>
                  </div>
                  <div className="bg-emerald-50 border border-emerald-100 rounded-xl px-4 py-2.5 text-xs text-emerald-800 font-mono overflow-x-auto">
                    Rumus: NA_Baru = MinTarget + ((NA − MinKelas) / (MaxKelas − MinKelas)) × (MaxTarget − MinTarget)
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_auto] gap-4 items-end">
                  <div>
                    <label
                      htmlFor="katrol-kelas-select"
                      className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5"
                    >
                      Target Kelas
                    </label>
                    <select
                      id="katrol-kelas-select"
                      value={selectedKelas}
                      onChange={(e) => setSelectedKelas(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 h-11 px-3.5 rounded-xl outline-none text-sm font-semibold focus:border-emerald-500"
                    >
                      <option value="ALL">Semua Kelas (Per Kelas)</option>
                      {availableKelasOptions.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.nama}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="katrol-min-input"
                      className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5"
                    >
                      Nilai Terendah Diinginkan
                    </label>
                    <input
                      id="katrol-min-input"
                      type="number"
                      min={0}
                      max={100}
                      step="1"
                      value={targetMin}
                      onChange={(e) => setTargetMin(e.target.value)}
                      placeholder="Contoh: 75"
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 h-11 px-4 rounded-xl outline-none text-sm font-bold focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="katrol-max-input"
                      className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5"
                    >
                      Nilai Terbesar Diinginkan
                    </label>
                    <input
                      id="katrol-max-input"
                      type="number"
                      min={0}
                      max={100}
                      step="1"
                      value={targetMax}
                      onChange={(e) => setTargetMax(e.target.value)}
                      placeholder="Contoh: 95"
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 h-11 px-4 rounded-xl outline-none text-sm font-bold focus:border-emerald-500"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleApplyKatrolKelas}
                    disabled={loading || !rangeValidation.valid || filteredItems.length === 0}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white h-11 px-5 rounded-xl flex items-center justify-center shrink-0 shadow-sm font-bold gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {loading ? 'Menyimpan...' : 'Terapkan Katrol'}
                  </button>
                </div>

                {!rangeValidation.valid && rangeValidation.error && (
                  <div
                    role="alert"
                    className="bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{rangeValidation.error}</span>
                  </div>
                )}

                {rangeValidation.valid && katrolKelasResult.summaries.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
                      Ringkasan Skala Nilai Akhir Per Kelas
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {katrolKelasResult.summaries.map((sum) => (
                        <div
                          key={sum.id_kelas}
                          className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800 text-sm">{sum.namaKelas}</span>
                            <span className="text-xs font-semibold text-slate-500">
                              {sum.jumlahSiswa} siswa
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs font-semibold mt-0.5">
                            <span className="text-slate-600">
                              Nilai Akhir: {sum.minAkhir}–{sum.maxAkhir}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md font-bold">
                              Baru: {sum.minBaru}–{sum.maxBaru}
                            </span>
                          </div>
                          {sum.semuaSama && (
                            <p className="text-[11px] text-amber-700 mt-0.5">
                              Semua nilai akhir di kelas ini sama ({sum.minAkhir}); disesuaikan ke batas target.
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="bg-rose-50 border-l-4 border-rose-500 p-4 rounded-r-xl shadow-sm flex items-center gap-3"
              >
                <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
                <p className="text-rose-800 font-medium text-sm">{errorMsg}</p>
              </div>
            )}

            {successMsg && (
              <div className="bg-emerald-50 border-l-4 border-emerald-500 p-4 rounded-r-xl shadow-sm flex items-center gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />
                <p className="text-emerald-800 font-medium text-sm">{successMsg}</p>
              </div>
            )}

            {/* Mobile Card View (< md) */}
            <div className="md:hidden space-y-3">
              {filteredItems.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 px-4 py-12 text-center text-slate-400 font-semibold text-sm">
                  Belum ada data nilai pada kelas yang dipilih.
                </div>
              ) : filteredItems.map(({ row }) => {
                const preview = previewMap.get(row.id);
                const hasKkm = selectedExamObj && selectedExamObj.nilai_kkm !== undefined;
                const kkm = hasKkm ? Number(selectedExamObj.nilai_kkm) : 0;
                const currentVal = editingNilai[row.id] !== undefined ? Number(editingNilai[row.id] || 0) : row.nilaiAkhir;
                const isPass = currentVal >= kkm;

                return (
                  <div key={row.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 text-sm truncate">{row.namaSiswa}</h4>
                        <span className="inline-block mt-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                          {row.namaKelas}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-md shrink-0 ${
                          String(row.status).toLowerCase() === 'dipaksa selesai'
                            ? 'text-rose-600 bg-rose-50 border border-rose-200'
                            : 'text-slate-600 bg-slate-100'
                        }`}
                      >
                        {row.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-slate-400">Ujian</span>
                        <span className="text-xs font-bold text-slate-700">{row.nilaiUjian}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-slate-400">Harian</span>
                        <span className="text-xs font-bold text-slate-700">
                          {row.nilaiHarian !== null ? row.nilaiHarian : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-slate-400">Tugas</span>
                        <span className="text-xs font-bold text-slate-700">
                          {row.nilaiTugas !== null ? row.nilaiTugas : '—'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div>
                        <span className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Nilai Akhir</span>
                        {katrolMode === 'individu' ? (
                          <div className="flex items-center gap-2">
                            <input
                              aria-label={`Nilai akhir ${row.namaSiswa}`}
                              type="number"
                              min={0}
                              max={100}
                              value={editingNilai[row.id] !== undefined ? editingNilai[row.id] : row.nilaiAkhir}
                              onChange={(e) => handleEditNilai(row.id, e.target.value)}
                              className="bg-slate-50 border border-slate-200 text-slate-800 h-10 w-20 px-2 rounded-xl outline-none text-sm font-bold focus:border-emerald-500 text-center"
                            />
                            {editingNilai[row.id] !== undefined && editingNilai[row.id] !== String(row.nilaiAkhir) && (
                              <button
                                type="button"
                                onClick={() => saveIndividual(row)}
                                disabled={loading}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white h-10 px-3.5 rounded-xl flex items-center justify-center shrink-0 shadow-sm font-bold transition-colors disabled:opacity-50 text-xs gap-1 cursor-pointer"
                              >
                                <Save className="w-3.5 h-3.5" /> Simpan
                              </button>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="bg-teal-50 text-teal-800 border border-teal-100 font-extrabold px-3 py-1 rounded-lg text-sm">
                              {row.nilaiAkhir}
                            </span>
                            {hasKkm && katrolMode !== 'katrol_kelas' && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                  isPass ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                                }`}
                              >
                                KKTP: {kkm} {isPass ? '(Lulus)' : '(Remedial)'}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {katrolMode === 'katrol_kelas' && preview && (
                        <div className="text-right">
                          <span className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Pratinjau Baru</span>
                          <div className="flex items-center justify-end gap-1.5">
                            <span className="bg-emerald-100 text-emerald-800 font-black px-3 py-1 rounded-lg text-sm">
                              {preview.nilaiBaru}
                            </span>
                            <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-teal-50 text-teal-700">
                              {preview.selisih > 0 ? `+${preview.selisih}` : preview.selisih}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
              <table className="w-full text-left text-sm whitespace-nowrap text-slate-700">
                <thead className="bg-slate-50 text-slate-800 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3.5 font-semibold">Nama Siswa</th>
                    <th className="px-3 py-3.5 font-semibold">Kelas</th>
                    <th className="px-3 py-3.5 font-semibold text-center">Ujian</th>
                    <th className="px-3 py-3.5 font-semibold text-center">Harian</th>
                    <th className="px-3 py-3.5 font-semibold text-center">Tugas</th>
                    <th className="px-3 py-3.5 font-semibold text-center">Nilai Akhir</th>
                    {katrolMode === 'katrol_kelas' && (
                      <th className="px-3 py-3.5 font-semibold text-center">
                        Pratinjau Baru
                      </th>
                    )}
                    <th className="px-3 py-3.5 font-semibold text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={katrolMode === 'katrol_kelas' ? 8 : 7}
                        className="px-6 py-12 text-center text-slate-400 font-semibold"
                      >
                        Belum ada data nilai pada kelas yang dipilih.
                      </td>
                    </tr>
                  ) : filteredItems.map(({ row }) => {
                    const preview = previewMap.get(row.id);
                    const hasKkm = selectedExamObj && selectedExamObj.nilai_kkm !== undefined;
                    const kkm = hasKkm ? Number(selectedExamObj.nilai_kkm) : 0;

                    return (
                      <tr
                        key={row.id}
                        className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50"
                      >
                        <td className="px-4 py-3.5 font-medium text-slate-800">{row.namaSiswa}</td>
                        <td className="px-3 py-3.5">
                          <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                            {row.namaKelas}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-center">
                          <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
                            {row.nilaiUjian}
                          </span>
                        </td>
                        <td className="px-3 py-3.5 text-center text-xs font-semibold text-slate-600">
                          {row.nilaiHarian !== null ? (
                            row.nilaiHarian
                          ) : (
                            <span className="text-amber-500 font-bold" title="Belum diinput">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-center text-xs font-semibold text-slate-600">
                          {row.nilaiTugas !== null ? (
                            row.nilaiTugas
                          ) : (
                            <span className="text-amber-500 font-bold" title="Belum diinput">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-center">
                          {katrolMode === 'individu' ? (
                            <div className="flex flex-col gap-1 items-center justify-center">
                              <div className="flex items-center justify-center gap-2">
                                <input
                                  aria-label={`Nilai akhir ${row.namaSiswa}`}
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={
                                    editingNilai[row.id] !== undefined
                                      ? editingNilai[row.id]
                                      : row.nilaiAkhir
                                  }
                                  onChange={(e) => handleEditNilai(row.id, e.target.value)}
                                  className="bg-slate-50 border border-slate-200 text-slate-800 h-9 w-20 px-2 rounded-lg outline-none text-sm font-bold focus:border-emerald-500 text-center"
                                />
                                {editingNilai[row.id] !== undefined &&
                                  editingNilai[row.id] !== String(row.nilaiAkhir) && (
                                    <button
                                      type="button"
                                      onClick={() => saveIndividual(row)}
                                      disabled={loading}
                                      className="bg-emerald-100 hover:bg-emerald-200 text-emerald-700 h-9 px-3 rounded-lg flex items-center justify-center shrink-0 shadow-sm font-bold transition-colors disabled:opacity-50 text-xs gap-1 cursor-pointer"
                                    >
                                      <Save className="w-3 h-3" /> Simpan
                                    </button>
                                  )}
                              </div>
                              {hasKkm && (() => {
                                const valSet =
                                  editingNilai[row.id] !== undefined
                                    ? Number(editingNilai[row.id] || 0)
                                    : row.nilaiAkhir;
                                const isPass = valSet >= kkm;
                                return (
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                      isPass
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-red-50 text-red-700'
                                    }`}
                                  >
                                    KKTP: {kkm} {isPass ? '(Lulus)' : '(Remedial)'}
                                  </span>
                                );
                              })()}
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1 items-center">
                              <span className="bg-teal-50 text-teal-800 border border-teal-100 font-extrabold px-3 py-1 rounded-lg inline-block">
                                {row.nilaiAkhir}
                              </span>
                              {hasKkm && katrolMode !== 'katrol_kelas' && (() => {
                                const isPass = row.nilaiAkhir >= kkm;
                                return (
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                      isPass
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-red-50 text-red-700'
                                    }`}
                                  >
                                    KKTP: {kkm} {isPass ? '(Lulus)' : '(Remedial)'}
                                  </span>
                                );
                              })()}
                            </div>
                          )}
                        </td>

                        {katrolMode === 'katrol_kelas' && (
                          <td className="px-3 py-3.5 text-center">
                            {preview ? (
                              <div className="flex flex-col gap-1 items-center">
                                <div className="flex items-center justify-center gap-2">
                                  <span className="bg-emerald-100 text-emerald-800 font-black px-3 py-1 rounded-lg inline-block">
                                    {preview.nilaiBaru}
                                  </span>
                                  <span
                                    className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                                      preview.selisih > 0
                                        ? 'bg-teal-50 text-teal-700'
                                        : preview.selisih < 0
                                        ? 'bg-amber-50 text-amber-700'
                                        : 'bg-slate-100 text-slate-500'
                                    }`}
                                  >
                                    {preview.selisih > 0
                                      ? `+${preview.selisih}`
                                      : preview.selisih === 0
                                      ? '0'
                                      : preview.selisih}
                                  </span>
                                </div>
                                {hasKkm && (
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                      preview.nilaiBaru >= kkm
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-red-50 text-red-700'
                                    }`}
                                  >
                                    KKTP: {kkm} {preview.nilaiBaru >= kkm ? '(Lulus)' : '(Remedial)'}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Rentang tidak valid</span>
                            )}
                          </td>
                        )}

                        <td className="px-3 py-3.5 text-center">
                          <span
                            className={`text-xs font-semibold px-2.5 py-1 rounded-md whitespace-nowrap ${
                              String(row.status).toLowerCase() === 'dipaksa selesai'
                                ? 'text-rose-600 bg-rose-50 border border-rose-200'
                                : 'text-slate-500 bg-slate-100'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
