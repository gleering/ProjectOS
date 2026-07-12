import fs from 'node:fs';
import path from 'node:path';

import type { CanonicalName } from './types.js';

/** Machine-owned state directory that marks a workspace root (like .git). */
export const STATE_DIR = '.projectos';

export const CANONICAL_FILES: Record<CanonicalName, string> = {
  readme: 'README.md',
  objective: 'objective.md',
  architecture: 'architecture.md',
  decisions: 'decisions.md',
  backlog: 'backlog.md',
  'current-task': 'current-task.md',
  changelog: 'changelog.md',
};

export const CANONICAL_DIRS = ['prompts', 'docs', 'research', 'clients'] as const;

/**
 * Walk upwards from startDir looking for a directory containing .projectos/.
 * Returns the workspace root, or undefined when none is found.
 */
export function findWorkspaceRoot(startDir: string): string | undefined {
  let dir = path.resolve(startDir);
  for (;;) {
    if (fs.existsSync(path.join(dir, STATE_DIR))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

export function stateDir(workspaceRoot: string): string {
  return path.join(workspaceRoot, STATE_DIR);
}

export function statePath(workspaceRoot: string, file: string): string {
  return path.join(workspaceRoot, STATE_DIR, file);
}

export function canonicalPath(workspaceRoot: string, name: CanonicalName): string {
  return path.join(workspaceRoot, CANONICAL_FILES[name]);
}
