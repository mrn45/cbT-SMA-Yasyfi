export interface KatrolRowInput {
  id: string;
  id_siswa: string;
  namaSiswa: string;
  id_kelas: string;
  namaKelas: string;
  nilaiAsli: number;
  nilaiHarian?: number;
  nilaiTugas?: number;
  status?: string;
}

export interface KatrolRowPreview extends KatrolRowInput {
  classMinAsli: number;
  classMaxAsli: number;
  classCount: number;
  nilaiBaru: number;
  selisih: number;
  nilaiKatrolAkhir: number;
}

export interface ClassKatrolSummary {
  id_kelas: string;
  namaKelas: string;
  jumlahSiswa: number;
  minAsli: number;
  maxAsli: number;
  minBaru: number;
  maxBaru: number;
  semuaSama: boolean;
}

export interface KatrolValidationResult {
  valid: boolean;
  error?: string;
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
 * Jika seluruh siswa di satu kelas memiliki nilai asli yang sama (X_max === X_min),
 * nilai dijaga dalam rentang [Y_min, Y_max] agar tidak terjadi pembagian nol.
 */
export function computeSingleKatrolScore(
  nilaiAsli: number,
  classMinAsli: number,
  classMaxAsli: number,
  targetMin: number,
  targetMax: number
): number {
  const x = Number.isFinite(nilaiAsli) ? nilaiAsli : 0;
  let scaled: number;

  if (classMaxAsli === classMinAsli) {
    if (x < targetMin) {
      scaled = targetMin;
    } else if (x > targetMax) {
      scaled = targetMax;
    } else {
      scaled = x;
    }
  } else {
    const ratio = (x - classMinAsli) / (classMaxAsli - classMinAsli);
    scaled = targetMin + ratio * (targetMax - targetMin);
  }

  const rounded = Math.round(scaled);
  return Math.max(0, Math.min(100, rounded));
}

export function computeNilaiAkhir(
  nilaiAsliBaru: number,
  nilaiHarian = 0,
  nilaiTugas = 0
): number {
  const harian = Number.isFinite(nilaiHarian) ? nilaiHarian : 0;
  const tugas = Number.isFinite(nilaiTugas) ? nilaiTugas : 0;
  const akhir = harian * 0.4 + tugas * 0.2 + nilaiAsliBaru * 0.4;
  return Math.round(akhir);
}

/**
 * Menghitung katrol nilai sempurna secara terpisah per kelas (id_kelas).
 * Nilai X_min dan X_max selalu dihitung hanya dari siswa dalam kelas yang sama.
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

  // Group stats by class id
  const classStats = new Map<
    string,
    {
      namaKelas: string;
      minAsli: number;
      maxAsli: number;
      count: number;
    }
  >();

  for (const row of rows) {
    const key = row.id_kelas || '__TANPA_KELAS__';
    const score = Number.isFinite(row.nilaiAsli) ? row.nilaiAsli : 0;
    const existing = classStats.get(key);
    if (!existing) {
      classStats.set(key, {
        namaKelas: row.namaKelas || 'Tanpa Kelas',
        minAsli: score,
        maxAsli: score,
        count: 1,
      });
    } else {
      if (score < existing.minAsli) existing.minAsli = score;
      if (score > existing.maxAsli) existing.maxAsli = score;
      existing.count += 1;
    }
  }

  const summaryAcc = new Map<string, ClassKatrolSummary>();

  const previews: KatrolRowPreview[] = rows.map((row) => {
    const key = row.id_kelas || '__TANPA_KELAS__';
    const stats = classStats.get(key)!;
    const score = Number.isFinite(row.nilaiAsli) ? row.nilaiAsli : 0;

    const nilaiBaru = computeSingleKatrolScore(
      score,
      stats.minAsli,
      stats.maxAsli,
      targetMin,
      targetMax
    );
    const selisih = nilaiBaru - score;
    const nilaiKatrolAkhir = computeNilaiAkhir(
      nilaiBaru,
      row.nilaiHarian ?? 0,
      row.nilaiTugas ?? 0
    );

    const existingSummary = summaryAcc.get(key);
    if (!existingSummary) {
      summaryAcc.set(key, {
        id_kelas: key,
        namaKelas: stats.namaKelas,
        jumlahSiswa: stats.count,
        minAsli: stats.minAsli,
        maxAsli: stats.maxAsli,
        minBaru: nilaiBaru,
        maxBaru: nilaiBaru,
        semuaSama: stats.minAsli === stats.maxAsli,
      });
    } else {
      if (nilaiBaru < existingSummary.minBaru) existingSummary.minBaru = nilaiBaru;
      if (nilaiBaru > existingSummary.maxBaru) existingSummary.maxBaru = nilaiBaru;
    }

    return {
      ...row,
      nilaiAsli: score,
      classMinAsli: stats.minAsli,
      classMaxAsli: stats.maxAsli,
      classCount: stats.count,
      nilaiBaru,
      selisih,
      nilaiKatrolAkhir,
    };
  });

  const summaries = Array.from(summaryAcc.values()).sort((a, b) =>
    a.namaKelas.localeCompare(b.namaKelas, 'id', { numeric: true })
  );

  return { previews, summaries };
}
