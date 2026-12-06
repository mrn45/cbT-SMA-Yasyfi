import { gradeExamSubmission, resolveExamScoringConfig } from './examGrading';

export const STATUS_SEDANG_MENGERJAKAN = 'Sedang Mengerjakan';
export const STATUS_SELESAI = 'Selesai';
export const STATUS_DIPAKSA_SELESAI = 'Dipaksa Selesai';

export function normalizeSavedAnswers(rawAnswers: unknown): Record<string, string> {
  if (!rawAnswers) return {};

  let source: unknown = rawAnswers;
  if (typeof source === 'string') {
    const trimmed = source.trim();
    if (!trimmed) return {};
    try {
      source = JSON.parse(trimmed);
    } catch {
      return {};
    }
  }

  if (typeof source !== 'object' || source === null || Array.isArray(source)) {
    return {};
  }

  const normalized: Record<string, string> = {};
  for (const [key, val] of Object.entries(source as Record<string, unknown>)) {
    if (val === undefined || val === null) continue;
    const strVal = String(val).trim();
    if (strVal !== '') {
      normalized[key] = strVal;
    }
  }
  return normalized;
}

export function mergeSavedAnswers(
  existingRaw: unknown,
  incomingRaw: unknown
): Record<string, string> {
  const base = normalizeSavedAnswers(existingRaw);
  const incoming = normalizeSavedAnswers(incomingRaw);
  return { ...base, ...incoming };
}

export function countAnsweredQuestions(answers: Record<string, string>): number {
  return Object.values(answers).filter((v) => String(v || '').trim() !== '').length;
}

export interface BuildNilaiPayloadInput {
  idUjian: string;
  idSiswa: string;
  studentKelasId?: string;
  ujianData: Record<string, any>;
  jawaban: unknown;
  status: typeof STATUS_SELESAI | typeof STATUS_DIPAKSA_SELESAI;
  jmlEssayOverride?: number;
  nowMs?: number;
  terindikasiCurang?: boolean;
  alasanSelesai?: string;
}

export interface BuiltNilaiResult {
  nilaiPayload: {
    id_ujian: string;
    id_siswa: string;
    nilai_pg: number;
    nilai_asli: number;
    benar_pg: number;
    nilai_katrol: number;
    status: typeof STATUS_SELESAI | typeof STATUS_DIPAKSA_SELESAI;
    jawaban_essay: string;
    status_koreksi: 'Belum Dikoreksi' | 'Tidak Ada Essay';
    createdAt: number;
    terindikasi_curang?: boolean;
    alasan_selesai?: string;
  };
  normalizedAnswers: Record<string, string>;
  terjawab: number;
}

export function buildNilaiPayload(input: BuildNilaiPayloadInput): BuiltNilaiResult {
  const ujianData = input.ujianData || {};
  const jmlSoalPg = Number(ujianData.jml_soal) || 0;
  const jmlEssay =
    input.jmlEssayOverride !== undefined
      ? Number(input.jmlEssayOverride) || 0
      : Number(ujianData.jml_essay) || 0;

  const normalizedAnswers = normalizeSavedAnswers(input.jawaban);
  const { kunciJawaban, bobotJawaban, tipeSoal } = resolveExamScoringConfig(
    ujianData,
    input.studentKelasId
  );
  const { benarPg, score } = gradeExamSubmission({
    jawaban: normalizedAnswers,
    jmlSoalPg,
    kunciJawaban,
    bobotJawaban,
    tipeSoal,
  });

  const nilaiPayload: BuiltNilaiResult['nilaiPayload'] = {
    id_ujian: input.idUjian,
    id_siswa: input.idSiswa,
    nilai_pg: score,
    nilai_asli: score,
    benar_pg: benarPg,
    nilai_katrol: 0,
    status: input.status,
    jawaban_essay: JSON.stringify(normalizedAnswers),
    status_koreksi: jmlEssay > 0 ? 'Belum Dikoreksi' : 'Tidak Ada Essay',
    createdAt: input.nowMs ?? Date.now(),
  };

  if (input.terindikasiCurang) {
    nilaiPayload.terindikasi_curang = true;
  }
  if (input.alasanSelesai) {
    nilaiPayload.alasan_selesai = input.alasanSelesai;
  }

  return {
    nilaiPayload,
    normalizedAnswers,
    terjawab: countAnsweredQuestions(normalizedAnswers),
  };
}

/**
 * Builds the progres update payload when Admin/Pengawas reopens access for a
 * force-finished / cheating-flagged student via "Buka Akses Ujian", preserving
 * every previously saved PG, PG Komplek, and Essay answer.
 */
export function buildReopenAccessUpdate(
  progresJawaban: unknown,
  nilaiJawaban: unknown,
  nowMs: number = Date.now()
) {
  const preservedAnswers = mergeSavedAnswers(nilaiJawaban, progresJawaban);
  return {
    status: STATUS_SEDANG_MENGERJAKAN,
    force_submit: false,
    terindikasi_curang: false,
    alasan_selesai: '',
    jawaban_sementara: preservedAnswers,
    terjawab: countAnsweredQuestions(preservedAnswers),
    reopened_at: nowMs,
  };
}
