import type { CognitiveState } from '../core/types.js';

/** How long energy/focus readings stay trustworthy after a check-in. */
export const LEVELS_TTL_MS = 6 * 60 * 60 * 1000;

const MINUTE_MS = 60 * 1000;

/**
 * A check-in describes a moment, not a permanent truth: the available time
 * window shrinks as the clock runs, and energy/focus readings go stale after
 * a few hours. Without this, `checkin --time 15` from yesterday would filter
 * task selection forever. Freshness is derived at read time from
 * `checkedInAt` and never persisted; states without the timestamp (older
 * files, or never checked in) are returned unchanged.
 */
export function effectiveCognitiveState(
  state: CognitiveState,
  atMs = Date.now(),
): CognitiveState {
  if (!state.checkedInAt) return state;
  const checkedInMs = Date.parse(state.checkedInAt);
  if (Number.isNaN(checkedInMs)) return state;
  const elapsedMs = Math.max(atMs - checkedInMs, 0);

  const next = { ...state };
  if (next.availableTimeMin !== undefined) {
    const remaining = Math.round(next.availableTimeMin - elapsedMs / MINUTE_MS);
    if (remaining > 0) next.availableTimeMin = remaining;
    else delete next.availableTimeMin;
  }
  if (elapsedMs > LEVELS_TTL_MS) {
    delete next.energy;
    delete next.focusLevel;
  }
  return next;
}
