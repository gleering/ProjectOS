import type { Command } from 'commander';

import { ProjectOSError } from '../../core/errors.js';
import { now } from '../../core/events.js';
import { pickNext } from '../../execution-engine/prioritize.js';
import {
  clearCurrentTask,
  completeTaskInBacklog,
  parseBacklog,
  readCurrentTask,
  setCurrentTask,
} from '../../execution-engine/tasks.js';
import type { CliContext } from '../index.js';
import { openSession, printPresentation } from '../session.js';
import { out } from '../output.js';

export function registerDone(program: Command, ctx: CliContext): void {
  program
    .command('done')
    .description('complete the current task, log it, and show the next action')
    .option('--note <text>', 'short completion note for the changelog')
    .action((options: { note?: string }) => {
      const session = openSession(ctx.bus);
      const { workspace, engine, state } = session;

      const current = readCurrentTask(workspace);
      if (current.status !== 'active' || !current.taskId) {
        throw new ProjectOSError('No active task to complete.', {
          hint: 'Run `projectos next` to activate one first.',
        });
      }

      const backlogRaw = workspace.readRaw('backlog');
      const backlog = parseBacklog(backlogRaw);
      const task = backlog.tasks.find((t) => t.id === current.taskId);
      const title = task?.title ?? current.taskId;

      if (task) {
        workspace.writeRaw('backlog', completeTaskInBacklog(backlogRaw, task));
      }

      const at = now();
      const today = at.slice(0, 10);
      const changelogRaw = workspace.readRaw('changelog');
      const dayHeading = `## ${today}`;
      const entry = `- [${current.taskId}] ${title}${options.note ? ` (${options.note})` : ''}`;
      workspace.writeRaw(
        'changelog',
        changelogRaw.includes(dayHeading)
          ? changelogRaw.replace(dayHeading, `${dayHeading}\n${entry}`)
          : `${changelogRaw}${changelogRaw.endsWith('\n') ? '' : '\n'}\n${dayHeading}\n${entry}\n`,
      );

      clearCurrentTask(workspace);
      ctx.bus.publish({ type: 'TaskCompleted', at, taskId: current.taskId, note: options.note });

      const cognitive = session.cognitive();
      out.ok(`${current.taskId} ${title} — done.`);
      if (cognitive.streak.current > 1) {
        out.dim(`Execution streak: ${cognitive.streak.current} (best ${cognitive.streak.best}).`);
      }

      const pick = pickNext(parseBacklog(workspace.readRaw('backlog')).tasks, engine, cognitive);
      if (!pick.task) {
        out.line('');
        out.line(pick.constrainedOut ? 'More tasks exist, but none fit your current window.' : 'Backlog is clear. Enjoy it.');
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
      out.line('');
      out.line('Next up:');
      const updated = session.cognitive();
      printPresentation(engine.present(pick.task, engine.assessTask(pick.task, updated), updated, state.intent));
    });
}
