import { renderSegments } from '../core/render.js';
import { estimateTokens } from '../core/tokens.js';
import type { ContextPackage } from '../core/types.js';
import type { Adapter, AdapterOptions, CompletionResult } from './types.js';

/** Deterministic offline adapter for tests, smoke runs, and dry environments. */
export class MockAdapter implements Adapter {
  readonly name = 'mock' as const;
  readonly defaultModel = 'mock-1';

  complete(pkg: ContextPackage, opts: AdapterOptions = {}): Promise<CompletionResult> {
    const segmentIds = [...pkg.stableSegments, ...pkg.dynamicSegments].map((s) => s.id);
    const text = [
      `[mock] query: ${pkg.query}`,
      `[mock] segments: ${segmentIds.join(', ') || '(none)'}`,
      `[mock] estimated context tokens: ${pkg.totalTokens}`,
    ].join('\n');
    opts.onToken?.(text);
    const inputText =
      pkg.system + renderSegments([...pkg.stableSegments, ...pkg.dynamicSegments]) + pkg.query;
    return Promise.resolve({
      text,
      model: opts.model ?? this.defaultModel,
      provider: this.name,
      usage: { inputTokens: estimateTokens(inputText), outputTokens: estimateTokens(text) },
      stopReason: 'end_turn',
    });
  }
}
