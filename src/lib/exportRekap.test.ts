import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  REKAP_EXPORT_HEADERS,
  buildRekapExportRows,
  buildRekapXlsWorkbookBytes,
} from './exportRekap.ts';

test('buildRekapExportRows resolves student name, kelas, exam title, mapel, and numeric scores', () => {
  const rows = buildRekapExportRows({
    rows: [
      {
        id_siswa: 's1',
        id_ujian: 'u1',
        nilai_asli: 85,
        nilai_harian: '90',
        nilai_tugas: 88,
        nilai_katrol: 87,
        status: 'Selesai',
        status_koreksi: 'Sudah Dikoreksi',
      },
      {
        id_siswa: '1002',
        id_ujian: 'u2',
        nilai_asli: '',
        status: 'Dipaksa Selesai',
      },
    ],
    siswaList: [
      { id: 's1', nama: 'Ahmad Fauzi', nis: '1001', id_kelas: 'k1' },
      { id: 's2', nama: 'Siti Aminah', nis: '1002', id_kelas: 'k2' },
    ],
    kelasList: [
      { id: 'k1', nama: 'X MIPA 1' },
      { id: 'k2', nama: 'XI IPS 2' },
    ],
    ujianList: [
      { id: 'u1', judul: 'PTS Matematika', id_mapel: 'm1', id_kelas: 'ALL' },
      { id: 'u2', judul: 'PAS Bahasa Indonesia', id_mapel: 'm2', id_kelas: 'k2' },
    ],
    mapelList: [
      { id: 'm1', nama: 'Matematika' },
      { id: 'm2', nama: 'Bahasa Indonesia' },
    ],
  });

  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], [
    's1',
    'Ahmad Fauzi',
    'X MIPA 1',
    'u1',
    'PTS Matematika',
    'Matematika',
    85,
    90,
    88,
    87,
    'Selesai',
    'Sudah Dikoreksi',
  ]);
  assert.deepEqual(rows[1], [
    '1002',
    'Siti Aminah',
    'XI IPS 2',
    'u2',
    'PAS Bahasa Indonesia',
    'Bahasa Indonesia',
    '',
    '',
    '',
    '',
    'Dipaksa Selesai',
    '',
  ]);
});

test('buildRekapXlsWorkbookBytes generates valid OLE2 BIFF8 .xls readable across Excel versions', () => {
  const bytes = buildRekapXlsWorkbookBytes({
    rows: [
      {
        id_siswa: 's1',
        id_ujian: 'u1',
        nilai_asli: 92,
        nilai_harian: 88,
        nilai_tugas: 90,
        nilai_katrol: 90,
        status: 'Selesai',
        status_koreksi: 'Sudah Dikoreksi',
      },
    ],
    siswaList: [{ id: 's1', nama: 'Budi Santoso', id_kelas: 'k1' }],
    kelasList: [{ id: 'k1', nama: 'XII IPA 1' }],
    ujianList: [{ id: 'u1', judul: 'Ujian Akhir', id_mapel: 'm1', id_kelas: 'k1' }],
    mapelList: [{ id: 'm1', nama: 'Fisika' }],
  });

  // Check OLE2 / BIFF8 (.xls) magic signature: D0 CF 11 E0 A1 B1 1A E1
  assert.deepEqual(
    Array.from(bytes.slice(0, 8)),
    [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
  );

  // Verify round-trip parsing back with SheetJS
  const parsed = XLSX.read(bytes, { type: 'array' });
  assert.deepEqual(parsed.SheetNames, ['Rekap Nilai']);

  const sheet = parsed.Sheets['Rekap Nilai'];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
  assert.equal(json.length, 1);
  assert.equal(json[0].nama_siswa, 'Budi Santoso');
  assert.equal(json[0].kelas, 'XII IPA 1');
  assert.equal(json[0].judul_ujian, 'Ujian Akhir');
  assert.equal(json[0].nama_mapel, 'Fisika');
  assert.equal(json[0].nilai_asli, 92);
  assert.equal(json[0].nilai_katrol, 90);
  assert.ok(REKAP_EXPORT_HEADERS.includes('kelas'));
});
