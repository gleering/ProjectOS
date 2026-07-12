import type { Command } from 'commander';

import { resolveAdapter } from '../../adapters/registry.js';
import { ContextCache } from '../../context-engine/cache.js';
import { buildContextPackage, type ContextInputs } from '../../context-engine/builder.js';
import { now } from '../../core/events.js';
import { renderSegments } from '../../core/render.js';
import type { ContextPackage } from '../../core/types.js';
import { parseDecisions } from '../../memory/decisions.js';
import { writeState } from '../../memory/state.js';
import { parseBacklog, readCurrentTask } from '../../execution-engine/tasks.js';
import { sectionByHeading } from '../../workspace/markdown.js';
import type { Workspace } from '../../workspace/workspace.js';
import type { CliContext } from '../index.js';
import { openSession } from '../session.js';
import { out } from '../output.js';

interface AskOptions {
  provider?: string;
  model?: string;
  verbose?: boolean;
  dryRun?: boolean;
  json?: boolean;
}

function collectInputs(workspace: Workspace): ContextInputs {
  const objective = workspace.read('objective');
  const architecture = workspace.read('architecture');
  const constraints =
    sectionByHeading(objective.sections, 'Constraints') ??
    sectionByHeading(architecture.sections, 'Constraints');

  const current = readCurrentTask(workspace);
  const currentTask =
    current.status !== 'none' && current.taskId
      ? workspace.read('current-task').body
      : undefined;

  const backlog = parseBacklog(workspace.readRaw('backlog'));
  const nowTasks = backlog.tasks
    .filter((task) => task.bucket === 'now' && task.status === 'todo')
    .map((task) => ({ id: task.id, title: task.title }));

  return {
    objectiveBody: objective.body,
    architectureRaw: architecture.body,
    constraints: constraints?.content,
    currentTask,
    decisions: parseDecisions(workspace.readRaw('decisions')),
    nowTasks,
  };
}

function printDryRun(pkg: ContextPackage, verbose: boolean): void {
  out.headline('Context package (dry run — nothing sent)');
  out.line('');
  const rows = [...pkg.stableSegments, ...pkg.dynamicSegments];
  const width = Math.max(...rows.map((s) => s.id.length), 8);
  for (const segment of rows) {
    out.line(
      `  ${segment.id.padEnd(width)}  ${String(segment.tokens).padStart(6)} tokens  [${segment.stability}]`,
    );
  }
  out.line('');
  out.line(`  Total ≈ ${pkg.totalTokens} tokens (budget ${pkg.budget})`);
  if (verbose) {
    out.line('');
    out.dim('--- system ---');
    out.line(pkg.system);
    out.dim('--- stable ---');
    out.line(renderSegments(pkg.stableSegments));
    out.dim('--- dynamic ---');
    out.line(renderSegments(pkg.dynamicSegments));
    out.dim('--- query ---');
    out.line(pkg.query);
  }
}

export function registerAsk(program: Command, ctx: CliContext): void {
  program
    .command('ask')
    .description('build minimal context from the project files and ask the configured AI')
    .argument('<question>', 'what you want to know')
    .option('--provider <name>', 'anthropic | openrouter | mock (overrides config)')
    .option('--model <id>', 'model id (overrides config)')
    .option('--dry-run', 'print the context package and token estimate; send nothing')
    .option('--verbose', 'show token usage details (and full context with --dry-run)')
    .option('--json', 'machine-readable output')
    .action(async (question: string, options: AskOptions) => {
      const session = openSession(ctx.bus);
      const { workspace, config, state } = session;

      const cache = new ContextCache(workspace.root);
      const pkg = await buildContextPackage(collectInputs(workspace), question, {
        budget: config.tokenBudget,
        cache,
        bus: ctx.bus,
      });

      if (options.dryRun) {
        if (options.json) {
          out.json({
            budget: pkg.budget,
            totalTokens: pkg.totalTokens,
            segments: [...pkg.stableSegments, ...pkg.dynamicSegments].map(
              ({ id, stability, tokens }) => ({ id, stability, tokens }),
            ),
          });
        } else {
          printDryRun(pkg, options.verbose ?? false);
        }
        return;
      }

      const adapter = resolveAdapter(config.provider, options.provider);
      const streaming = !options.json && process.stdout.isTTY === true;
      const result = await adapter.complete(pkg, {
        model: options.model ?? config.model,
        maxTokens: config.maxOutputTokens,
        stream: streaming,
        onToken: streaming ? (text) => process.stdout.write(text) : undefined,
      });
      if (streaming) process.stdout.write('\n');

      ctx.bus.publish({
        type: 'CompletionReceived',
        at: now(),
        provider: result.provider,
        model: result.model,
        usage: result.usage,
      });
      state.lastAskAt = now();
      writeState(workspace.root, state);

      if (options.json) {
        out.json(result);
        return;
      }
      if (!streaming) out.line(result.text);
      if (options.verbose) {
        const { usage } = result;
        out.dim(
          `\n${result.provider}/${result.model} — in ${usage.inputTokens}, out ${usage.outputTokens}` +
            (usage.cacheReadTokens !== undefined
              ? `, cache read ${usage.cacheReadTokens}, cache write ${usage.cacheWriteTokens ?? 0}`
              : ''),
        );
      }
    });
}
