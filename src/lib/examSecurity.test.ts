import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isStudentTokenRequired,
  shouldRecordViolation,
  shouldTriggerBlurViolation,
  shouldTriggerVisibilityViolation,
} from './examSecurity';

test('shouldTriggerBlurViolation NEVER triggers while student is typing or interacting with essay', () => {
  const now = 10_000;

  assert.equal(
    shouldTriggerBlurViolation({
      activeElementTag: 'TEXTAREA',
      activeElementIsEssay: true,
      isEssayFocused: true,
      lastEssayInteractionMs: now - 100,
      lastInternalInteractionMs: now - 100,
      isTouchDevice: false,
      documentHidden: false,
      documentHasFocus: false,
      nowMs: now,
    }),
    false
  );

  // Even after textarea loses focus (e.g., spellcheck popup / mobile keyboard dismiss), grace window protects it
  assert.equal(
    shouldTriggerBlurViolation({
      activeElementTag: 'BODY',
      activeElementIsEssay: false,
      isEssayFocused: false,
      lastEssayInteractionMs: now - 1500,
      lastInternalInteractionMs: now - 1500,
      isTouchDevice: false,
      documentHidden: false,
      documentHasFocus: false,
      nowMs: now,
    }),
    false
  );
});

test('shouldTriggerBlurViolation NEVER triggers for PG controls, PDF iframe, or touch device soft keyboards', () => {
  const now = 20_000;

  for (const tag of ['INPUT', 'LABEL', 'BUTTON', 'IFRAME', 'SELECT']) {
    assert.equal(
      shouldTriggerBlurViolation({
        activeElementTag: tag,
        isEssayFocused: false,
        lastEssayInteractionMs: 0,
        lastInternalInteractionMs: 0,
        isTouchDevice: false,
        documentHidden: false,
        documentHasFocus: false,
        nowMs: now,
      }),
      false,
      `Expected ${tag} to not trigger blur violation`
    );
  }

  // Touch device spurious blur while tab is still visible
  assert.equal(
    shouldTriggerBlurViolation({
      activeElementTag: 'BODY',
      isEssayFocused: false,
      lastEssayInteractionMs: 0,
      lastInternalInteractionMs: 0,
      isTouchDevice: true,
      documentHidden: false,
      documentHasFocus: false,
      nowMs: now,
    }),
    false
  );
});

test('shouldTriggerBlurViolation triggers on genuine desktop window switch away from exam', () => {
  const now = 30_000;
  assert.equal(
    shouldTriggerBlurViolation({
      activeElementTag: 'BODY',
      isEssayFocused: false,
      lastEssayInteractionMs: now - 10_000,
      lastInternalInteractionMs: now - 5_000,
      isTouchDevice: false,
      documentHidden: false,
      documentHasFocus: false,
      nowMs: now,
    }),
    true
  );

  // If document already hid, visibilitychange handles it so blur should not double-count
  assert.equal(
    shouldTriggerBlurViolation({
      activeElementTag: 'BODY',
      isEssayFocused: false,
      lastEssayInteractionMs: 0,
      lastInternalInteractionMs: 0,
      isTouchDevice: false,
      documentHidden: true,
      documentHasFocus: false,
      nowMs: now,
    }),
    false
  );
});

test('shouldTriggerVisibilityViolation NEVER triggers while answering/typing essays or during brief OS flickers', () => {
  const now = 50_000;

  // Focused on essay textarea (e.g. Android full-screen keyboard overlay)
  assert.equal(
    shouldTriggerVisibilityViolation({
      documentHidden: true,
      visibilityState: 'hidden',
      hiddenDurationMs: 3000,
      isSubmitting: false,
      isEssayFocused: true,
      activeElementIsEssay: true,
      isComposing: false,
      lastEssayInteractionMs: now - 200,
      lastInternalInteractionMs: now - 200,
      nowMs: now,
    }),
    false
  );

  // Active IME composition in essay
  assert.equal(
    shouldTriggerVisibilityViolation({
      documentHidden: true,
      visibilityState: 'hidden',
      hiddenDurationMs: 3000,
      isSubmitting: false,
      isEssayFocused: false,
      activeElementIsEssay: false,
      isComposing: true,
      lastEssayInteractionMs: now - 10_000,
      lastInternalInteractionMs: now - 10_000,
      nowMs: now,
    }),
    false
  );

  // Recent essay typing within 5s grace window
  assert.equal(
    shouldTriggerVisibilityViolation({
      documentHidden: true,
      visibilityState: 'hidden',
      hiddenDurationMs: 3000,
      isSubmitting: false,
      isEssayFocused: false,
      activeElementIsEssay: false,
      isComposing: false,
      lastEssayInteractionMs: now - 3500,
      lastInternalInteractionMs: now - 3500,
      nowMs: now,
    }),
    false
  );

  // Brief flicker (< 2500ms)
  assert.equal(
    shouldTriggerVisibilityViolation({
      documentHidden: true,
      visibilityState: 'hidden',
      hiddenDurationMs: 1200,
      isSubmitting: false,
      isEssayFocused: false,
      activeElementIsEssay: false,
      isComposing: false,
      lastEssayInteractionMs: 0,
      lastInternalInteractionMs: 0,
      nowMs: now,
    }),
    false
  );

  // Genuine tab/app departure (>= 2500ms away, not typing essay)
  assert.equal(
    shouldTriggerVisibilityViolation({
      documentHidden: true,
      visibilityState: 'hidden',
      hiddenDurationMs: 2600,
      isSubmitting: false,
      isEssayFocused: false,
      activeElementIsEssay: false,
      isComposing: false,
      lastEssayInteractionMs: now - 10_000,
      lastInternalInteractionMs: now - 5_000,
      nowMs: now,
    }),
    true
  );
});

test('shouldRecordViolation enforces cooldown to prevent double-counting', () => {
  assert.equal(shouldRecordViolation(0, 5000), true);
  assert.equal(shouldRecordViolation(5000, 5500, 3000), false);
  assert.equal(shouldRecordViolation(5000, 7999, 3000), false);
  assert.equal(shouldRecordViolation(5000, 8000, 3000), true);
});

test('isStudentTokenRequired reliably enforces ON/OFF across booleans, strings, numbers, and missing docs', () => {
  assert.equal(isStudentTokenRequired({ fitur_token: false }), false);
  assert.equal(isStudentTokenRequired({ fitur_token: 'false' }), false);
  assert.equal(isStudentTokenRequired({ fitur_token: 'FALSE' }), false);
  assert.equal(isStudentTokenRequired({ fitur_token: 'off' }), false);
  assert.equal(isStudentTokenRequired({ fitur_token: 0 }), false);
  assert.equal(isStudentTokenRequired({ fitur_token: '0' }), false);

  assert.equal(isStudentTokenRequired({ fitur_token: true }), true);
  assert.equal(isStudentTokenRequired({ fitur_token: 'true' }), true);
  assert.equal(isStudentTokenRequired({ fitur_token: 1 }), true);
  assert.equal(isStudentTokenRequired({}), true);

  // If settings doc is temporarily unavailable/null, do not erroneously block students with a token modal
  assert.equal(isStudentTokenRequired(null), false);
  assert.equal(isStudentTokenRequired(undefined), false);
});
