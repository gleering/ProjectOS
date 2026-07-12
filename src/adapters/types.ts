import type { ContextPackage, Usage } from '../core/types.js';

export type AdapterName = 'anthropic' | 'openrouter' | 'mock';

export interface AdapterOptions {
  model?: string;
  maxTokens?: number;
  stream?: boolean;
  /** Streaming callback: called with each text delta as it arrives. */
  onToken?: (text: string) => void;
}

export interface CompletionResult {
  text: string;
  model: string;
  provider: AdapterName;
  usage: Usage;
  stopReason?: string;
}

/**
 * The provider contract: every adapter receives the same normalized
 * ContextPackage. AI is replaceable — adding a provider means implementing
 * this interface and registering it, nothing more.
 */
export interface Adapter {
  readonly name: AdapterName;
  readonly defaultModel: string;
  complete(pkg: ContextPackage, opts?: AdapterOptions): Promise<CompletionResult>;
}
