export type QuestionType = 'PG' | 'PG_KOMPLEK';

export interface ExamScoringConfig {
  kunciJawaban: Record<string, string | string[]>;
  bobotJawaban: Record<string, number>;
  tipeSoal: Record<string, QuestionType>;
}

export interface GradeSubmissionInput {
  jawaban: Record<string, string | string[]>;
  jmlSoalPg: number;
  kunciJawaban: Record<string, string | string[]>;
  bobotJawaban?: Record<string, number>;
  tipeSoal?: Record<string, QuestionType>;
}

export interface GradeSubmissionResult {
  benarPg: number;
  score: number;
  earnedWeight: number;
  totalWeight: number;
}

/**
 * Parses a single-choice or multi-choice answer string/array into a sorted,
 * deduplicated list of uppercase option letters (e.g. "c, A" -> ["A", "C"]).
 */
export function parseOptionList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return Array.from(
      new Set(
        value
          .map((item) => String(item ?? '').trim().toUpperCase())
          .filter(Boolean)
      )
    ).sort();
  }
  if (typeof value === 'string') {
    return Array.from(
      new Set(
        value
          .split(',')
          .map((item) => item.trim().toUpperCase())
          .filter(Boolean)
      )
    ).sort();
  }
  return [];
}

/**
 * Formats a list of option letters into a canonical sorted comma-separated string.
 */
export function formatOptionList(options: string[]): string {
  return parseOptionList(options).join(',');
}

/**
 * Toggles an option letter inside a PG Komplek selection and returns the canonical string.
 */
export function toggleComplexOption(currentValue: unknown, option: string): string {
  const normalizedOption = option.trim().toUpperCase();
  if (!normalizedOption) return formatOptionList(parseOptionList(currentValue));
  const current = parseOptionList(currentValue);
  if (current.includes(normalizedOption)) {
    return formatOptionList(current.filter((item) => item !== normalizedOption));
  }
  return formatOptionList([...current, normalizedOption]);
}

/**
 * Adjusts an existing answer key value when switching between PG and PG_KOMPLEK.
 */
export function normalizeKeyForType(currentValue: unknown, targetType: QuestionType): string {
  const parsed = parseOptionList(currentValue);
  if (parsed.length === 0) return '';
  if (targetType === 'PG') {
    return parsed[0];
  }
  return parsed.join(',');
}

/**
 * Resolves the active question type for a given question number on an exam,
 * accounting for per-class configurations when id_kelas === 'ALL'.
 */
export function resolveQuestionType(
  exam: {
    id_kelas?: string;
    tipe_soal?: Record<string, QuestionType>;
    tipe_soal_kelas?: Record<string, Record<string, QuestionType>>;
  } | null | undefined,
  idKelas: string | undefined,
  nomor: number
): QuestionType {
  if (!exam) return 'PG';
  const key = String(nomor);
  if (exam.id_kelas === 'ALL' && idKelas && exam.tipe_soal_kelas?.[idKelas]) {
    const classType = exam.tipe_soal_kelas[idKelas][key] ?? exam.tipe_soal_kelas[idKelas][nomor as unknown as string];
    if (classType === 'PG_KOMPLEK') return 'PG_KOMPLEK';
    if (classType === 'PG') return 'PG';
  }
  const baseType = exam.tipe_soal?.[key] ?? exam.tipe_soal?.[nomor as unknown as string];
  return baseType === 'PG_KOMPLEK' ? 'PG_KOMPLEK' : 'PG';
}

/**
 * Resolves answer keys, weights, and question types for an exam submission,
 * supporting both single-class exams and id_kelas === 'ALL' per-class configs.
 */
export function resolveExamScoringConfig(
  ujianData: Record<string, any> | null | undefined,
  idKelas?: string
): ExamScoringConfig {
  if (!ujianData) {
    return { kunciJawaban: {}, bobotJawaban: {}, tipeSoal: {} };
  }

  const isAllClasses = ujianData.id_kelas === 'ALL';
  const classKunci = isAllClasses && idKelas ? ujianData.kunci_jawaban_kelas?.[idKelas] : undefined;
  const classBobot = isAllClasses && idKelas ? ujianData.bobot_jawaban_kelas?.[idKelas] : undefined;
  const classTipe = isAllClasses && idKelas ? ujianData.tipe_soal_kelas?.[idKelas] : undefined;

  return {
    kunciJawaban: (classKunci && Object.keys(classKunci).length > 0 ? classKunci : ujianData.kunci_jawaban) || {},
    bobotJawaban: (classBobot && Object.keys(classBobot).length > 0 ? classBobot : ujianData.bobot_jawaban) || {},
    tipeSoal: (classTipe && Object.keys(classTipe).length > 0 ? classTipe : ujianData.tipe_soal) || {},
  };
}

/**
 * Evaluates whether a student's answer matches the answer key for PG or PG Komplek.
 */
export function isQuestionAnswerCorrect(
  studentAnswer: unknown,
  answerKey: unknown,
  questionType: QuestionType = 'PG'
): boolean {
  const keyOpts = parseOptionList(answerKey);
  if (keyOpts.length === 0) return false;

  const studentOpts = parseOptionList(studentAnswer);
  if (studentOpts.length === 0) return false;

  if (questionType === 'PG_KOMPLEK' || keyOpts.length > 1) {
    if (studentOpts.length !== keyOpts.length) return false;
    return keyOpts.every((opt, idx) => studentOpts[idx] === opt);
  }

  return studentOpts.length === 1 && studentOpts[0] === keyOpts[0];
}

/**
 * Computes total correct PG count and final 0-100 score supporting mixed PG and PG Komplek
 * with optional per-question custom weights.
 */
export function gradeExamSubmission({
  jawaban,
  jmlSoalPg,
  kunciJawaban,
  bobotJawaban = {},
  tipeSoal = {},
}: GradeSubmissionInput): GradeSubmissionResult {
  const hasCustomWeights = Object.keys(bobotJawaban).length > 0;
  let totalWeight = 0;

  if (hasCustomWeights) {
    for (let i = 1; i <= jmlSoalPg; i++) {
      totalWeight += Number(bobotJawaban[i] ?? bobotJawaban[String(i)]) || 1;
    }
  } else {
    totalWeight = jmlSoalPg;
  }

  let benarPg = 0;
  let earnedWeight = 0;

  for (const idS in jawaban) {
    if (!idS.startsWith('essay_')) {
      const noMatch = idS.match(/\d+/);
      if (noMatch) {
        const no = parseInt(noMatch[0], 10);
        if (no < 1 || no > jmlSoalPg) continue;
        const keyVal = kunciJawaban[no] ?? kunciJawaban[String(no)];
        const qType = tipeSoal[no] ?? tipeSoal[String(no)] ?? 'PG';
        if (isQuestionAnswerCorrect(jawaban[idS], keyVal, qType)) {
          benarPg++;
          const weight = hasCustomWeights
            ? (Number(bobotJawaban[no] ?? bobotJawaban[String(no)]) || 1)
            : 1;
          earnedWeight += weight;
        }
      }
    }
  }

  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

  return {
    benarPg,
    score,
    earnedWeight,
    totalWeight,
  };
}
