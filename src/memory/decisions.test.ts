import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DECISIONS_TEMPLATE } from '../workspace/templates.js';
import type { Workspace } from '../workspace/workspace.js';
import { appendDecision, parseDecisions } from './decisions.js';
import { nextDecisionId } from './state.js';

/** In-memory stand-in for Workspace: appendDecision only needs append(). */
function memoryWorkspace(initial: string): { raw: () => string } & Pick<Workspace, 'append'> {
  let raw = initial;
  return {
    raw: () => raw,
    append(_name, text) {
      raw += (raw.endsWith('\n') ? '' : '\n') + text;
    },
  };
}

describe('parseDecisions', () => {
  it('ignores the commented template example', () => {
    expect(parseDecisions(DECISIONS_TEMPLATE)).toHaveLength(0);
  });

  it('parses heading and body, splitting entries correctly', () => {
    const raw = [
      '# Decisions',
      '',
      '## D-001 — 2026-07-01 — Use SQLite',
      '',
      '**Context**: zero-ops persistence.',
      '',
      '## D-002 — 2026-07-10 — Ship weekly',
      '',
      'Cadence beats scope.',
    ].join('\n');
    const decisions = parseDecisions(raw);
    expect(decisions).toHaveLength(2);
    expect(decisions[0]).toMatchObject({
      id: 'D-001',
      date: '2026-07-01',
      title: 'Use SQLite',
      body: '**Context**: zero-ops persistence.',
    });
    expect(decisions[1]).toMatchObject({ id: 'D-002', body: 'Cadence beats scope.' });
  });

  it('round-trips through appendDecision', () => {
    const ws = memoryWorkspace(DECISIONS_TEMPLATE);
    appendDecision(ws as unknown as Workspace, {
      id: 'D-001',
      date: '2026-07-12',
      title: 'Use SQLite for storage',
      body: '**Context**: zero-ops local persistence',
    });
    const decisions = parseDecisions(ws.raw());
    expect(decisions).toHaveLength(1);
    expect(decisions[0]).toMatchObject({
      id: 'D-001',
      date: '2026-07-12',
      title: 'Use SQLite for storage',
      body: '**Context**: zero-ops local persistence',
    });
  });
});

describe('nextDecisionId', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'projectos-decisions-'));
    fs.mkdirSync(path.join(dir, '.projectos'), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('allocates sequentially and persists the counter', () => {
    expect(nextDecisionId(dir)).toBe('D-001');
    expect(nextDecisionId(dir)).toBe('D-002');
  });

  it('skips past hand-written ids the counter has not seen', () => {
    expect(nextDecisionId(dir, 7)).toBe('D-008');
    expect(nextDecisionId(dir)).toBe('D-009');
  });
});
