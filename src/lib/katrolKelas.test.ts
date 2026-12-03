import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateKatrolRange,
  computeSingleKatrolScore,
  calculateClassKatrol,
  KatrolRowInput,
} from './katrolKelas';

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
  // Class range 40..80 scaled to 75..95
  assert.equal(computeSingleKatrolScore(40, 40, 80, 75, 95), 75);
  assert.equal(computeSingleKatrolScore(80, 40, 80, 75, 95), 95);
  assert.equal(computeSingleKatrolScore(60, 40, 80, 75, 95), 85);
  assert.equal(computeSingleKatrolScore(50, 40, 80, 75, 95), 80);
  assert.equal(computeSingleKatrolScore(70, 40, 80, 75, 95), 90);
});

test('computeSingleKatrolScore handles equal class scores without division by zero', () => {
  // Everyone got 50, target 75..95 -> lifted to targetMin (75)
  assert.equal(computeSingleKatrolScore(50, 50, 50, 75, 95), 75);
  // Everyone got 98, target 75..95 -> clamped to targetMax (95)
  assert.equal(computeSingleKatrolScore(98, 98, 98, 75, 95), 95);
  // Everyone got 82, target 75..95 -> stays 82 inside target range
  assert.equal(computeSingleKatrolScore(82, 82, 82, 75, 95), 82);
});

test('calculateClassKatrol computes min and max independently per class', () => {
  const rows: KatrolRowInput[] = [
    // Kelas 10: scores 20, 60, 100 -> scaled to 75..95 gives 75, 85, 95
    { id: 'n1', id_siswa: 's1', namaSiswa: 'Andi', id_kelas: 'K10', namaKelas: 'Kelas 10', nilaiAsli: 20, nilaiHarian: 80, nilaiTugas: 80 },
    { id: 'n2', id_siswa: 's2', namaSiswa: 'Budi', id_kelas: 'K10', namaKelas: 'Kelas 10', nilaiAsli: 60, nilaiHarian: 80, nilaiTugas: 80 },
    { id: 'n3', id_siswa: 's3', namaSiswa: 'Citra', id_kelas: 'K10', namaKelas: 'Kelas 10', nilaiAsli: 100, nilaiHarian: 80, nilaiTugas: 80 },
    // Kelas 11: scores 50, 70 -> scaled to 75..95 gives 75, 95 (NOT distorted by Kelas 10's 20 and 100!)
    { id: 'n4', id_siswa: 's4', namaSiswa: 'Dina', id_kelas: 'K11', namaKelas: 'Kelas 11', nilaiAsli: 50 },
    { id: 'n5', id_siswa: 's5', namaSiswa: 'Eko', id_kelas: 'K11', namaKelas: 'Kelas 11', nilaiAsli: 70 },
  ];

  const { previews, summaries } = calculateClassKatrol(rows, 75, 95);

  const byId = new Map(previews.map((p) => [p.id, p]));
  assert.equal(byId.get('n1')?.nilaiBaru, 75);
  assert.equal(byId.get('n1')?.selisih, 55);
  assert.equal(byId.get('n1')?.nilaiKatrolAkhir, Math.round(80 * 0.4 + 80 * 0.2 + 75 * 0.4));

  assert.equal(byId.get('n2')?.nilaiBaru, 85);
  assert.equal(byId.get('n3')?.nilaiBaru, 95);

  // Kelas 11 computed strictly within Kelas 11 (min=50 -> 75, max=70 -> 95)
  assert.equal(byId.get('n4')?.classMinAsli, 50);
  assert.equal(byId.get('n4')?.classMaxAsli, 70);
  assert.equal(byId.get('n4')?.nilaiBaru, 75);
  assert.equal(byId.get('n5')?.nilaiBaru, 95);

  assert.equal(summaries.length, 2);
  assert.equal(summaries[0].namaKelas, 'Kelas 10');
  assert.equal(summaries[0].minAsli, 20);
  assert.equal(summaries[0].maxAsli, 100);
  assert.equal(summaries[0].minBaru, 75);
  assert.equal(summaries[0].maxBaru, 95);

  assert.equal(summaries[1].namaKelas, 'Kelas 11');
  assert.equal(summaries[1].minAsli, 50);
  assert.equal(summaries[1].maxAsli, 70);
  assert.equal(summaries[1].minBaru, 75);
  assert.equal(summaries[1].maxBaru, 95);
});

test('calculateClassKatrol handles empty rows', () => {
  const { previews, summaries } = calculateClassKatrol([], 75, 95);
  assert.deepEqual(previews, []);
  assert.deepEqual(summaries, []);
});
