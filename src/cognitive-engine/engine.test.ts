import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { InProcessEventBus, now } from '../core/events.js';
import type { CognitiveState, Task } from '../core/types.js';
import { attachCognitiveSubscriber, DefaultCognitiveEngine } from './engine.js';
import { defaultCognitiveState, loadCognitiveState, saveCognitiveState } from './state.js';

const engine = new DefaultCognitiveEngine();

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: 'T-001',
    title: 'Write the parser',
    status: 'todo',
    priority: 2,
    bucket: 'now',
    line: 5,
    ...overrides,
  };
}

describe('constraints', () => {
  it('returns no constraints without state', () => {
    expect(engine.constraints(defaultCognitiveState())).toEqual({});
  });

  it('caps effort and prefers quick wins on low energy', () => {
    const state = { ...defaultCognitiveState(), energy: 'low' as const };
    expect(engine.constraints(state)).toEqual({ preferQuickWins: true, maxEffortMin: 25 });
  });

  it('uses available time as the effort cap', () => {
    const state = { ...defaultCognitiveState(), availableTimeMin: 45 };
    expect(engine.constraints(state)).toEqual({ maxEffortMin: 45 });
  });
});

describe('assessTask', () => {
  it('flags tasks larger than the available window and suggests a split', () => {
    const state = { ...defaultCognitiveState(), availableTimeMin: 15 };
    const assessment = engine.assessTask(task({ effortMin: 120, effortRaw: '~2h' }), state);
    expect(assessment.oversized).toBe(true);
    expect(assessment.suggestedSplit?.length).toBeGreaterThan(0);
  });

  it('does not flag tasks that fit', () => {
    const assessment = engine.assessTask(task({ effortMin: 30 }), defaultCognitiveState());
    expect(assessment.oversized).toBe(false);
  });
});

describe('present', () => {
  it('always presents exactly one action', () => {
    const p = engine.present(task(), { oversized: false }, defaultCognitiveState(), 'execution');
    expect(p.headline).toContain('T-001');
    expect(p.headline).toContain('Write the parser');
  });

  it('modulates hints by intent', () => {
    const p = engine.present(task(), { oversized: false }, defaultCognitiveState(), 'planning');
    expect(p.hints.join(' ')).toMatch(/Planning mode/);
  });

  it('adds a minimal-start hint on low energy', () => {
    const state = { ...defaultCognitiveState(), energy: 'low' as const };
    const p = engine.present(task(), { oversized: false }, state, 'execution');
    expect(p.hints.join(' ')).toMatch(/10 minutes/);
  });
});

describe('onIdea (focus protection)', () => {
  it('confirms capture and recommends returning to the active task', () => {
    const state = { ...defaultCognitiveState(), activeTaskId: 'T-007' };
    const guidance = engine.onIdea('try dark mode', state);
    expect(guidance.message).toContain('not be lost');
    expect(guidance.refocus).toContain('T-007');
  });
});

describe('onEvent', () => {
  it('grows the streak on TaskCompleted and clears the active task', () => {
    let state: CognitiveState = { ...defaultCognitiveState(), activeTaskId: 'T-001' };
    state = engine.onEvent({ type: 'TaskCompleted', at: now(), taskId: 'T-001' }, state);
    expect(state.streak.current).toBe(1);
    expect(state.activeTaskId).toBeUndefined();

    state = engine.onEvent({ type: 'TaskCompleted', at: now(), taskId: 'T-002' }, state);
    expect(state.streak.current).toBe(2);
    expect(state.streak.best).toBe(2);
  });

  it('resets the streak after the window lapses', () => {
    let state = defaultCognitiveState();
    state = engine.onEvent(
      { type: 'TaskCompleted', at: '2026-01-01T00:00:00.000Z', taskId: 'T-001' },
      state,
    );
    state = engine.onEvent(
      { type: 'TaskCompleted', at: '2026-01-10T00:00:00.000Z', taskId: 'T-002' },
      state,
    );
    expect(state.streak.current).toBe(1);
    expect(state.streak.best).toBe(1);
  });

  it('counts context switches when a different task is selected', () => {
    let state = defaultCognitiveState();
    state = engine.onEvent(
      { type: 'TaskSelected', at: now(), taskId: 'T-001', intent: 'execution' },
      state,
    );
    expect(state.contextSwitches.count24h).toBe(0);
    state = engine.onEvent(
      { type: 'TaskSelected', at: now(), taskId: 'T-002', intent: 'execution' },
      state,
    );
    expect(state.contextSwitches.count24h).toBe(1);
    expect(state.activeTaskId).toBe('T-002');
  });
});

describe('event-driven wiring + persistent state', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'projectos-cog-'));
    fs.mkdirSync(path.join(dir, '.projectos'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('publishing TaskCompleted on the bus updates the persisted streak', () => {
    const bus = new InProcessEventBus();
    attachCognitiveSubscriber(bus, dir);

    bus.publish({ type: 'TaskCompleted', at: now(), taskId: 'T-001' });

    expect(loadCognitiveState(dir).streak.current).toBe(1);
  });

  it('round-trips versioned state and tolerates unknown future fields', () => {
    const state = { ...defaultCognitiveState(), energy: 'high' as const };
    saveCognitiveState(dir, state);
    const file = path.join(dir, '.projectos', 'cognitive.json');
    const onDisk = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
    onDisk['futureField'] = { anything: true };
    fs.writeFileSync(file, JSON.stringify(onDisk), 'utf8');

    const loaded = loadCognitiveState(dir);
    expect(loaded.version).toBe(1);
    expect(loaded.energy).toBe('high');
    expect((loaded as unknown as Record<string, unknown>)['futureField']).toEqual({
      anything: true,
    });
  });
});
