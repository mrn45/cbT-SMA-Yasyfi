export interface KatrolRowInput {
  id: string;
  id_siswa: string;
  namaSiswa: string;
  id_kelas: string;
  namaKelas: string;
  nilaiUjian: number;
  nilaiHarian: number | null;
  nilaiTugas: number | null;
  nilaiAkhir: number;
  hasHarianTugas: boolean;
  status?: string;
}

export interface KatrolRowPreview extends KatrolRowInput {
  classMinAkhir: number;
  classMaxAkhir: number;
  classCount: number;
  nilaiBaru: number;
  selisih: number;
}

export interface ClassKatrolSummary {
  id_kelas: string;
  namaKelas: string;
  jumlahSiswa: number;
  minAkhir: number;
  maxAkhir: number;
  minBaru: number;
  maxBaru: number;
  semuaSama: boolean;
}

export interface KatrolValidationResult {
  valid: boolean;
  error?: string;
}

export function parseOptionalScore(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  if (trimmed === '') return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/**
 * Memeriksa apakah siswa sudah memiliki input Nilai Harian DAN Nilai Tugas.
 */
export function hasHarianAndTugas(record: {
  nilai_harian?: unknown;
  nilai_tugas?: unknown;
}): boolean {
  return (
    parseOptionalScore(record.nilai_harian) !== null &&
    parseOptionalScore(record.nilai_tugas) !== null
  );
}

/**
 * Rumus Nilai Akhir standar (40% Harian + 20% Tugas + 40% Ujian).
 */
export function computeNilaiAkhir(
  nilaiUjian: number,
  nilaiHarian = 0,
  nilaiTugas = 0
): number {
  const ujian = Number.isFinite(nilaiUjian) ? nilaiUjian : 0;
  const harian = Number.isFinite(nilaiHarian) ? nilaiHarian : 0;
  const tugas = Number.isFinite(nilaiTugas) ? nilaiTugas : 0;
  const akhir = harian * 0.4 + tugas * 0.2 + ujian * 0.4;
  return Math.round(akhir);
}

/**
 * Mengambil Nilai Akhir (`nilai_katrol`) saat ini untuk penyesuaian nilai akhir:
 * - Jika `nilai_katrol` tersimpan > 0, gunakan nilai tersebut.
 * - Jika `nilai_katrol === 0` dan harian/tugas sudah pernah diinput, gunakan 0.
 * - Jika `nilai_katrol` belum diproses (kosong atau 0 dari submit awal saat ujian > 0),
 *   hitung menggunakan rumus Nilai Akhir standar (40% harian + 20% tugas + 40% ujian).
 */
export function resolveCurrentNilaiAkhir(record: {
  nilai_asli?: unknown;
  nilai_harian?: unknown;
  nilai_tugas?: unknown;
  nilai_katrol?: unknown;
}): number {
  const storedKatrol = parseOptionalScore(record.nilai_katrol);
  const ujian = parseOptionalScore(record.nilai_asli) ?? 0;
  const harian = parseOptionalScore(record.nilai_harian);
  const tugas = parseOptionalScore(record.nilai_tugas);

  if (storedKatrol !== null) {
    if (storedKatrol > 0 || harian !== null || tugas !== null || ujian === 0) {
      return Math.max(0, Math.min(100, Math.round(storedKatrol)));
    }
  }

  return Math.max(
    0,
    Math.min(100, computeNilaiAkhir(ujian, harian ?? 0, tugas ?? 0))
  );
}

/**
 * Menghitung penyesuaian massal pada Nilai Akhir (tambah poin atau persentase),
 * dibatasi dalam rentang 0..100.
 */
export function applyMassalNilaiAkhir(
  currentNilaiAkhir: number,
  type: 'tambah' | 'persen',
  value: number
): number {
  const base = Number.isFinite(currentNilaiAkhir) ? currentNilaiAkhir : 0;
  const delta = Number.isFinite(value) ? value : 0;
  let next = base;
  if (type === 'tambah') {
    next = base + delta;
  } else if (type === 'persen') {
    next = base + Math.round(base * (delta / 100));
  }
  return Math.max(0, Math.min(100, Math.round(next)));
}

export function validateKatrolRange(
  targetMinRaw: string | number,
  targetMaxRaw: string | number
): KatrolValidationResult {
  const minStr = String(targetMinRaw).trim();
  const maxStr = String(targetMaxRaw).trim();

  if (minStr === '' || maxStr === '') {
    return {
      valid: false,
      error: 'Nilai terendah dan nilai terbesar yang diinginkan wajib diisi.',
    };
  }

  const targetMin = Number(minStr);
  const targetMax = Number(maxStr);

  if (!Number.isFinite(targetMin) || !Number.isFinite(targetMax)) {
    return {
      valid: false,
      error: 'Nilai terendah dan nilai terbesar harus berupa angka yang valid.',
    };
  }

  if (targetMin < 0 || targetMin > 100 || targetMax < 0 || targetMax > 100) {
    return {
      valid: false,
      error: 'Nilai target harus berada dalam rentang 0 sampai 100.',
    };
  }

  if (targetMin > targetMax) {
    return {
      valid: false,
      error: 'Nilai terendah yang diinginkan tidak boleh lebih besar dari nilai terbesar.',
    };
  }

  return { valid: true };
}

/**
 * Rumus Katrol Nilai Sempurna dalam satu kelas (Linear Min-Max Scaling):
 *   N_baru = Y_min + ((X - X_min) / (X_max - X_min)) * (Y_max - Y_min)
 *
 * Jika seluruh siswa di satu kelas memiliki nilai akhir yang sama (X_max === X_min),
 * nilai dijaga dalam rentang [Y_min, Y_max] agar tidak terjadi pembagian nol.
 */
export function computeSingleKatrolScore(
  nilaiAkhir: number,
  classMinAkhir: number,
  classMaxAkhir: number,
  targetMin: number,
  targetMax: number
): number {
  const x = Number.isFinite(nilaiAkhir) ? nilaiAkhir : 0;
  let scaled: number;

  if (classMaxAkhir === classMinAkhir) {
    if (x < targetMin) {
      scaled = targetMin;
    } else if (x > targetMax) {
      scaled = targetMax;
    } else {
      scaled = x;
    }
  } else {
    const ratio = (x - classMinAkhir) / (classMaxAkhir - classMinAkhir);
    scaled = targetMin + ratio * (targetMax - targetMin);
  }

  const rounded = Math.round(scaled);
  return Math.max(0, Math.min(100, rounded));
}

/**
 * Menghitung katrol nilai sempurna secara terpisah per kelas (id_kelas)
 * berdasarkan Nilai Akhir (`nilaiAkhir`), tanpa mengubah Nilai Ujian/Harian/Tugas.
 */
export function calculateClassKatrol(
  rows: KatrolRowInput[],
  targetMin: number,
  targetMax: number
): {
  previews: KatrolRowPreview[];
  summaries: ClassKatrolSummary[];
} {
  if (rows.length === 0) {
    return { previews: [], summaries: [] };
  }

  const classStats = new Map<
    string,
    {
      namaKelas: string;
      minAkhir: number;
      maxAkhir: number;
      count: number;
    }
  >();

  for (const row of rows) {
    const key = row.id_kelas || '__TANPA_KELAS__';
    const score = Number.isFinite(row.nilaiAkhir) ? row.nilaiAkhir : 0;
    const existing = classStats.get(key);
    if (!existing) {
      classStats.set(key, {
        namaKelas: row.namaKelas || 'Tanpa Kelas',
        minAkhir: score,
        maxAkhir: score,
        count: 1,
      });
    } else {
      if (score < existing.minAkhir) existing.minAkhir = score;
      if (score > existing.maxAkhir) existing.maxAkhir = score;
      existing.count += 1;
    }
  }

  const summaryAcc = new Map<string, ClassKatrolSummary>();

  const previews: KatrolRowPreview[] = rows.map((row) => {
    const key = row.id_kelas || '__TANPA_KELAS__';
    const stats = classStats.get(key)!;
    const score = Number.isFinite(row.nilaiAkhir) ? row.nilaiAkhir : 0;

    const nilaiBaru = computeSingleKatrolScore(
      score,
      stats.minAkhir,
      stats.maxAkhir,
      targetMin,
      targetMax
    );
    const selisih = nilaiBaru - score;

    const existingSummary = summaryAcc.get(key);
    if (!existingSummary) {
      summaryAcc.set(key, {
        id_kelas: key,
        namaKelas: stats.namaKelas,
        jumlahSiswa: stats.count,
        minAkhir: stats.minAkhir,
        maxAkhir: stats.maxAkhir,
        minBaru: nilaiBaru,
        maxBaru: nilaiBaru,
        semuaSama: stats.minAkhir === stats.maxAkhir,
      });
    } else {
      if (nilaiBaru < existingSummary.minBaru) existingSummary.minBaru = nilaiBaru;
      if (nilaiBaru > existingSummary.maxBaru) existingSummary.maxBaru = nilaiBaru;
    }

    return {
      ...row,
      nilaiAkhir: score,
      classMinAkhir: stats.minAkhir,
      classMaxAkhir: stats.maxAkhir,
      classCount: stats.count,
      nilaiBaru,
      selisih,
    };
  });

  const summaries = Array.from(summaryAcc.values()).sort((a, b) =>
    a.namaKelas.localeCompare(b.namaKelas, 'id', { numeric: true })
  );

  return { previews, summaries };
}
