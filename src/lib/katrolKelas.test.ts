import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasHarianAndTugas,
  resolveCurrentNilaiAkhir,
  applyMassalNilaiAkhir,
  validateKatrolRange,
  computeSingleKatrolScore,
  calculateClassKatrol,
  KatrolRowInput,
} from './katrolKelas';

test('hasHarianAndTugas requires both nilai_harian and nilai_tugas to be valid numbers', () => {
  assert.equal(hasHarianAndTugas({ nilai_harian: 80, nilai_tugas: 85 }), true);
  assert.equal(hasHarianAndTugas({ nilai_harian: 0, nilai_tugas: 0 }), true);
  assert.equal(hasHarianAndTugas({ nilai_harian: '75', nilai_tugas: '80' }), true);

  assert.equal(hasHarianAndTugas({ nilai_harian: 80 }), false);
  assert.equal(hasHarianAndTugas({ nilai_tugas: 80 }), false);
  assert.equal(hasHarianAndTugas({ nilai_harian: '', nilai_tugas: 80 }), false);
  assert.equal(hasHarianAndTugas({ nilai_harian: 80, nilai_tugas: null }), false);
  assert.equal(hasHarianAndTugas({}), false);
});

test('resolveCurrentNilaiAkhir uses stored nilai_katrol and falls back cleanly for unprocessed submissions', () => {
  // Stored nilai_katrol with harian & tugas
  assert.equal(
    resolveCurrentNilaiAkhir({ nilai_asli: 30, nilai_harian: 80, nilai_tugas: 80, nilai_katrol: 68 }),
    68
  );
  // Stored nilai_katrol without harian/tugas (e.g. Kelas 12 processed at 40% ujian = 28)
  assert.equal(
    resolveCurrentNilaiAkhir({ nilai_asli: 70, nilai_katrol: 28 }),
    28
  );
  // Brand-new exam submission (nilai_katrol: 0, no harian/tugas yet) -> computes 40% ujian
  assert.equal(
    resolveCurrentNilaiAkhir({ nilai_asli: 70, nilai_katrol: 0 }),
    28
  );
  // Explicitly processed to 0 with harian=0, tugas=0
  assert.equal(
    resolveCurrentNilaiAkhir({ nilai_asli: 70, nilai_harian: 0, nilai_tugas: 0, nilai_katrol: 0 }),
    0
  );
  // Missing nilai_katrol fallback: 80*0.4 + 80*0.2 + 50*0.4 = 68
  assert.equal(
    resolveCurrentNilaiAkhir({ nilai_asli: 50, nilai_harian: 80, nilai_tugas: 80 }),
    68
  );
});

test('applyMassalNilaiAkhir adjusts Nilai Akhir by points or percentage clamped to 0..100', () => {
  assert.equal(applyMassalNilaiAkhir(65, 'tambah', 10), 75);
  assert.equal(applyMassalNilaiAkhir(95, 'tambah', 10), 100);
  assert.equal(applyMassalNilaiAkhir(5, 'tambah', -10), 0);
  assert.equal(applyMassalNilaiAkhir(80, 'persen', 10), 88);
  assert.equal(applyMassalNilaiAkhir(90, 'persen', 25), 100);
});

test('validateKatrolRange rejects empty, out-of-bounds, and inverted ranges', () => {
  assert.equal(validateKatrolRange('', 90).valid, false);
  assert.equal(validateKatrolRange(70, '').valid, false);
  assert.equal(validateKatrolRange(-1, 90).valid, false);
  assert.equal(validateKatrolRange(70, 101).valid, false);
  assert.equal(validateKatrolRange(95, 75).valid, false);
  assert.equal(validateKatrolRange('abc', 90).valid, false);

  assert.equal(validateKatrolRange(75, 95).valid, true);
  assert.equal(validateKatrolRange(80, 80).valid, true);
  assert.equal(validateKatrolRange(0, 100).valid, true);
});

test('computeSingleKatrolScore applies exact linear min-max scaling', () => {
  assert.equal(computeSingleKatrolScore(40, 40, 80, 75, 95), 75);
  assert.equal(computeSingleKatrolScore(80, 40, 80, 75, 95), 95);
  assert.equal(computeSingleKatrolScore(60, 40, 80, 75, 95), 85);
  assert.equal(computeSingleKatrolScore(50, 40, 80, 75, 95), 80);
  assert.equal(computeSingleKatrolScore(70, 40, 80, 75, 95), 90);
});

test('computeSingleKatrolScore handles equal class scores without division by zero', () => {
  assert.equal(computeSingleKatrolScore(50, 50, 50, 75, 95), 75);
  assert.equal(computeSingleKatrolScore(98, 98, 98, 75, 95), 95);
  assert.equal(computeSingleKatrolScore(82, 82, 82, 75, 95), 82);
});

test('calculateClassKatrol scales Nilai Akhir per class independently across all classes without mutating nilaiUjian', () => {
  const rows: KatrolRowInput[] = [
    { id: 'n1', id_siswa: 's1', namaSiswa: 'Andi', id_kelas: '10', namaKelas: 'Kelas 10', nilaiUjian: 20, nilaiHarian: 85, nilaiTugas: 90, nilaiAkhir: 60, hasHarianTugas: true },
    { id: 'n2', id_siswa: 's2', namaSiswa: 'Budi', id_kelas: '10', namaKelas: 'Kelas 10', nilaiUjian: 50, nilaiHarian: 85, nilaiTugas: 80, nilaiAkhir: 70, hasHarianTugas: true },
    { id: 'n3', id_siswa: 's3', namaSiswa: 'Citra', id_kelas: '10', namaKelas: 'Kelas 10', nilaiUjian: 90, nilaiHarian: 75, nilaiTugas: 70, nilaiAkhir: 80, hasHarianTugas: true },
    { id: 'n4', id_siswa: 's4', namaSiswa: 'Dina', id_kelas: '11', namaKelas: 'Kelas 11', nilaiUjian: 40, nilaiHarian: 60, nilaiTugas: 50, nilaiAkhir: 50, hasHarianTugas: true },
    { id: 'n5', id_siswa: 's5', namaSiswa: 'Eko', id_kelas: '11', namaKelas: 'Kelas 11', nilaiUjian: 80, nilaiHarian: 65, nilaiTugas: 60, nilaiAkhir: 70, hasHarianTugas: true },
    { id: 'n6', id_siswa: 's6', namaSiswa: 'Hasunah', id_kelas: '12', namaKelas: 'Kelas 12', nilaiUjian: 70, nilaiHarian: null, nilaiTugas: null, nilaiAkhir: 28, hasHarianTugas: false },
    { id: 'n7', id_siswa: 's7', namaSiswa: 'Nur Laila', id_kelas: '12', namaKelas: 'Kelas 12', nilaiUjian: 95, nilaiHarian: null, nilaiTugas: null, nilaiAkhir: 38, hasHarianTugas: false },
  ];

  const { previews, summaries } = calculateClassKatrol(rows, 75, 95);

  const byId = new Map(previews.map((p) => [p.id, p]));
  assert.equal(byId.get('n1')?.nilaiBaru, 75);
  assert.equal(byId.get('n1')?.selisih, 15);
  assert.equal(byId.get('n1')?.nilaiUjian, 20);

  assert.equal(byId.get('n2')?.nilaiBaru, 85);
  assert.equal(byId.get('n3')?.nilaiBaru, 95);

  assert.equal(byId.get('n4')?.classMinAkhir, 50);
  assert.equal(byId.get('n4')?.classMaxAkhir, 70);
  assert.equal(byId.get('n4')?.nilaiBaru, 75);
  assert.equal(byId.get('n5')?.nilaiBaru, 95);

  // Kelas 12 included and scaled independently (28 -> 75, 38 -> 95)
  assert.equal(byId.get('n6')?.nilaiBaru, 75);
  assert.equal(byId.get('n7')?.nilaiBaru, 95);

  assert.equal(summaries.length, 3);
  assert.deepEqual(
    summaries.map((s) => s.namaKelas),
    ['Kelas 10', 'Kelas 11', 'Kelas 12']
  );
  assert.equal(summaries[2].minAkhir, 28);
  assert.equal(summaries[2].maxAkhir, 38);
  assert.equal(summaries[2].minBaru, 75);
  assert.equal(summaries[2].maxBaru, 95);
});

test('calculateClassKatrol handles empty rows', () => {
  const { previews, summaries } = calculateClassKatrol([], 75, 95);
  assert.deepEqual(previews, []);
  assert.deepEqual(summaries, []);
});
