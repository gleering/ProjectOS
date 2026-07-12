import type { Command } from 'commander';

import { estimateTokens } from '../../core/tokens.js';
import type { Bucket } from '../../core/types.js';
import { parseBacklog, readCurrentTask } from '../../execution-engine/tasks.js';
import type { CliContext } from '../index.js';
import { openSession } from '../session.js';
import { out } from '../output.js';

export function registerStatus(program: Command, ctx: CliContext): void {
  program
    .command('status')
    .description('project overview: objective, current task, backlog counts, focus health')
    .option('--json', 'machine-readable output')
    .action((options: { json?: boolean }) => {
      const session = openSession(ctx.bus);
      const { workspace, config, state } = session;
      const cognitive = session.cognitive();

      const objective = workspace.read('objective');
      const oneLiner =
        objective.body
          .split('\n\n')
          .map((p) => p.trim())
          .find((p) => p !== '' && !p.startsWith('#')) ?? '(objective.md is empty)';

      const backlog = parseBacklog(workspace.readRaw('backlog'));
      const counts: Record<Bucket, number> = { now: 0, next: 0, later: 0, inbox: 0, done: 0 };
      let blocked = 0;
      for (const task of backlog.tasks) {
        if (task.status === 'done') counts.done += 1;
        else counts[task.bucket] += 1;
        if (task.status === 'blocked') blocked += 1;
      }

      const current = readCurrentTask(workspace);
      const contextTokens =
        estimateTokens(objective.raw) +
        estimateTokens(workspace.readRaw('architecture')) +
        estimateTokens(workspace.readRaw('decisions'));

      const report = {
        objective: oneLiner,
        intent: state.intent,
        currentTask: current.status === 'none' ? null : current,
        backlog: { ...counts, blocked },
        streak: cognitive.streak,
        contextSwitches24h: cognitive.contextSwitches.count24h,
        context: { estimatedStableTokens: contextTokens, tokenBudget: config.tokenBudget },
        provider: config.provider,
      };

      if (options.json) {
        out.json(report);
        return;
      }

      out.headline(oneLiner);
      out.line('');
      if (current.status !== 'none' && current.taskId) {
        out.line(`Current task: ${current.taskId} (${current.status})`);
      } else {
        out.line('Current task: none — run `projectos next`.');
      }
      out.line(`Mode: ${state.intent}`);
      out.line(
        `Backlog: ${counts.now} now · ${counts.next} next · ${counts.later} later · ` +
          `${counts.inbox} inbox · ${counts.done} done` +
          (blocked > 0 ? ` · ${blocked} blocked` : ''),
      );
      if (cognitive.streak.current > 0) {
        out.line(`Streak: ${cognitive.streak.current} (best ${cognitive.streak.best})`);
      }
      out.dim(
        `Stable context ≈ ${contextTokens} tokens (budget ${config.tokenBudget}, provider ${config.provider}).`,
      );
      if (contextTokens > config.tokenBudget) {
        out.warn('Stable context exceeds the token budget — `ask` will trim it to fit.');
        out.hint('Tighten objective/architecture/decisions, or `projectos config set tokenBudget <n>`.');
      }
    });
}
