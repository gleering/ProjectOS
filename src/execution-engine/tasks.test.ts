import { describe, expect, it } from 'vitest';

import type { Task } from '../core/types.js';
import {
  addTaskToBucket,
  completeTaskInBacklog,
  formatTaskLine,
  parseBacklog,
  parseEffortMin,
} from './tasks.js';

const SAMPLE = `# Backlog

Stray user prose that must survive rewrites.

## Now
- [ ] T-001 (p1, ~30m) Ship the parser — tricky edge cases
- [ ] T-002 (blocked) Wait for API access
not a task line

## Next
- [ ] T-003 (p3, ~2h) Big refactor

## Inbox
- [ ] T-004 Random thought

## Done
- [x] T-000 Bootstrap repo
`;

describe('parseBacklog', () => {
  it('parses the full line matrix', () => {
    const { tasks } = parseBacklog(SAMPLE);
    const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));

    expect(byId['T-001']).toMatchObject({
      title: 'Ship the parser',
      priority: 1,
      effortMin: 30,
      effortRaw: '~30m',
      bucket: 'now',
      note: 'tricky edge cases',
      status: 'todo',
    });
    expect(byId['T-002']).toMatchObject({ status: 'blocked' });
    expect(byId['T-003']).toMatchObject({ priority: 3, effortMin: 120, bucket: 'next' });
    expect(byId['T-004']).toMatchObject({ priority: 2, bucket: 'inbox', note: undefined });
    expect(byId['T-000']).toMatchObject({ status: 'done', bucket: 'done' });
  });

  it('ignores non-task lines without losing them', () => {
    const { tasks, lines } = parseBacklog(SAMPLE);
    expect(tasks).toHaveLength(5);
    expect(lines.join('\n')).toContain('Stray user prose');
    expect(lines.join('\n')).toContain('not a task line');
  });
});

describe('parseEffortMin', () => {
  it('parses minutes and hours', () => {
    expect(parseEffortMin('~30m')).toBe(30);
    expect(parseEffortMin('~2h')).toBe(120);
    expect(parseEffortMin('~1.5h')).toBe(90);
    expect(parseEffortMin('30 minutes')).toBeUndefined();
  });
});

describe('formatTaskLine', () => {
  it('round-trips through the parser', () => {
    const line = formatTaskLine({ id: 'T-010', title: 'Do a thing', priority: 1, effortRaw: '~15m', note: 'hm' });
    const { tasks } = parseBacklog(`## Inbox\n${line}\n`);
    expect(tasks[0]).toMatchObject({
      id: 'T-010',
      title: 'Do a thing',
      priority: 1,
      effortMin: 15,
      note: 'hm',
    });
  });
});

describe('mutations', () => {
  it('addTaskToBucket inserts under the right heading and preserves everything else', () => {
    const updated = addTaskToBucket(SAMPLE, 'inbox', '- [ ] T-099 New idea');
    const { tasks } = parseBacklog(updated);
    expect(tasks.find((t) => t.id === 'T-099')?.bucket).toBe('inbox');
    expect(updated).toContain('Stray user prose');
    expect(updated).toContain('not a task line');
  });

  it('completeTaskInBacklog flips the checkbox and moves the line to Done', () => {
    const { tasks } = parseBacklog(SAMPLE);
    const target = tasks.find((t) => t.id === 'T-001') as Task;
    const updated = completeTaskInBacklog(SAMPLE, target);
    const reparsed = parseBacklog(updated);
    const moved = reparsed.tasks.find((t) => t.id === 'T-001');
    expect(moved).toMatchObject({ status: 'done', bucket: 'done' });
    expect(updated).toContain('- [x] T-001');
    expect(updated).toContain('Stray user prose');
  });

  it('completeTaskInBacklog falls back to searching by id when lines moved', () => {
    const { tasks } = parseBacklog(SAMPLE);
    const target = { ...(tasks.find((t) => t.id === 'T-001') as Task), line: 0 };
    const updated = completeTaskInBacklog(SAMPLE, target);
    expect(parseBacklog(updated).tasks.find((t) => t.id === 'T-001')?.bucket).toBe('done');
  });
});
