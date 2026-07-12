import type { CognitiveAdvisor, CognitiveState, ExecutionConstraints, Task } from '../core/types.js';

/**
 * The Execution Engine owns WHICH task comes next. It applies the cognitive
 * advisor's constraints but never implements cognitive logic itself — the
 * advisor arrives via injection (CognitiveAdvisor interface from core).
 */

const BUCKET_ORDER: Record<string, number> = { now: 0, next: 1, inbox: 2 };

export interface PickResult {
  task?: Task;
  /** True when candidates exist but every one was filtered out by constraints. */
  constrainedOut: boolean;
}

export function pickNext(
  tasks: Task[],
  advisor: CognitiveAdvisor,
  state: CognitiveState,
): PickResult {
  const constraints = advisor.constraints(state);
  const candidates = tasks.filter(
    (task) =>
      task.status === 'todo' &&
      task.bucket in BUCKET_ORDER &&
      !(constraints.avoidBuckets ?? []).includes(task.bucket),
  );
  if (candidates.length === 0) return { constrainedOut: false };

  const fitting = candidates.filter((task) => fitsEffort(task, constraints));
  if (fitting.length === 0) return { constrainedOut: true };

  fitting.sort((a, b) => compareTasks(a, b, constraints));
  return { task: fitting[0], constrainedOut: false };
}

function fitsEffort(task: Task, constraints: ExecutionConstraints): boolean {
  if (constraints.maxEffortMin === undefined) return true;
  // Tasks without a stated effort stay eligible — unknown is not oversized.
  return task.effortMin === undefined || task.effortMin <= constraints.maxEffortMin;
}

function compareTasks(a: Task, b: Task, constraints: ExecutionConstraints): number {
  const bucketDiff = BUCKET_ORDER[a.bucket]! - BUCKET_ORDER[b.bucket]!;
  if (bucketDiff !== 0) return bucketDiff;

  if (constraints.preferQuickWins) {
    // Unknown efforts sort last; comparing them via subtraction yields NaN.
    const aEffort = a.effortMin ?? Infinity;
    const bEffort = b.effortMin ?? Infinity;
    if (aEffort !== bEffort) return aEffort < bEffort ? -1 : 1;
  }

  if (a.priority !== b.priority) return a.priority - b.priority;

  // Older lines first (line order is the age proxy within a bucket).
  return a.line - b.line;
}
