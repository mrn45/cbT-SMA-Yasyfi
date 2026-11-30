import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARDS_PER_PAGE,
  PAPER_LAYOUTS,
  getPaperLayout,
  chunkStudentsForPrint,
  filterStudentsForPrint,
  mergeKartuSettings,
  buildPrintPageCss,
} from './kartuUjian';

test('A4 and F4 paper layouts both fit strictly 10 cards (2x5) within page boundaries', () => {
  for (const size of ['A4', 'F4'] as const) {
    const spec = getPaperLayout(size);
    assert.equal(spec.cardsPerPage, 10);
    assert.equal(spec.columns, 2);
    assert.equal(spec.rows, 5);
    assert.equal(spec.columns * spec.rows, CARDS_PER_PAGE);

    const usedWidth = spec.paddingMm * 2 + spec.columns * spec.cardWidthMm + (spec.columns - 1) * spec.columnGapMm;
    const usedHeight = spec.paddingMm * 2 + spec.rows * spec.cardHeightMm + (spec.rows - 1) * spec.rowGapMm;

    assert.ok(usedWidth <= spec.widthMm + 0.01, `${size} width ${usedWidth} exceeds ${spec.widthMm}`);
    assert.ok(usedHeight <= spec.heightMm + 0.01, `${size} height ${usedHeight} exceeds ${spec.heightMm}`);
  }
  assert.equal(PAPER_LAYOUTS.A4.widthMm, 210);
  assert.equal(PAPER_LAYOUTS.A4.heightMm, 297);
  assert.equal(PAPER_LAYOUTS.F4.widthMm, 215);
  assert.equal(PAPER_LAYOUTS.F4.heightMm, 330);
});

test('chunkStudentsForPrint always packs 10 cards per sheet', () => {
  assert.deepEqual(chunkStudentsForPrint([]), []);
  assert.equal(chunkStudentsForPrint(Array.from({ length: 1 }, (_, i) => i)).length, 1);

  const exactTen = chunkStudentsForPrint(Array.from({ length: 10 }, (_, i) => i));
  assert.equal(exactTen.length, 1);
  assert.equal(exactTen[0].length, 10);

  const eleven = chunkStudentsForPrint(Array.from({ length: 11 }, (_, i) => i));
  assert.equal(eleven.length, 2);
  assert.equal(eleven[0].length, 10);
  assert.equal(eleven[1].length, 1);

  const twentyFive = chunkStudentsForPrint(Array.from({ length: 25 }, (_, i) => i));
  assert.deepEqual(twentyFive.map((p) => p.length), [10, 10, 5]);
});

test('filterStudentsForPrint filters by kelas and search query and sorts consistently', () => {
  const students = [
    { id: '1', nama: 'Zaki', username: 'zaki01', nis: '1003', id_kelas: 'K2' },
    { id: '2', nama: 'Aisyah', username: 'aisyah02', nis: '1001', id_kelas: 'K1' },
    { id: '3', nama: 'Budi', username: 'budi03', nis: '1002', id_kelas: 'K1' },
  ];

  const allSorted = filterStudentsForPrint(students);
  assert.deepEqual(allSorted.map((s) => s.nama), ['Aisyah', 'Budi', 'Zaki']);

  const k1Only = filterStudentsForPrint(students, { kelasId: 'K1' });
  assert.deepEqual(k1Only.map((s) => s.nama), ['Aisyah', 'Budi']);

  const byUsername = filterStudentsForPrint(students, { searchQuery: 'budi03' });
  assert.deepEqual(byUsername.map((s) => s.nama), ['Budi']);

  const byNis = filterStudentsForPrint(students, { searchQuery: '1003' });
  assert.deepEqual(byNis.map((s) => s.nama), ['Zaki']);
});

test('mergeKartuSettings applies global school fallback and paper validation', () => {
  const merged = mergeKartuSettings(
    { namaUjian: 'ASAS Genap', ukuranKertas: 'F4', namaKepalaSekolah: 'Drs. Ahmad' },
    { namaSekolah: 'SMA Harapan', logo_instansi: 'https://example.com/logo.png' }
  );
  assert.equal(merged.namaSekolah, 'SMA Harapan');
  assert.equal(merged.logoKop, 'https://example.com/logo.png');
  assert.equal(merged.namaUjian, 'ASAS Genap');
  assert.equal(merged.ukuranKertas, 'F4');
  assert.equal(merged.namaKepalaSekolah, 'Drs. Ahmad');

  const fallbackPaper = mergeKartuSettings({ ukuranKertas: 'INVALID' as any });
  assert.equal(fallbackPaper.ukuranKertas, 'A4');
});

test('buildPrintPageCss emits exact A4 and F4 dimensions', () => {
  assert.equal(buildPrintPageCss('A4'), '@page { size: 210mm 297mm; margin: 0; }');
  assert.equal(buildPrintPageCss('F4'), '@page { size: 215mm 330mm; margin: 0; }');
});
