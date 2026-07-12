/**
 * Shared domain contracts. Every module may import from core; modules never
 * import each other's implementations — only these contracts (or events).
 */

// ---------------------------------------------------------------------------
// Intent (working mode) — WHAT the user is trying to do right now.
// Deliberately independent from CognitiveState (HOW the user currently is).
// ---------------------------------------------------------------------------

export const INTENTS = ['execution', 'planning', 'research', 'maintenance', 'review'] as const;
export type Intent = (typeof INTENTS)[number];
export const DEFAULT_INTENT: Intent = 'execution';

export function isIntent(value: string): value is Intent {
  return (INTENTS as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Workspace files
// ---------------------------------------------------------------------------

export type CanonicalName =
  | 'readme'
  | 'objective'
  | 'architecture'
  | 'decisions'
  | 'backlog'
  | 'current-task'
  | 'changelog';

export interface Section {
  heading: string;
  level: number;
  content: string;
  startLine: number;
}

export interface WorkspaceFile {
  /** Absolute path on disk. */
  path: string;
  name: CanonicalName;
  raw: string;
  frontmatter: Record<string, unknown>;
  body: string;
  sections: Section[];
  mtimeMs: number;
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export type TaskStatus = 'todo' | 'active' | 'blocked' | 'done';
export type Bucket = 'now' | 'next' | 'later' | 'inbox' | 'done';
export type Priority = 1 | 2 | 3;

export interface Task {
  /** Stable id, e.g. "T-012". */
  id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  /** Parsed effort in minutes when the raw effort looks like "~30m" / "~2h". */
  effortMin?: number;
  /** Raw effort annotation as written, e.g. "~30m". */
  effortRaw?: string;
  bucket: Bucket;
  note?: string;
  /** Source line index in backlog.md (0-based) so rewrites are surgical. */
  line: number;
}

// ---------------------------------------------------------------------------
// Context packages (Context Engine output, Adapter input)
// ---------------------------------------------------------------------------

export type Stability = 'stable' | 'session' | 'volatile';

export interface ContextSegment {
  /** e.g. "objective", "architecture:trimmed", "decision:D-007", "task:T-012" */
  id: string;
  label: string;
  content: string;
  /** Drives ordering and provider-side prompt-cache placement. */
  stability: Stability;
  /** Estimated tokens (chars/4 heuristic). */
  tokens: number;
}

export interface ContextPackage {
  /** Byte-stable system instructions — never interpolate volatile data here. */
  system: string;
  stableSegments: ContextSegment[];
  dynamicSegments: ContextSegment[];
  query: string;
  budget: number;
  totalTokens: number;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

// ---------------------------------------------------------------------------
// Cognitive contracts — shared so the Execution Engine can depend on the
// CognitiveAdvisor interface without importing the cognitive-engine module.
// The Cognitive Engine never decides WHICH task comes next; it only supplies
// constraints (here) and presentation (in cognitive-engine/types.ts).
// ---------------------------------------------------------------------------

export type Level = 'low' | 'med' | 'high';

/**
 * Persistent model of HOW the user currently is. Versioned: new fields must
 * be optional so older files keep loading (see cognitive-engine/state.ts).
 */
export interface CognitiveState {
  version: 1;
  energy?: Level;
  availableTimeMin?: number;
  focusLevel?: Level;
  /** When the user last checked in; readings decay from this moment (freshness.ts). */
  checkedInAt?: string;
  activeTaskId?: string;
  /** Bounded window of recent activity (most recent last). */
  recentEvents: CognitiveEventRecord[];
  streak: { current: number; best: number; lastDoneAt?: string };
  contextSwitches: { count24h: number; lastAt?: string };
}

export interface CognitiveEventRecord {
  type: string;
  at: string;
  taskId?: string;
}

/** Restrictions the Execution Engine applies when picking the next task. */
export interface ExecutionConstraints {
  maxEffortMin?: number;
  avoidBuckets?: Bucket[];
  preferQuickWins?: boolean;
}

/** The only cognitive surface the Execution Engine is allowed to see. */
export interface CognitiveAdvisor {
  constraints(state: CognitiveState): ExecutionConstraints;
}
