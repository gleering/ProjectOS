import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { statePath } from '../core/paths.js';

interface CacheEntry {
  sha256: string;
  tokens: number;
  /** Result of the expensive step (trim/summary) for this content hash. */
  processed: string;
}

interface CacheFile {
  version: 1;
  segments: Record<string, CacheEntry>;
}

/**
 * "Never resend unchanged information" at v0 means never RECOMPUTE it:
 * per-segment content hashes let trims (and later LLM summaries) be reused
 * across runs, while stable-prefix ordering lets provider prompt caching do
 * the wire-level part.
 */
export class ContextCache {
  private file: string;
  private data: CacheFile;
  private dirty = false;

  constructor(workspaceRoot: string) {
    this.file = statePath(workspaceRoot, path.join('cache', 'context.json'));
    this.data = { version: 1, segments: {} };
    if (fs.existsSync(this.file)) {
      try {
        this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')) as CacheFile;
        if (!this.data.segments) this.data = { version: 1, segments: {} };
      } catch {
        // Corrupted cache is disposable — start fresh.
      }
    }
  }

  /** Return the cached processed content for this segment id + raw content, or compute and store it. */
  processed(id: string, rawContent: string, compute: () => string): string {
    const hash = crypto.createHash('sha256').update(rawContent).digest('hex');
    const entry = this.data.segments[id];
    if (entry && entry.sha256 === hash) return entry.processed;
    const processed = compute();
    this.data.segments[id] = { sha256: hash, tokens: 0, processed };
    this.dirty = true;
    return processed;
  }

  save(): void {
    if (!this.dirty) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.data, null, 2) + '\n', 'utf8');
    this.dirty = false;
  }
}
