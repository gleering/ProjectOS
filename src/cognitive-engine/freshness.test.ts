import { describe, expect, it } from 'vitest';

import type { CognitiveState } from '../core/types.js';
import { DefaultCognitiveEngine } from './engine.js';
import { effectiveCognitiveState, LEVELS_TTL_MS } from './freshness.js';
import { defaultCognitiveState } from './state.js';

const T0 = Date.parse('2026-07-12T10:00:00.000Z');
const MIN_MS = 60 * 1000;

function checkedIn(overrides: Partial<CognitiveState> = {}): CognitiveState {
  return { ...defaultCognitiveState(), checkedInAt: '2026-07-12T10:00:00.000Z', ...overrides };
}

describe('effectiveCognitiveState', () => {
  it('returns the state unchanged without a check-in timestamp', () => {
    const state = { ...defaultCognitiveState(), availableTimeMin: 15, energy: 'low' as const };
    expect(effectiveCognitiveState(state, T0 + 100 * MIN_MS)).toBe(state);
  });

  it('shrinks the available window as time passes', () => {
    const state = checkedIn({ availableTimeMin: 45 });
    expect(effectiveCognitiveState(state, T0 + 20 * MIN_MS).availableTimeMin).toBe(25);
  });

  it('expires the window entirely once it has elapsed', () => {
    const state = checkedIn({ availableTimeMin: 15 });
    expect(effectiveCognitiveState(state, T0 + 15 * MIN_MS).availableTimeMin).toBeUndefined();
    expect(effectiveCognitiveState(state, T0 + 24 * 60 * MIN_MS).availableTimeMin).toBeUndefined();
  });

  it('keeps energy/focus within the TTL and drops them after', () => {
    const state = checkedIn({ energy: 'low', focusLevel: 'high' });
    const fresh = effectiveCognitiveState(state, T0 + LEVELS_TTL_MS);
    expect(fresh.energy).toBe('low');
    expect(fresh.focusLevel).toBe('high');
    const stale = effectiveCognitiveState(state, T0 + LEVELS_TTL_MS + MIN_MS);
    expect(stale.energy).toBeUndefined();
    expect(stale.focusLevel).toBeUndefined();
  });

  it('never extends the window when the clock reads earlier than the check-in', () => {
    const state = checkedIn({ availableTimeMin: 30 });
    expect(effectiveCognitiveState(state, T0 - 10 * MIN_MS).availableTimeMin).toBe(30);
  });

  it('tolerates an unparseable timestamp', () => {
    const state = checkedIn({ checkedInAt: 'not-a-date', availableTimeMin: 30 });
    expect(effectiveCognitiveState(state, T0).availableTimeMin).toBe(30);
  });

  it('does not mutate the persisted state', () => {
    const state = checkedIn({ availableTimeMin: 15, energy: 'low' });
    effectiveCognitiveState(state, T0 + LEVELS_TTL_MS + MIN_MS);
    expect(state.availableTimeMin).toBe(15);
    expect(state.energy).toBe('low');
  });
});

describe('DefaultCognitiveEngine with stale check-ins', () => {
  const engine = new DefaultCognitiveEngine();

  it("stops constraining once yesterday's window expired", () => {
    const yesterday = new Date(Date.now() - 24 * 60 * MIN_MS).toISOString();
    const state = checkedIn({
      checkedInAt: yesterday,
      availableTimeMin: 15,
      energy: 'low',
    });
    expect(engine.constraints(state)).toEqual({});
  });

  it('still constrains right after a fresh check-in', () => {
    const state = checkedIn({ checkedInAt: new Date().toISOString(), availableTimeMin: 15 });
    expect(engine.constraints(state)).toEqual({ maxEffortMin: 15 });
  });

  it('does not flag tasks as oversized against an expired window', () => {
    const yesterday = new Date(Date.now() - 24 * 60 * MIN_MS).toISOString();
    const state = checkedIn({ checkedInAt: yesterday, availableTimeMin: 15 });
    const task = {
      id: 'T-001',
      title: 'Write the parser',
      status: 'todo' as const,
      priority: 2 as const,
      effortMin: 45,
      bucket: 'now' as const,
      line: 1,
    };
    expect(engine.assessTask(task, state).oversized).toBe(false);
  });
});
