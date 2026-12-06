import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNilaiPayload,
  buildReopenAccessUpdate,
  countAnsweredQuestions,
  mergeSavedAnswers,
  normalizeSavedAnswers,
  STATUS_DIPAKSA_SELESAI,
  STATUS_SEDANG_MENGERJAKAN,
  STATUS_SELESAI,
} from './forceSubmit';

test('normalizeSavedAnswers handles objects, JSON strings, and strips blank entries', () => {
  assert.deepEqual(
    normalizeSavedAnswers({ Soal1: 'A', Soal2: '  ', Soal3: 'A,C', essay_1: ' Jawaban ' }),
    { Soal1: 'A', Soal3: 'A,C', essay_1: 'Jawaban' }
  );
  assert.deepEqual(
    normalizeSavedAnswers('{"Soal1":"B","Soal2":""}'),
    { Soal1: 'B' }
  );
  assert.deepEqual(normalizeSavedAnswers(null), {});
  assert.deepEqual(normalizeSavedAnswers('invalid-json'), {});
});

test('mergeSavedAnswers preserves all non-empty answers from both server progres and client state', () => {
  const merged = mergeSavedAnswers(
    { Soal1: 'A', Soal2: 'B' },
    { Soal2: 'C', Soal3: 'D', Soal4: '' }
  );
  assert.deepEqual(merged, { Soal1: 'A', Soal2: 'C', Soal3: 'D' });
  assert.equal(countAnsweredQuestions(merged), 3);
});

test('buildNilaiPayload grades PG & PG Komplek answers for Dipaksa Selesai and prepares nilai payload', () => {
  const ujianData = {
    id_kelas: 'ALL',
    jml_soal: 4,
    jml_essay: 1,
    kunci_jawaban_kelas: {
      '10': { 1: 'A', 2: 'B', 3: 'A,C', 4: 'D' },
    },
    tipe_soal_kelas: {
      '10': { 1: 'PG', 2: 'PG', 3: 'PG_KOMPLEK', 4: 'PG' },
    },
  };

  const result = buildNilaiPayload({
    idUjian: 'u1',
    idSiswa: 's1',
    studentKelasId: '10',
    ujianData,
    jawaban: {
      Soal1: 'A',
      Soal2: 'C', // wrong
      Soal3: 'C,A', // right (order-insensitive PG Komplek)
      Soal4: 'D',
      essay_1: 'Penjelasan lengkap',
    },
    status: STATUS_DIPAKSA_SELESAI,
    terindikasiCurang: true,
    alasanSelesai: 'Terindikasi Curang',
    nowMs: 1700000000000,
  });

  assert.equal(result.terjawab, 5);
  assert.equal(result.nilaiPayload.id_ujian, 'u1');
  assert.equal(result.nilaiPayload.id_siswa, 's1');
  assert.equal(result.nilaiPayload.benar_pg, 3);
  assert.equal(result.nilaiPayload.nilai_pg, 75);
  assert.equal(result.nilaiPayload.nilai_asli, 75);
  assert.equal(result.nilaiPayload.nilai_katrol, 0);
  assert.equal(result.nilaiPayload.status, STATUS_DIPAKSA_SELESAI);
  assert.equal(result.nilaiPayload.terindikasi_curang, true);
  assert.equal(result.nilaiPayload.alasan_selesai, 'Terindikasi Curang');
  assert.equal(result.nilaiPayload.status_koreksi, 'Belum Dikoreksi');
  assert.equal(result.nilaiPayload.createdAt, 1700000000000);
  assert.deepEqual(JSON.parse(result.nilaiPayload.jawaban_essay), {
    Soal1: 'A',
    Soal2: 'C',
    Soal3: 'C,A',
    Soal4: 'D',
    essay_1: 'Penjelasan lengkap',
  });
});

test('buildNilaiPayload handles exams with no essay questions and normal Selesai status', () => {
  const ujianData = {
    id_kelas: '11',
    jml_soal: 2,
    jml_essay: 0,
    kunci_jawaban: { 1: 'A', 2: 'B' },
  };

  const result = buildNilaiPayload({
    idUjian: 'u2',
    idSiswa: 's2',
    studentKelasId: '11',
    ujianData,
    jawaban: { Soal1: 'A', Soal2: 'B' },
    status: STATUS_SELESAI,
    nowMs: 1700000000001,
  });

  assert.equal(result.nilaiPayload.benar_pg, 2);
  assert.equal(result.nilaiPayload.nilai_asli, 100);
  assert.equal(result.nilaiPayload.status, STATUS_SELESAI);
  assert.equal(result.nilaiPayload.status_koreksi, 'Tidak Ada Essay');
});

test('buildReopenAccessUpdate restores Sedang Mengerjakan and preserves all answers from progres and nilai', () => {
  const reopen = buildReopenAccessUpdate(
    { Soal1: 'A', Soal2: 'B' },
    JSON.stringify({ Soal2: 'B', Soal3: 'C,D', essay_1: 'Uraian siswa' }),
    1700000009999
  );

  assert.equal(reopen.status, STATUS_SEDANG_MENGERJAKAN);
  assert.equal(reopen.force_submit, false);
  assert.equal(reopen.terindikasi_curang, false);
  assert.equal(reopen.alasan_selesai, '');
  assert.equal(reopen.terjawab, 4);
  assert.equal(reopen.reopened_at, 1700000009999);
  assert.deepEqual(reopen.jawaban_sementara, {
    Soal1: 'A',
    Soal2: 'B',
    Soal3: 'C,D',
    essay_1: 'Uraian siswa',
  });
});
