import type { ContextSegment } from './types.js';

/**
 * Render segments as labeled markdown blocks. Shared by every adapter so all
 * providers receive the exact same normalized context text.
 */
export function renderSegments(segments: ContextSegment[]): string {
  return segments
    .map((segment) => `## ${segment.label}\n\n${segment.content}`)
    .join('\n\n---\n\n');
}
