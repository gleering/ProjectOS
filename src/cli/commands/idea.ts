import type { Command } from 'commander';

import { ProjectOSError } from '../../core/errors.js';
import { now } from '../../core/events.js';
import { addTaskToBucket, formatTaskLine } from '../../execution-engine/tasks.js';
import { maxTaskIdIn, nextTaskId } from '../../memory/state.js';
import type { CliContext } from '../index.js';
import { openSession } from '../session.js';
import { out } from '../output.js';

export function registerIdea(program: Command, ctx: CliContext): void {
  program
    .command('idea')
    .description('capture an idea into the backlog Inbox without losing focus')
    .argument('<text>', 'the idea, in your own words')
    .action((text: string) => {
      if (!text.trim()) throw new ProjectOSError('The idea text is empty.');
      const session = openSession(ctx.bus);
      const { workspace, engine } = session;
      const cognitive = session.cognitive();

      const backlogRaw = workspace.readRaw('backlog');
      const id = nextTaskId(workspace.root, maxTaskIdIn(backlogRaw));
      const line = formatTaskLine({ id, title: text.trim() });
      workspace.writeRaw('backlog', addTaskToBucket(backlogRaw, 'inbox', line));

      ctx.bus.publish({
        type: 'IdeaCaptured',
        at: now(),
        taskId: id,
        whileActive: cognitive.activeTaskId,
      });

      const guidance = engine.onIdea(text.trim(), cognitive);
      out.ok(`${guidance.message} (${id})`);
      if (guidance.refocus) out.hint(guidance.refocus);
    });
}
