import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseOptionList,
  formatOptionList,
  toggleComplexOption,
  normalizeKeyForType,
  resolveQuestionType,
  resolveExamScoringConfig,
  isQuestionAnswerCorrect,
  gradeExamSubmission,
} from './examGrading';

test('parseOptionList and formatOptionList normalize, deduplicate, and sort options', () => {
  assert.deepEqual(parseOptionList('c, a, C, b '), ['A', 'B', 'C']);
  assert.deepEqual(parseOptionList(['d', 'A', 'd']), ['A', 'D']);
  assert.deepEqual(parseOptionList(''), []);
  assert.equal(formatOptionList(['C', 'A', 'C']), 'A,C');
});

test('toggleComplexOption adds and removes options cleanly', () => {
  let val = toggleComplexOption('', 'C');
  assert.equal(val, 'C');
  val = toggleComplexOption(val, 'A');
  assert.equal(val, 'A,C');
  val = toggleComplexOption(val, 'D');
  assert.equal(val, 'A,C,D');
  val = toggleComplexOption(val, 'C');
  assert.equal(val, 'A,D');
  val = toggleComplexOption(val, 'A');
  assert.equal(val, 'D');
  val = toggleComplexOption(val, 'D');
  assert.equal(val, '');
});

test('normalizeKeyForType preserves single option when switching to PG and all options for PG_KOMPLEK', () => {
  assert.equal(normalizeKeyForType('A,C,D', 'PG'), 'A');
  assert.equal(normalizeKeyForType('B', 'PG_KOMPLEK'), 'B');
  assert.equal(normalizeKeyForType('', 'PG'), '');
  assert.equal(normalizeKeyForType('C,A', 'PG_KOMPLEK'), 'A,C');
});

test('isQuestionAnswerCorrect handles PG and order-insensitive exact match for PG_KOMPLEK', () => {
  assert.equal(isQuestionAnswerCorrect('A', 'A', 'PG'), true);
  assert.equal(isQuestionAnswerCorrect('B', 'A', 'PG'), false);
  assert.equal(isQuestionAnswerCorrect('A,B', 'A', 'PG'), false);

  assert.equal(isQuestionAnswerCorrect('C,A', 'A,C', 'PG_KOMPLEK'), true);
  assert.equal(isQuestionAnswerCorrect('A', 'A,C', 'PG_KOMPLEK'), false);
  assert.equal(isQuestionAnswerCorrect('A,B,C', 'A,C', 'PG_KOMPLEK'), false);
  assert.equal(isQuestionAnswerCorrect('', 'A,C', 'PG_KOMPLEK'), false);
});

test('gradeExamSubmission scores mixed PG and PG_KOMPLEK with equal and custom weights', () => {
  const equalResult = gradeExamSubmission({
    jawaban: {
      Soal1: 'A',
      Soal2: 'C,A',
      Soal3: 'B', // partial wrong for PG_KOMPLEK key B,D
      Soal4: 'D',
      essay_1: 'Penjelasan panjang',
    },
    jmlSoalPg: 4,
    kunciJawaban: { 1: 'A', 2: 'A,C', 3: 'B,D', 4: 'D' },
    tipeSoal: { 1: 'PG', 2: 'PG_KOMPLEK', 3: 'PG_KOMPLEK', 4: 'PG' },
  });
  assert.equal(equalResult.benarPg, 3);
  assert.equal(equalResult.score, 75);

  const weightedResult = gradeExamSubmission({
    jawaban: {
      Soal1: 'A',     // weight 1 -> correct
      Soal2: 'A,C',   // weight 3 -> correct
      Soal3: 'A',     // weight 2 -> wrong
    },
    jmlSoalPg: 3,
    kunciJawaban: { 1: 'A', 2: 'A,C', 3: 'B,D' },
    bobotJawaban: { 1: 1, 2: 3, 3: 2 },
    tipeSoal: { 1: 'PG', 2: 'PG_KOMPLEK', 3: 'PG_KOMPLEK' },
  });
  assert.equal(weightedResult.benarPg, 2);
  assert.equal(weightedResult.earnedWeight, 4);
  assert.equal(weightedResult.totalWeight, 6);
  assert.equal(weightedResult.score, 67);
});

test('resolveQuestionType and resolveExamScoringConfig handle single-class and ALL-class exams', () => {
  const allClassExam = {
    id_kelas: 'ALL',
    kunci_jawaban_kelas: { K1: { 1: 'A', 2: 'A,B' } },
    bobot_jawaban_kelas: { K1: { 1: 1, 2: 2 } },
    tipe_soal_kelas: { K1: { 1: 'PG' as const, 2: 'PG_KOMPLEK' as const } },
  };
  assert.equal(resolveQuestionType(allClassExam, 'K1', 1), 'PG');
  assert.equal(resolveQuestionType(allClassExam, 'K1', 2), 'PG_KOMPLEK');
  assert.equal(resolveQuestionType(allClassExam, 'K2', 2), 'PG');

  const cfg = resolveExamScoringConfig(allClassExam, 'K1');
  assert.deepEqual(cfg.kunciJawaban, { 1: 'A', 2: 'A,B' });
  assert.deepEqual(cfg.bobotJawaban, { 1: 1, 2: 2 });
  assert.deepEqual(cfg.tipeSoal, { 1: 'PG', 2: 'PG_KOMPLEK' });
});
