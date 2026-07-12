import { describe, expect, it } from 'vitest';

import type { CognitiveAdvisor, CognitiveState, ExecutionConstraints, Task } from '../core/types.js';
import { pickNext } from './prioritize.js';

const emptyState: CognitiveState = {
  version: 1,
  recentEvents: [],
  streak: { current: 0, best: 0 },
  contextSwitches: { count24h: 0 },
};

function advisor(constraints: ExecutionConstraints = {}): CognitiveAdvisor {
  return { constraints: () => constraints };
}

function task(overrides: Partial<Task>): Task {
  return {
    id: 'T-000',
    title: 't',
    status: 'todo',
    priority: 2,
    bucket: 'now',
    line: 0,
    ...overrides,
  };
}

describe('pickNext', () => {
  it('prefers now > next > inbox and skips later/done', () => {
    const tasks = [
      task({ id: 'T-1', bucket: 'later', line: 1 }),
      task({ id: 'T-2', bucket: 'inbox', line: 2 }),
      task({ id: 'T-3', bucket: 'next', line: 3 }),
      task({ id: 'T-4', bucket: 'now', line: 4 }),
      task({ id: 'T-5', bucket: 'done', status: 'done', line: 5 }),
    ];
    expect(pickNext(tasks, advisor(), emptyState).task?.id).toBe('T-4');
  });

  it('skips blocked tasks', () => {
    const tasks = [
      task({ id: 'T-1', status: 'blocked', priority: 1, line: 1 }),
      task({ id: 'T-2', priority: 2, line: 2 }),
    ];
    expect(pickNext(tasks, advisor(), emptyState).task?.id).toBe('T-2');
  });

  it('orders by priority then age within a bucket', () => {
    const tasks = [
      task({ id: 'T-1', priority: 2, line: 1 }),
      task({ id: 'T-2', priority: 1, line: 9 }),
      task({ id: 'T-3', priority: 1, line: 3 }),
    ];
    expect(pickNext(tasks, advisor(), emptyState).task?.id).toBe('T-3');
  });

  it('filters by maxEffortMin but keeps effortless tasks eligible', () => {
    const tasks = [
      task({ id: 'T-1', priority: 1, effortMin: 120, line: 1 }),
      task({ id: 'T-2', priority: 2, line: 2 }),
    ];
    expect(pickNext(tasks, advisor({ maxEffortMin: 30 }), emptyState).task?.id).toBe('T-2');
  });

  it('prefers quick wins when asked', () => {
    const tasks = [
      task({ id: 'T-1', priority: 1, effortMin: 25, line: 1 }),
      task({ id: 'T-2', priority: 2, effortMin: 5, line: 2 }),
    ];
    expect(pickNext(tasks, advisor({ preferQuickWins: true }), emptyState).task?.id).toBe('T-2');
  });

  it('falls back to priority and age when quick-win efforts are unknown', () => {
    const tasks = [
      task({ id: 'T-1', priority: 2, line: 1 }),
      task({ id: 'T-2', priority: 1, line: 2 }),
    ];
    expect(pickNext(tasks, advisor({ preferQuickWins: true }), emptyState).task?.id).toBe('T-2');
  });

  it('reports constrainedOut when constraints filter everything', () => {
    const tasks = [task({ id: 'T-1', effortMin: 120 })];
    const result = pickNext(tasks, advisor({ maxEffortMin: 10 }), emptyState);
    expect(result.task).toBeUndefined();
    expect(result.constrainedOut).toBe(true);
  });

  it('returns empty (not constrainedOut) for an empty backlog', () => {
    const result = pickNext([], advisor({ maxEffortMin: 10 }), emptyState);
    expect(result.task).toBeUndefined();
    expect(result.constrainedOut).toBe(false);
  });
});
