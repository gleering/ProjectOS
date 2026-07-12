import type { Command } from 'commander';

import { now } from '../../core/events.js';
import { pickNext } from '../../execution-engine/prioritize.js';
import { parseBacklog, readCurrentTask, setCurrentTask } from '../../execution-engine/tasks.js';
import type { CliContext } from '../index.js';
import { openSession, printPresentation } from '../session.js';
import { out } from '../output.js';

export function registerNext(program: Command, ctx: CliContext): void {
  program
    .command('next')
    .description('show the ONE next executable action (activates it in current-task.md)')
    .action(() => {
      const session = openSession(ctx.bus);
      const { workspace, engine, state } = session;
      const cognitive = session.cognitive();
      const backlog = parseBacklog(workspace.readRaw('backlog'));

      const current = readCurrentTask(workspace);
      if (current.status === 'active' && current.taskId) {
        const task = backlog.tasks.find((t) => t.id === current.taskId);
        if (task && task.status !== 'done') {
          const assessment = engine.assessTask(task, cognitive);
          printPresentation(engine.present(task, assessment, cognitive, state.intent));
          out.dim(`Already active since ${current.startedAt ?? 'unknown'}.`);
          out.dim('Finish with `projectos done`, or capture distractions with `projectos idea`.');
          return;
        }
      }

      const pick = pickNext(backlog.tasks, engine, cognitive);
      if (!pick.task) {
        if (pick.constrainedOut) {
          out.warn('Tasks exist, but none fit your current window.');
          out.hint('Check in with more time (`projectos checkin --time 60`) or split a task.');
        } else {
          out.line('Nothing actionable in Now / Next / Inbox.');
          out.hint('Capture something with `projectos idea "..."` or refine backlog.md.');
        }
        return;
      }

      const startedAt = now();
      setCurrentTask(workspace, pick.task, startedAt);
      ctx.bus.publish({
        type: 'TaskSelected',
        at: startedAt,
        taskId: pick.task.id,
        intent: state.intent,
      });

      const updated = session.cognitive();
      const assessment = engine.assessTask(pick.task, updated);
      printPresentation(engine.present(pick.task, assessment, updated, state.intent));
      out.dim('When it is done: `projectos done`.');
    });
}
