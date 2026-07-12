import type { DomainEvent } from '../core/events.js';
import type { CognitiveAdvisor, CognitiveState, Intent, Task } from '../core/types.js';

export type { CognitiveAdvisor, CognitiveState } from '../core/types.js';

/**
 * The Cognitive Engine never decides the project objective and never decides
 * WHICH task comes next — that is the Execution Engine's job. It decides HOW
 * to present the chosen action and how to adapt execution to the user, to
 * maximize the probability of actually doing it. Future strategies are new
 * implementations of this interface; nothing else in the system changes.
 */
export interface CognitiveEngine extends CognitiveAdvisor {
  /** Detect oversized tasks and suggest splitting them into micro-tasks. */
  assessTask(task: Task, state: CognitiveState): TaskAssessment;

  /**
   * Turn the chosen task into the ONE concrete next action shown to the user.
   * Never long lists. Intent (WHAT the user is doing) modulates the framing;
   * CognitiveState (HOW the user is) modulates the size of the first step.
   */
  present(task: Task, assessment: TaskAssessment, state: CognitiveState, intent: Intent): Presentation;

  /** Focus protection: capture an idea without interrupting the current objective. */
  onIdea(text: string, state: CognitiveState): IdeaGuidance;

  /** Event-driven state evolution (streak, history, context switches). Pure. */
  onEvent(event: DomainEvent, state: CognitiveState): CognitiveState;
}

export interface TaskAssessment {
  oversized: boolean;
  /** Suggested first micro-steps when oversized. */
  suggestedSplit?: string[];
}

export interface Presentation {
  headline: string;
  detail?: string;
  hints: string[];
}

export interface IdeaGuidance {
  /** Confirmation that the idea is safely stored. */
  message: string;
  /** Recommendation to return to the active task, when there is one. */
  refocus?: string;
}
