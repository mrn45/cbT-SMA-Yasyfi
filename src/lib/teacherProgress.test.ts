import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTeacherProgress,
  calculateAllTeachersProgress,
  type ProgressDataset,
} from './teacherProgress.ts';

const baseDataset: ProgressDataset = {
  kelasList: [
    { id: 'k1', nama: 'X MIPA 1' },
    { id: 'k2', nama: 'X MIPA 2' },
  ],
  mapelList: [
    { id: 'm1', nama: 'Matematika' },
    { id: 'm2', nama: 'Fisika' },
  ],
  siswaList: [
    { id: 's1', nama: 'Adi', nis: '101', id_kelas: 'k1' },
    { id: 's2', nama: 'Budi', nis: '102', id_kelas: 'k1' },
    { id: 's3', nama: 'Citra', nis: '103', id_kelas: 'k2' },
  ],
  cpList: [
    { id: 'cp1', id_kelas: 'k1', id_mapel: 'm1', capaian_pembelajaran: 'Aljabar Dasar', deskripsi: 'Memahami SPLDV' },
    { id: 'cp2', id_kelas: 'k2', id_mapel: 'm1', capaian_pembelajaran: 'Fungsi Kuadrat', deskripsi: 'Menggambar grafik' },
  ],
  ujianList: [
    { id: 'u1', judul: 'PTS Matematika', id_kelas: 'ALL', id_mapel: 'm1' },
  ],
  nilaiList: [
    { id: 'n1', id_ujian: 'u1', id_siswa: 's1', nilai_asli: 80, nilai_harian: 85, nilai_tugas: 90, nilai_katrol: 84, status_koreksi: 'Sudah Dikoreksi' },
    { id: 'n2', id_ujian: 'u1', id_siswa: '102', nilai_asli: 75, nilai_harian: 80, nilai_tugas: 80, nilai_katrol: 78, status_koreksi: 'Sudah Dikoreksi' },
    { id: 'n3', id_ujian: 'u1', id_siswa: 's3', nilai_asli: 88, nilai_harian: 90, nilai_tugas: 92, nilai_katrol: 89, status_koreksi: 'Sudah Dikoreksi' },
  ],
};

test('calculateTeacherProgress reaches 100% when every class has TP/CP and every student is fully graded', () => {
  const result = calculateTeacherProgress(
    {
      id: 'g1',
      nama: 'Guru Matematika',
      username: 'gmat',
      nip: '12345',
      mengajar: [
        { id_kelas: 'k1', id_mapel: 'm1' },
        { id_kelas: 'k2', id_mapel: 'm1' },
        { id_kelas: 'k1', id_mapel: 'm1' }, // duplicate should be deduplicated
      ],
    },
    baseDataset
  );

  assert.equal(result.hasAssignments, true);
  assert.equal(result.totalAssignments, 2);
  assert.equal(result.completedTpAssignments, 2);
  assert.equal(result.tpPercent, 100);
  assert.equal(result.totalStudentSlots, 3);
  assert.equal(result.gradedStudentSlots, 3);
  assert.equal(result.penilaianPercent, 100);
  assert.equal(result.overallPercent, 100);
  assert.equal(result.status, 'selesai');
});

test('calculateTeacherProgress classifies incomplete essay, missing harian/tugas, and missing nilai accurately', () => {
  const dataset: ProgressDataset = {
    ...baseDataset,
    cpList: [baseDataset.cpList[0]], // k2 missing TP/CP
    nilaiList: [
      { id: 'n1', id_ujian: 'u1', id_siswa: 's1', nilai_asli: 80, status_koreksi: 'Belum Dikoreksi' },
      { id: 'n2', id_ujian: 'u1', id_siswa: 's2', nilai_asli: 75, nilai_katrol: 0 }, // missing harian & tugas
      // s3 has no nilai record
    ],
  };

  const result = calculateTeacherProgress(
    {
      id: 'g1',
      nama: 'Guru Matematika',
      mengajar: [
        { id_kelas: 'k1', id_mapel: 'm1' },
        { id_kelas: 'k2', id_mapel: 'm1' },
      ],
    },
    dataset
  );

  assert.equal(result.tpPercent, 50);
  assert.equal(result.penilaianPercent, 0);
  assert.equal(result.overallPercent, 25);
  assert.equal(result.status, 'proses');

  const k1 = result.assignments.find((a) => a.id_kelas === 'k1')!;
  assert.equal(k1.pendingCounts.perluKoreksiEssay, 1);
  assert.equal(k1.pendingCounts.belumHarianTugas, 1);

  const k2 = result.assignments.find((a) => a.id_kelas === 'k2')!;
  assert.equal(k2.tpDone, false);
  assert.equal(k2.pendingCounts.belumAdaNilai, 1);
});

test('calculateTeacherProgress never rounds 99.x% up to 100% when 1 student is still ungraded', () => {
  const result = calculateTeacherProgress(
    {
      id: 'g1',
      nama: 'Guru Matematika',
      mengajar: [
        { id_kelas: 'k1', id_mapel: 'm1' },
        { id_kelas: 'k2', id_mapel: 'm1' },
      ],
    },
    {
      ...baseDataset,
      nilaiList: baseDataset.nilaiList.slice(0, 2), // s3 ungraded
    }
  );

  assert.equal(result.allTpDone, true);
  assert.equal(result.allPenilaianDone, false);
  assert.equal(result.gradedStudentSlots, 2);
  assert.equal(result.totalStudentSlots, 3);
  assert.equal(result.overallPercent, 83);
  assert.notEqual(result.overallPercent, 100);
  assert.equal(result.status, 'proses');
});

test('calculateTeacherProgress handles ALL class/mapel and teachers without mengajar config', () => {
  const unconfigured = calculateTeacherProgress(
    { id: 'g0', nama: 'Guru Baru', mengajar: [] },
    baseDataset
  );
  assert.equal(unconfigured.hasAssignments, false);
  assert.equal(unconfigured.status, 'belum_diatur');
  assert.equal(unconfigured.overallPercent, 0);

  const allTeachers = calculateAllTeachersProgress(
    [
      { id: 'g0', nama: 'Guru Baru', mengajar: [] },
      { id: 'g1', nama: 'Guru Matematika', mengajar: [{ id_kelas: 'ALL', id_mapel: 'm1' }] },
    ],
    baseDataset
  );

  assert.equal(allTeachers[0].id_guru, 'g1');
  assert.equal(allTeachers[0].totalAssignments, 2);
  assert.equal(allTeachers[0].overallPercent, 100);
  assert.equal(allTeachers[1].id_guru, 'g0');
});
