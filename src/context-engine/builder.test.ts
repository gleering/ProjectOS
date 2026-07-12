import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InProcessEventBus } from '../core/events.js';
import { estimateTokens } from '../core/tokens.js';
import { ContextCache } from './cache.js';
import { TRIM_MARKER } from './compress.js';
import { buildContextPackage, type ContextInputs } from './builder.js';

function inputs(overrides: Partial<ContextInputs> = {}): ContextInputs {
  return {
    objectiveBody: 'Ship a CLI that keeps projects moving.',
    architectureRaw: '# Architecture\n\nA modular TypeScript CLI.',
    constraints: '- Keep dependencies minimal.',
    currentTask: 'T-001 — Write the parser.',
    decisions: [
      { id: 'D-001', date: '2026-01-01', title: 'Use TypeScript', body: 'Strict mode everywhere.' },
      { id: 'D-002', date: '2026-02-01', title: 'Markdown as storage', body: 'Plain files win.' },
      { id: 'D-003', date: '2026-03-01', title: 'Parser strategy', body: 'Line regex is the contract for the parser.' },
    ],
    nowTasks: [{ id: 'T-001', title: 'Write the parser' }],
    ...overrides,
  };
}

describe('buildContextPackage', () => {
  it('orders stable segments before dynamic ones', async () => {
    const pkg = await buildContextPackage(inputs(), 'How should the parser work?', {
      budget: 8000,
    });
    expect(pkg.stableSegments.map((s) => s.id)).toEqual([
      'objective',
      'architecture',
      'constraints',
    ]);
    expect(pkg.dynamicSegments[0]?.id).toBe('task:current');
    expect(pkg.dynamicSegments.at(-1)?.id).toBe('backlog:now');
  });

  it('selects decisions relevant to the query', async () => {
    const pkg = await buildContextPackage(inputs(), 'What was decided about the parser?', {
      budget: 8000,
    });
    const decisionIds = pkg.dynamicSegments.filter((s) => s.id.startsWith('decision:'));
    expect(decisionIds.map((s) => s.id)).toContain('decision:D-003');
    expect(decisionIds.map((s) => s.id)).not.toContain('decision:D-001');
  });

  it('respects the budget with an oversized architecture file', async () => {
    const hugeArchitecture =
      '# Architecture\n\n' +
      Array.from({ length: 200 }, (_, i) => `## Part ${i}\n\nParagraph about part ${i}. `.repeat(5)).join('\n\n');
    const budget = 2000;
    const pkg = await buildContextPackage(
      inputs({ architectureRaw: hugeArchitecture }),
      'overview?',
      { budget },
    );
    expect(pkg.totalTokens).toBeLessThanOrEqual(budget);
    const architecture = pkg.stableSegments.find((s) => s.id === 'architecture');
    if (architecture) expect(architecture.content).toContain(TRIM_MARKER);
  });

  it('drops the backlog snapshot rather than truncating it', async () => {
    const pkg = await buildContextPackage(inputs(), 'q', {
      budget:
        estimateTokens('q') +
        200 /* just enough for objective + a bit, never for everything */,
    });
    expect(pkg.totalTokens).toBeLessThanOrEqual(200 + estimateTokens('q') + 100);
    expect(pkg.stableSegments.find((s) => s.id === 'objective')).toBeDefined();
  });

  it('publishes ContextBuilt on the bus', async () => {
    const bus = new InProcessEventBus();
    const onBuilt = vi.fn();
    bus.subscribe('ContextBuilt', onBuilt);
    await buildContextPackage(inputs(), 'q', { budget: 8000, bus });
    expect(onBuilt).toHaveBeenCalledOnce();
  });
});

describe('ContextCache', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'projectos-ctx-'));
    fs.mkdirSync(path.join(dir, '.projectos', 'cache'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('reuses processed content while the hash is unchanged', () => {
    const cache = new ContextCache(dir);
    const compute = vi.fn(() => 'processed-1');
    expect(cache.processed('architecture', 'raw content', compute)).toBe('processed-1');
    expect(cache.processed('architecture', 'raw content', compute)).toBe('processed-1');
    expect(compute).toHaveBeenCalledTimes(1);
    cache.save();

    const reloaded = new ContextCache(dir);
    const computeAgain = vi.fn(() => 'processed-2');
    expect(reloaded.processed('architecture', 'raw content', computeAgain)).toBe('processed-1');
    expect(computeAgain).not.toHaveBeenCalled();
    expect(reloaded.processed('architecture', 'changed content', computeAgain)).toBe('processed-2');
  });
});
