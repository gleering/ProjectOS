import { estimateTokens } from '../core/tokens.js';
import type { ContextSegment, Stability } from '../core/types.js';
import type { Retriever } from './retriever.js';

export function makeSegment(
  id: string,
  label: string,
  content: string,
  stability: Stability,
): ContextSegment {
  return { id, label, content, stability, tokens: estimateTokens(content) };
}

export interface DecisionLike {
  id: string;
  date: string;
  title: string;
  body: string;
}

/** Pick the decisions most relevant to the query (keyword overlap, top k). */
export async function selectRelevantDecisions(
  query: string,
  decisions: DecisionLike[],
  retriever: Retriever,
  k = 3,
): Promise<ContextSegment[]> {
  const candidates = decisions.map((decision) =>
    makeSegment(
      `decision:${decision.id}`,
      `${decision.id} — ${decision.title}`,
      `${decision.title}\n${decision.body}`,
      'session',
    ),
  );
  return retriever.select(query, candidates, k);
}
