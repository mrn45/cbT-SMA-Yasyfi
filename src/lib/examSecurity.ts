export interface BlurViolationContext {
  activeElementTag?: string | null;
  activeElementIsEssay?: boolean;
  activeElementIsContentEditable?: boolean;
  isEssayFocused: boolean;
  lastEssayInteractionMs: number;
  lastInternalInteractionMs: number;
  isTouchDevice: boolean;
  documentHidden: boolean;
  documentHasFocus: boolean;
  nowMs: number;
  essayGraceMs?: number;
  interactionGraceMs?: number;
}

const SAFE_ACTIVE_TAGS = new Set([
  'IFRAME',
  'TEXTAREA',
  'INPUT',
  'SELECT',
  'OPTION',
  'BUTTON',
  'LABEL',
]);

/**
 * Determines whether a window.blur event represents a genuine departure from the exam
 * rather than normal interaction (typing essays, mobile soft keyboards, autofill/spellcheck
 * popups, clicking PG options, or scrolling the PDF iframe).
 */
export function shouldTriggerBlurViolation(ctx: BlurViolationContext): boolean {
  // If the document is already hidden, visibilitychange owns the violation — never double-count.
  if (ctx.documentHidden) return false;

  // If focus already returned to the document during the grace delay, it was a transient UI glitch.
  if (ctx.documentHasFocus) return false;

  // Touch/mobile devices constantly emit spurious window.blur when soft keyboards,
  // Gboard/iOS suggestion bars, clipboard menus, or address bars appear while typing essays.
  // Genuine app/tab switching on mobile reliably fires document.visibilitychange (hidden).
  if (ctx.isTouchDevice) return false;

  // Never flag while answering or right after interacting with an essay textarea.
  const essayGraceMs = ctx.essayGraceMs ?? 3000;
  if (ctx.isEssayFocused || ctx.activeElementIsEssay) return false;
  if (
    ctx.lastEssayInteractionMs > 0 &&
    ctx.nowMs - ctx.lastEssayInteractionMs <= essayGraceMs
  ) {
    return false;
  }

  // Never flag when focus is inside an exam form control or the question PDF iframe.
  const tag = (ctx.activeElementTag || '').toUpperCase();
  if (SAFE_ACTIVE_TAGS.has(tag) || ctx.activeElementIsContentEditable) {
    return false;
  }

  // Brief grace period after any internal click/key interaction inside the exam room
  // (e.g., clicking a radio label or scrollbar).
  const interactionGraceMs = ctx.interactionGraceMs ?? 800;
  if (
    ctx.lastInternalInteractionMs > 0 &&
    ctx.nowMs - ctx.lastInternalInteractionMs <= interactionGraceMs
  ) {
    return false;
  }

  return true;
}

export interface VisibilityViolationContext {
  documentHidden: boolean;
  visibilityState?: string;
  hiddenDurationMs: number;
  isSubmitting: boolean;
  isEssayFocused: boolean;
  activeElementIsEssay?: boolean;
  isComposing?: boolean;
  lastEssayInteractionMs: number;
  lastInternalInteractionMs: number;
  nowMs: number;
  minHiddenMs?: number;
  essayGraceMs?: number;
  interactionGraceMs?: number;
}

/**
 * Determines whether a document.visibilitychange (hidden) event is a genuine
 * departure from the exam tab/app rather than typing an essay (including mobile
 * full-screen IME/keyboard overlays) or actively answering questions.
 */
export function shouldTriggerVisibilityViolation(
  ctx: VisibilityViolationContext
): boolean {
  if (ctx.isSubmitting) return false;
  if (!ctx.documentHidden) return false;
  if (ctx.visibilityState && ctx.visibilityState !== 'hidden') return false;

  const minHiddenMs = ctx.minHiddenMs ?? 2500;
  if (ctx.hiddenDurationMs < minHiddenMs) return false;

  // Never flag while focused on, composing in, or recently typing an essay answer
  // (protects Android MIUI/ColorOS/Vivo full-screen keyboard overlays & spellcheck menus).
  const essayGraceMs = ctx.essayGraceMs ?? 5000;
  if (ctx.isEssayFocused || ctx.activeElementIsEssay || ctx.isComposing) {
    return false;
  }
  if (
    ctx.lastEssayInteractionMs > 0 &&
    ctx.nowMs - ctx.lastEssayInteractionMs <= essayGraceMs
  ) {
    return false;
  }

  // Brief grace window right after any active question interaction inside the exam room.
  const interactionGraceMs = ctx.interactionGraceMs ?? 1500;
  if (
    ctx.lastInternalInteractionMs > 0 &&
    ctx.nowMs - ctx.lastInternalInteractionMs <= interactionGraceMs
  ) {
    return false;
  }

  return true;
}

/**
 * Enforces a cooldown between recorded violations so a single switch that emits
 * rapid OS focus flickers is only counted once.
 */
export function shouldRecordViolation(
  lastViolationMs: number,
  nowMs: number,
  cooldownMs: number = 3000
): boolean {
  if (lastViolationMs <= 0) return true;
  return nowMs - lastViolationMs >= cooldownMs;
}

/**
 * Authoritative token requirement check for Student login.
 * Handles boolean, string ("false"/"true"), numeric (0/1), and missing settings cleanly.
 * Whenever fitur_token is explicitly OFF (false / "false" / 0), NEVER require a token.
 */
export function isStudentTokenRequired(
  settingsData: Record<string, any> | null | undefined
): boolean {
  if (!settingsData || typeof settingsData !== 'object') {
    return false;
  }
  const raw = settingsData.fitur_token;
  if (raw === undefined || raw === null) {
    return true;
  }
  if (typeof raw === 'boolean') {
    return raw;
  }
  if (typeof raw === 'number') {
    return raw !== 0;
  }
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'false' || normalized === '0' || normalized === 'off' || normalized === 'no') {
      return false;
    }
    if (normalized === 'true' || normalized === '1' || normalized === 'on' || normalized === 'yes') {
      return true;
    }
  }
  return Boolean(raw);
}
