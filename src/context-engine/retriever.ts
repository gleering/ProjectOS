import type { ContextSegment } from '../core/types.js';

/**
 * The seam where semantic retrieval plugs in later: an EmbeddingRetriever
 * (index persisted under .projectos/cache/) can replace KeywordRetriever
 * with zero changes outside builder.ts.
 */
export interface Retriever {
  select(query: string, candidates: ContextSegment[], k: number): Promise<ContextSegment[]>;
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'is', 'are',
  'was', 'be', 'this', 'that', 'it', 'as', 'at', 'by', 'we', 'you', 'i', 'do', 'how',
  'what', 'why', 'should', 'can', 'la', 'el', 'los', 'las', 'de', 'que', 'y', 'o',
  'un', 'una', 'en', 'es', 'por', 'para', 'con', 'como',
]);

export function terms(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^\p{L}\p{N}-]+/u)
      .filter((word) => word.length > 2 && !STOP_WORDS.has(word)),
  );
}

/** v0: lowercased term-intersection scoring; ties keep candidate order (most recent last wins). */
export class KeywordRetriever implements Retriever {
  select(query: string, candidates: ContextSegment[], k: number): Promise<ContextSegment[]> {
    const queryTerms = terms(query);
    const scored = candidates.map((segment, index) => {
      const segmentTerms = terms(`${segment.label} ${segment.content}`);
      let score = 0;
      for (const term of queryTerms) if (segmentTerms.has(term)) score += 1;
      return { segment, score, index };
    });
    const selected = scored
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || b.index - a.index)
      .slice(0, k)
      .sort((a, b) => a.index - b.index)
      .map((entry) => entry.segment);
    return Promise.resolve(selected);
  }
}
