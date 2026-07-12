import { now, type EventBus } from '../core/events.js';
import { estimateTokens } from '../core/tokens.js';
import type { ContextPackage, ContextSegment } from '../core/types.js';
import type { ContextCache } from './cache.js';
import { capAtParagraphs, trimByHeadings } from './compress.js';
import { KeywordRetriever, type Retriever } from './retriever.js';
import { makeSegment, selectRelevantDecisions, type DecisionLike } from './select.js';

/**
 * Byte-stable system instructions. NEVER interpolate dates, ids, or any
 * volatile value into this string — it heads the provider prompt-cache
 * prefix, and a single changed byte invalidates the cache.
 */
export const SYSTEM_PROMPT = `You are the AI collaborator for a project managed with ProjectOS.
The project files below are the single source of truth — not any prior chat.
Answer using them. When information is missing from the files, say so
explicitly instead of inventing it. Keep answers focused on moving the
current objective forward.`;

const ARCHITECTURE_CAP_TOKENS = 1500;
const MIN_SEGMENT_TOKENS = 50;

/**
 * Everything the builder needs, already read from disk. The CLI composes
 * these from the workspace/memory/execution modules — the context engine
 * itself depends only on core contracts.
 */
export interface ContextInputs {
  objectiveBody: string;
  architectureRaw: string;
  /** Content of a "Constraints" section, when present. */
  constraints?: string;
  /** Body of current-task.md when a task is active. */
  currentTask?: string;
  decisions: DecisionLike[];
  /** Snapshot of open "Now" tasks — titles only. */
  nowTasks: { id: string; title: string }[];
}

export interface BuildOptions {
  budget: number;
  cache?: ContextCache;
  retriever?: Retriever;
  bus?: EventBus;
}

export async function buildContextPackage(
  inputs: ContextInputs,
  query: string,
  options: BuildOptions,
): Promise<ContextPackage> {
  const retriever = options.retriever ?? new KeywordRetriever();
  const cached = (id: string, raw: string, compute: () => string): string =>
    options.cache ? options.cache.processed(id, raw, compute) : compute();

  // Candidate segments in their fixed render order (stable prefix first —
  // the order itself is part of what makes provider prompt caching work).
  const objective = makeSegment('objective', 'Objective', inputs.objectiveBody.trim(), 'stable');
  const architecture = inputs.architectureRaw.trim()
    ? makeSegment(
        'architecture',
        'Architecture (trimmed)',
        cached('architecture', inputs.architectureRaw, () =>
          trimByHeadings(inputs.architectureRaw.trim(), ARCHITECTURE_CAP_TOKENS),
        ),
        'stable',
      )
    : undefined;
  const constraints = inputs.constraints?.trim()
    ? makeSegment('constraints', 'Constraints', inputs.constraints.trim(), 'stable')
    : undefined;
  const currentTask = inputs.currentTask?.trim()
    ? makeSegment('task:current', 'Current task', inputs.currentTask.trim(), 'volatile')
    : undefined;
  const decisions = await selectRelevantDecisions(query, inputs.decisions, retriever);
  const backlogSnapshot =
    inputs.nowTasks.length > 0
      ? makeSegment(
          'backlog:now',
          'Backlog — Now',
          inputs.nowTasks.map((task) => `- ${task.id} ${task.title}`).join('\n'),
          'volatile',
        )
      : undefined;

  // Budget: fill in priority order; trim (decisions/architecture) or drop,
  // never cut mid-sentence.
  const reserved = estimateTokens(SYSTEM_PROMPT) + estimateTokens(query);
  let remaining = Math.max(options.budget - reserved, 0);
  const included = new Set<string>();

  const tryInclude = (segment: ContextSegment | undefined, trimmable: boolean): void => {
    if (!segment) return;
    if (segment.tokens <= remaining) {
      included.add(segment.id);
      remaining -= segment.tokens;
      return;
    }
    if (trimmable && remaining >= MIN_SEGMENT_TOKENS) {
      segment.content = capAtParagraphs(segment.content, remaining);
      segment.tokens = estimateTokens(segment.content);
      included.add(segment.id);
      remaining -= segment.tokens;
    }
  };

  tryInclude(objective, true);
  tryInclude(currentTask, true);
  tryInclude(constraints, true);
  for (const decision of decisions) tryInclude(decision, true);
  tryInclude(architecture, true);
  tryInclude(backlogSnapshot, false);

  const stableSegments = [objective, architecture, constraints].filter(
    (s): s is ContextSegment => s !== undefined && included.has(s.id),
  );
  const dynamicSegments = [currentTask, ...decisions, backlogSnapshot].filter(
    (s): s is ContextSegment => s !== undefined && included.has(s.id),
  );

  options.cache?.save();

  const totalTokens =
    reserved +
    [...stableSegments, ...dynamicSegments].reduce((sum, segment) => sum + segment.tokens, 0);

  const pkg: ContextPackage = {
    system: SYSTEM_PROMPT,
    stableSegments,
    dynamicSegments,
    query,
    budget: options.budget,
    totalTokens,
  };

  options.bus?.publish({
    type: 'ContextBuilt',
    at: now(),
    totalTokens,
    segmentIds: [...stableSegments, ...dynamicSegments].map((segment) => segment.id),
  });

  return pkg;
}
