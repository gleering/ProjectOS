import fs from 'node:fs';
import path from 'node:path';

import { ConfigError } from '../core/errors.js';
import { statePath } from '../core/paths.js';
import { DEFAULT_INTENT, isIntent, type Intent } from '../core/types.js';

export type ProviderName = 'anthropic' | 'openrouter' | 'mock';

export interface ProjectConfig {
  version: 1;
  provider: ProviderName;
  /** Provider-specific model id; adapters fall back to their default when empty. */
  model?: string;
  tokenBudget: number;
  maxOutputTokens: number;
}

export interface ProjectState {
  version: 1;
  taskCounter: number;
  decisionCounter: number;
  /** Working mode (Intent): WHAT the user is trying to do. Deliberately kept
   * out of cognitive.json, which models HOW the user currently is. */
  intent: Intent;
  lastCommand?: string;
  lastAskAt?: string;
}

export const DEFAULT_CONFIG: ProjectConfig = {
  version: 1,
  provider: 'anthropic',
  tokenBudget: 8000,
  maxOutputTokens: 4096,
};

export const DEFAULT_STATE: ProjectState = {
  version: 1,
  taskCounter: 0,
  decisionCounter: 0,
  intent: DEFAULT_INTENT,
};

function readJson<T>(file: string, fallback: T): T {
  if (!fs.existsSync(file)) return structuredClone(fallback);
  try {
    return { ...structuredClone(fallback), ...(JSON.parse(fs.readFileSync(file, 'utf8')) as T) };
  } catch {
    throw new ConfigError(`Corrupted JSON in ${file}.`, {
      hint: 'Fix or delete the file; ProjectOS will recreate it with defaults.',
    });
  }
}

function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

export function readConfig(workspaceRoot: string): ProjectConfig {
  return readJson(statePath(workspaceRoot, 'config.json'), DEFAULT_CONFIG);
}

export function writeConfig(workspaceRoot: string, config: ProjectConfig): void {
  writeJson(statePath(workspaceRoot, 'config.json'), config);
}

export function readState(workspaceRoot: string): ProjectState {
  const state = readJson(statePath(workspaceRoot, 'state.json'), DEFAULT_STATE);
  if (!isIntent(state.intent)) state.intent = DEFAULT_INTENT;
  return state;
}

export function writeState(workspaceRoot: string, state: ProjectState): void {
  writeJson(statePath(workspaceRoot, 'state.json'), state);
}

/**
 * Allocate the next stable task id (T-###); persists the counter. Pass the
 * highest id already present (e.g. hand-written backlog lines) so allocation
 * never collides with ids the counter has not seen.
 */
export function nextTaskId(workspaceRoot: string, atLeast = 0): string {
  const state = readState(workspaceRoot);
  state.taskCounter = Math.max(state.taskCounter, atLeast) + 1;
  writeState(workspaceRoot, state);
  return `T-${String(state.taskCounter).padStart(3, '0')}`;
}

/** Highest T-### number appearing anywhere in the given text. */
export function maxTaskIdIn(text: string): number {
  let max = 0;
  for (const match of text.matchAll(/\bT-(\d+)\b/g)) {
    max = Math.max(max, Number(match[1]));
  }
  return max;
}

/**
 * Allocate the next stable decision id (D-###); persists the counter. Pass
 * the highest id already present (e.g. hand-written decisions.md entries) so
 * allocation never collides with ids the counter has not seen.
 */
export function nextDecisionId(workspaceRoot: string, atLeast = 0): string {
  const state = readState(workspaceRoot);
  state.decisionCounter = Math.max(state.decisionCounter, atLeast) + 1;
  writeState(workspaceRoot, state);
  return `D-${String(state.decisionCounter).padStart(3, '0')}`;
}
