import type { Command } from 'commander';

import { ConfigError } from '../../core/errors.js';
import { now } from '../../core/events.js';
import { INTENTS, isIntent } from '../../core/types.js';
import { readState, writeState } from '../../memory/state.js';
import { Workspace } from '../../workspace/workspace.js';
import type { CliContext } from '../index.js';
import { out } from '../output.js';

export function registerMode(program: Command, ctx: CliContext): void {
  program
    .command('mode')
    .description('show or set the working mode (Intent): what you are trying to do right now')
    .argument('[intent]', `one of: ${INTENTS.join(', ')}`)
    .action((intent?: string) => {
      const workspace = Workspace.load(process.cwd());
      const state = readState(workspace.root);

      if (!intent) {
        out.line(state.intent);
        return;
      }
      if (!isIntent(intent)) {
        throw new ConfigError(`Unknown mode "${intent}".`, {
          hint: `Valid modes: ${INTENTS.join(', ')}`,
        });
      }
      state.intent = intent;
      writeState(workspace.root, state);
      ctx.bus.publish({ type: 'IntentChanged', at: now(), intent });
      out.ok(`Working mode set to ${intent}.`);
    });
}
