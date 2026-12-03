import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveSoalEmbedUrl,
  resolveSoalOpenUrl,
  getTeacherAllowedClasses,
  getTeacherTaughtMapelIds,
  filterExamsForTeacherPreview,
  resolveExamSoalSource,
  MengajarAssignment,
  KelasRecord,
  UjianPreviewRecord,
} from './previewSoal';

test('resolveSoalEmbedUrl converts Google Docs, Slides, Sheets, Drive links, and raw IDs to preview URLs', () => {
  assert.equal(
    resolveSoalEmbedUrl(
      'https://docs.google.com/document/d/1h7fgHpsQLuGd3dfLwA0o8-m8vWl4a-3N/edit?usp=sharing&ouid=123'
    ),
    'https://docs.google.com/document/d/1h7fgHpsQLuGd3dfLwA0o8-m8vWl4a-3N/preview'
  );
  assert.equal(
    resolveSoalEmbedUrl('https://drive.google.com/file/d/AbCdEf123456_7890-xyz/view?usp=sharing'),
    'https://drive.google.com/file/d/AbCdEf123456_7890-xyz/preview'
  );
  assert.equal(
    resolveSoalEmbedUrl('https://drive.google.com/open?id=AbCdEf123456_7890-xyz'),
    'https://drive.google.com/file/d/AbCdEf123456_7890-xyz/preview'
  );
  assert.equal(
    resolveSoalEmbedUrl('https://docs.google.com/presentation/d/SlideId_123456789012345/edit'),
    'https://docs.google.com/presentation/d/SlideId_123456789012345/preview'
  );
  assert.equal(
    resolveSoalEmbedUrl('1h7fgHpsQLuGd3dfLwA0o8-m8vWl4a-3N'),
    'https://drive.google.com/file/d/1h7fgHpsQLuGd3dfLwA0o8-m8vWl4a-3N/preview'
  );
  assert.equal(
    resolveSoalEmbedUrl('https://example.com/soal-matematika.pdf'),
    'https://example.com/soal-matematika.pdf'
  );
  assert.equal(
    resolveSoalEmbedUrl('data:application/pdf;base64,JVBERi0xLjc='),
    'data:application/pdf;base64,JVBERi0xLjc='
  );
  assert.equal(resolveSoalEmbedUrl('   '), '');
});

test('resolveSoalOpenUrl creates valid external link or empty for data URIs', () => {
  assert.equal(
    resolveSoalOpenUrl('1h7fgHpsQLuGd3dfLwA0o8-m8vWl4a-3N'),
    'https://drive.google.com/file/d/1h7fgHpsQLuGd3dfLwA0o8-m8vWl4a-3N/view'
  );
  assert.equal(
    resolveSoalOpenUrl('https://docs.google.com/document/d/abc/edit'),
    'https://docs.google.com/document/d/abc/edit'
  );
  assert.equal(resolveSoalOpenUrl('data:application/pdf;base64,abc'), '');
});

test('getTeacherAllowedClasses respects ALL and specific class assignments', () => {
  const allKelas: KelasRecord[] = [
    { id: '12', nama: 'Kelas 12' },
    { id: '10', nama: 'Kelas 10' },
    { id: '11', nama: 'Kelas 11' },
  ];

  const allAllowed = getTeacherAllowedClasses(
    [{ id_kelas: 'ALL', id_mapel: 'M1' }],
    allKelas
  );
  assert.deepEqual(
    allAllowed.map((k) => k.id),
    ['10', '11', '12']
  );

  const partial = getTeacherAllowedClasses(
    [
      { id_kelas: '11', id_mapel: 'M1' },
      { id_kelas: '10', id_mapel: 'M2' },
    ],
    allKelas
  );
  assert.deepEqual(
    partial.map((k) => k.id),
    ['10', '11']
  );
});

test('filterExamsForTeacherPreview enforces pair-level subject + class permissions', () => {
  const mengajar: MengajarAssignment[] = [
    { id_kelas: '10', id_mapel: 'M_INF' },
    { id_kelas: '11', id_mapel: 'M_MTK' },
  ];

  const ujianList: UjianPreviewRecord[] = [
    { id: 'u1', judul: 'Asesmen Informatika', id_mapel: 'M_INF', id_kelas: 'ALL' },
    { id: 'u2', judul: 'Asesmen Matematika', id_mapel: 'M_MTK', id_kelas: 'ALL' },
    { id: 'u3', judul: 'Asesmen Bahasa Madura', id_mapel: 'M_BMD', id_kelas: 'ALL' },
    { id: 'u4', judul: 'Ujian Khusus Kelas 10 Inf', id_mapel: 'M_INF', id_kelas: '10' },
  ];

  // For Kelas 10: teacher only teaches M_INF -> u1 and u4 (NOT u2 or u3)
  const k10 = filterExamsForTeacherPreview(ujianList, mengajar, '10');
  assert.deepEqual(
    k10.map((u) => u.id),
    ['u1', 'u4']
  );

  // For Kelas 11: teacher only teaches M_MTK -> u2 only (NOT u1 or u4!)
  const k11 = filterExamsForTeacherPreview(ujianList, mengajar, '11');
  assert.deepEqual(
    k11.map((u) => u.id),
    ['u2']
  );

  // For Kelas 12: teacher teaches nothing in Kelas 12 -> empty
  const k12 = filterExamsForTeacherPreview(ujianList, mengajar, '12');
  assert.deepEqual(k12, []);

  assert.deepEqual(getTeacherTaughtMapelIds(mengajar, '10'), {
    isAll: false,
    mapelIds: ['M_INF'],
  });
});

test('resolveExamSoalSource prefers class-specific link over main file_pdf and handles empty state', () => {
  const ujian: UjianPreviewRecord = {
    id: 'xoymel752',
    judul: 'Asesmen Informatika',
    id_mapel: 'xdf2mrmw1',
    id_kelas: 'ALL',
    file_pdf: 'https://example.com/default.pdf',
    link_soal_kelas: {
      '10': 'https://docs.google.com/document/d/DOC_K10/edit?usp=sharing',
      '11': 'https://docs.google.com/document/d/DOC_K11/edit?usp=sharing',
    },
  };

  const s10 = resolveExamSoalSource(ujian, '10');
  assert.equal(s10.sourceType, 'kelas');
  assert.equal(s10.embedUrl, 'https://docs.google.com/document/d/DOC_K10/preview');

  const s12 = resolveExamSoalSource(ujian, '12');
  assert.equal(s12.sourceType, 'utama');
  assert.equal(s12.embedUrl, 'https://example.com/default.pdf');

  const emptyUjian: UjianPreviewRecord = {
    id: 'u_empty',
    judul: 'Kosong',
    id_mapel: 'm1',
    id_kelas: 'ALL',
    file_pdf: '',
  };
  assert.equal(resolveExamSoalSource(emptyUjian, '10').sourceType, 'kosong');
});
