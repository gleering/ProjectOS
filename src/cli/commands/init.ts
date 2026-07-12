import type { Command } from 'commander';

import { scaffoldWorkspace } from '../../workspace/scaffold.js';
import type { CliContext } from '../index.js';
import { out } from '../output.js';

export function registerInit(program: Command, ctx: CliContext): void {
  program
    .command('init')
    .description('scaffold the canonical ProjectOS workspace in the current directory')
    .option('--name <name>', 'project name (defaults to the directory name)')
    .option('--force', 're-create missing files in an existing workspace')
    .action((options: { name?: string; force?: boolean }) => {
      const result = scaffoldWorkspace(process.cwd(), ctx.bus, options);
      out.ok(`ProjectOS workspace ready at ${result.root}`);
      for (const file of result.created) out.dim(`  created ${file}`);
      if (result.skipped.length > 0) {
        out.dim(`  kept ${result.skipped.length} existing file(s) untouched`);
      }
      out.hint('Describe your goal in objective.md, then run `projectos next`.');
    });
}
