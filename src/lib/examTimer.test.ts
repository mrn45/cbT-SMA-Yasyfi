import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLocalDateTimeMs,
  resolveExamStartTimeMs,
  computeExamTimerState,
} from './examTimer';
import { formatTime } from './utils';

test('parseLocalDateTimeMs parses datetime-local strings as local wall-clock time', () => {
  const ms = parseLocalDateTimeMs('2026-12-04T09:30');
  assert.notEqual(ms, null);
  const d = new Date(ms!);
  assert.equal(d.getFullYear(), 2026);
  assert.equal(d.getMonth(), 11); // December (0-indexed)
  assert.equal(d.getDate(), 4);
  assert.equal(d.getHours(), 9);
  assert.equal(d.getMinutes(), 30);
  assert.equal(d.getSeconds(), 0);

  const withSpace = parseLocalDateTimeMs('2026-12-04 09:30:45');
  assert.notEqual(withSpace, null);
  assert.equal(new Date(withSpace!).getSeconds(), 45);

  assert.equal(parseLocalDateTimeMs(''), null);
  assert.equal(parseLocalDateTimeMs(null), null);
  assert.equal(parseLocalDateTimeMs('invalid-date'), null);
  assert.equal(parseLocalDateTimeMs('2026-02-31T09:30'), null);
});

test('resolveExamStartTimeMs anchors to waktu_mulai during live scheduled exam window', () => {
  const scheduledStart = parseLocalDateTimeMs('2026-12-04T09:30')!;
  const nowDuringExam = scheduledStart + 56 * 60 * 1000; // 10:26 (56 min into 90 min exam)

  const resolved = resolveExamStartTimeMs(
    {
      waktuMulai: '2026-12-04T09:30',
      durasiMenit: 90,
      minKumpulMenit: 65,
      studentStartTimeMs: null,
    },
    nowDuringExam
  );

  assert.equal(resolved, scheduledStart);

  const state = computeExamTimerState(resolved, 90, 65, nowDuringExam);
  assert.equal(state.timeLeftSec, 34 * 60);
  assert.equal(state.submitLockLeftSec, 9 * 60);
  assert.equal(state.canSubmit, false);
  assert.equal(state.isTimeUp, false);
});

test('resolveExamStartTimeMs falls back to persisted studentStartTimeMs outside scheduled window', () => {
  const scheduledStart = parseLocalDateTimeMs('2026-12-01T09:30')!;
  const nowNextDay = scheduledStart + 48 * 60 * 60 * 1000; // 2 days later (makeup exam)
  const studentStartedAt = nowNextDay - 10 * 60 * 1000; // student started 10 min ago

  const resolved = resolveExamStartTimeMs(
    {
      waktuMulai: '2026-12-01T09:30',
      durasiMenit: 90,
      minKumpulMenit: 65,
      studentStartTimeMs: studentStartedAt,
    },
    nowNextDay
  );

  assert.equal(resolved, studentStartedAt);

  const state = computeExamTimerState(resolved, 90, 65, nowNextDay);
  assert.equal(state.timeLeftSec, 80 * 60);
  assert.equal(state.submitLockLeftSec, 55 * 60);
  assert.equal(state.canSubmit, false);
});

test('resolveExamStartTimeMs starts fresh at now when schedule expired and no active student attempt', () => {
  const scheduledStart = parseLocalDateTimeMs('2026-12-01T09:30')!;
  const nowNextDay = scheduledStart + 48 * 60 * 60 * 1000;

  const resolved = resolveExamStartTimeMs(
    {
      waktuMulai: '2026-12-01T09:30',
      durasiMenit: 60,
      minKumpulMenit: 30,
      studentStartTimeMs: null,
    },
    nowNextDay
  );

  assert.equal(resolved, nowNextDay);
  const state = computeExamTimerState(resolved, 60, 30, nowNextDay);
  assert.equal(state.timeLeftSec, 3600);
  assert.equal(state.submitLockLeftSec, 1800);
  assert.equal(state.isTimeUp, false);
});

test('computeExamTimerState keeps duration and submit-lock countdowns in exact 1-second lockstep', () => {
  const startMs = 1_700_000_000_000;
  const durasi = 90;
  const minKumpul = 65;
  const constantGapSec = (durasi - minKumpul) * 60; // 1500s (25 min)

  for (let sec = 0; sec < minKumpul * 60; sec += 37) {
    const state = computeExamTimerState(startMs, durasi, minKumpul, startMs + sec * 1000);
    assert.equal(state.elapsedSec, sec);
    assert.equal(state.timeLeftSec - state.submitLockLeftSec, constantGapSec);
    assert.equal(state.canSubmit, false);
  }

  // Exact unlock boundary
  const atUnlock = computeExamTimerState(startMs, durasi, minKumpul, startMs + 65 * 60 * 1000);
  assert.equal(atUnlock.submitLockLeftSec, 0);
  assert.equal(atUnlock.timeLeftSec, 25 * 60);
  assert.equal(atUnlock.canSubmit, true);
  assert.equal(atUnlock.isTimeUp, false);

  // Exact end boundary
  const atEnd = computeExamTimerState(startMs, durasi, minKumpul, startMs + 90 * 60 * 1000);
  assert.equal(atEnd.timeLeftSec, 0);
  assert.equal(atEnd.submitLockLeftSec, 0);
  assert.equal(atEnd.canSubmit, true);
  assert.equal(atEnd.isTimeUp, true);
});

test('computeExamTimerState clamps min_kumpul > durasi and handles zero min_kumpul', () => {
  const startMs = 1_700_000_000_000;

  const clamped = computeExamTimerState(startMs, 30, 50, startMs + 10 * 60 * 1000);
  assert.equal(clamped.minSubmitSec, 30 * 60);
  assert.equal(clamped.submitLockLeftSec, 20 * 60);
  assert.equal(clamped.timeLeftSec, 20 * 60);

  const noMin = computeExamTimerState(startMs, 30, 0, startMs);
  assert.equal(noMin.minSubmitSec, 0);
  assert.equal(noMin.submitLockLeftSec, 0);
  assert.equal(noMin.canSubmit, true);
});

test('formatTime clamps negative values cleanly to 00:00', () => {
  assert.equal(formatTime(-10), '00:00');
  assert.equal(formatTime(0), '00:00');
  assert.equal(formatTime(65), '01:05');
  assert.equal(formatTime(5400), '01:30:00');
});
