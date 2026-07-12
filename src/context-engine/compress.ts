import { estimateTokens } from '../core/tokens.js';

export const TRIM_MARKER = '[trimmed]';

/**
 * Deterministic compression v0. An LLM summarization pass (claude-haiku-4-5)
 * can plug in here later; the cache in cache.ts already stores per-segment
 * results so summaries would be computed once per content hash.
 */

/**
 * Heading-aware trim: keep every H1/H2 heading plus the first paragraph under
 * each, then hard-cap at maxTokens cutting on paragraph boundaries.
 */
export function trimByHeadings(content: string, maxTokens: number): string {
  if (estimateTokens(content) <= maxTokens) return content;

  const blocks = content.split(/\n{2,}/);
  const kept: string[] = [];
  let lastWasHeading = false;
  for (const block of blocks) {
    const trimmed = block.trim();
    if (trimmed === '') continue;
    if (/^#{1,2}\s/.test(trimmed)) {
      kept.push(trimmed);
      lastWasHeading = true;
    } else if (lastWasHeading || kept.length === 0) {
      kept.push(trimmed);
      lastWasHeading = false;
    }
  }

  return capAtParagraphs(kept.join('\n\n'), maxTokens);
}

/** Cut at paragraph boundaries, never mid-sentence, appending a trim marker. */
export function capAtParagraphs(content: string, maxTokens: number): string {
  if (estimateTokens(content) <= maxTokens) return content;

  const paragraphs = content.split(/\n{2,}/);
  const kept: string[] = [];
  let used = estimateTokens(`\n\n${TRIM_MARKER}`);
  for (const paragraph of paragraphs) {
    const cost = estimateTokens(paragraph) + 1;
    if (used + cost > maxTokens) break;
    kept.push(paragraph);
    used += cost;
  }
  if (kept.length === 0) return TRIM_MARKER;
  return `${kept.join('\n\n')}\n\n${TRIM_MARKER}`;
}
