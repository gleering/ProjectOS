import type { DomainEvent, EventBus } from '../core/events.js';
import type {
  CognitiveState,
  ExecutionConstraints,
  Intent,
  Task,
} from '../core/types.js';
import { assessTask } from './assess.js';
import { effectiveCognitiveState } from './freshness.js';
import { present } from './present.js';
import { loadCognitiveState, saveCognitiveState } from './state.js';
import type { CognitiveEngine, IdeaGuidance, Presentation, TaskAssessment } from './types.js';

const RECENT_EVENTS_LIMIT = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
/** A completion within this window keeps the streak alive. */
const STREAK_WINDOW_MS = 2 * DAY_MS;

export class DefaultCognitiveEngine implements CognitiveEngine {
  // Check-in readings decay over time (freshness.ts), so every method that
  // interprets them works on the effective state, not the persisted one.
  constraints(state: CognitiveState): ExecutionConstraints {
    const current = effectiveCognitiveState(state);
    const constraints: ExecutionConstraints = {};
    if (current.availableTimeMin !== undefined) {
      constraints.maxEffortMin = current.availableTimeMin;
    }
    if (current.energy === 'low' || current.focusLevel === 'low') {
      constraints.preferQuickWins = true;
      constraints.maxEffortMin = Math.min(constraints.maxEffortMin ?? 25, 25);
    }
    return constraints;
  }

  assessTask(task: Task, state: CognitiveState): TaskAssessment {
    return assessTask(task, effectiveCognitiveState(state));
  }

  present(
    task: Task,
    assessment: TaskAssessment,
    state: CognitiveState,
    intent: Intent,
  ): Presentation {
    return present(task, assessment, effectiveCognitiveState(state), intent);
  }

  onIdea(text: string, state: CognitiveState): IdeaGuidance {
    const guidance: IdeaGuidance = {
      message: `Idea saved to the backlog Inbox — it will not be lost: “${text}”`,
    };
    if (state.activeTaskId) {
      guidance.refocus = `Now back to ${state.activeTaskId}; the idea will be there when you finish.`;
    }
    return guidance;
  }

  onEvent(event: DomainEvent, state: CognitiveState): CognitiveState {
    const next = structuredClone(state);
    const record = (type: string, taskId?: string) => {
      next.recentEvents.push({ type, at: event.at, taskId });
      if (next.recentEvents.length > RECENT_EVENTS_LIMIT) {
        next.recentEvents.splice(0, next.recentEvents.length - RECENT_EVENTS_LIMIT);
      }
    };

    switch (event.type) {
      case 'TaskSelected': {
        const switched =
          next.activeTaskId !== undefined && next.activeTaskId !== event.taskId;
        if (switched) record('TaskSwitched', event.taskId);
        next.activeTaskId = event.taskId;
        record('TaskSelected', event.taskId);
        break;
      }
      case 'TaskCompleted': {
        const last = next.streak.lastDoneAt ? Date.parse(next.streak.lastDoneAt) : undefined;
        const withinWindow =
          last !== undefined && Date.parse(event.at) - last <= STREAK_WINDOW_MS;
        next.streak.current = withinWindow ? next.streak.current + 1 : 1;
        next.streak.best = Math.max(next.streak.best, next.streak.current);
        next.streak.lastDoneAt = event.at;
        if (next.activeTaskId === event.taskId) next.activeTaskId = undefined;
        record('TaskCompleted', event.taskId);
        break;
      }
      case 'IdeaCaptured':
        record('IdeaCaptured', event.taskId);
        break;
      default:
        return state;
    }

    next.contextSwitches.count24h = next.recentEvents.filter(
      (r) => r.type === 'TaskSwitched' && Date.parse(event.at) - Date.parse(r.at) <= DAY_MS,
    ).length;
    const lastSwitch = next.recentEvents.filter((r) => r.type === 'TaskSwitched').at(-1);
    next.contextSwitches.lastAt = lastSwitch?.at;

    return next;
  }
}

/**
 * Event-driven wiring: the Cognitive Engine consumes domain events from the
 * bus instead of being called directly by commands. Persists state after
 * every consumed event.
 */
export function attachCognitiveSubscriber(
  bus: EventBus,
  workspaceRoot: string,
  engine: CognitiveEngine = new DefaultCognitiveEngine(),
): void {
  const consume = (event: DomainEvent) => {
    const state = loadCognitiveState(workspaceRoot);
    const next = engine.onEvent(event, state);
    if (next !== state) saveCognitiveState(workspaceRoot, next);
  };
  bus.subscribe('TaskSelected', consume);
  bus.subscribe('TaskCompleted', consume);
  bus.subscribe('IdeaCaptured', consume);
}
