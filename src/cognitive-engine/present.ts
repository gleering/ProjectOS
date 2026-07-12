import type { CognitiveState, Intent, Task } from '../core/types.js';
import type { Presentation, TaskAssessment } from './types.js';

const INTENT_HINTS: Record<Intent, string | undefined> = {
  execution: undefined,
  planning: 'Planning mode: break this into backlog lines rather than doing it now.',
  research: 'Research mode: capture findings in research/ as you go.',
  maintenance: 'Maintenance mode: aim to close this out, not to expand it.',
  review: 'Review mode: look for what can be marked done or dropped.',
};

/**
 * The unit of work ProjectOS shows is always ONE executable next action —
 * never a list. Hints adapt the first step to the user's state and intent.
 */
export function present(
  task: Task,
  assessment: TaskAssessment,
  state: CognitiveState,
  intent: Intent,
): Presentation {
  const hints: string[] = [];

  if (assessment.oversized && assessment.suggestedSplit) {
    hints.push('This task looks bigger than your current window. Suggested micro-start:');
    hints.push(...assessment.suggestedSplit.map((step, i) => `  ${i + 1}. ${step}`));
  }

  if (state.energy === 'low' && !assessment.oversized) {
    hints.push('Low energy: commit to just 10 minutes — starting is the whole game.');
  }

  if (state.contextSwitches.count24h >= 3) {
    hints.push('You have switched context a lot today. Staying on this one task is the win.');
  }

  const intentHint = INTENT_HINTS[intent];
  if (intentHint) hints.push(intentHint);

  const effort = task.effortRaw ? ` (${task.effortRaw})` : '';
  return {
    headline: `${task.id} ${task.title}${effort}`,
    detail: task.note,
    hints,
  };
}
