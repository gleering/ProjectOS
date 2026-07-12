import type { CognitiveState, Intent, Usage } from './types.js';

/**
 * Domain events — the extension surface of ProjectOS. Modules publish and
 * consume these instead of depending on each other's implementations, so
 * future subscribers (telemetry, plugins, sync, analytics, GUIs, automation)
 * can be added without touching the main flow. The contracts are fixed from
 * day one; the bus itself stays deliberately minimal (in-process, sync).
 */
export type DomainEvent =
  | { type: 'WorkspaceInitialized'; at: string; path: string }
  | { type: 'TaskSelected'; at: string; taskId: string; intent: Intent }
  | { type: 'TaskCompleted'; at: string; taskId: string; note?: string }
  | { type: 'IdeaCaptured'; at: string; taskId: string; whileActive?: string }
  | { type: 'DecisionRecorded'; at: string; decisionId: string; title: string }
  | { type: 'CognitiveStateChanged'; at: string; state: CognitiveState }
  | { type: 'IntentChanged'; at: string; intent: Intent }
  | { type: 'ContextBuilt'; at: string; totalTokens: number; segmentIds: string[] }
  | { type: 'CompletionReceived'; at: string; provider: string; model: string; usage: Usage };

export type DomainEventType = DomainEvent['type'];
export type EventOf<T extends DomainEventType> = Extract<DomainEvent, { type: T }>;

export type Unsubscribe = () => void;

export interface EventBus {
  publish(event: DomainEvent): void;
  subscribe<T extends DomainEventType>(type: T, handler: (event: EventOf<T>) => void): Unsubscribe;
  /** Receive every event; used by cross-cutting subscribers (debug log, cognitive engine). */
  subscribeAll(handler: (event: DomainEvent) => void): Unsubscribe;
}

/**
 * Minimal synchronous in-process bus. Handler errors are isolated: a broken
 * subscriber must never corrupt the main flow or starve other subscribers.
 */
export class InProcessEventBus implements EventBus {
  private handlers = new Map<DomainEventType, Set<(event: DomainEvent) => void>>();
  private allHandlers = new Set<(event: DomainEvent) => void>();
  private onHandlerError?: (error: unknown, event: DomainEvent) => void;

  constructor(options: { onHandlerError?: (error: unknown, event: DomainEvent) => void } = {}) {
    this.onHandlerError = options.onHandlerError;
  }

  publish(event: DomainEvent): void {
    const typed = this.handlers.get(event.type);
    const targets = [...(typed ?? []), ...this.allHandlers];
    for (const handler of targets) {
      try {
        handler(event);
      } catch (error) {
        this.onHandlerError?.(error, event);
      }
    }
  }

  subscribe<T extends DomainEventType>(
    type: T,
    handler: (event: EventOf<T>) => void,
  ): Unsubscribe {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    const wrapped = handler as (event: DomainEvent) => void;
    set.add(wrapped);
    return () => set.delete(wrapped);
  }

  subscribeAll(handler: (event: DomainEvent) => void): Unsubscribe {
    this.allHandlers.add(handler);
    return () => this.allHandlers.delete(handler);
  }
}

export function now(): string {
  return new Date().toISOString();
}
