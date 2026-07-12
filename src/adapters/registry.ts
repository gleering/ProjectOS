import { ConfigError } from '../core/errors.js';
import { AnthropicAdapter } from './anthropic.js';
import { MockAdapter } from './mock.js';
import { OpenRouterAdapter } from './openrouter.js';
import type { Adapter, AdapterName } from './types.js';

const FACTORIES: Record<AdapterName, () => Adapter> = {
  anthropic: () => new AnthropicAdapter(),
  openrouter: () => new OpenRouterAdapter(),
  mock: () => new MockAdapter(),
};

/** Precedence: CLI flag > workspace config. */
export function resolveAdapter(configProvider: string, flagProvider?: string): Adapter {
  const name = (flagProvider ?? configProvider) as AdapterName;
  const factory = FACTORIES[name];
  if (!factory) {
    throw new ConfigError(`Unknown provider "${name}".`, {
      hint: `Valid providers: ${Object.keys(FACTORIES).join(', ')}. Set one with \`projectos config set provider <name>\`.`,
    });
  }
  return factory();
}
