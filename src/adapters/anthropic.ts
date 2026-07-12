import Anthropic from '@anthropic-ai/sdk';

import { ProviderError } from '../core/errors.js';
import { renderSegments } from '../core/render.js';
import type { ContextPackage } from '../core/types.js';
import type { Adapter, AdapterOptions, CompletionResult } from './types.js';

/**
 * Reference adapter. Request shape rules for current Anthropic models:
 * - The stable prefix (system prompt + stable segments) goes into a single
 *   system block with a cache_control breakpoint, so consecutive asks reuse
 *   the provider prompt cache. Caching needs a minimum stable prefix
 *   (~1-2K tokens depending on model); small projects legitimately report
 *   cache_read_input_tokens: 0 — expected, not a bug.
 * - No temperature/top_p/top_k: rejected on claude-sonnet-5.
 * - No `thinking` block: adaptive thinking is the Sonnet 5 default.
 */
export class AnthropicAdapter implements Adapter {
  readonly name = 'anthropic' as const;
  readonly defaultModel = 'claude-sonnet-5';

  constructor(private clientFactory: (apiKey: string) => Anthropic = (apiKey) => new Anthropic({ apiKey })) {}

  buildRequest(pkg: ContextPackage, opts: AdapterOptions = {}): Anthropic.MessageCreateParamsNonStreaming {
    return {
      model: opts.model ?? this.defaultModel,
      max_tokens: opts.maxTokens ?? 4096,
      system: [
        {
          type: 'text',
          text: `${pkg.system}\n\n${renderSegments(pkg.stableSegments)}`,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [
        {
          role: 'user',
          content: `${renderSegments(pkg.dynamicSegments)}\n\n${pkg.query}`,
        },
      ],
    };
  }

  async complete(pkg: ContextPackage, opts: AdapterOptions = {}): Promise<CompletionResult> {
    const apiKey = process.env['ANTHROPIC_API_KEY'];
    if (!apiKey) {
      throw new ProviderError('anthropic', 'ANTHROPIC_API_KEY is not set.', {
        hint: 'Export it in your shell: export ANTHROPIC_API_KEY=... (keys never touch disk).',
      });
    }
    const client = this.clientFactory(apiKey);
    const request = this.buildRequest(pkg, opts);

    try {
      let message: Anthropic.Message;
      if (opts.stream && opts.onToken) {
        const stream = client.messages.stream(request);
        stream.on('text', (delta) => opts.onToken?.(delta));
        message = await stream.finalMessage();
      } else {
        message = await client.messages.create(request);
      }

      const text = message.content
        .filter((block): block is Anthropic.TextBlock => block.type === 'text')
        .map((block) => block.text)
        .join('');

      return {
        text,
        model: message.model,
        provider: this.name,
        usage: {
          inputTokens: message.usage.input_tokens,
          outputTokens: message.usage.output_tokens,
          cacheReadTokens: message.usage.cache_read_input_tokens ?? undefined,
          cacheWriteTokens: message.usage.cache_creation_input_tokens ?? undefined,
        },
        stopReason: message.stop_reason ?? undefined,
      };
    } catch (error) {
      if (error instanceof Anthropic.AuthenticationError) {
        throw new ProviderError('anthropic', 'Authentication failed — check ANTHROPIC_API_KEY.');
      }
      if (error instanceof Anthropic.RateLimitError) {
        throw new ProviderError('anthropic', 'Rate limited. Wait a moment and retry.');
      }
      if (error instanceof Anthropic.APIError) {
        throw new ProviderError('anthropic', error.message);
      }
      throw error;
    }
  }
}
