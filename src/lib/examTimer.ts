export interface ExamTimerConfig {
  waktuMulai?: string | null;
  durasiMenit: number;
  minKumpulMenit?: number;
  studentStartTimeMs?: number | null;
}

export interface ExamTimerState {
  totalDurationSec: number;
  minSubmitSec: number;
  elapsedSec: number;
  timeLeftSec: number;
  submitLockLeftSec: number;
  canSubmit: boolean;
  isTimeUp: boolean;
}

/**
 * Parses an exam schedule string into epoch milliseconds.
 * Strings without a timezone offset (e.g. HTML datetime-local "2026-12-04T09:30" or "2026-12-04 09:30")
 * are parsed explicitly as local wall-clock time across all browsers/WebViews.
 */
export function parseLocalDateTimeMs(value?: string | null): number | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Match "YYYY-MM-DDTHH:mm" or "YYYY-MM-DD HH:mm(:ss)" without explicit timezone suffix
  const localMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/
  );
  if (localMatch) {
    const year = Number(localMatch[1]);
    const month = Number(localMatch[2]);
    const day = Number(localMatch[3]);
    const hour = Number(localMatch[4]);
    const minute = Number(localMatch[5]);
    const second = Number(localMatch[6] || '0');
    const date = new Date(year, month - 1, day, hour, minute, second, 0);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day ||
      date.getHours() !== hour ||
      date.getMinutes() !== minute
    ) {
      return null;
    }
    return date.getTime();
  }

  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Resolves the single authoritative start timestamp (epoch ms) used to drive BOTH
 * the exam duration countdown and the minimum-time-to-submit countdown in lockstep.
 *
 * Priority:
 * 1. If the exam has a valid scheduled `waktu_mulai` and `nowMs` is currently inside
 *    the live window `[scheduledStartMs, scheduledEndMs)`, anchor to `scheduledStartMs`.
 *    This keeps every student in the session and every page refresh synchronized to
 *    the official schedule (e.g., 09:30 start -> 11:00 end, 10:35 submit unlock).
 * 2. Otherwise (makeup exam / started early / missing schedule), use the persisted
 *    `studentStartTimeMs` if it is valid and still within `[studentStartTimeMs, studentEndMs)`.
 * 3. Fallback to `nowMs` for a brand-new unscheduled/makeup attempt.
 */
export function resolveExamStartTimeMs(
  config: ExamTimerConfig,
  nowMs: number = Date.now()
): number {
  const durationMin = Math.max(0, Number(config.durasiMenit) || 0);
  const totalDurationMs = Math.round(durationMin * 60 * 1000);

  const scheduledStartMs = parseLocalDateTimeMs(config.waktuMulai);
  if (
    scheduledStartMs !== null &&
    totalDurationMs > 0 &&
    nowMs >= scheduledStartMs &&
    nowMs < scheduledStartMs + totalDurationMs
  ) {
    return scheduledStartMs;
  }

  const studentStart = Number(config.studentStartTimeMs);
  if (
    Number.isFinite(studentStart) &&
    studentStart > 0 &&
    studentStart <= nowMs + 60_000
  ) {
    if (totalDurationMs === 0 || nowMs < studentStart + totalDurationMs) {
      return studentStart;
    }
  }

  return nowMs;
}

/**
 * Computes both remaining exam time and remaining submit-lock time from a single
 * `(startTimeMs, nowMs)` pair so both countdowns always tick in exact lockstep
 * and immediately catch up after tab throttling or device sleep.
 */
export function computeExamTimerState(
  startTimeMs: number,
  durasiMenit: number,
  minKumpulMenit: number = 0,
  nowMs: number = Date.now()
): ExamTimerState {
  const totalDurationSec = Math.max(0, Math.round((Number(durasiMenit) || 0) * 60));
  const rawMinSubmitSec = Math.max(0, Math.round((Number(minKumpulMenit) || 0) * 60));
  const minSubmitSec =
    totalDurationSec > 0 ? Math.min(rawMinSubmitSec, totalDurationSec) : 0;

  const rawElapsedSec = Math.floor((nowMs - startTimeMs) / 1000);
  const elapsedSec = Math.max(0, rawElapsedSec);

  const timeLeftSec = Math.max(0, totalDurationSec - elapsedSec);
  const submitLockLeftSec = Math.max(0, minSubmitSec - elapsedSec);
  const isTimeUp = totalDurationSec > 0 && timeLeftSec <= 0;
  const canSubmit = submitLockLeftSec <= 0 || isTimeUp;

  return {
    totalDurationSec,
    minSubmitSec,
    elapsedSec,
    timeLeftSec,
    submitLockLeftSec,
    canSubmit,
    isTimeUp,
  };
}
