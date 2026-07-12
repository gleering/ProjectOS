import { describe, expect, it, vi } from 'vitest';

import { InProcessEventBus, now, type DomainEvent } from './events.js';

const taskSelected: DomainEvent = {
  type: 'TaskSelected',
  at: now(),
  taskId: 'T-001',
  intent: 'execution',
};

describe('InProcessEventBus', () => {
  it('dispatches events to typed subscribers only', () => {
    const bus = new InProcessEventBus();
    const onSelected = vi.fn();
    const onCompleted = vi.fn();
    bus.subscribe('TaskSelected', onSelected);
    bus.subscribe('TaskCompleted', onCompleted);

    bus.publish(taskSelected);

    expect(onSelected).toHaveBeenCalledWith(taskSelected);
    expect(onCompleted).not.toHaveBeenCalled();
  });

  it('dispatches every event to subscribeAll handlers', () => {
    const bus = new InProcessEventBus();
    const all = vi.fn();
    bus.subscribeAll(all);

    bus.publish(taskSelected);
    bus.publish({ type: 'IntentChanged', at: now(), intent: 'review' });

    expect(all).toHaveBeenCalledTimes(2);
  });

  it('isolates handler errors and keeps notifying other subscribers', () => {
    const errors: unknown[] = [];
    const bus = new InProcessEventBus({ onHandlerError: (e) => errors.push(e) });
    const healthy = vi.fn();
    bus.subscribe('TaskSelected', () => {
      throw new Error('broken subscriber');
    });
    bus.subscribe('TaskSelected', healthy);

    expect(() => bus.publish(taskSelected)).not.toThrow();
    expect(healthy).toHaveBeenCalledOnce();
    expect(errors).toHaveLength(1);
  });

  it('stops delivering after unsubscribe', () => {
    const bus = new InProcessEventBus();
    const handler = vi.fn();
    const unsubscribe = bus.subscribe('TaskSelected', handler);

    bus.publish(taskSelected);
    unsubscribe();
    bus.publish(taskSelected);

    expect(handler).toHaveBeenCalledTimes(1);
  });
});
