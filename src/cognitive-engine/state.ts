import fs from 'node:fs';
import path from 'node:path';

import { statePath } from '../core/paths.js';
import type { CognitiveState } from '../core/types.js';

const FILE = 'cognitive.json';

export function defaultCognitiveState(): CognitiveState {
  return {
    version: 1,
    recentEvents: [],
    streak: { current: 0, best: 0 },
    contextSwitches: { count24h: 0 },
  };
}

/**
 * Versioned loader. Unknown or missing fields fall back to defaults, and
 * extra fields written by newer versions are preserved on rewrite — the
 * schema can evolve without breaking older files.
 */
export function loadCognitiveState(workspaceRoot: string): CognitiveState {
  const file = statePath(workspaceRoot, FILE);
  if (!fs.existsSync(file)) return defaultCognitiveState();
  let parsed: Partial<CognitiveState>;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<CognitiveState>;
  } catch {
    return defaultCognitiveState();
  }
  const base = defaultCognitiveState();
  return {
    ...base,
    ...structuredClone(parsed),
    version: 1,
    recentEvents: Array.isArray(parsed.recentEvents) ? parsed.recentEvents : base.recentEvents,
    streak: { ...base.streak, ...(parsed.streak ?? {}) },
    contextSwitches: { ...base.contextSwitches, ...(parsed.contextSwitches ?? {}) },
  };
}

export function saveCognitiveState(workspaceRoot: string, state: CognitiveState): void {
  const file = statePath(workspaceRoot, FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state, null, 2) + '\n', 'utf8');
}
