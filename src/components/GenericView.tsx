import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useApp } from '../lib/context';
import { toast } from './ui/Toast';
import { Layers, Plus, Search, Filter, Download, Upload, RefreshCw, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { GenericModal } from './GenericModal';
import { db } from '../lib/firebase';
import { deleteDoc, doc, updateDoc, collection, getDocs, query, where, setDoc } from 'firebase/firestore';
import * as XLSX from 'xlsx';
import {
  QuestionType,
  normalizeKeyForType,
  parseOptionList,
  toggleComplexOption,
} from '../lib/examGrading';

export function GenericView({ menu }: { menu: string }) {
  const { user, settings } = useApp();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingData, setEditingData] = useState<any>(null);
  const [inlineValues, setInlineValues] = useState<Record<string, Record<string, string>>>({});
  const [realTimeRefresh, setRealTimeRefresh] = useState(() => {
    try {
      const saved = window.localStorage.getItem('realtime_refresh_monitor');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  
  const [mapelList, setMapelList] = useState<any[]>([]);
  const [kelasList, setKelasList] = useState<any[]>([]);
  const [siswaList, setSiswaList] = useState<any[]>([]);
  const [ujianList, setUjianList] = useState<any[]>([]);
  const [filterMapel, setFilterMapel] = useState<string>('');
  const [filterKelas, setFilterKelas] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  
  const [logDateStart, setLogDateStart] = useState<string>('');
  const [logDateEnd, setLogDateEnd] = useState<string>('');
  const [logNamaFilter, setLogNamaFilter] = useState<string>('');

  useEffect(() => {
    setFilterMapel('');
    setFilterKelas('');
    setSearchQuery('');
    if (['data_cp', 'input_cp', 'rekap', 'katrol', 'monitor', 'data_guru', 'data_siswa', 'ujian', 'koreksi'].includes(menu)) {
      const fetchFilters = async () => {
        try {
          const mapelSnap = await getDocs(collection(db, 'mapel'));
          const kelasSnap = await getDocs(collection(db, 'kelas'));
          const siswaSnap = await getDocs(collection(db, 'siswa'));
          const ujianSnap = await getDocs(collection(db, 'ujian'));
          let mList = mapelSnap.docs.map(d => ({ id: d.id, ...d.data() }));
          if (user?.role === 'Pengawas' && user?.mengajar && Array.isArray(user.mengajar)) {
            const allowedMapel = user.mengajar.map((m: any) => m.id_mapel);
            const isAllMapel = allowedMapel.includes('ALL');
            if (!isAllMapel) {
              mList = mList.filter(m => allowedMapel.includes(m.id));
            }
          }
          setMapelList(mList);
          let kList = kelasSnap.docs.map(d => ({ id: d.id, ...d.data() }));
          if (user?.role === 'Pengawas' && user?.mengajar && Array.isArray(user.mengajar)) {
            const allowedKelas = user.mengajar.map((m: any) => m.id_kelas);
            const isAllKelas = allowedKelas.includes('ALL');
            if (!isAllKelas) {
              kList = kList.filter(k => allowedKelas.includes(k.id));
            }
          }
          setKelasList(kList);
          setSiswaList(siswaSnap.docs.map(d => ({ id: d.id, ...d.data() })));
          setUjianList(ujianSnap.docs.map(d => ({ id: d.id, ...d.data() })));
        } catch (e) {
          console.error("Failed to load filters: ", e);
        }
      };
      fetchFilters();
    }
  }, [menu]);

  const getColName = () => {
    if (menu === 'data_kelas') return 'kelas';
    if (menu === 'data_mapel') return 'mapel';
    if (menu === 'data_guru') return 'guru';
    if (menu === 'data_siswa') return 'siswa';
    if (menu === 'data_cp' || menu === 'input_cp') return 'capaian_pembelajaran';
    if (menu === 'bank_soal') return 'soal';
    if (menu === 'ujian') return 'ujian';
    if (menu === 'koreksi') return 'nilai';
    if (menu === 'rekap' || menu === 'katrol') return 'nilai';
    if (menu === 'monitor') return 'progres';
    if (menu === 'log_aktivitas') return 'log_aktivitas';
    return '';
  }

  useEffect(() => {
    let endpoint = '';
    if (menu === 'data_kelas') endpoint = 'get_kelas';
    if (menu === 'data_mapel') endpoint = 'get_mapel';
    if (menu === 'data_guru') endpoint = 'get_guru';
    if (menu === 'data_siswa') endpoint = 'get_siswa';
    if (menu === 'data_cp' || menu === 'input_cp') endpoint = 'get_all_cp';
    if (menu === 'bank_soal') endpoint = 'get_bank_soal';
    if (menu === 'ujian') endpoint = 'get_ujian';
    if (menu === 'koreksi') endpoint = 'get_koreksi_list';
    if (menu === 'rekap' || menu === 'katrol') endpoint = 'get_rekap';
    if (menu === 'monitor') endpoint = 'get_progres';
    if (menu === 'log_aktivitas') endpoint = 'get_log_aktivitas';
    
    let unsub: any = null;
    if (endpoint) {
      setLoading(true);
      if (menu === 'monitor' && !realTimeRefresh) {
        api.call(endpoint, {}).then((r) => {
          setData(r.data || []);
          setLoading(false);
        }).catch(e => {
          toast('Gagal memuat data dari database', 'error');
          setLoading(false);
        });
      } else {
        api.subscribe(endpoint, {}, (newdata) => {
           setData(newdata || []);
           setLoading(false);
        }).then(u => { unsub = u; }).catch(e => {
          toast('Gagal memuat data dari database real-time', 'error');
          setLoading(false);
        });
      }
    } else {
      setLoading(false);
      setData([]);
    }
    
    return () => {
      if (typeof unsub === 'function') unsub();
    }
  }, [menu, realTimeRefresh]);

  const title = menu.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
  
  const getMenuSchema = () => {
    if (menu === 'data_kelas') return ['id', 'nama', 'tingkat'];
    if (menu === 'data_mapel') return ['nama', 'kategori'];
    if (menu === 'data_guru') return ['nama', 'username', 'password', 'nip', 'mengajar'];
    if (menu === 'data_siswa') return ['nama', 'username', 'password', 'nis', 'id_kelas'];
    if (menu === 'data_cp' || menu === 'input_cp') return ['id_mapel', 'id_kelas', 'capaian_pembelajaran', 'deskripsi'];
    if (menu === 'bank_soal') return ['id_ujian', 'pertanyaan', 'opsi_a', 'opsi_b', 'opsi_c', 'opsi_d', 'opsi_e', 'jawaban_benar'];
    if (menu === 'ujian') return ['judul', 'id_mapel', 'id_kelas', 'waktu_mulai', 'durasi_menit', 'min_kumpul', 'jml_soal', 'jml_essay', 'jml_opsi', 'nilai_kkm', 'status', 'file_pdf'];
    if (menu === 'rekap' || menu === 'katrol') return ['id_siswa', 'nilai_asli', 'nilai_harian', 'nilai_tugas', 'nilai_katrol', 'status', 'status_koreksi'];
    if (menu === 'koreksi') return ['id_ujian', 'id_siswa', 'nilai_asli', 'status', 'jawaban_essay', 'status_koreksi'];
    if (menu === 'monitor') return ['id_ujian', 'id_siswa', 'status', 'terjawab'];
    if (menu === 'log_aktivitas') return ['timestamp', 'role', 'nama_user', 'aktivitas'];
    return null;
  };

  let schema = getMenuSchema();
  if (!schema) {
    schema = data.length > 0 ? Object.keys(data[0]).filter(k => typeof data[0][k] !== 'object' && k !== 'id') : [];
  }

  const handleAdd = () => {
    if (schema.length === 0 && data.length === 0) {
       toast('Struktur data belum dikenali', 'warning');
       return;
    }
    setEditingData(null);
    setModalOpen(true);
  };
  
  const handleProsesKatrol = async (row: any) => {
    try {
      const harian = parseFloat(inlineValues[row.id]?.nilai_harian ?? row.nilai_harian ?? '0');
      const tugas = parseFloat(inlineValues[row.id]?.nilai_tugas ?? row.nilai_tugas ?? '0');
      const isCustomJawabanBenar = settings?.tampilkan_jawaban_benar === true;
      const ujian = parseFloat(isCustomJawabanBenar ? (inlineValues[row.id]?.nilai_asli ?? row.nilai_asli ?? '0') : (row.nilai_asli ?? '0'));
      
      const akhir = (harian * 0.4) + (tugas * 0.2) + (ujian * 0.4);
      const nilai_katrol = Math.round(akhir);
      
      const updateData: any = {
        nilai_harian: harian,
        nilai_tugas: tugas,
        nilai_katrol
      };
      if (isCustomJawabanBenar) {
        updateData.nilai_asli = ujian;
      }
      
      await updateDoc(doc(db, 'nilai', row.id), updateData);
      if (user?.role === 'Guru' || user?.role === 'Pengawas') {
        api.call('add_activity_log', {
          id_user: user.id || user.username,
          nama_user: user.nama || user.username,
          role: user.role,
          aktivitas: `Memproses katrol/nilai akhir untuk siswa ID: ${row.id_siswa}`
        });
      }
      toast('Nilai akhir berhasil diproses', 'success');
    } catch (err: any) {
      toast('Gagal memproses nilai: ' + err.message, 'error');
    }
  };

  const handleProsesSemua = async () => {
    try {
      if (filteredData.length === 0) return;
      toast('Memproses nilai akhir semua siswa...', 'success');
      
      const promises = filteredData.map(row => {
        const harian = parseFloat(inlineValues[row.id]?.nilai_harian ?? row.nilai_harian ?? '0');
        const tugas = parseFloat(inlineValues[row.id]?.nilai_tugas ?? row.nilai_tugas ?? '0');
        const isCustomJawabanBenar = settings?.tampilkan_jawaban_benar === true;
        const ujian = parseFloat(isCustomJawabanBenar ? (inlineValues[row.id]?.nilai_asli ?? row.nilai_asli ?? '0') : (row.nilai_asli ?? '0'));
        
        const akhir = (harian * 0.4) + (tugas * 0.2) + (ujian * 0.4);
        const nilai_katrol = Math.round(akhir);
        
        const updateData: any = {
          nilai_harian: harian,
          nilai_tugas: tugas,
          nilai_katrol
        };
        if (isCustomJawabanBenar) {
          updateData.nilai_asli = ujian;
        }
        
        return updateDoc(doc(db, 'nilai', row.id), updateData);
      });

      await Promise.all(promises);
      if (user?.role === 'Guru' || user?.role === 'Pengawas') {
        api.call('add_activity_log', {
          id_user: user.id || user.username,
          nama_user: user.nama || user.username,
          role: user.role,
          aktivitas: `Memproses massal katrol/nilai akhir untuk ${filteredData.length} siswa`
        });
      }
      toast('Berhasil memproses semua nilai akhir', 'success');
    } catch (err: any) {
      toast('Gagal memproses nilai: ' + err.message, 'error');
    }
  };

  const handleEdit = (row: any) => {
    setEditingData(row);
    setModalOpen(true);
  };
  
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [kunciModalUjian, setKunciModalUjian] = useState<any>(null);
  const [tempKunci, setTempKunci] = useState<Record<number, string>>({});
  const [tempBobot, setTempBobot] = useState<Record<number, number>>({});
  const [tempTipeSoal, setTempTipeSoal] = useState<Record<number, QuestionType>>({});
  const [selectedKelasId, setSelectedKelasId] = useState<string>('');
  const [tempKunciKelas, setTempKunciKelas] = useState<Record<string, Record<number, string>>>({});
  const [tempBobotKelas, setTempBobotKelas] = useState<Record<string, Record<number, number>>>({});
  const [tempTipeSoalKelas, setTempTipeSoalKelas] = useState<Record<string, Record<number, QuestionType>>>({});

  const handleEditKunci = (row: any) => {
    setKunciModalUjian(row);
    setTempKunci(row.kunci_jawaban || {});
    setTempBobot(row.bobot_jawaban || {});
    setTempTipeSoal(row.tipe_soal || {});
    
    if (row.id_kelas === 'ALL') {
      const eligible = Object.keys(row.link_soal_kelas || {}).filter(kId => row.link_soal_kelas[kId]);
      setSelectedKelasId(eligible[0] || '');
      setTempKunciKelas(row.kunci_jawaban_kelas || {});
      setTempBobotKelas(row.bobot_jawaban_kelas || {});
      setTempTipeSoalKelas(row.tipe_soal_kelas || {});
    } else {
      setSelectedKelasId('');
      setTempKunciKelas({});
      setTempBobotKelas({});
      setTempTipeSoalKelas({});
    }
  };

  const getActiveTipeSoal = (num: number): QuestionType => {
    if (kunciModalUjian?.id_kelas === 'ALL') {
      if (!selectedKelasId) return 'PG';
      return tempTipeSoalKelas[selectedKelasId]?.[num] === 'PG_KOMPLEK' ? 'PG_KOMPLEK' : 'PG';
    }
    return tempTipeSoal[num] === 'PG_KOMPLEK' ? 'PG_KOMPLEK' : 'PG';
  };

  const setActiveTipeSoal = (num: number, tipe: QuestionType) => {
    if (kunciModalUjian?.id_kelas === 'ALL') {
      if (!selectedKelasId) return;
      setTempTipeSoalKelas(prev => ({
        ...prev,
        [selectedKelasId]: {
          ...(prev[selectedKelasId] || {}),
          [num]: tipe
        }
      }));
      setTempKunciKelas(prev => {
        const currentVal = prev[selectedKelasId]?.[num] || '';
        const normalized = normalizeKeyForType(currentVal, tipe);
        return {
          ...prev,
          [selectedKelasId]: {
            ...(prev[selectedKelasId] || {}),
            [num]: normalized
          }
        };
      });
    } else {
      setTempTipeSoal(prev => ({ ...prev, [num]: tipe }));
      setTempKunci(prev => ({
        ...prev,
        [num]: normalizeKeyForType(prev[num], tipe)
      }));
    }
  };

  const getActiveKunci = (num: number) => {
    if (kunciModalUjian?.id_kelas === 'ALL') {
      if (!selectedKelasId) return '';
      return tempKunciKelas[selectedKelasId]?.[num] || '';
    }
    return tempKunci[num] || '';
  };

  const setActiveKunci = (num: number, val: string) => {
    if (kunciModalUjian?.id_kelas === 'ALL') {
      if (!selectedKelasId) return;
      setTempKunciKelas(prev => ({
        ...prev,
        [selectedKelasId]: {
          ...(prev[selectedKelasId] || {}),
          [num]: val
        }
      }));
    } else {
      setTempKunci(prev => ({ ...prev, [num]: val }));
    }
  };

  const toggleActiveComplexKunci = (num: number, opt: string) => {
    const current = getActiveKunci(num);
    const nextVal = toggleComplexOption(current, opt);
    setActiveKunci(num, nextVal);
  };

  const getActiveBobot = (num: number) => {
    if (kunciModalUjian?.id_kelas === 'ALL') {
      if (!selectedKelasId) return '';
      return tempBobotKelas[selectedKelasId]?.[num]?.toString() || '';
    }
    return tempBobot[num]?.toString() || '';
  };

  const setActiveBobot = (num: number, val: string) => {
    if (kunciModalUjian?.id_kelas === 'ALL') {
      if (!selectedKelasId) return;
      setTempBobotKelas(prev => {
        const classBobot = { ...(prev[selectedKelasId] || {}) };
        if (val === '') {
          delete classBobot[num];
        } else {
          classBobot[num] = Number(val);
        }
        return {
          ...prev,
          [selectedKelasId]: classBobot
        };
      });
    } else {
      setTempBobot(prev => {
        const updated = { ...prev };
        if (val === '') {
          delete updated[num];
        } else {
          updated[num] = Number(val);
        }
        return updated;
      });
    }
  };

  const handleSaveKunci = async () => {
    if (!kunciModalUjian) return;
    try {
      const ref = doc(db, 'ujian', kunciModalUjian.id);
      const updates: any = {};
      
      if (kunciModalUjian.id_kelas === 'ALL') {
        updates.kunci_jawaban_kelas = tempKunciKelas;
        updates.bobot_jawaban_kelas = tempBobotKelas;
        updates.tipe_soal_kelas = tempTipeSoalKelas;
      } else {
        updates.kunci_jawaban = tempKunci;
        updates.bobot_jawaban = tempBobot;
        updates.tipe_soal = tempTipeSoal;
      }
      
      await updateDoc(ref, updates);
      toast('Kunci jawaban & jenis soal berhasil disimpan', 'success');
      setKunciModalUjian(null);
    } catch(err: any) {
      toast('Gagal menyimpan kunci: ' + err.message, 'error');
    }
  };

  const handleDelete = async (row: any) => {
    setDeleteTarget(row);
  };

  const confirmDelete = async () => {
    if(!deleteTarget) return;
    try {
      if (deleteTarget.type === 'kosongkan_data') {
         for (const row of filteredData) {
            await deleteDoc(doc(db, getColName(), row.id));
         }
         toast('Semua data berhasil dikosongkan', 'success');
      } else if (deleteTarget.type === 'reset_semua') {
         for (const row of filteredData) {
             await deleteDoc(doc(db, 'progres', row.id));
             const qs = await getDocs(query(collection(db, 'nilai'), where('id_siswa', '==', row.id_siswa), where('id_ujian', '==', row.id_ujian)));
             for (const d of qs.docs) {
                 await deleteDoc(doc(db, 'nilai', d.id));
             }
         }
         toast('Semua peserta berhasil direset', 'success');
      } else if (deleteTarget.type === 'selesai_paksa') {
         const res = await api.call('force_submit_peserta', {
           progres_id: deleteTarget.id,
           id_ujian: deleteTarget.id_ujian,
           id_siswa: deleteTarget.id_siswa,
         });
         if (!res.success) throw new Error(res.message);
         if (!realTimeRefresh) {
           const refreshed = await api.call('get_progres', {});
           if (refreshed.success) setData(refreshed.data || []);
         }
         if (user) {
           api.call('add_activity_log', {
             id_user: user.id || user.username,
             nama_user: user.nama || user.username,
             role: user.role,
             aktivitas: `Menyelesaikan paksa ujian siswa ID: ${deleteTarget.id_siswa} (jawaban tersimpan ke Nilai Akhir)`,
           });
         }
         toast('Peserta dipaksa selesai — semua jawaban tersimpan & terkirim ke Nilai Akhir', 'success');
      } else if (deleteTarget.type === 'buka_akses') {
         const res = await api.call('buka_akses_ujian', {
           progres_id: deleteTarget.id,
           id_ujian: deleteTarget.id_ujian,
           id_siswa: deleteTarget.id_siswa,
         });
         if (!res.success) throw new Error(res.message);
         if (!realTimeRefresh) {
           const refreshed = await api.call('get_progres', {});
           if (refreshed.success) setData(refreshed.data || []);
         }
         if (user) {
           api.call('add_activity_log', {
             id_user: user.id || user.username,
             nama_user: user.nama || user.username,
             role: user.role,
             aktivitas: `Membuka kembali akses ujian siswa ID: ${deleteTarget.id_siswa} (seluruh jawaban sebelumnya tetap tersimpan)`,
           });
         }
         toast('Akses ujian berhasil dibuka kembali — jawaban siswa sebelumnya tetap tersimpan', 'success');
      } else if (menu === 'monitor') {
         await deleteDoc(doc(db, 'progres', deleteTarget.id));
         const qs = await getDocs(query(collection(db, 'nilai'), where('id_siswa', '==', deleteTarget.id_siswa), where('id_ujian', '==', deleteTarget.id_ujian)));
         for (const d of qs.docs) {
             await deleteDoc(doc(db, 'nilai', d.id));
         }
         toast('Siswa berhasil direset dan dapat mengerjakan ulang ujian', 'success');
      } else {
         await deleteDoc(doc(db, getColName(), deleteTarget.id));
         toast('Data terhapus', 'success');
      }
    } catch (e: any) {
      toast('Gagal memproses: ' + e.message, 'error');
    }
    setDeleteTarget(null);
  };

  const handleDownloadTemplate = () => {
    let csvContent = "";
    if (menu === 'data_guru') {
      csvContent = "nama,username,password,nip,mengajar\nBudi Santoso,budis,123456,19800101,B.Indo:10A;Matematika:10B\nJohn Doe,johndoe,123456,19800102,Fisika:10A";
    } else if (menu === 'data_siswa') {
      csvContent = "nama,username,password,nis,id_kelas\nSiswa Ahmad,ahmad,123456,1001,X MIPA 1";
    }
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `template_${menu}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleUploadClick = () => {
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.csv,.xlsx,.xls';
    fileInput.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (file) {
        toast(`Mengimpor data dari ${file.name}...`, 'success');
        try {
            const reader = new FileReader();
            reader.onload = async (evt) => {
              const arrayBuffer = evt.target?.result as ArrayBuffer;
              const dataBuffer = new Uint8Array(arrayBuffer);
              const wb = XLSX.read(dataBuffer, { type: 'array' });
              const wsname = wb.SheetNames[0];
              const ws = wb.Sheets[wsname];
              const jsonData = XLSX.utils.sheet_to_json(ws);
            
            let count = 0;
            const colName = getColName();
            
            for (const rawRow of jsonData as any[]) {
               // Normalize keys
               const row: any = {};
               for (const key in rawRow) {
                 row[key.trim().toLowerCase()] = rawRow[key];
               }
               
               const id = Math.random().toString(36).substr(2, 9);
               const toSave: any = { id };
               
               if (menu === 'data_guru') {
                 toSave.nama = String(row.nama ?? '').trim();
                 toSave.username = String(row.username ?? '').trim();
                 toSave.password = String(row.password ?? '123456').trim();
                 toSave.nip = String(row.nip ?? '').trim();
                 
                 const mengajarStr = String(row.mengajar ?? '').trim();
                 const mengajarArr: any[] = [];
                 if (mengajarStr && mengajarStr !== '') {
                    const pairs = mengajarStr.split(';');
                    for (const p of pairs) {
                       const parts = p.split(':');
                       if (parts.length >= 2) {
                          mengajarArr.push({ id_mapel: parts[0].trim(), id_kelas: parts[1].trim() });
                       }
                    }
                 }
                 toSave.mengajar = mengajarArr;
               } else if (menu === 'data_siswa') {
                 toSave.nama = String(row.nama ?? '').trim();
                 toSave.username = String(row.username ?? '').trim();
                 toSave.password = String(row.password ?? '123456').trim();
                 toSave.nis = String(row.nis ?? '').trim();
                 toSave.id_kelas = String(row.id_kelas ?? row['id kelas'] ?? row.kelas ?? '').trim();
               }
               
               if (toSave.nama && toSave.username) {
                  await setDoc(doc(db, colName, id), toSave);
                  count++;
               }
            }
            
            toast(`Berhasil mengimpor ${count} data ${title}.`, 'success');
          };
          reader.readAsArrayBuffer(file);
        } catch (err: any) {
          toast('Gagal mengimpor file: ' + err.message, 'error');
        }
      }
    };
    fileInput.click();
  };

  const filteredData = data.filter((row: any) => {
    if (user?.role === 'Pengawas' && user.mengajar && Array.isArray(user.mengajar)) {
      const allowedKelas = user.mengajar.map((m:any) => m.id_kelas);
      const allowedMapel = user.mengajar.map((m:any) => m.id_mapel);
      
      const isAllKelas = allowedKelas.includes('ALL');
      const isAllMapel = allowedMapel.includes('ALL');

      if (!isAllKelas) {
        if (['rekap', 'katrol', 'monitor', 'koreksi'].includes(menu)) {
           const siswa = siswaList.find(s => s.id === row.id_siswa);
           if (!siswa || !allowedKelas.includes(siswa.id_kelas)) return false;
        } else if (row.id_kelas && !allowedKelas.includes(row.id_kelas)) {
           return false;
        }
      }
      
      if (!isAllMapel) {
         if (['rekap', 'katrol', 'monitor', 'koreksi'].includes(menu)) {
            const ujian = ujianList.find(u => u.id === row.id_ujian);
            if (!ujian || !allowedMapel.includes(ujian.id_mapel)) return false;
         } else if (row.id_mapel && !allowedMapel.includes(row.id_mapel)) {
            return false;
         }
      }
    }

    if ((menu === 'data_cp' || menu === 'input_cp') && filterMapel && row.id_mapel !== filterMapel) return false;
    if ((menu === 'data_cp' || menu === 'input_cp') && filterKelas && row.id_kelas !== filterKelas) return false;
    
    if (['rekap', 'katrol', 'monitor', 'koreksi'].includes(menu)) {
      if (filterKelas) {
        const siswa = siswaList.find(s => s.id === row.id_siswa);
        if (siswa && siswa.id_kelas !== filterKelas) return false;
      }
      if (filterMapel) {
        const ujian = ujianList.find(u => u.id === row.id_ujian);
        if (ujian && ujian.id_mapel !== filterMapel) return false;
      }
    }

    if (menu === 'ujian') {
      if (filterMapel && row.id_mapel !== filterMapel && row.id_mapel !== 'ALL') return false;
      if (filterKelas && row.id_kelas !== filterKelas && row.id_kelas !== 'ALL') return false;
    }

    if (menu === 'data_siswa') {
      if (filterKelas && row.id_kelas !== filterKelas) return false;
    }

    if (menu === 'log_aktivitas') {
      if (logNamaFilter && typeof row.nama_user === 'string' && !row.nama_user.toLowerCase().includes(logNamaFilter.toLowerCase())) {
        return false;
      }
      if (logDateStart || logDateEnd) {
        if (!row.timestamp) return false;
        const rowDate = new Date(row.timestamp);
        rowDate.setHours(0, 0, 0, 0);
        
        if (logDateStart) {
          const start = new Date(logDateStart);
          start.setHours(0, 0, 0, 0);
          if (rowDate < start) return false;
        }
        if (logDateEnd) {
          const end = new Date(logDateEnd);
          end.setHours(0, 0, 0, 0);
          if (rowDate > end) return false;
        }
      }
    }

    if (searchQuery) {
      const searchableStr = Object.values(row).join(' ').toLowerCase();
      if (!searchableStr.includes(searchQuery.toLowerCase())) return false;
    }
    return true;
  });

  const handleExportData = () => {
    let headers = [...schema];
    if (menu === 'rekap' || menu === 'katrol') {
      headers = ['id_siswa', 'nama_siswa', 'id_ujian', 'judul_ujian', 'nama_mapel', 'nilai_asli', 'nilai_harian', 'nilai_tugas', 'nilai_katrol', 'status', 'status_koreksi'];
    }

    let csvContent = headers.join(',') + '\n';
    filteredData.forEach(row => {
      if (menu === 'rekap' || menu === 'katrol') {
        const studentName = siswaList.find(s => s.id === row.id_siswa)?.nama || row.id_siswa || '';
        const exam = ujianList.find(u => u.id === row.id_ujian);
        const examTitle = exam?.judul || row.id_ujian || '';
        const mapel = exam ? mapelList.find(m => m.id === exam.id_mapel) : null;
        const mapelName = mapel?.nama || exam?.id_mapel || '';

        const rowValues = [
          row.id_siswa || '',
          studentName,
          row.id_ujian || '',
          examTitle,
          mapelName,
          row.nilai_asli !== undefined ? row.nilai_asli : '',
          row.nilai_harian !== undefined ? row.nilai_harian : '',
          row.nilai_tugas !== undefined ? row.nilai_tugas : '',
          row.nilai_katrol !== undefined ? row.nilai_katrol : '',
          row.status || '',
          row.status_koreksi || ''
        ];
        csvContent += rowValues.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',') + '\n';
      } else {
        csvContent += schema.map(c => `"${String(row[c] || '').replace(/"/g, '""')}"`).join(',') + '\n';
      }
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `export_${menu}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderFieldContent = (row: any, c: string) => {
    if (c === 'nilai_harian' || c === 'nilai_tugas') {
      return (user?.role === 'Guru' || user?.role === 'Pengawas') ? (
        <input 
          type="number"
          className="bg-white border border-slate-200 text-slate-700 w-24 sm:w-20 px-2.5 py-2 sm:py-1.5 rounded-lg text-sm outline-none focus:border-violet-500 transition-colors"
          placeholder="0"
          value={inlineValues[row.id]?.[c] ?? row[c] ?? ''}
          onChange={(e) => {
            setInlineValues(prev => ({
              ...prev,
              [row.id]: {
                ...(prev[row.id] || {}),
                [c]: e.target.value
              }
            }))
          }}
        />
      ) : (
        <span className="font-medium text-slate-700">{row[c] ?? 0}</span>
      );
    }

    if (c === 'mengajar') {
      return (
        <div className="flex flex-col gap-1 my-1">
          {Array.isArray(row[c]) && row[c].length > 0 ? row[c].map((m: any, idx: number) => {
            const kelasName = m.id_kelas === 'ALL' ? 'Semua Kelas' : (kelasList.find(k => k.id === m.id_kelas)?.nama || m.id_kelas);
            const mapelName = m.id_mapel === 'ALL' ? 'Semua Mapel' : (mapelList.find(mpl => mpl.id === m.id_mapel)?.nama || m.id_mapel);
            return (
              <div key={idx} className="bg-slate-100 text-slate-600 px-2.5 py-1 rounded text-[10px] uppercase font-semibold tracking-wider flex items-center justify-between gap-3">
                <span className="truncate max-w-[120px] text-violet-600 font-bold" title={kelasName}>{kelasName}</span>
                <span className="truncate max-w-[150px]" title={mapelName}>{mapelName}</span>
              </div>
            );
          }) : <span className="text-slate-400 italic font-medium text-xs">Belum diatur</span>}
        </div>
      );
    }

    if (c === 'status' || c.includes('status')) {
      return (
        <div className="flex flex-col items-start gap-1">
          <span 
            onClick={async () => {
              if (menu === 'ujian' && c === 'status') {
                try {
                  const newStatus = String(row[c]).toLowerCase() === 'aktif' ? 'Non-Aktif' : 'Aktif';
                  const ref = doc(db, getColName(), row.id);
                  await updateDoc(ref, { status: newStatus });
                  if (user) {
                    api.call('add_activity_log', {
                      id_user: user.id || user.username,
                      nama_user: user.nama || user.username,
                      role: user.role,
                      aktivitas: `Mengubah status ujian ${row.judul || row.id} menjadi ${newStatus}`
                    });
                  }
                  toast(`Status diubah menjadi ${newStatus}`, 'success');
                } catch (err: any) {
                  toast('Gagal mengubah status: ' + err.message, 'error');
                }
              }
            }}
            className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider inline-block ${menu === 'ujian' && c === 'status' ? 'cursor-pointer hover:opacity-80 transition-opacity' : ''} ${
            String(row[c]).toLowerCase() === 'dipaksa selesai' ? 'bg-rose-500/10 text-rose-600 border border-rose-500/25' :
            String(row[c]).toLowerCase() === 'aktif' || String(row[c]).toLowerCase() === 'selesai' || String(row[c]).toLowerCase() === 'sudah dikoreksi' ? 'bg-green-500/10 text-green-600 border border-green-500/20' :
            String(row[c]).toLowerCase() === 'mengerjakan' || String(row[c]).toLowerCase() === 'sedang mengerjakan' ? 'bg-amber-500/10 text-amber-600 border border-amber-500/25' :
            'bg-slate-100 text-slate-500 border border-slate-200'
          }`}>
            {String(row[c] ?? '-')}
          </span>
          {menu === 'monitor' && c === 'status' && (row.terindikasi_curang || row.alasan_selesai === 'Terindikasi Curang') && (
            <span className="text-[10px] font-semibold text-rose-600">
              Terindikasi Curang
            </span>
          )}
          {menu === 'monitor' && c === 'status' && !row.terindikasi_curang && row.alasan_selesai !== 'Terindikasi Curang' && row.force_submit && String(row[c]).toLowerCase() !== 'dipaksa selesai' && (
            <span className="text-[10px] font-semibold text-rose-500">
              Diselesaikan Paksa
            </span>
          )}
        </div>
      );
    }

    if (c === 'terjawab' && row.total_soal) {
      return (
        <div className="flex flex-col gap-1.5 w-full sm:w-32">
          <div className="flex justify-between text-[10px] font-bold text-slate-500">
            <span>{row.terjawab}</span>
            <span>{row.total_soal}</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
            <div className="bg-violet-500 h-1.5 rounded-full smooth-transition" style={{ width: `${(Number(row.terjawab) / Number(row.total_soal)) * 100}%` }}></div>
          </div>
        </div>
      );
    }

    if (c === 'id_kelas') {
      return (
        <span className="font-medium text-slate-700 break-words">
          {row[c] === 'ALL' ? 'Semua Kelas' : (kelasList.find(k => k.id === row[c])?.nama || row[c])}
        </span>
      );
    }

    if (c === 'id_mapel') {
      return (
        <span className="font-medium text-slate-700 break-words">
          {row[c] === 'ALL' ? 'Semua Mapel' : (mapelList.find(m => m.id === row[c])?.nama || row[c])}
        </span>
      );
    }

    if (c === 'id_siswa') {
      return (
        <span className="font-medium text-slate-700 break-words">
          {siswaList.find(s => s.id === row[c])?.nama || row[c]}
        </span>
      );
    }

    if (c === 'id_ujian') {
      return (
        <span className="font-medium text-slate-700 break-words">
          {ujianList.find(u => u.id === row[c])?.judul || row[c]}
        </span>
      );
    }

    if (c === 'nilai_asli') {
      if (settings?.tampilkan_jawaban_benar === true && (user?.role === 'Guru' || user?.role === 'Pengawas' || user?.role === 'Admin')) {
        const ujk = ujianList.find(u => u.id === row.id_ujian);
        const totalPG = ujk ? Number(ujk.jml_soal) || 0 : 0;
        let displayBenar = row.benar_pg;
        if (displayBenar === undefined || displayBenar === null) {
          if (row.nilai_pg !== undefined && totalPG > 0) {
            displayBenar = Math.round((Number(row.nilai_pg) / 100) * totalPG);
          } else {
            displayBenar = 0;
          }
        }
        return (
          <div className="flex flex-col gap-1.5 items-start">
            <span className="text-xs font-bold px-2 py-1 bg-emerald-50 text-emerald-700 rounded border border-emerald-100 flex items-center gap-1 font-mono">
              {displayBenar} / {totalPG || '—'} BENAR
            </span>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="text-[10px] text-slate-400 font-bold uppercase">Nilai:</span>
              <input 
                type="number"
                min="0"
                max="100"
                className="bg-white border border-slate-200 text-slate-700 w-20 sm:w-16 px-2 py-1.5 sm:py-1 rounded-lg text-xs outline-none focus:border-violet-500 transition-colors font-bold font-mono"
                placeholder="0"
                value={inlineValues[row.id]?.nilai_asli ?? row.nilai_asli ?? ''}
                onChange={(e) => {
                  setInlineValues(prev => ({
                    ...prev,
                    [row.id]: {
                      ...(prev[row.id] || {}),
                      nilai_asli: e.target.value
                    }
                  }))
                }}
              />
            </div>
          </div>
        );
      }

      const ujk = ujianList.find(u => u.id === row.id_ujian);
      const hasKkm = ujk && ujk.nilai_kkm !== undefined && ujk.nilai_kkm !== null && ujk.nilai_kkm !== '';
      const cVal = Number(row[c]);
      const isPass = hasKkm && cVal >= Number(ujk.nilai_kkm);
      const hasScore = row[c] !== undefined && row[c] !== null && row[c] !== '';

      return (
        <div className="flex flex-col gap-1 items-start">
          <span className={`font-bold ${hasScore ? 'px-2 py-1 bg-slate-100 rounded text-slate-800' : 'text-slate-400 italic'}`}>
            {hasScore ? row[c] : 'Belum Ada'}
          </span>
          {hasKkm && (
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${!hasScore ? 'bg-slate-100 text-slate-500' : isPass ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
              KKTP: {ujk.nilai_kkm} {hasScore ? (isPass ? '(Lulus)' : '(Remedial)') : ''}
            </span>
          )}
        </div>
      );
    }

    if (c === 'nilai_katrol') {
      const ujk = ujianList.find(u => u.id === row.id_ujian);
      const hasKkm = ujk && ujk.nilai_kkm !== undefined && ujk.nilai_kkm !== null && ujk.nilai_kkm !== '';
      const cVal = Number(row[c]);
      const isPass = hasKkm && cVal >= Number(ujk.nilai_kkm);
      const hasScore = row[c] !== undefined && row[c] !== null && row[c] !== '';

      return (
        <div className="flex flex-col gap-1 items-start">
          <span className={`font-bold ${hasScore ? 'px-2 py-1 bg-slate-100 rounded text-slate-800' : 'text-slate-400 italic'}`}>
            {hasScore ? row[c] : 'Belum Ada'}
          </span>
          {hasKkm && (
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${!hasScore ? 'bg-slate-100 text-slate-500' : isPass ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
              KKTP: {ujk.nilai_kkm} {hasScore ? (isPass ? '(Lulus)' : '(Remedial)') : ''}
            </span>
          )}
        </div>
      );
    }

    if (c === 'timestamp' && typeof row[c] === 'number') {
      return (
        <span className="font-medium text-slate-700">
          {(() => {
            try {
              return new Date(row[c]).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
            } catch {
              return new Date(row[c]).toLocaleString();
            }
          })()}
        </span>
      );
    }

    const rawStr = row[c] === undefined || row[c] === null || row[c] === '' ? '-' : String(row[c]);
    return (
      <span className="break-words text-slate-700">
        {rawStr.length > 80 ? rawStr.substring(0, 80) + '...' : rawStr}
      </span>
    );
  };

  const renderRowActions = (row: any, mobile = false) => {
    if (menu === 'log_aktivitas') return null;
    const btnBase = mobile
      ? 'px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold btn-touch transition-colors inline-flex items-center justify-center'
      : 'text-xs font-medium btn-touch transition-colors';

    return (
      <div className={mobile ? 'flex flex-wrap gap-2 pt-3 border-t border-slate-100 mt-3' : 'flex items-center justify-end gap-2'}>
        {menu === 'ujian' && (
          <button
            type="button"
            onClick={() => handleEditKunci(row)}
            className={mobile ? `${btnBase} bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 flex-1` : 'text-emerald-600 hover:text-emerald-500 text-xs font-semibold mr-2 btn-touch'}
          >
            Set Kunci
          </button>
        )}

        {(menu === 'rekap' || menu === 'katrol') ? (
          (user?.role === 'Guru' || user?.role === 'Pengawas') ? (
            <button
              type="button"
              onClick={() => handleProsesKatrol(row)}
              className={mobile ? `${btnBase} bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 flex-1` : 'text-violet-600 bg-violet-50 hover:bg-violet-100 px-3 py-1.5 rounded-lg text-xs font-semibold mr-2 btn-touch transition-colors'}
            >
              Proses
            </button>
          ) : null
        ) : menu === 'monitor' ? null : (
          <button
            type="button"
            onClick={() => handleEdit(row)}
            className={mobile ? `${btnBase} bg-violet-50 text-violet-700 border border-violet-200 hover:bg-violet-100 flex-1` : 'text-violet-600 hover:text-violet-500 text-xs font-semibold mr-2 btn-touch'}
          >
            Edit
          </button>
        )}

        {menu === 'monitor' ? (
          <>
            {row.status === 'Sedang Mengerjakan' ? (
              <button
                type="button"
                onClick={() => setDeleteTarget({ type: 'selesai_paksa', id: row.id, id_ujian: row.id_ujian, id_siswa: row.id_siswa })}
                className={mobile ? `${btnBase} bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 flex-1` : 'text-red-600 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg text-xs font-semibold btn-touch transition-colors'}
              >
                Selesai Paksa
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setDeleteTarget({ type: 'buka_akses', id: row.id, id_ujian: row.id_ujian, id_siswa: row.id_siswa })}
                className={mobile ? `${btnBase} bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 flex-1` : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-semibold btn-touch transition-colors'}
              >
                Buka Akses Ujian
              </button>
            )}
            <button
              type="button"
              onClick={() => handleDelete(row)}
              className={mobile ? `${btnBase} bg-orange-50 text-orange-600 border border-orange-200 hover:bg-orange-100 flex-1` : 'text-orange-500 bg-orange-50 hover:bg-orange-100 px-3 py-1.5 rounded-lg text-xs font-semibold btn-touch transition-colors'}
            >
              Reset Peserta
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => handleDelete(row)}
            className={mobile ? `${btnBase} bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100` : 'text-red-500 hover:text-red-400 text-xs font-semibold btn-touch'}
          >
            Hapus
          </button>
        )}
      </div>
    );
  };

  const getFieldLabel = (c: string) =>
    c === 'nilai_katrol' ? 'NILAI AKHIR' : c === 'nilai_kkm' ? 'NILAI KKTP' : c.replace(/_/g, ' ');

  const showFilterBar =
    menu === 'data_guru' ||
    menu === 'data_siswa' ||
    ['data_cp', 'input_cp', 'rekap', 'katrol', 'monitor', 'ujian', 'koreksi'].includes(menu) ||
    menu === 'log_aktivitas';

  return (
    <div className="flex flex-col gap-4 sm:gap-6 h-full max-w-7xl mx-auto w-full">
      
      <GenericModal 
        isOpen={modalOpen} 
        onClose={() => setModalOpen(false)} 
        schema={schema} 
        initialData={editingData} 
        colName={getColName()} 
      />

      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 w-full max-w-sm shadow-2xl relative text-center max-h-[90dvh] overflow-y-auto">
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-2">
              {deleteTarget.type === 'kosongkan_data'
                ? 'Konfirmasi Kosongkan Data'
                : deleteTarget.type === 'reset_semua'
                  ? 'Konfirmasi Reset Semua'
                  : deleteTarget.type === 'selesai_paksa'
                    ? 'Selesai Paksa'
                    : deleteTarget.type === 'buka_akses'
                      ? 'Buka Akses Ujian'
                      : menu === 'monitor'
                        ? 'Konfirmasi Reset'
                        : 'Konfirmasi Hapus'}
            </h3>
            <p className="text-sm text-slate-500 mb-6">
              {deleteTarget.type === 'kosongkan_data'
                ? 'Yakin ingin mengosongkan seluruh data pada tabel ini? Aksi ini tidak dapat dikembalikan.'
                : deleteTarget.type === 'reset_semua'
                  ? 'Yakin ingin mereset seluruh ujian siswa di tabel ini? Aksi ini tidak dapat dikembalikan.'
                  : deleteTarget.type === 'selesai_paksa'
                    ? 'Yakin ingin menyelesaikan ujian peserta ini secara paksa? Status akan berubah menjadi Dipaksa Selesai dan semua jawaban tersimpan langsung dikirim ke Nilai Akhir.'
                    : deleteTarget.type === 'buka_akses'
                      ? 'Yakin ingin membuka kembali akses ujian siswa ini? Siswa dapat langsung melanjutkan pengerjaan tanpa mengulang dari awal, dan seluruh jawaban sebelumnya tetap tersimpan.'
                      : menu === 'monitor'
                        ? 'Yakin ingin mereset ujian siswa ini dari awal?'
                        : 'Yakin ingin menghapus data ini?'}
            </p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteTarget(null)} className="flex-1 bg-slate-100 py-3 min-h-[44px] rounded-full hover:bg-slate-200 font-semibold text-slate-700 btn-touch">Batal</button>
              <button onClick={confirmDelete} className={`flex-1 ${deleteTarget.type === 'buka_akses' ? 'bg-emerald-600 hover:bg-emerald-700' : deleteTarget.type === 'reset_semua' ? 'bg-orange-600 hover:bg-orange-700' : 'bg-red-600 hover:bg-red-700'} py-3 min-h-[44px] rounded-full text-white font-semibold btn-touch shadow-lg`}>
                {deleteTarget.type === 'kosongkan_data'
                  ? 'Kosongkan'
                  : deleteTarget.type === 'reset_semua'
                    ? 'Reset Semua'
                    : deleteTarget.type === 'selesai_paksa'
                      ? 'Selesai Paksa'
                      : deleteTarget.type === 'buka_akses'
                        ? 'Buka Akses'
                        : menu === 'monitor'
                          ? 'Reset'
                          : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header & Responsive Toolbar */}
      <div className="flex flex-col gap-3.5 bg-white border border-slate-200 p-4 sm:p-5 rounded-3xl sm:rounded-[2rem]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-violet-500/10 text-violet-500 border border-violet-500/20 rounded-xl flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight truncate">{title}</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">Kelola data {title.toLowerCase()} pada sistem</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!['rekap', 'katrol', 'monitor', 'koreksi', 'log_aktivitas'].includes(menu) && (
              <button
                onClick={handleAdd}
                aria-label={`Tambah ${title}`}
                className="bg-violet-600 hover:bg-violet-700 text-white h-11 px-3.5 sm:w-11 sm:px-0 rounded-full flex items-center justify-center shrink-0 btn-touch shadow-[0_4px_15px_rgba(139,92,246,0.3)] gap-1.5 text-xs font-bold"
              >
                <Plus className="w-5 h-5" />
                <span className="sm:hidden">Tambah</span>
              </button>
            )}
          </div>
        </div>

        {/* Search + Accessible Filters/Actions across ALL screen sizes */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 w-full">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input 
              type="text" 
              placeholder="Pencarian..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 pl-10 pr-4 py-2.5 min-h-[44px] rounded-full text-sm text-slate-800 outline-none focus:border-violet-500"
            />
          </div>

          {showFilterBar && (
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              {(menu === 'data_guru' || menu === 'data_siswa') && (
                <>
                  <button
                    onClick={handleDownloadTemplate}
                    className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 min-h-[42px] px-3.5 rounded-full flex items-center justify-center shrink-0 btn-touch shadow-sm text-xs font-semibold gap-1.5 flex-1 sm:flex-initial"
                  >
                    <Download className="w-4 h-4" /> Template {title.split(' ')[1]}
                  </button>
                  <button
                    onClick={handleUploadClick}
                    className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 min-h-[42px] px-3.5 rounded-full flex items-center justify-center shrink-0 btn-touch shadow-sm text-xs font-semibold gap-1.5 flex-1 sm:flex-initial"
                  >
                    <Upload className="w-4 h-4" /> Upload Excel
                  </button>
                </>
              )}

              {['data_cp', 'input_cp', 'rekap', 'katrol', 'monitor', 'ujian', 'data_siswa', 'koreksi'].includes(menu) && (
                <>
                  {menu === 'monitor' && user?.role === 'Admin' && (
                    <div className="flex items-center gap-2 border border-slate-200 rounded-full px-3 py-1 bg-slate-50 min-h-[42px]">
                      <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Real-time</span>
                      <button
                        onClick={() => {
                          const next = !realTimeRefresh;
                          setRealTimeRefresh(next);
                          try {
                            window.localStorage.setItem('realtime_refresh_monitor', String(next));
                          } catch {
                            // Ignore storage quota/privacy mode failures
                          }
                        }}
                        aria-label="Toggle Real-time"
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${realTimeRefresh ? 'bg-violet-600' : 'bg-slate-300'}`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${realTimeRefresh ? 'translate-x-4' : 'translate-x-0'}`}
                        />
                      </button>
                    </div>
                  )}

                  {menu === 'monitor' && !realTimeRefresh && (
                    <button
                      onClick={async () => {
                        setLoading(true);
                        try {
                          const res = await api.call('get_progres', {});
                          setData(res.data || []);
                          toast('Data berhasil diperbarui', 'success');
                        } catch(err) {
                          toast('Gagal memuat data', 'error');
                        } finally {
                          setLoading(false);
                        }
                      }}
                      disabled={loading}
                      className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 min-h-[42px] px-3.5 rounded-full flex items-center justify-center shrink-0 btn-touch shadow-sm text-xs font-semibold gap-1.5"
                      title="Sinkronisasi Data Secara Manual"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-violet-500' : ''}`} />
                      Refresh
                    </button>
                  )}

                  {(menu === 'data_cp' || (menu === 'input_cp' && user?.role !== 'Pengawas') || ['rekap', 'katrol', 'monitor', 'ujian', 'koreksi'].includes(menu)) && (
                    <select
                      aria-label="Filter Mata Pelajaran"
                      value={filterMapel}
                      onChange={(e) => setFilterMapel(e.target.value)}
                      className="bg-white border border-slate-200 text-slate-700 min-h-[42px] px-3.5 rounded-full outline-none text-xs font-semibold focus:border-violet-500 flex-1 sm:flex-initial sm:w-36"
                    >
                      <option value="">Semua Mapel</option>
                      {mapelList.map(m => <option key={m.id} value={m.id}>{m.nama || m.id}</option>)}
                    </select>
                  )}

                  <select
                    aria-label="Filter Kelas"
                    value={filterKelas}
                    onChange={(e) => setFilterKelas(e.target.value)}
                    className="bg-white border border-slate-200 text-slate-700 min-h-[42px] px-3.5 rounded-full outline-none text-xs font-semibold focus:border-violet-500 flex-1 sm:flex-initial sm:w-36"
                  >
                    <option value="">Semua Kelas</option>
                    {kelasList.map(k => <option key={k.id} value={k.id}>{k.nama || k.id}</option>)}
                  </select>

                  {(menu === 'data_cp' || (menu === 'input_cp' && user?.role !== 'Pengawas') || menu === 'rekap') && (
                    <button
                      onClick={handleExportData}
                      className="bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 min-h-[42px] px-4 rounded-full flex items-center justify-center shrink-0 btn-touch shadow-sm text-xs font-semibold gap-1.5 flex-1 sm:flex-initial"
                    >
                      <Download className="w-4 h-4" /> Export
                    </button>
                  )}
                </>
              )}

              {menu === 'log_aktivitas' && (
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                  <input 
                    type="date"
                    aria-label="Tanggal Mulai"
                    value={logDateStart}
                    onChange={e => setLogDateStart(e.target.value)}
                    className="bg-white border border-slate-200 text-slate-700 min-h-[42px] px-3 rounded-full outline-none text-xs font-semibold focus:border-violet-500 w-full sm:w-36"
                    title="Tanggal Mulai"
                  />
                  <input 
                    type="date"
                    aria-label="Tanggal Akhir"
                    value={logDateEnd}
                    onChange={e => setLogDateEnd(e.target.value)}
                    className="bg-white border border-slate-200 text-slate-700 min-h-[42px] px-3 rounded-full outline-none text-xs font-semibold focus:border-violet-500 w-full sm:w-36"
                    title="Tanggal Akhir"
                  />
                  <input 
                    type="text"
                    aria-label="Filter Nama User"
                    value={logNamaFilter}
                    onChange={e => setLogNamaFilter(e.target.value)}
                    placeholder="Nama Guru / User..."
                    className="col-span-2 bg-white border border-slate-200 text-slate-700 min-h-[42px] px-4 rounded-full outline-none text-xs font-semibold focus:border-violet-500 w-full sm:w-44"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Data Container */}
      <div className="flex-1 bg-white border border-slate-200 rounded-3xl sm:rounded-[2rem] overflow-hidden flex flex-col relative w-full">
        {loading ? (
          <div className="flex-1 flex items-center justify-center py-16 text-slate-500 text-sm font-medium">Memuat data...</div>
        ) : filteredData.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-16 px-4 text-center text-slate-500">
             <Layers className="w-14 h-14 text-slate-300 mb-3" />
             <p className="text-sm font-medium">Data belum tersedia / tidak ada hasil yang cocok</p>
             {!['rekap', 'katrol', 'monitor', 'koreksi', 'log_aktivitas'].includes(menu) && (
               <button onClick={() => setModalOpen(true)} className="mt-4 px-6 py-2.5 min-h-[44px] bg-violet-600 text-sm font-semibold text-white rounded-full btn-touch shadow-[0_4px_15px_rgba(139,92,246,0.3)]">Tambah Data Awal</button>
             )}
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {filteredData.map((row, i) => {
                const primaryKey = schema.includes('nama')
                  ? 'nama'
                  : schema.includes('judul')
                  ? 'judul'
                  : schema.includes('id_siswa')
                  ? 'id_siswa'
                  : schema.includes('nama_user')
                  ? 'nama_user'
                  : schema[0];
                const secondaryCols = schema.filter(c => c !== primaryKey);

                return (
                  <div key={row.id || i} className="p-4 space-y-3 bg-white">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                          {getFieldLabel(primaryKey)}
                        </span>
                        <div className="font-bold text-slate-900 text-sm mt-0.5">
                          {renderFieldContent(row, primaryKey)}
                        </div>
                      </div>
                      {schema.includes('status') && primaryKey !== 'status' && (
                        <div className="shrink-0">
                          {renderFieldContent(row, 'status')}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 pt-2 border-t border-slate-100">
                      {secondaryCols
                        .filter(c => !(c === 'status' && primaryKey !== 'status'))
                        .map(c => {
                          const isWide = ['mengajar', 'capaian_pembelajaran', 'deskripsi', 'pertanyaan', 'aktivitas', 'jawaban_essay', 'file_pdf', 'terjawab'].includes(c);
                          return (
                            <div key={c} className={isWide ? 'col-span-2' : 'min-w-0'}>
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                                {getFieldLabel(c)}
                              </span>
                              <div className="text-xs text-slate-700">
                                {renderFieldContent(row, c)}
                              </div>
                            </div>
                          );
                        })}
                    </div>

                    {renderRowActions(row, true)}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto custom-scrollbar flex-1 w-full relative">
              <table className="w-full text-left text-sm whitespace-nowrap text-slate-700 min-w-[800px]">
                <thead className="bg-slate-50 text-slate-800 border-b border-slate-200 sticky top-0 z-10">
                  <tr>
                    {schema.map(c => (
                      <th key={c} className="px-6 py-4 font-semibold uppercase text-xs tracking-wider text-slate-500">
                        {getFieldLabel(c)}
                      </th>
                    ))}
                    {menu !== 'log_aktivitas' && (
                      <th className="px-6 py-4 font-semibold uppercase text-xs tracking-wider text-slate-500 text-right">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredData.map((row, i) => (
                    <motion.tr 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03 }}
                      key={row.id || i} 
                      className="hover:bg-slate-50 transition-colors group"
                    >
                      {schema.map((c) => (
                        <td key={c} className="px-6 py-4">
                          {renderFieldContent(row, c)}
                        </td>
                      ))}
                      {menu !== 'log_aktivitas' && (
                        <td className="px-6 py-4 text-right">
                          {renderRowActions(row, false)}
                        </td>
                      )}
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {(menu === 'rekap' || menu === 'katrol') && (user?.role === 'Guru' || user?.role === 'Pengawas') && filteredData.length > 0 && !loading && (
          <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end items-center px-4 sm:px-6">
            <button 
              onClick={handleProsesSemua} 
              className="w-full sm:w-auto px-6 py-3 sm:py-2.5 min-h-[44px] bg-violet-600 text-white font-semibold rounded-full hover:bg-violet-700 btn-touch shadow-[0_4px_15px_rgba(139,92,246,0.3)] text-sm flex items-center justify-center gap-2"
            >
              Proses Semua Siswa
            </button>
          </div>
        )}
        {menu === 'monitor' && filteredData.length > 0 && !loading && (
          <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row justify-end items-stretch sm:items-center px-4 sm:px-6 gap-2.5 sm:gap-3">
            {user?.role === 'Admin' && (
              <button 
                onClick={() => setDeleteTarget({ type: 'kosongkan_data' })} 
                className="w-full sm:w-auto px-6 py-3 sm:py-2.5 min-h-[44px] bg-red-600 text-white font-semibold rounded-full hover:bg-red-700 btn-touch shadow-[0_4px_15px_rgba(220,38,38,0.3)] text-sm flex items-center justify-center gap-2"
              >
                Kosongkan Data
              </button>
            )}
            <button 
              onClick={() => setDeleteTarget({ type: 'reset_semua' })} 
              className="w-full sm:w-auto px-6 py-3 sm:py-2.5 min-h-[44px] bg-orange-600 text-white font-semibold rounded-full hover:bg-orange-700 btn-touch shadow-[0_4px_15px_rgba(234,88,12,0.3)] text-sm flex items-center justify-center gap-2"
            >
              Reset Semua Peserta
            </button>
          </div>
        )}
        {user?.role === 'Admin' && ['data_guru', 'data_siswa', 'ujian', 'data_mapel', 'data_kelas', 'rekap'].includes(menu) && filteredData.length > 0 && !loading && (
          <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end items-center px-4 sm:px-6">
            <button 
              onClick={() => setDeleteTarget({ type: 'kosongkan_data' })} 
              className="w-full sm:w-auto px-6 py-3 sm:py-2.5 min-h-[44px] bg-red-600 text-white font-semibold rounded-full hover:bg-red-700 btn-touch shadow-[0_4px_15px_rgba(220,38,38,0.3)] text-sm flex items-center justify-center gap-2"
            >
              Kosongkan Data
            </button>
          </div>
        )}
      </div>

      {kunciModalUjian && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-3xl p-4 sm:p-6 w-full max-w-3xl shadow-2xl relative flex flex-col max-h-[92dvh]">
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-1">Set Kunci Jawaban, Jenis Soal & Bobot</h3>
            <p className="text-xs sm:text-sm text-slate-500 mb-4">
              Ujian: <span className="font-semibold text-slate-800">{kunciModalUjian.judul}</span>
              <span className="block sm:inline sm:ml-2 text-xs text-slate-400">· Pilih PG (1 jawaban) atau PG Komplek (lebih dari 1 jawaban)</span>
            </p>
            
            {kunciModalUjian.id_kelas === 'ALL' && (
              <div className="bg-slate-50 border border-slate-200 p-3.5 sm:p-4 rounded-2xl mb-4">
                <label className="block text-xs font-bold text-violet-600 uppercase tracking-wider mb-2">
                  Pilih Kelas untuk Kunci Jawaban
                </label>
                {(() => {
                  const eligibleClasses = kelasList.filter(kls => kunciModalUjian.link_soal_kelas && kunciModalUjian.link_soal_kelas[kls.id]);
                  if (eligibleClasses.length === 0) {
                    return (
                      <p className="text-xs text-red-500 font-semibold italic">
                        Peringatan: Belum ada kelas yang diisi link soal khusus di input soal ujian! Harap isi minimal satu link soal kelas di detail ujian terlebih dahulu.
                      </p>
                    );
                  }
                  return (
                    <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 items-start sm:items-center">
                      <select
                        className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 min-h-[42px] text-xs font-bold text-slate-800 outline-none cursor-pointer focus:border-violet-500 hover:bg-slate-50 transition-colors w-full sm:w-64"
                        value={selectedKelasId}
                        onChange={(e) => setSelectedKelasId(e.target.value)}
                      >
                        {eligibleClasses.map(kls => (
                          <option key={kls.id} value={kls.id}>{kls.nama || kls.id}</option>
                        ))}
                      </select>
                      <span className="text-[10px] text-slate-500 italic leading-snug">
                        Kunci jawaban, jenis soal, dan bobot akan disimpan khusus untuk kelas {kelasList.find(k => k.id === selectedKelasId)?.nama || selectedKelasId} yang Anda pilih.
                      </span>
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="flex-1 overflow-y-auto mb-4 sm:mb-6 pr-1 sm:pr-2 custom-scrollbar">
              {kunciModalUjian.id_kelas === 'ALL' && !selectedKelasId ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  Silakan isi link soal kelas terlebih dahulu di detail ujian agar kelas tersebut dapat dikonfigurasi kunci jawabannya.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Array.from({ length: Number(kunciModalUjian.jml_soal) || 0 }).map((_, i) => {
                    const nomor = i + 1;
                    const tipe = getActiveTipeSoal(nomor);
                    const isKomplek = tipe === 'PG_KOMPLEK';
                    const opsiList = Number(kunciModalUjian.jml_opsi) === 4 ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C', 'D', 'E'];
                    const selectedMulti = isKomplek ? parseOptionList(getActiveKunci(nomor)) : [];

                    return (
                      <div
                        key={nomor}
                        className={`flex flex-col p-3.5 rounded-2xl border smooth-transition ${
                          isKomplek
                            ? 'bg-amber-50/40 border-amber-200 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-500/10'
                            : 'bg-slate-50 border-slate-200/80 focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-500/10'
                        }`}
                      >
                        <div className="flex justify-between items-center gap-2 mb-3">
                          <span className="text-xs font-bold text-slate-800 shrink-0">No {nomor}</span>
                          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-0.5 shadow-xs" role="group" aria-label={`Jenis soal No ${nomor}`}>
                            <button
                              type="button"
                              aria-label={`No ${nomor} jenis PG`}
                              aria-pressed={!isKomplek}
                              onClick={() => setActiveTipeSoal(nomor, 'PG')}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                !isKomplek
                                  ? 'bg-violet-600 text-white shadow-xs'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              PG
                            </button>
                            <button
                              type="button"
                              aria-label={`No ${nomor} jenis PG Komplek`}
                              aria-pressed={isKomplek}
                              onClick={() => setActiveTipeSoal(nomor, 'PG_KOMPLEK')}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                isKomplek
                                  ? 'bg-amber-500 text-white shadow-xs'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              PG Komplek
                            </button>
                          </div>
                        </div>

                        <div className="flex gap-2.5 items-start">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-1.5">
                              <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                                {isKomplek ? 'Kunci (Bisa >1)' : 'Kunci'}
                              </label>
                              {isKomplek ? (
                                <span className={`text-[10px] font-bold font-mono ${selectedMulti.length >= 2 ? 'text-emerald-600' : 'text-amber-600'}`}>
                                  {selectedMulti.length > 0 ? selectedMulti.join(', ') : 'Pilih >1'}
                                </span>
                              ) : (
                                <span className={`text-[10px] font-bold font-mono ${getActiveKunci(nomor) ? 'text-violet-600' : 'text-slate-400'}`}>
                                  {getActiveKunci(nomor) || 'Belum dipilih'}
                                </span>
                              )}
                            </div>

                            {isKomplek ? (
                              <div className="flex flex-wrap gap-1.5">
                                {opsiList.map((o) => {
                                  const active = selectedMulti.includes(o);
                                  return (
                                    <button
                                      key={o}
                                      type="button"
                                      aria-label={`No ${nomor} kunci opsi ${o}`}
                                      aria-pressed={active}
                                      onClick={() => toggleActiveComplexKunci(nomor, o)}
                                      className={`w-10 h-10 sm:w-8 sm:h-8 rounded-lg border text-xs font-bold flex items-center justify-center relative transition-all cursor-pointer ${
                                        active
                                          ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                                          : 'bg-white text-slate-600 border-slate-200 hover:border-amber-400 hover:text-amber-700'
                                      }`}
                                    >
                                      {o}
                                      {active && <Check className="w-2.5 h-2.5 absolute top-0.5 right-0.5 stroke-[3]" />}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Kunci jawaban No ${nomor}`}>
                                {opsiList.map((o) => {
                                  const active = String(getActiveKunci(nomor) || '').trim().toUpperCase() === o;
                                  return (
                                    <button
                                      key={o}
                                      type="button"
                                      aria-label={`No ${nomor} kunci opsi ${o}`}
                                      aria-pressed={active}
                                      onClick={() => setActiveKunci(nomor, active ? '' : o)}
                                      className={`w-10 h-10 sm:w-8 sm:h-8 rounded-lg border text-xs font-bold flex items-center justify-center transition-all cursor-pointer ${
                                        active
                                          ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                                          : 'bg-white text-slate-600 border-slate-200 hover:border-violet-400 hover:text-violet-700'
                                      }`}
                                    >
                                      {o}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          <div className="w-16 sm:w-20 shrink-0">
                            <label className="text-[10px] uppercase font-bold text-slate-500 tracking-wider block mb-1.5">Bobot</label>
                            <input
                              type="number"
                              aria-label={`Bobot No ${nomor}`}
                              placeholder="1"
                              min="1"
                              className="bg-white border border-slate-200 rounded-xl px-2.5 py-2 sm:py-1.5 text-xs font-semibold text-slate-800 outline-none w-full focus:border-violet-500"
                              value={getActiveBobot(nomor)}
                              onChange={(e) => setActiveBobot(nomor, e.target.value)}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 sm:gap-3 shrink-0 pt-3 sm:pt-4 border-t border-slate-100">
              <button 
                onClick={() => setKunciModalUjian(null)} 
                className="w-full sm:w-auto px-6 py-3 min-h-[44px] bg-slate-100 text-slate-700 font-semibold rounded-full hover:bg-slate-200 btn-touch"
              >
                Batal
              </button>
              <button 
                onClick={handleSaveKunci}
                disabled={kunciModalUjian.id_kelas === 'ALL' && !selectedKelasId}
                className="w-full sm:w-auto px-6 py-3 min-h-[44px] bg-violet-600 text-white font-semibold rounded-full hover:bg-violet-700 btn-touch shadow-[0_4px_15px_rgba(139,92,246,0.3)] flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Simpan Kunci & Jenis Soal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
