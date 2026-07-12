import type { Command } from 'commander';

import { ProjectOSError } from '../../core/errors.js';
import { now } from '../../core/events.js';
import { appendDecision, parseDecisions } from '../../memory/decisions.js';
import { nextDecisionId } from '../../memory/state.js';
import type { CliContext } from '../index.js';
import { openSession } from '../session.js';
import { out } from '../output.js';

export function registerDecide(program: Command, ctx: CliContext): void {
  program
    .command('decide')
    .description('record a decision in decisions.md — append-only memory that feeds `ask` context')
    .argument('<title>', 'the decision, in one line')
    .option('--why <text>', 'context: why this decision was made')
    .action((title: string, options: { why?: string }) => {
      if (!title.trim()) throw new ProjectOSError('The decision title is empty.');
      const session = openSession(ctx.bus);
      const { workspace } = session;

      const raw = workspace.readRaw('decisions');
      const maxSeen = parseDecisions(raw).reduce(
        (max, decision) => Math.max(max, Number(decision.id.slice(2))),
        0,
      );
      const id = nextDecisionId(workspace.root, maxSeen);
      const at = now();
      const why = options.why?.trim();
      appendDecision(workspace, {
        id,
        date: at.slice(0, 10),
        title: title.trim(),
        body: why ? `**Context**: ${why}` : '',
      });

      ctx.bus.publish({ type: 'DecisionRecorded', at, decisionId: id, title: title.trim() });
      out.ok(`${id} recorded: ${title.trim()}`);
      out.hint('Relevant decisions are pulled into every `projectos ask` automatically.');
    });
}
