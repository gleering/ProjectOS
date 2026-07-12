import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ContextPackage } from '../core/types.js';
import { AnthropicAdapter } from './anthropic.js';
import { MockAdapter } from './mock.js';
import { OpenRouterAdapter } from './openrouter.js';
import { resolveAdapter } from './registry.js';

const pkg: ContextPackage = {
  system: 'SYSTEM PROMPT',
  stableSegments: [
    { id: 'objective', label: 'Objective', content: 'Ship it.', stability: 'stable', tokens: 2 },
  ],
  dynamicSegments: [
    { id: 'task:current', label: 'Current task', content: 'T-001.', stability: 'volatile', tokens: 2 },
  ],
  query: 'What next?',
  budget: 8000,
  totalTokens: 20,
};

describe('AnthropicAdapter request shape', () => {
  it('puts the stable prefix in a cached system block and sets no sampling params', () => {
    const request = new AnthropicAdapter().buildRequest(pkg, { model: 'claude-sonnet-5' });

    expect(request.model).toBe('claude-sonnet-5');
    expect(request).not.toHaveProperty('temperature');
    expect(request).not.toHaveProperty('top_p');
    expect(request).not.toHaveProperty('top_k');
    expect(request).not.toHaveProperty('thinking');

    const system = request.system as { type: string; text: string; cache_control?: unknown }[];
    expect(system).toHaveLength(1);
    expect(system[0]!.cache_control).toEqual({ type: 'ephemeral' });
    expect(system[0]!.text).toContain('SYSTEM PROMPT');
    expect(system[0]!.text).toContain('Ship it.');
    expect(system[0]!.text).not.toContain('T-001');

    const messages = request.messages as { role: string; content: string }[];
    expect(messages).toHaveLength(1);
    expect(messages[0]!.content).toContain('T-001');
    expect(messages[0]!.content.endsWith('What next?')).toBe(true);
  });

  it('fails fast without an API key', async () => {
    const original = process.env['ANTHROPIC_API_KEY'];
    delete process.env['ANTHROPIC_API_KEY'];
    try {
      await expect(new AnthropicAdapter().complete(pkg)).rejects.toThrow(/ANTHROPIC_API_KEY/);
    } finally {
      if (original !== undefined) process.env['ANTHROPIC_API_KEY'] = original;
    }
  });
});

describe('OpenRouterAdapter', () => {
  beforeEach(() => {
    process.env['OPENROUTER_API_KEY'] = 'test-key';
  });

  afterEach(() => {
    delete process.env['OPENROUTER_API_KEY'];
  });

  it('sends the normalized package to the chat completions endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'answer' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 10, completion_tokens: 5 },
          model: 'anthropic/claude-sonnet-5',
        }),
        { status: 200 },
      ),
    );

    const result = await new OpenRouterAdapter(fetchMock as unknown as typeof fetch).complete(pkg);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    const headers = init.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer test-key');
    const body = JSON.parse(init.body as string) as {
      messages: { role: string; content: string }[];
    };
    expect(body.messages[0]!.role).toBe('system');
    expect(body.messages[0]!.content).toContain('SYSTEM PROMPT');
    expect(body.messages[1]!.content).toContain('What next?');
    expect(result).toMatchObject({
      text: 'answer',
      usage: { inputTokens: 10, outputTokens: 5 },
    });
  });

  it('maps API errors to ProviderError with the response message', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: { message: 'bad model' } }), { status: 400 }),
      );
    await expect(
      new OpenRouterAdapter(fetchMock as unknown as typeof fetch).complete(pkg),
    ).rejects.toThrow(/bad model/);
  });
});

describe('MockAdapter + registry', () => {
  it('is deterministic and echoes the segment ids', async () => {
    const result = await new MockAdapter().complete(pkg);
    expect(result.text).toContain('objective, task:current');
    expect(result.provider).toBe('mock');
  });

  it('resolveAdapter prefers the flag over config and rejects unknown providers', () => {
    expect(resolveAdapter('anthropic', 'mock').name).toBe('mock');
    expect(resolveAdapter('openrouter').name).toBe('openrouter');
    expect(() => resolveAdapter('nope')).toThrow(/Unknown provider/);
  });
});
