import { ProviderError } from '../core/errors.js';
import { renderSegments } from '../core/render.js';
import type { ContextPackage } from '../core/types.js';
import type { Adapter, AdapterOptions, CompletionResult } from './types.js';

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

interface OpenRouterResponse {
  choices?: { message?: { content?: string }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  model?: string;
  error?: { message?: string };
}

/**
 * One adapter, many models: any OpenRouter slug works as the model id
 * (e.g. "anthropic/claude-sonnet-5", "openai/gpt-4o"). Same normalized
 * ContextPackage as every other adapter. Non-streaming in the MVP.
 */
export class OpenRouterAdapter implements Adapter {
  readonly name = 'openrouter' as const;
  readonly defaultModel = 'anthropic/claude-sonnet-5';

  constructor(private fetchImpl: typeof fetch = fetch) {}

  buildRequest(pkg: ContextPackage, opts: AdapterOptions = {}): Record<string, unknown> {
    return {
      model: opts.model ?? this.defaultModel,
      max_tokens: opts.maxTokens ?? 4096,
      messages: [
        {
          role: 'system',
          content: `${pkg.system}\n\n${renderSegments(pkg.stableSegments)}`,
        },
        {
          role: 'user',
          content: `${renderSegments(pkg.dynamicSegments)}\n\n${pkg.query}`,
        },
      ],
    };
  }

  async complete(pkg: ContextPackage, opts: AdapterOptions = {}): Promise<CompletionResult> {
    const apiKey = process.env['OPENROUTER_API_KEY'];
    if (!apiKey) {
      throw new ProviderError('openrouter', 'OPENROUTER_API_KEY is not set.', {
        hint: 'Export it in your shell: export OPENROUTER_API_KEY=... (keys never touch disk).',
      });
    }

    const response = await this.fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://github.com/gleering/ProjectOS',
        'X-Title': 'ProjectOS',
      },
      body: JSON.stringify(this.buildRequest(pkg, opts)),
    });

    const body = (await response.json().catch(() => ({}))) as OpenRouterResponse;
    if (!response.ok) {
      throw new ProviderError(
        'openrouter',
        body.error?.message ?? `HTTP ${response.status} from OpenRouter.`,
      );
    }

    const choice = body.choices?.[0];
    const text = choice?.message?.content ?? '';
    const result: CompletionResult = {
      text,
      model: body.model ?? opts.model ?? this.defaultModel,
      provider: this.name,
      usage: {
        inputTokens: body.usage?.prompt_tokens ?? 0,
        outputTokens: body.usage?.completion_tokens ?? 0,
      },
      stopReason: choice?.finish_reason,
    };
    opts.onToken?.(text);
    return result;
  }
}
