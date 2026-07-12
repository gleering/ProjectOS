import { Command } from 'commander';

import { InProcessEventBus } from '../core/events.js';
import { debugEventLogger, printError } from './output.js';
import { registerAsk } from './commands/ask.js';
import { registerCheckin } from './commands/checkin.js';
import { registerConfig } from './commands/config.js';
import { registerDecide } from './commands/decide.js';
import { registerDone } from './commands/done.js';
import { registerIdea } from './commands/idea.js';
import { registerInit } from './commands/init.js';
import { registerMode } from './commands/mode.js';
import { registerNext } from './commands/next.js';
import { registerStatus } from './commands/status.js';

export interface CliContext {
  bus: InProcessEventBus;
}

const program = new Command();

program
  .name('projectos')
  .description(
    'Execution layer between you, your projects, and any AI model.\n' +
      'The project — not the chat — is the source of truth.',
  )
  .version('0.1.0')
  .option('--events', 'log domain events to stderr (extensibility debug)');

const bus = new InProcessEventBus({
  onHandlerError: (error) => {
    console.error(`[projectos] event subscriber failed: ${String(error)}`);
  },
});

const ctx: CliContext = { bus };

program.hook('preAction', () => {
  if (program.opts<{ events?: boolean }>().events) {
    bus.subscribeAll(debugEventLogger);
  }
});

registerInit(program, ctx);
registerStatus(program, ctx);
registerNext(program, ctx);
registerDone(program, ctx);
registerIdea(program, ctx);
registerDecide(program, ctx);
registerCheckin(program, ctx);
registerMode(program, ctx);
registerAsk(program, ctx);
registerConfig(program, ctx);

program.parseAsync(process.argv).catch((error: unknown) => {
  process.exitCode = printError(error);
});
