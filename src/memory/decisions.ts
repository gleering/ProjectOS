import type { Workspace } from '../workspace/workspace.js';

/**
 * decisions.md is append-only project memory. Entries follow:
 * `## D-007 — 2026-07-12 — Title` followed by a free-form body.
 */

const DECISION_HEADING_RE = /^##\s+(D-\d+)\s+—\s+(\d{4}-\d{2}-\d{2})\s+—\s+(.+)$/;

export interface Decision {
  id: string;
  date: string;
  title: string;
  body: string;
}

export function parseDecisions(raw: string): Decision[] {
  const lines = raw.split('\n');
  const decisions: Decision[] = [];
  let current: Decision | undefined;
  const bodyLines: string[] = [];

  const flush = () => {
    if (current) {
      current.body = bodyLines.join('\n').trim();
      decisions.push(current);
    }
    bodyLines.length = 0;
  };

  for (const line of lines) {
    const match = DECISION_HEADING_RE.exec(line);
    if (match) {
      flush();
      current = { id: match[1]!, date: match[2]!, title: match[3]!.trim(), body: '' };
    } else if (current) {
      bodyLines.push(line);
    }
  }
  flush();

  return decisions;
}

export function appendDecision(
  workspace: Workspace,
  entry: { id: string; date: string; title: string; body: string },
): void {
  workspace.append(
    'decisions',
    `\n## ${entry.id} — ${entry.date} — ${entry.title}\n\n${entry.body.trim()}\n`,
  );
}
