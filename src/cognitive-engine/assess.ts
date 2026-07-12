import type { CognitiveState, Task } from '../core/types.js';
import type { TaskAssessment } from './types.js';

/** A task with no stated effort and no cognitive state is capped here. */
const DEFAULT_OVERSIZED_MIN = 60;

export function assessTask(task: Task, state: CognitiveState): TaskAssessment {
  const limit = state.availableTimeMin ?? DEFAULT_OVERSIZED_MIN;
  const oversized = task.effortMin !== undefined && task.effortMin > limit;
  if (!oversized) return { oversized: false };
  return {
    oversized: true,
    suggestedSplit: [
      `Write down the very first concrete step of “${task.title}” (2 min).`,
      `Do only that first step for ${Math.min(limit, 25)} minutes.`,
      'Capture the rest as new backlog lines so nothing is lost.',
    ],
  };
}
