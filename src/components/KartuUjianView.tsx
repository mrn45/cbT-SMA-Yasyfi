import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  Printer,
  Settings,
  Save,
  Upload,
  Trash2,
  Search,
  Filter,
  FileCheck2,
  CheckSquare,
  Square,
  Users,
} from 'lucide-react';
import { useApp } from '../lib/context';
import { api } from '../lib/api';
import { toast } from './ui/Toast';
import {
  CARDS_PER_PAGE,
  JENIS_UJIAN_PRESETS,
  KartuUjianSettings,
  PAPER_LAYOUTS,
  PaperSize,
  StudentCardRecord,
  buildPrintPageCss,
  chunkStudentsForPrint,
  filterStudentsForPrint,
  getPaperLayout,
  mergeKartuSettings,
} from '../lib/kartuUjian';
import { KartuUjianCard } from './KartuUjianCard';

type SubTab = 'pengaturan' | 'cetak';

/**
 * Compresses an uploaded image file via Canvas into a lightweight PNG Data URL
 * so signatures and logos remain sharp for print while staying well under Firestore's 1MB limit.
 */
function compressImageFile(file: File, maxWidth: number, maxHeight: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid'));
      img.onload = () => {
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia'));
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function KartuUjianView() {
  const { settings } = useApp();
  const [activeTab, setActiveTab] = useState<SubTab>('pengaturan');

  const [kartuConfig, setKartuConfig] = useState<KartuUjianSettings>(() =>
    mergeKartuSettings(null, settings)
  );
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);

  const [siswaList, setSiswaList] = useState<StudentCardRecord[]>([]);
  const [kelasList, setKelasList] = useState<{ id: string; nama: string }[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // Print tab filters & selection
  const [filterKelas, setFilterKelas] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [useSelection, setUseSelection] = useState<boolean>(false);

  const ttdInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let mounted = true;
    async function loadAll() {
      setLoadingConfig(true);
      setLoadingData(true);
      try {
        const [cfgRes, siswaRes, kelasRes] = await Promise.all([
          api.call('get_kartu_settings'),
          api.call('get_siswa'),
          api.call('get_kelas'),
        ]);
        if (!mounted) return;
        if (cfgRes.success) {
          setKartuConfig(mergeKartuSettings(cfgRes.data, settings));
        } else {
          setKartuConfig(mergeKartuSettings(null, settings));
        }
        if (siswaRes.success && Array.isArray(siswaRes.data)) {
          setSiswaList(siswaRes.data);
        }
        if (kelasRes.success && Array.isArray(kelasRes.data)) {
          setKelasList(kelasRes.data);
        }
      } catch (err: any) {
        if (mounted) toast('Gagal memuat data kartu ujian: ' + err.message, 'error');
      } finally {
        if (mounted) {
          setLoadingConfig(false);
          setLoadingData(false);
        }
      }
    }
    loadAll();
    return () => {
      mounted = false;
    };
  }, [settings?.namaSekolah, settings?.logo_instansi]);

  const kelasNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    kelasList.forEach((k) => {
      map[k.id] = k.nama || k.id;
    });
    return map;
  }, [kelasList]);

  const filteredStudents = useMemo(
    () => filterStudentsForPrint(siswaList, { kelasId: filterKelas, searchQuery }),
    [siswaList, filterKelas, searchQuery]
  );

  const studentsToPrint = useMemo(() => {
    if (!useSelection) return filteredStudents;
    return filteredStudents.filter((s) => selectedIds.has(s.id));
  }, [filteredStudents, useSelection, selectedIds]);

  const printPages = useMemo(
    () => chunkStudentsForPrint(studentsToPrint, CARDS_PER_PAGE),
    [studentsToPrint]
  );

  const activePaperSpec = getPaperLayout(kartuConfig.ukuranKertas);
  const dynamicPrintCss = useMemo(
    () => buildPrintPageCss(kartuConfig.ukuranKertas),
    [kartuConfig.ukuranKertas]
  );

  const handleSaveSettings = async (e: { preventDefault: () => void }) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await api.call('save_kartu_settings', kartuConfig);
      if (res.success) {
        toast('Pengaturan kartu ujian berhasil disimpan.', 'success');
      } else {
        toast('Gagal menyimpan: ' + (res.message || 'Unknown error'), 'error');
      }
    } catch (err: any) {
      toast('Error: ' + err.message, 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleUploadTtd = async (e: { target: HTMLInputElement }) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Pilih file gambar (PNG/JPG/WebP) untuk tanda tangan.', 'warning');
      return;
    }
    try {
      const dataUrl = await compressImageFile(file, 360, 160);
      setKartuConfig((prev) => ({ ...prev, ttdKepalaSekolah: dataUrl }));
      toast('Gambar TTD Kepala Sekolah berhasil dimuat. Jangan lupa klik Simpan Pengaturan.', 'success');
    } catch (err: any) {
      toast('Gagal memproses gambar TTD: ' + err.message, 'error');
    } finally {
      if (ttdInputRef.current) ttdInputRef.current.value = '';
    }
  };

  const handleUploadLogo = async (e: { target: HTMLInputElement }) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Pilih file gambar (PNG/JPG/WebP) untuk logo kop.', 'warning');
      return;
    }
    try {
      const dataUrl = await compressImageFile(file, 200, 200);
      setKartuConfig((prev) => ({ ...prev, logoKop: dataUrl }));
      toast('Logo kop kartu berhasil dimuat. Jangan lupa klik Simpan Pengaturan.', 'success');
    } catch (err: any) {
      toast('Gagal memproses gambar logo: ' + err.message, 'error');
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handlePaperSwitch = async (size: PaperSize) => {
    setKartuConfig((prev) => ({ ...prev, ukuranKertas: size }));
    if (activeTab === 'cetak') {
      await api.call('save_kartu_settings', { ukuranKertas: size });
    }
  };

  const toggleStudentSelection = (id: string) => {
    setUseSelection(true);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    if (!useSelection || selectedIds.size === filteredStudents.length) {
      setUseSelection(true);
      setSelectedIds(new Set());
    } else {
      setUseSelection(false);
      setSelectedIds(new Set(filteredStudents.map((s) => s.id)));
    }
  };

  const handlePrint = () => {
    if (studentsToPrint.length === 0) {
      toast('Tidak ada siswa yang dipilih untuk dicetak.', 'warning');
      return;
    }
    window.print();
  };

  const sampleStudent: StudentCardRecord = siswaList[0] || {
    id: 'preview',
    nama: 'Ahmad Fauzan Pratama',
    username: '2026001',
    password: 'CBT2026',
    id_kelas: kelasList[0]?.id || '',
  };
  const sampleKelasNama =
    (sampleStudent.id_kelas && kelasNameMap[sampleStudent.id_kelas]) || 'Kelas 10 A';

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 print:max-w-none print:m-0 print:p-0 print:space-y-0">
      {/* Dynamic @page rule matching A4 (210x297mm) or F4 (215x330mm) */}
      <style>{`
        @media print {
          ${dynamicPrintCss}
          body, html {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .kartu-sheet {
            box-shadow: none !important;
            border: none !important;
            margin: 0 !important;
            border-radius: 0 !important;
            break-after: page;
            page-break-after: always;
          }
          .kartu-sheet:last-child {
            break-after: auto;
            page-break-after: auto;
          }
        }
      `}</style>

      {/* Top Sub-Menu Navigation (Hidden on Print) */}
      <div className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2rem] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-violet-500/10 text-violet-600 border border-violet-500/20 flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">Kartu Peserta Ujian</h3>
            <p className="text-xs text-slate-500">
              Kelola kop, jenis ujian, TTD kepala sekolah, dan cetak 10 kartu per lembar ({kartuConfig.ukuranKertas})
            </p>
          </div>
        </div>

        <div className="flex sm:inline-flex bg-slate-100 p-1 rounded-2xl border border-slate-200 w-full sm:w-auto" role="tablist" aria-label="Submenu Kartu Ujian">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pengaturan'}
            onClick={() => setActiveTab('pengaturan')}
            className={`flex-1 sm:flex-initial justify-center px-3 sm:px-4 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${
              activeTab === 'pengaturan'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Pengaturan Kartu</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cetak'}
            onClick={() => setActiveTab('cetak')}
            className={`flex-1 sm:flex-initial justify-center px-3 sm:px-4 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${
              activeTab === 'cetak'
                ? 'bg-violet-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Cetak Kartu</span>
          </button>
        </div>
      </div>

      {/* TAB 1: PENGATURAN KARTU UJIAN */}
      {activeTab === 'pengaturan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start print:hidden">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl sm:rounded-[2rem] p-4 sm:p-6 lg:p-7 space-y-6"
          >
            {loadingConfig ? (
              <div className="py-12 text-center text-sm text-slate-400">Memuat pengaturan kartu ujian...</div>
            ) : (
              <>
                {/* Section 1: Header & Kop Kartu */}
                <div className="space-y-4">
                  <div className="border-b border-slate-100 pb-2">
                    <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                      1. Header, Kop & Jenis Ujian
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="headerKartu" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                        Header Kartu
                      </label>
                      <input
                        id="headerKartu"
                        type="text"
                        required
                        value={kartuConfig.headerKartu}
                        onChange={(e) => setKartuConfig({ ...kartuConfig, headerKartu: e.target.value })}
                        placeholder="KARTU PESERTA UJIAN"
                        className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label htmlFor="namaSekolahKartu" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                        Nama Sekolah
                      </label>
                      <input
                        id="namaSekolahKartu"
                        type="text"
                        required
                        value={kartuConfig.namaSekolah}
                        onChange={(e) => setKartuConfig({ ...kartuConfig, namaSekolah: e.target.value })}
                        placeholder="SMP Islam Assyafiiyah"
                        className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="kopKartu" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                      Kop Kartu (Sub-Judul / Tahun Pelajaran)
                    </label>
                    <input
                      id="kopKartu"
                      type="text"
                      value={kartuConfig.kopKartu}
                      onChange={(e) => setKartuConfig({ ...kartuConfig, kopKartu: e.target.value })}
                      placeholder="Tahun Pelajaran 2025/2026 - Semester Ganjil"
                      className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="namaUjianKartu" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                        Nama Ujian
                      </label>
                      <input
                        id="namaUjianKartu"
                        type="text"
                        required
                        value={kartuConfig.namaUjian}
                        onChange={(e) => setKartuConfig({ ...kartuConfig, namaUjian: e.target.value })}
                        placeholder="ASESMEN SUMATIF AKHIR SEMESTER"
                        className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label htmlFor="jenisUjianKartu" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                        Jenis Ujian
                      </label>
                      <input
                        id="jenisUjianKartu"
                        list="jenis-ujian-presets"
                        type="text"
                        value={kartuConfig.jenisUjian}
                        onChange={(e) => setKartuConfig({ ...kartuConfig, jenisUjian: e.target.value })}
                        placeholder="Ujian Berbasis Komputer (CBT)"
                        className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white transition-colors"
                      />
                      <datalist id="jenis-ujian-presets">
                        {JENIS_UJIAN_PRESETS.map((preset) => (
                          <option key={preset} value={preset} />
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {/* Optional Logo Kop Upload */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                      Logo Kop Kartu (Opsional)
                    </label>
                    <div className="flex items-center gap-3 flex-wrap">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadLogo}
                        className="hidden"
                        id="uploadLogoKop"
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        {kartuConfig.logoKop ? 'Ganti Logo Kop' : 'Upload Logo Kop'}
                      </button>
                      {kartuConfig.logoKop && (
                        <button
                          type="button"
                          onClick={() => setKartuConfig({ ...kartuConfig, logoKop: '' })}
                          className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Hapus Logo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Section 2: Setting Kertas (A4 / F4 - 10 Kartu per Kertas) */}
                <div className="space-y-3">
                  <div className="border-b border-slate-100 pb-2">
                    <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                      2. Setting Kertas Cetak (10 Kartu / Lembar)
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Ukuran Kertas Cetak">
                    {(['A4', 'F4'] as PaperSize[]).map((size) => {
                      const spec = PAPER_LAYOUTS[size];
                      const active = kartuConfig.ukuranKertas === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handlePaperSwitch(size)}
                          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                            active
                              ? 'border-violet-600 bg-violet-50/70 ring-2 ring-violet-500/20'
                              : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className={`font-bold text-sm ${active ? 'text-violet-700' : 'text-slate-800'}`}>
                              Kertas {size}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700">
                              10 Kartu / Lembar
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">{spec.label}</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Grid {spec.columns} Kolom × {spec.rows} Baris ({spec.cardWidthMm} × {spec.cardHeightMm} mm)
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section 3: Pengesahan & TTD Kepala Sekolah */}
                <div className="space-y-4">
                  <div className="border-b border-slate-100 pb-2">
                    <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                      3. Pengesahan & TTD Kepala Sekolah
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="namaKepalaSekolah" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                        Nama Kepala Sekolah
                      </label>
                      <input
                        id="namaKepalaSekolah"
                        type="text"
                        value={kartuConfig.namaKepalaSekolah}
                        onChange={(e) => setKartuConfig({ ...kartuConfig, namaKepalaSekolah: e.target.value })}
                        placeholder="Drs. H. Ahmad Hanafi, M.Pd."
                        className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label htmlFor="nipKepalaSekolah" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                        NIP / NUPTK (Opsional)
                      </label>
                      <input
                        id="nipKepalaSekolah"
                        type="text"
                        value={kartuConfig.nipKepalaSekolah}
                        onChange={(e) => setKartuConfig({ ...kartuConfig, nipKepalaSekolah: e.target.value })}
                        placeholder="19750101 200501 1 001"
                        className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white transition-colors"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="jabatanPenandatangan" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                        Jabatan
                      </label>
                      <input
                        id="jabatanPenandatangan"
                        type="text"
                        value={kartuConfig.jabatanPenandatangan}
                        onChange={(e) => setKartuConfig({ ...kartuConfig, jabatanPenandatangan: e.target.value })}
                        placeholder="Kepala Sekolah"
                        className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label htmlFor="kotaTanggal" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                        Kota & Tanggal (Opsional)
                      </label>
                      <input
                        id="kotaTanggal"
                        type="text"
                        value={kartuConfig.kotaTanggal}
                        onChange={(e) => setKartuConfig({ ...kartuConfig, kotaTanggal: e.target.value })}
                        placeholder="Bangkalan, Desember 2026"
                        className="w-full bg-slate-50 border border-slate-200 px-3.5 py-2.5 rounded-xl text-sm text-slate-900 outline-none focus:border-violet-500 focus:bg-white transition-colors"
                      />
                    </div>
                  </div>

                  {/* Upload TTD Kepala Sekolah */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                          Upload TTD Kepala Sekolah
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Gunakan gambar PNG transparan atau JPG berlatar putih agar hasil cetak rapi.
                        </p>
                      </div>
                      <input
                        ref={ttdInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleUploadTtd}
                        className="hidden"
                        id="uploadTtdKepsek"
                        aria-label="Upload TTD Kepala Sekolah"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => ttdInputRef.current?.click()}
                          className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          {kartuConfig.ttdKepalaSekolah ? 'Ganti TTD' : 'Upload TTD'}
                        </button>
                        {kartuConfig.ttdKepalaSekolah && (
                          <button
                            type="button"
                            onClick={() => setKartuConfig({ ...kartuConfig, ttdKepalaSekolah: '' })}
                            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Hapus
                          </button>
                        )}
                      </div>
                    </div>

                    {kartuConfig.ttdKepalaSekolah && (
                      <div className="bg-white border border-dashed border-slate-300 rounded-xl p-3 flex items-center justify-center h-20">
                        <img
                          src={kartuConfig.ttdKepalaSekolah}
                          alt="Preview TTD Kepala Sekolah"
                          className="max-h-full max-w-[220px] object-contain"
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 flex flex-wrap gap-3">
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="bg-violet-600 hover:bg-violet-700 text-white font-semibold py-3 px-7 rounded-full flex items-center gap-2 btn-touch shadow-[0_4px_15px_rgba(139,92,246,0.3)] text-sm"
                  >
                    <Save className="w-4 h-4" />
                    {savingConfig ? 'Menyimpan...' : 'Simpan Pengaturan Kartu'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('cetak')}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 px-6 rounded-full flex items-center gap-2 btn-touch text-sm"
                  >
                    <Printer className="w-4 h-4" />
                    Buka Menu Cetak
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Right Column: Live Preview */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-[2rem] p-6 space-y-4 lg:sticky lg:top-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Pratinjau Kartu Ujian</h4>
                <p className="text-xs text-slate-500">Tampilan otomatis mengikuti pengaturan</p>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-violet-50 text-violet-700 border border-violet-100">
                {kartuConfig.ukuranKertas} · 10 / Lembar
              </span>
            </div>

            <div className="bg-slate-100/80 border border-slate-200 rounded-2xl p-4 flex items-center justify-center">
              <KartuUjianCard
                student={sampleStudent}
                kelasNama={sampleKelasNama}
                config={kartuConfig}
                isPreview
              />
            </div>

            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-3.5 text-xs text-emerald-800 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                Tata Letak Cetak Otomatis ({activePaperSpec.label})
              </p>
              <p className="text-[11px] text-emerald-700 leading-relaxed">
                Setiap lembar kertas otomatis memuat tepat <strong>10 kartu ujian</strong> (2 kolom × 5 baris) baik untuk ukuran <strong>A4</strong> maupun <strong>F4</strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CETAK KARTU UJIAN */}
      {activeTab === 'cetak' && (
        <div className="space-y-5 sm:space-y-6 print:space-y-0">
          {/* Print Filter & Action Bar (Hidden on Print) */}
          <div className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2rem] p-4 sm:p-5 space-y-4 print:hidden">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <div className="relative w-full sm:w-auto">
                  <Filter className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    aria-label="Filter Kelas Kartu Ujian"
                    value={filterKelas}
                    onChange={(e) => {
                      setFilterKelas(e.target.value);
                      setUseSelection(false);
                    }}
                    className="w-full sm:w-auto bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2.5 min-h-[42px] text-xs font-semibold text-slate-800 outline-none focus:border-violet-500 cursor-pointer"
                  >
                    <option value="">Semua Kelas ({siswaList.length} Siswa)</option>
                    {kelasList.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.nama || k.id}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama / username..."
                    className="bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2.5 min-h-[42px] text-xs font-medium text-slate-800 outline-none focus:border-violet-500 w-full"
                  />
                </div>

                <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 w-full sm:w-auto" role="group" aria-label="Pilih Ukuran Kertas">
                  {(['A4', 'F4'] as PaperSize[]).map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => handlePaperSwitch(size)}
                      className={`flex-1 sm:flex-initial px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        kartuConfig.ukuranKertas === size
                          ? 'bg-violet-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {size} (10/lmbr)
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
                <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-2 rounded-xl border border-slate-200 text-center">
                  {studentsToPrint.length} Kartu · {printPages.length} Lembar {kartuConfig.ukuranKertas}
                </span>
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={studentsToPrint.length === 0}
                  className="w-full sm:w-auto justify-center bg-violet-600 hover:bg-violet-700 text-white font-semibold py-2.5 min-h-[44px] px-6 rounded-full flex items-center gap-2 btn-touch shadow-[0_4px_15px_rgba(139,92,246,0.3)] text-xs sm:text-sm disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" />
                  Cetak Kartu Ujian
                </button>
              </div>
            </div>

            {/* Optional quick student checklist */}
            {filteredStudents.length > 0 && (
              <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  className="text-xs font-semibold text-violet-600 hover:text-violet-700 flex items-center gap-1.5 cursor-pointer"
                >
                  {!useSelection || selectedIds.size === filteredStudents.length ? (
                    <CheckSquare className="w-4 h-4" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                  {!useSelection || selectedIds.size === filteredStudents.length
                    ? `Semua siswa terpilih (${filteredStudents.length})`
                    : `Pilih semua siswa (${filteredStudents.length})`}
                </button>
                <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto custom-scrollbar">
                  {filteredStudents.slice(0, 30).map((s) => {
                    const checked = !useSelection || selectedIds.has(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleStudentSelection(s.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-violet-50 border-violet-200 text-violet-800'
                            : 'bg-white border-slate-200 text-slate-400 line-through'
                        }`}
                      >
                        {s.nama}
                      </button>
                    );
                  })}
                  {filteredStudents.length > 30 && (
                    <span className="text-[11px] text-slate-400 self-center px-1">
                      +{filteredStudents.length - 30} lainnya
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Printable Sheets (10 Cards per Sheet on A4 or F4) */}
          {loadingData ? (
            <div className="bg-white border border-slate-200 rounded-[2rem] py-16 text-center text-sm text-slate-400 print:hidden">
              Memuat data siswa dari database...
            </div>
          ) : studentsToPrint.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-[2rem] py-16 text-center space-y-2 print:hidden">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">Belum ada data siswa untuk dicetak</p>
              <p className="text-xs text-slate-400">
                Tambahkan siswa terlebih dahulu di menu Data Siswa atau ubah filter kelas.
              </p>
            </div>
          ) : (
            <div className="space-y-8 print:space-y-0 overflow-x-auto pb-6 print:overflow-visible print:pb-0">
              {printPages.map((pageStudents, pageIndex) => (
                <div key={pageIndex} className="flex flex-col items-center print:block">
                  <div className="w-full flex items-center justify-between max-w-[215mm] mb-2 px-1 print:hidden">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Lembar {pageIndex + 1} dari {printPages.length} — {activePaperSpec.label}
                    </span>
                    <span className="text-xs font-semibold text-violet-600">
                      {pageStudents.length} / {CARDS_PER_PAGE} Kartu
                    </span>
                  </div>

                  <section
                    data-testid={`kartu-sheet-${pageIndex + 1}`}
                    data-paper={activePaperSpec.size}
                    data-card-count={pageStudents.length}
                    className="kartu-sheet bg-white border border-slate-300 shadow-lg rounded-sm box-border grid"
                    style={{
                      width: `${activePaperSpec.widthMm}mm`,
                      height: `${activePaperSpec.heightMm}mm`,
                      padding: `${activePaperSpec.paddingMm}mm`,
                      gridTemplateColumns: `repeat(${activePaperSpec.columns}, ${activePaperSpec.cardWidthMm}mm)`,
                      gridTemplateRows: `repeat(${activePaperSpec.rows}, ${activePaperSpec.cardHeightMm}mm)`,
                      columnGap: `${activePaperSpec.columnGapMm}mm`,
                      rowGap: `${activePaperSpec.rowGapMm}mm`,
                      alignContent: 'start',
                      justifyContent: 'center',
                    }}
                  >
                    {pageStudents.map((student) => (
                      <div key={student.id} className="w-full h-full">
                        <KartuUjianCard
                          student={student}
                          kelasNama={student.id_kelas ? kelasNameMap[student.id_kelas] || student.id_kelas : '-'}
                          config={kartuConfig}
                          paperSize={activePaperSpec.size}
                        />
                      </div>
                    ))}
                  </section>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
