import type { Command } from 'commander';

import { DefaultCognitiveEngine } from '../../cognitive-engine/engine.js';
import { loadCognitiveState, saveCognitiveState } from '../../cognitive-engine/state.js';
import { ConfigError } from '../../core/errors.js';
import { now } from '../../core/events.js';
import type { Level } from '../../core/types.js';
import { Workspace } from '../../workspace/workspace.js';
import type { CliContext } from '../index.js';
import { out } from '../output.js';

const LEVELS = ['low', 'med', 'high'] as const;

function parseLevel(flag: string, value: string): Level {
  if (!LEVELS.includes(value as Level)) {
    throw new ConfigError(`--${flag} must be one of: ${LEVELS.join(', ')}`);
  }
  return value as Level;
}

export function registerCheckin(program: Command, ctx: CliContext): void {
  program
    .command('checkin')
    .description('tell ProjectOS how you are right now so it can adapt the next action')
    .option('--energy <level>', 'low | med | high')
    .option('--time <minutes>', 'minutes available for the next work block')
    .option('--focus <level>', 'low | med | high')
    .action((options: { energy?: string; time?: string; focus?: string }) => {
      const workspace = Workspace.load(process.cwd());
      const state = loadCognitiveState(workspace.root);

      if (options.energy) state.energy = parseLevel('energy', options.energy);
      if (options.focus) state.focusLevel = parseLevel('focus', options.focus);
      if (options.time !== undefined) {
        const minutes = Number(options.time);
        if (!Number.isInteger(minutes) || minutes <= 0) {
          throw new ConfigError('--time must be a positive number of minutes.');
        }
        state.availableTimeMin = minutes;
      }
      if (options.energy || options.focus || options.time !== undefined) {
        // Readings decay from this moment (freshness.ts); a bare `checkin`
        // must not make yesterday's values look fresh again.
        state.checkedInAt = now();
      }

      saveCognitiveState(workspace.root, state);
      ctx.bus.publish({ type: 'CognitiveStateChanged', at: now(), state });

      const parts = [
        state.energy && `energy ${state.energy}`,
        state.availableTimeMin && `${state.availableTimeMin} min available`,
        state.focusLevel && `focus ${state.focusLevel}`,
      ].filter(Boolean);
      out.ok(parts.length > 0 ? `Checked in: ${parts.join(', ')}.` : 'Checked in.');

      const constraints = new DefaultCognitiveEngine().constraints(state);
      if (constraints.preferQuickWins) {
        out.hint('Next pick will favor quick wins. Run `projectos next`.');
      } else {
        out.hint('Run `projectos next` for your next action.');
      }
    });
}
