import type { Command } from 'commander';

import { ConfigError } from '../../core/errors.js';
import { readConfig, writeConfig, type ProjectConfig } from '../../memory/state.js';
import { Workspace } from '../../workspace/workspace.js';
import type { CliContext } from '../index.js';
import { out } from '../output.js';

const EDITABLE_KEYS = ['provider', 'model', 'tokenBudget', 'maxOutputTokens'] as const;
type EditableKey = (typeof EDITABLE_KEYS)[number];

const PROVIDERS = ['anthropic', 'openrouter', 'mock'] as const;

function looksLikeSecret(value: string): boolean {
  return /^(sk-|sk_|key-|or-|Bearer\s)/i.test(value) || /api[_-]?key/i.test(value);
}

export function registerConfig(program: Command, _ctx: CliContext): void {
  program
    .command('config')
    .description('get or set workspace configuration (.projectos/config.json)')
    .argument('[action]', '"get" or "set"')
    .argument('[key]', `one of: ${EDITABLE_KEYS.join(', ')}`)
    .argument('[value]', 'value for "set"')
    .action((action?: string, key?: string, value?: string) => {
      const workspace = Workspace.load(process.cwd());
      const config = readConfig(workspace.root);

      if (!action || action === 'get') {
        if (key) {
          if (!EDITABLE_KEYS.includes(key as EditableKey)) {
            throw new ConfigError(`Unknown config key "${key}".`, {
              hint: `Valid keys: ${EDITABLE_KEYS.join(', ')}`,
            });
          }
          out.line(String(config[key as EditableKey] ?? ''));
        } else {
          out.json(config);
        }
        return;
      }

      if (action !== 'set' || !key || value === undefined) {
        throw new ConfigError('Usage: projectos config [get [key] | set <key> <value>]');
      }
      if (!EDITABLE_KEYS.includes(key as EditableKey)) {
        throw new ConfigError(`Unknown config key "${key}".`, {
          hint: `Valid keys: ${EDITABLE_KEYS.join(', ')}`,
        });
      }
      if (looksLikeSecret(value)) {
        throw new ConfigError('That value looks like an API key. Keys are never stored on disk.', {
          hint: 'Export ANTHROPIC_API_KEY or OPENROUTER_API_KEY in your shell instead.',
        });
      }

      const next: ProjectConfig = { ...config };
      switch (key as EditableKey) {
        case 'provider':
          if (!PROVIDERS.includes(value as (typeof PROVIDERS)[number])) {
            throw new ConfigError(`Unknown provider "${value}".`, {
              hint: `Valid providers: ${PROVIDERS.join(', ')}`,
            });
          }
          next.provider = value as ProjectConfig['provider'];
          break;
        case 'model':
          next.model = value;
          break;
        case 'tokenBudget':
        case 'maxOutputTokens': {
          const parsed = Number(value);
          if (!Number.isInteger(parsed) || parsed <= 0) {
            throw new ConfigError(`"${key}" must be a positive integer.`);
          }
          next[key as 'tokenBudget' | 'maxOutputTokens'] = parsed;
          break;
        }
      }
      writeConfig(workspace.root, next);
      out.ok(`${key} = ${value}`);
    });
}
