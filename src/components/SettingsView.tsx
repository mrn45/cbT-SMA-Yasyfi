import { useState, useEffect, useRef, type ChangeEvent } from 'react';
import { useApp } from '../lib/context';
import { api } from '../lib/api';
import {
  countBackupDocuments,
  createFullBackup,
  parseBackupPayload,
  restoreFullBackup,
} from '../lib/backupRestore';
import { toast } from './ui/Toast';
import { Settings, Save, Database, Download, Upload, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';

export function SettingsView() {
  const { settings, refreshSettings, user } = useApp();
  const [formData, setFormData] = useState({ 
    appName: '', 
    adminName: '', 
    namaSekolah: '',
    logo_instansi: '',
    fitur_katrol: true,
    tampilkan_jawaban_benar: false,
    fitur_token: true
  });
  const [isBackupBusy, setIsBackupBusy] = useState(false);
  const [backupStatus, setBackupStatus] = useState('');
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    rawPayload: unknown;
    totalDocs: number;
    collectionCounts: Array<{ name: string; count: number }>;
  } | null>(null);
  const [replaceExistingOnRestore, setReplaceExistingOnRestore] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (settings) {
      setFormData({ 
        appName: settings.appName, 
        adminName: settings.adminName, 
        namaSekolah: settings.namaSekolah,
        logo_instansi: settings.logo_instansi || '',
        fitur_katrol: settings.fitur_katrol !== false,
        tampilkan_jawaban_benar: settings.tampilkan_jawaban_benar === true,
        fitur_token: settings.fitur_token !== false
      });
    }
  }, [settings]);

  const handleToggleSetting = async (
    key: 'fitur_katrol' | 'tampilkan_jawaban_benar' | 'fitur_token',
    label: string
  ) => {
    const nextVal = !formData[key];
    setFormData((prev) => ({ ...prev, [key]: nextVal }));
    try {
      const res = await api.call('save_settings', { [key]: nextVal });
      if (res.success) {
        toast(`${label} ${nextVal ? 'diaktifkan' : 'dinonaktifkan'}.`, 'success');
        refreshSettings();
      } else {
        setFormData((prev) => ({ ...prev, [key]: !nextVal }));
        toast('Gagal menyimpan pengaturan: ' + res.message, 'error');
      }
    } catch (e: any) {
      setFormData((prev) => ({ ...prev, [key]: !nextVal }));
      toast('Error: ' + e.message, 'error');
    }
  };

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    try {
      const res = await api.call('save_settings', formData);
      if (res.success) {
        toast("Pengaturan berhasil disimpan.", "success");
        refreshSettings();
      } else {
        toast("Gagal: " + res.message, "error");
      }
    } catch (e: any) {
      toast("Error: " + e.message, "error");
    }
  };

  const handleBackupAll = async () => {
    setIsBackupBusy(true);
    setBackupStatus('Menyiapkan backup seluruh data...');
    try {
      const payload = await createFullBackup(setBackupStatus);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
      a.href = url;
      a.download = `backup-cbt-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      if (user) {
        api.call('add_activity_log', {
          id_user: user.id || user.username,
          nama_user: user.nama || user.username,
          role: user.role,
          aktivitas: `Membackup seluruh data (${payload.totalDocuments} dokumen)`,
        });
      }

      setBackupStatus(`Backup selesai! Total ${payload.totalDocuments} dokumen berhasil diunduh.`);
      toast(`Backup berhasil (${payload.totalDocuments} dokumen).`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Gagal membackup data.';
      setBackupStatus(`Gagal: ${msg}`);
      toast(msg, 'error');
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleSelectRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const rawPayload = JSON.parse(text);
      const parsed = parseBackupPayload(rawPayload);
      const totalDocs = countBackupDocuments(parsed);
      const collectionCounts = Object.entries(parsed)
        .filter(([, list]) => list.length > 0)
        .map(([name, list]) => ({ name, count: list.length }));
      setPendingRestore({
        fileName: file.name,
        rawPayload,
        totalDocs,
        collectionCounts,
      });
      setBackupStatus(`File "${file.name}" siap direstore (${totalDocs} dokumen).`);
    } catch (err: any) {
      setPendingRestore(null);
      const msg = err?.message || 'File backup tidak valid.';
      setBackupStatus(`Gagal membaca file: ${msg}`);
      toast(msg, 'error');
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setIsBackupBusy(true);
    setBackupStatus('Memulai proses restore data...');
    try {
      const summary = await restoreFullBackup(pendingRestore.rawPayload, {
        replaceExisting: replaceExistingOnRestore,
        onProgress: setBackupStatus,
      });

      if (user) {
        api.call('add_activity_log', {
          id_user: user.id || user.username,
          nama_user: user.nama || user.username,
          role: user.role,
          aktivitas: `Merestore data dari backup (${summary.totalRestored} dokumen)`,
        });
      }

      const warnText = summary.warnings.length > 0 ? ` Catatan: ${summary.warnings.join('; ')}` : '';
      setBackupStatus(
        `Restore selesai! ${summary.totalRestored} dokumen berhasil dipulihkan${
          summary.totalDeleted > 0 ? ` (${summary.totalDeleted} data lama dibersihkan)` : ''
        }.${warnText}`
      );
      setPendingRestore(null);
      setReplaceExistingOnRestore(false);
      await refreshSettings();
      toast(`Restore berhasil (${summary.totalRestored} dokumen).`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Gagal merestore data.';
      setBackupStatus(`Gagal: ${msg}`);
      toast(msg, 'error');
    } finally {
      setIsBackupBusy(false);
    }
  };

  return (
    <div className="w-full max-w-2xl space-y-5 sm:space-y-6">
      <div className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2rem] p-5 sm:p-8 shadow-none relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-violet-600/10 blur-[80px] pointer-events-none"></div>
        
        <div className="flex items-center gap-3.5 sm:gap-4 mb-6 sm:mb-8">
          <div className="w-11 h-11 sm:w-12 sm:h-12 bg-violet-500/10 text-violet-400 border border-violet-500/20 rounded-xl flex items-center justify-center shrink-0">
            <Settings className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">Pengaturan Sistem</h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Konfigurasi preferensi aplikasi</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 relative z-10 p-1">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Nama Aplikasi</label>
            <input 
              type="text" 
              value={formData.appName} 
              onChange={e => setFormData({...formData, appName: e.target.value})} 
              className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-slate-900 outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-500/10 smooth-transition" 
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Nama Administrator</label>
            <input 
              type="text" 
              value={formData.adminName} 
              onChange={e => setFormData({...formData, adminName: e.target.value})} 
              className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-slate-900 outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-500/10 smooth-transition" 
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Nama Instansi / Sekolah</label>
            <input 
              type="text" 
              value={formData.namaSekolah} 
              onChange={e => setFormData({...formData, namaSekolah: e.target.value})} 
              className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-slate-900 outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-500/10 smooth-transition" 
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">URL Logo Instansi</label>
            <input 
              type="text" 
              value={formData.logo_instansi} 
              onChange={e => setFormData({...formData, logo_instansi: e.target.value})} 
              placeholder="https://example.com/logo.png"
              className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-slate-900 outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-500/10 smooth-transition" 
            />
          </div>
          <div className="flex items-center gap-3">
            <label className="text-sm font-semibold text-slate-700">Fitur Katrol Nilai</label>
            <button
              type="button"
              role="switch"
              aria-checked={formData.fitur_katrol}
              aria-label="Fitur Katrol Nilai"
              onClick={() => handleToggleSetting('fitur_katrol', 'Fitur Katrol Nilai')}
              className={`w-12 h-6 flex items-center rounded-full p-1 transition-colors cursor-pointer ${formData.fitur_katrol ? 'bg-emerald-500' : 'bg-slate-300'}`}
            >
              <div className={`w-4 h-4 bg-white rounded-full transition-transform ${formData.fitur_katrol ? 'transform translate-x-6' : ''}`} />
            </button>
          </div>

          <div className="flex flex-col gap-4 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div className="pr-4">
                <p className="text-sm font-semibold text-slate-800">Tampilkan Jawaban Benar</p>
                <p className="text-xs text-slate-500 mt-0.5">Jika aktif, rekap/nilai akhir di Pengawas menampilkan jumlah jawaban benar (bukan nilai asli) dan memunculkan input nilai ujian manual.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={formData.tampilkan_jawaban_benar}
                aria-label="Tampilkan Jawaban Benar"
                onClick={() => handleToggleSetting('tampilkan_jawaban_benar', 'Tampilkan Jawaban Benar')}
                className={`w-12 h-6 flex items-center rounded-full p-1 shrink-0 transition-colors cursor-pointer ${formData.tampilkan_jawaban_benar ? 'bg-emerald-500' : 'bg-slate-300'}`}
              >
                <div className={`w-4 h-4 bg-white rounded-full transition-transform ${formData.tampilkan_jawaban_benar ? 'transform translate-x-6' : ''}`} />
              </button>
            </div>

            <div className="flex items-center justify-between bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div className="pr-4">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-800">Fungsi Token Siswa</p>
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${formData.fitur_token ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                    {formData.fitur_token ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">Jika dinonaktifkan, semua siswa langsung masuk tanpa perlu memasukkan token ujian.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={formData.fitur_token}
                aria-label="Fungsi Token Siswa"
                onClick={() => handleToggleSetting('fitur_token', 'Fungsi Token Siswa')}
                className={`w-12 h-6 flex items-center rounded-full p-1 shrink-0 transition-colors cursor-pointer ${formData.fitur_token ? 'bg-emerald-500' : 'bg-slate-300'}`}
              >
                <div className={`w-4 h-4 bg-white rounded-full transition-transform ${formData.fitur_token ? 'transform translate-x-6' : ''}`} />
              </button>
            </div>
          </div>
          <div className="pt-4">
            <button type="submit" className="w-full sm:w-auto bg-violet-600 hover:bg-violet-700 text-white font-medium py-3 px-8 rounded-full flex items-center justify-center gap-2 btn-touch shadow-[0_4px_15px_rgba(139,92,246,0.3)]">
              <Save className="w-5 h-5" /> Simpan Pengaturan
            </button>
          </div>
        </form>
      </div>

      {user?.role === 'Admin' && (
        <div className="bg-white border border-slate-200 rounded-3xl sm:rounded-[2rem] p-5 sm:p-8 shadow-none relative overflow-hidden">
          <div className="flex items-center gap-3.5 sm:gap-4 mb-5 sm:mb-6">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 rounded-xl flex items-center justify-center shrink-0">
              <Database className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight">Backup & Restore Data</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Cadangkan seluruh koleksi aplikasi ke file JSON atau pulihkan kembali dari file backup
              </p>
            </div>
          </div>

          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row flex-wrap gap-3">
              <button
                type="button"
                disabled={isBackupBusy}
                onClick={handleBackupAll}
                className="w-full sm:w-auto justify-center bg-violet-600 hover:bg-violet-700 text-white font-medium py-3 min-h-[44px] px-6 rounded-full flex items-center gap-2 text-sm btn-touch shadow-[0_4px_15px_rgba(139,92,246,0.25)]"
              >
                <Download className="w-4 h-4 shrink-0" />
                {isBackupBusy ? 'Memproses...' : 'Backup Semua Data (JSON)'}
              </button>

              <button
                type="button"
                disabled={isBackupBusy}
                onClick={() => restoreInputRef.current?.click()}
                className="w-full sm:w-auto justify-center bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium py-3 min-h-[44px] px-6 rounded-full flex items-center gap-2 text-sm btn-touch border border-slate-200"
              >
                <Upload className="w-4 h-4 shrink-0" /> Pilih File Backup untuk Restore
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleSelectRestoreFile}
                className="hidden"
              />
            </div>

            {pendingRestore && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900">
                      Konfirmasi Restore: {pendingRestore.fileName}
                    </p>
                    <p className="text-xs text-slate-600">
                      Ditemukan <b>{pendingRestore.totalDocs}</b> dokumen pada{' '}
                      {pendingRestore.collectionCounts.length} koleksi.
                    </p>
                    {pendingRestore.collectionCounts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {pendingRestore.collectionCounts.map((c) => (
                          <span
                            key={c.name}
                            className="text-[11px] font-mono bg-white border border-amber-200 text-slate-700 px-2 py-0.5 rounded-md"
                          >
                            {c.name}: {c.count}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={replaceExistingOnRestore}
                    onChange={(e) => setReplaceExistingOnRestore(e.target.checked)}
                    className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                  />
                  Hapus data yang ada saat ini pada koleksi terkait sebelum restore (Clean Restore)
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isBackupBusy}
                    onClick={handleConfirmRestore}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2.5 px-5 rounded-full flex items-center gap-2 text-xs btn-touch"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {isBackupBusy ? 'Merestore...' : 'Mulai Restore Data'}
                  </button>
                  <button
                    type="button"
                    disabled={isBackupBusy}
                    onClick={() => {
                      setPendingRestore(null);
                      setReplaceExistingOnRestore(false);
                      setBackupStatus('');
                    }}
                    className="bg-white hover:bg-slate-100 text-slate-700 font-medium py-2.5 px-5 rounded-full text-xs border border-slate-200 btn-touch"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            {backupStatus && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{backupStatus}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
