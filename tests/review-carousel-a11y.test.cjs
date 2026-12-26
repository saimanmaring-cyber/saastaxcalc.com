const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const source = fs.readFileSync('components/ecm/EcmDesignPartnersSection.tsx', 'utf8');

test('review carousel respects prefers-reduced-motion before auto-advancing', () => {
  assert.match(source, /prefers-reduced-motion:\s*reduce/);
  assert.match(source, /useSyncExternalStore\(/);
  assert.match(source, /if\s*\(total <= 1 \|\| isHoverPaused \|\| isFocusPaused \|\| prefersReducedMotion\)\s*return;/);
});

test('review carousel pauses on keyboard focus and resumes only when focus leaves the stage row', () => {
  assert.match(source, /onFocusCapture=\{/);
  assert.match(source, /:focus-visible/);
  assert.match(source, /onBlurCapture=\{/);
  assert.match(source, /e\.currentTarget\.contains\(e\.relatedTarget/);
});

test('review carousel preserves mouse-only pointer hover guard and touch ref', () => {
  assert.match(source, /e\.pointerType === "mouse"/);
  assert.match(source, /isTouchingRef\.current/);
});
