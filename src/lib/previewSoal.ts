export interface MengajarAssignment {
  id_kelas: string;
  id_mapel: string;
}

export interface KelasRecord {
  id: string;
  nama?: string;
  tingkat?: string;
}

export interface MapelRecord {
  id: string;
  nama?: string;
  kategori?: string;
}

export interface UjianPreviewRecord {
  id: string;
  judul: string;
  id_mapel: string;
  id_kelas: string;
  status?: string;
  durasi?: number;
  durasi_menit?: number;
  jml_soal?: number;
  jml_essay?: number;
  jml_opsi?: number;
  nilai_kkm?: number;
  waktu_mulai?: string;
  file_pdf?: string;
  link_soal_kelas?: Record<string, string>;
  kunci_jawaban?: Record<string, string>;
  kunci_jawaban_kelas?: Record<string, Record<string, string>>;
  bobot_jawaban?: Record<string, number>;
  bobot_jawaban_kelas?: Record<string, Record<string, number>>;
  tipe_soal?: Record<string, 'PG' | 'PG_KOMPLEK'>;
  tipe_soal_kelas?: Record<string, Record<string, 'PG' | 'PG_KOMPLEK'>>;
}

export interface ResolvedSoalSource {
  rawUrl: string;
  embedUrl: string;
  openUrl: string;
  sourceType: 'kelas' | 'utama' | 'kosong';
}

/**
 * Converts Google Drive / Docs / Slides / Sheets links or raw Drive IDs
 * into clean iframe-embeddable preview URLs, while leaving direct PDF URLs
 * and data URIs untouched.
 */
export function resolveSoalEmbedUrl(rawInput: string | null | undefined): string {
  const url = String(rawInput ?? '').trim();
  if (!url) return '';

  if (url.startsWith('data:') || url.startsWith('blob:')) {
    return url;
  }

  // Google Docs: https://docs.google.com/document/d/<ID>/edit?...
  const docsMatch = url.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/);
  if (docsMatch?.[1]) {
    return `https://docs.google.com/document/d/${docsMatch[1]}/preview`;
  }

  // Google Slides: https://docs.google.com/presentation/d/<ID>/edit?...
  const slidesMatch = url.match(/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/);
  if (slidesMatch?.[1]) {
    return `https://docs.google.com/presentation/d/${slidesMatch[1]}/preview`;
  }

  // Google Sheets: https://docs.google.com/spreadsheets/d/<ID>/edit?...
  const sheetsMatch = url.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (sheetsMatch?.[1]) {
    return `https://docs.google.com/spreadsheets/d/${sheetsMatch[1]}/preview`;
  }

  // Google Drive file link: /file/d/<ID>/view or /preview
  const driveFileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch?.[1]) {
    return `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`;
  }

  // Google Drive open?id=<ID> or uc?id=<ID>
  const driveQueryMatch = url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*[?&]?id=([a-zA-Z0-9_-]+)/);
  if (driveQueryMatch?.[1]) {
    return `https://drive.google.com/file/d/${driveQueryMatch[1]}/preview`;
  }

  // Bare Google Drive file ID (e.g. 1h7fgHpsQLuGd3dfLwA0o8-m8vWl4a-3N)
  if (/^[a-zA-Z0-9_-]{20,}$/.test(url)) {
    return `https://drive.google.com/file/d/${url}/preview`;
  }

  return url;
}

/**
 * Produces a safe external link for "Buka di Tab Baru".
 */
export function resolveSoalOpenUrl(rawInput: string | null | undefined): string {
  const url = String(rawInput ?? '').trim();
  if (!url) return '';
  if (/^[a-zA-Z0-9_-]{20,}$/.test(url)) {
    return `https://drive.google.com/file/d/${url}/view`;
  }
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  return '';
}

/**
 * Returns the sorted list of classes that a teacher is allowed to view
 * based on their `mengajar` assignments.
 */
export function getTeacherAllowedClasses(
  mengajar: MengajarAssignment[] | undefined | null,
  allKelas: KelasRecord[]
): KelasRecord[] {
  const sortedAll = [...allKelas].sort((a, b) =>
    String(a.nama || a.id).localeCompare(String(b.nama || b.id), 'id', { numeric: true })
  );

  if (!Array.isArray(mengajar) || mengajar.length === 0) {
    return sortedAll;
  }

  const teachesAllClasses = mengajar.some((m) => String(m.id_kelas) === 'ALL');
  if (teachesAllClasses) {
    return sortedAll;
  }

  const allowedIds = new Set(mengajar.map((m) => String(m.id_kelas)).filter(Boolean));
  const matched = sortedAll.filter((k) => allowedIds.has(String(k.id)));

  // Preserve any assigned class IDs even if missing from master kelas collection
  const existingIds = new Set(matched.map((k) => String(k.id)));
  for (const id of allowedIds) {
    if (!existingIds.has(id)) {
      matched.push({ id, nama: id });
    }
  }

  return matched.sort((a, b) =>
    String(a.nama || a.id).localeCompare(String(b.nama || b.id), 'id', { numeric: true })
  );
}

/**
 * Returns all unique subject IDs taught by the teacher across all assignments,
 * or `'ALL'` if they teach all subjects.
 */
export function getTeacherTaughtMapelIds(
  mengajar: MengajarAssignment[] | undefined | null,
  selectedKelasId?: string
): { isAll: boolean; mapelIds: string[] } {
  if (!Array.isArray(mengajar) || mengajar.length === 0) {
    return { isAll: true, mapelIds: [] };
  }

  const relevant = selectedKelasId
    ? mengajar.filter(
        (m) => String(m.id_kelas) === 'ALL' || String(m.id_kelas) === String(selectedKelasId)
      )
    : mengajar;

  if (relevant.some((m) => String(m.id_mapel) === 'ALL')) {
    return { isAll: true, mapelIds: [] };
  }

  const unique = Array.from(new Set(relevant.map((m) => String(m.id_mapel)).filter(Boolean)));
  return { isAll: false, mapelIds: unique };
}

/**
 * Filters exams strictly to those whose subject is taught by the teacher
 * in the selected class AND whose target class matches `selectedKelasId`.
 */
export function filterExamsForTeacherPreview(
  ujianList: UjianPreviewRecord[],
  mengajar: MengajarAssignment[] | undefined | null,
  selectedKelasId: string
): UjianPreviewRecord[] {
  if (!selectedKelasId) return [];

  const { isAll, mapelIds } = getTeacherTaughtMapelIds(mengajar, selectedKelasId);
  const allowedMapelSet = new Set(mapelIds);

  return ujianList
    .filter((u) => {
      // 1. Subject must be taught by this teacher in selectedKelasId
      if (!isAll && !allowedMapelSet.has(String(u.id_mapel))) {
        return false;
      }

      // 2. Exam must apply to selectedKelasId
      const examKelas = String(u.id_kelas || '');
      return examKelas === 'ALL' || examKelas === String(selectedKelasId);
    })
    .sort((a, b) => String(a.judul || '').localeCompare(String(b.judul || ''), 'id'));
}

/**
 * Resolves the exact question document source (class-specific link vs main PDF)
 * for an exam and selected class.
 */
export function resolveExamSoalSource(
  ujian: UjianPreviewRecord | null | undefined,
  selectedKelasId: string
): ResolvedSoalSource {
  if (!ujian) {
    return { rawUrl: '', embedUrl: '', openUrl: '', sourceType: 'kosong' };
  }

  const classLink =
    selectedKelasId && ujian.link_soal_kelas
      ? String(ujian.link_soal_kelas[selectedKelasId] ?? '').trim()
      : '';

  if (classLink) {
    return {
      rawUrl: classLink,
      embedUrl: resolveSoalEmbedUrl(classLink),
      openUrl: resolveSoalOpenUrl(classLink),
      sourceType: 'kelas',
    };
  }

  const mainPdf = String(ujian.file_pdf ?? '').trim();
  if (mainPdf) {
    return {
      rawUrl: mainPdf,
      embedUrl: resolveSoalEmbedUrl(mainPdf),
      openUrl: resolveSoalOpenUrl(mainPdf),
      sourceType: 'utama',
    };
  }

  return { rawUrl: '', embedUrl: '', openUrl: '', sourceType: 'kosong' };
}
