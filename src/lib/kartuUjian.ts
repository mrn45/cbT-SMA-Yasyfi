export type PaperSize = 'A4' | 'F4';

export const CARDS_PER_PAGE = 10;
export const CARD_COLUMNS = 2;
export const CARD_ROWS = 5;

export interface PaperLayoutSpec {
  size: PaperSize;
  label: string;
  widthMm: number;
  heightMm: number;
  paddingMm: number;
  columnGapMm: number;
  rowGapMm: number;
  cardWidthMm: number;
  cardHeightMm: number;
  columns: number;
  rows: number;
  cardsPerPage: number;
}

export const PAPER_LAYOUTS: Record<PaperSize, PaperLayoutSpec> = {
  A4: {
    size: 'A4',
    label: 'A4 (210 × 297 mm)',
    widthMm: 210,
    heightMm: 297,
    paddingMm: 7,
    columnGapMm: 4,
    rowGapMm: 3,
    cardWidthMm: 96,
    cardHeightMm: 54.2,
    columns: CARD_COLUMNS,
    rows: CARD_ROWS,
    cardsPerPage: CARDS_PER_PAGE,
  },
  F4: {
    size: 'F4',
    label: 'F4 / Folio (215 × 330 mm)',
    widthMm: 215,
    heightMm: 330,
    paddingMm: 7.5,
    columnGapMm: 4,
    rowGapMm: 3.5,
    cardWidthMm: 98,
    cardHeightMm: 60.2,
    columns: CARD_COLUMNS,
    rows: CARD_ROWS,
    cardsPerPage: CARDS_PER_PAGE,
  },
};

export const JENIS_UJIAN_PRESETS = [
  'Ujian Berbasis Komputer (CBT)',
  'Asesmen Sumatif Akhir Semester (ASAS)',
  'Penilaian Akhir Semester (PAS)',
  'Asesmen Sumatif Tengah Semester (ASTS)',
  'Penilaian Tengah Semester (PTS)',
  'Ujian Sekolah / Madrasah',
  'Try Out Ujian',
];

export interface KartuUjianSettings {
  headerKartu: string;
  namaSekolah: string;
  kopKartu: string;
  namaUjian: string;
  jenisUjian: string;
  logoKop: string;
  ukuranKertas: PaperSize;
  kotaTanggal: string;
  jabatanPenandatangan: string;
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  ttdKepalaSekolah: string;
}

export interface StudentCardRecord {
  id: string;
  nama: string;
  username: string;
  password?: string;
  nis?: string;
  id_kelas?: string;
}

export const DEFAULT_KARTU_SETTINGS: KartuUjianSettings = {
  headerKartu: 'KARTU PESERTA UJIAN',
  namaSekolah: 'SMP Islam Assyafiiyah',
  kopKartu: 'Tahun Pelajaran 2025/2026',
  namaUjian: 'ASESMEN SUMATIF AKHIR SEMESTER',
  jenisUjian: 'Ujian Berbasis Komputer (CBT)',
  logoKop: '',
  ukuranKertas: 'A4',
  kotaTanggal: '',
  jabatanPenandatangan: 'Kepala Sekolah',
  namaKepalaSekolah: '',
  nipKepalaSekolah: '',
  ttdKepalaSekolah: '',
};

export function mergeKartuSettings(
  saved: Partial<KartuUjianSettings> | null | undefined,
  globalSettings?: { namaSekolah?: string; logo_instansi?: string } | null
): KartuUjianSettings {
  const baseNamaSekolah = globalSettings?.namaSekolah || DEFAULT_KARTU_SETTINGS.namaSekolah;
  const baseLogo = globalSettings?.logo_instansi || '';
  const size: PaperSize = saved?.ukuranKertas === 'F4' ? 'F4' : 'A4';

  return {
    ...DEFAULT_KARTU_SETTINGS,
    namaSekolah: baseNamaSekolah,
    logoKop: baseLogo,
    ...(saved || {}),
    ukuranKertas: size,
  };
}

export function getPaperLayout(size: PaperSize): PaperLayoutSpec {
  return size === 'F4' ? PAPER_LAYOUTS.F4 : PAPER_LAYOUTS.A4;
}

/**
 * Splits a list of students into print sheets containing strictly `perPage` (default 10) cards each.
 */
export function chunkStudentsForPrint<T>(students: T[], perPage: number = CARDS_PER_PAGE): T[][] {
  const safePerPage = Math.max(1, Math.floor(perPage));
  const pages: T[][] = [];
  for (let i = 0; i < students.length; i += safePerPage) {
    pages.push(students.slice(i, i + safePerPage));
  }
  return pages;
}

/**
 * Filters students by optional class ID and search term, then sorts by class and name.
 */
export function filterStudentsForPrint(
  students: StudentCardRecord[],
  options: { kelasId?: string; searchQuery?: string } = {}
): StudentCardRecord[] {
  const kelasFilter = (options.kelasId || '').trim();
  const query = (options.searchQuery || '').trim().toLowerCase();

  return students
    .filter((s) => {
      if (kelasFilter && String(s.id_kelas || '') !== kelasFilter) return false;
      if (!query) return true;
      const hay = `${s.nama || ''} ${s.username || ''} ${s.nis || ''}`.toLowerCase();
      return hay.includes(query);
    })
    .sort((a, b) => {
      const kCmp = String(a.id_kelas || '').localeCompare(String(b.id_kelas || ''), 'id');
      if (kCmp !== 0) return kCmp;
      return String(a.nama || '').localeCompare(String(b.nama || ''), 'id');
    });
}

/**
 * Generates exact @page print CSS for A4 or F4 so each sheet prints 10 cards without clipping.
 */
export function buildPrintPageCss(size: PaperSize): string {
  const spec = getPaperLayout(size);
  return `@page { size: ${spec.widthMm}mm ${spec.heightMm}mm; margin: 0; }`;
}
