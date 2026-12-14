import * as XLSX from 'xlsx';

export const REKAP_EXPORT_HEADERS = [
  'id_siswa',
  'nama_siswa',
  'kelas',
  'id_ujian',
  'judul_ujian',
  'nama_mapel',
  'nilai_asli',
  'nilai_harian',
  'nilai_tugas',
  'nilai_katrol',
  'status',
  'status_koreksi',
] as const;

export interface RekapExportBuildInput {
  rows: Record<string, any>[];
  siswaList: Record<string, any>[];
  kelasList: Record<string, any>[];
  ujianList: Record<string, any>[];
  mapelList: Record<string, any>[];
}

function toExcelScoreCell(value: unknown): number | string {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value === 'number') return Number.isFinite(value) ? value : '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return '';
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : trimmed;
  }
  return String(value);
}

export function buildRekapExportRows({
  rows,
  siswaList,
  kelasList,
  ujianList,
  mapelList,
}: RekapExportBuildInput): Array<Array<string | number>> {
  return rows.map((row) => {
    const student = siswaList.find(
      (s) =>
        s.id === row.id_siswa ||
        (s.nis !== undefined && s.nis !== '' && s.nis === row.id_siswa) ||
        (s.username !== undefined && s.username !== '' && s.username === row.id_siswa)
    );
    const studentName = student?.nama || row.nama_siswa || row.id_siswa || '';
    const exam = ujianList.find((u) => u.id === row.id_ujian);

    const resolvedKelasId =
      student?.id_kelas ||
      row.id_kelas ||
      (exam?.id_kelas && exam.id_kelas !== 'ALL' ? exam.id_kelas : '');

    const resolvedKelasName =
      row.nama_kelas ||
      row.kelas ||
      (resolvedKelasId === 'ALL'
        ? 'Semua Kelas'
        : kelasList.find((k) => k.id === resolvedKelasId)?.nama || resolvedKelasId || '');

    const examTitle = exam?.judul || row.id_ujian || '';
    const mapel = exam ? mapelList.find((m) => m.id === exam.id_mapel) : null;
    const mapelName = mapel?.nama || exam?.id_mapel || '';

    return [
      String(row.id_siswa ?? ''),
      String(studentName),
      String(resolvedKelasName),
      String(row.id_ujian ?? ''),
      String(examTitle),
      String(mapelName),
      toExcelScoreCell(row.nilai_asli),
      toExcelScoreCell(row.nilai_harian),
      toExcelScoreCell(row.nilai_tugas),
      toExcelScoreCell(row.nilai_katrol),
      String(row.status ?? ''),
      String(row.status_koreksi ?? ''),
    ];
  });
}

export function buildRekapXlsWorkbookBytes(input: RekapExportBuildInput): Uint8Array {
  const dataRows = buildRekapExportRows(input);
  const worksheet = XLSX.utils.aoa_to_sheet([
    [...REKAP_EXPORT_HEADERS],
    ...dataRows,
  ]);

  worksheet['!cols'] = [
    { wch: 18 }, // id_siswa
    { wch: 26 }, // nama_siswa
    { wch: 16 }, // kelas
    { wch: 18 }, // id_ujian
    { wch: 28 }, // judul_ujian
    { wch: 22 }, // nama_mapel
    { wch: 12 }, // nilai_asli
    { wch: 12 }, // nilai_harian
    { wch: 12 }, // nilai_tugas
    { wch: 12 }, // nilai_katrol
    { wch: 18 }, // status
    { wch: 18 }, // status_koreksi
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap Nilai');

  const out = XLSX.write(workbook, {
    bookType: 'biff8',
    type: 'array',
  }) as ArrayBuffer | Uint8Array;

  return out instanceof Uint8Array ? out : new Uint8Array(out);
}
