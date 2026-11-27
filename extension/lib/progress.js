// The progress state machine: an ordered list of steps that only moves forward. Each change is
// emitted as { type:'progress', step, index, total, label, status, message } so the web page can
// draw a checklist. Keep STEPS in sync with CONNECT_STEPS in src/hosted/extensionConnect.ts.
import { redact } from './keys.js';

export const STEPS = Object.freeze([
  Object.freeze({ id: 'open_dashboard', label: 'Opening the Shopify Dev Dashboard' }),
  Object.freeze({ id: 'create_app', label: 'Creating the app' }),
  Object.freeze({ id: 'set_permissions', label: 'Setting permissions' }),
  Object.freeze({ id: 'release', label: 'Releasing the app version' }),
  Object.freeze({ id: 'install', label: 'Installing on your store' }),
  Object.freeze({ id: 'read_keys', label: 'Reading the keys' }),
  Object.freeze({ id: 'done', label: 'Done' }),
]);

export const STEP_IDS = Object.freeze(STEPS.map((s) => s.id));

/** status: 'active' (working on it), 'waiting' (waiting for the user, e.g. to sign in), 'done'. */
export const STATUSES = Object.freeze(['active', 'waiting', 'done']);

/**
 * Create a tracker. `emit` gets every event (already redacted). Steps may be entered in order,
 * skipping is allowed (never backwards); re-entering the current step only updates its message.
 */
export function createProgress(emit) {
  let index = -1;
  let status = null;
  let last = null;

  const send = (nextStatus, message) => {
    const step = STEPS[index];
    const event = {
      type: 'progress',
      step: step.id,
      index,
      total: STEPS.length,
      label: step.label,
      status: nextStatus,
      message: redact(message ?? step.label),
    };
    status = nextStatus;
    const key = `${event.step}|${event.status}|${event.message}`;
    if (key === last) return event; // collapse repeats
    last = key;
    try { emit?.(event); } catch { /* a closed port must never break the run */ }
    return event;
  };

  return {
    /** Enter `stepId` (forward only). */
    start(stepId, message) {
      const next = STEP_IDS.indexOf(stepId);
      if (next < 0) throw new Error(`Unknown progress step: ${stepId}`);
      if (next < index) throw new Error(`Progress can't go back from ${STEPS[index].id} to ${stepId}`);
      index = next;
      return send(stepId === 'done' ? 'done' : 'active', message);
    },
    /** Update the message of the current step, staying active. */
    note(message) {
      if (index < 0) throw new Error('No step started yet');
      return send('active', message);
    },
    /** The current step now waits for the user (sign in, captcha…). */
    wait(message) {
      if (index < 0) throw new Error('No step started yet');
      return send('waiting', message);
    },
    get step() { return index < 0 ? null : STEPS[index].id; },
    get status() { return status; },
    get index() { return index; },
  };
}
