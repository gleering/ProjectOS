import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InProcessEventBus } from '../core/events.js';
import { scaffoldWorkspace } from './scaffold.js';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'projectos-test-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('scaffoldWorkspace', () => {
  it('creates the full canonical layout and publishes WorkspaceInitialized', () => {
    const bus = new InProcessEventBus();
    const onInit = vi.fn();
    bus.subscribe('WorkspaceInitialized', onInit);

    scaffoldWorkspace(dir, bus, { name: 'demo' });

    for (const file of [
      'README.md',
      'objective.md',
      'architecture.md',
      'decisions.md',
      'backlog.md',
      'current-task.md',
      'changelog.md',
      '.projectos/config.json',
      '.projectos/state.json',
      '.projectos/.gitignore',
    ]) {
      expect(fs.existsSync(path.join(dir, file)), file).toBe(true);
    }
    for (const sub of ['prompts', 'docs', 'research', 'clients', '.projectos/cache']) {
      expect(fs.statSync(path.join(dir, sub)).isDirectory(), sub).toBe(true);
    }
    expect(fs.readFileSync(path.join(dir, 'README.md'), 'utf8')).toContain('# demo');
    expect(onInit).toHaveBeenCalledOnce();
  });

  it('refuses to re-init without --force', () => {
    const bus = new InProcessEventBus();
    scaffoldWorkspace(dir, bus);
    expect(() => scaffoldWorkspace(dir, bus)).toThrow(/already a ProjectOS workspace/);
  });

  it('with --force never overwrites existing files', () => {
    const bus = new InProcessEventBus();
    scaffoldWorkspace(dir, bus);
    const objective = path.join(dir, 'objective.md');
    fs.writeFileSync(objective, 'my precious objective\n', 'utf8');

    const result = scaffoldWorkspace(dir, bus, { force: true });

    expect(fs.readFileSync(objective, 'utf8')).toBe('my precious objective\n');
    expect(result.skipped).toContain('objective.md');
  });
});
