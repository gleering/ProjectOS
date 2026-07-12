/**
 * Canonical workspace file templates. These strings define the open format:
 * plain, hand-editable markdown with light structural conventions. Only
 * objective.md and current-task.md carry machine-managed frontmatter.
 */

export function readmeTemplate(name: string): string {
  return `# ${name}

This project is managed with [ProjectOS](https://github.com/gleering/ProjectOS).

The files in this directory — not any chat history — are the source of truth:

| File | Purpose |
| --- | --- |
| \`objective.md\` | What this project is trying to achieve |
| \`architecture.md\` | How it is built (free-form) |
| \`decisions.md\` | Append-only record of important decisions |
| \`backlog.md\` | Tasks in buckets: Now / Next / Later / Inbox / Done |
| \`current-task.md\` | The ONE task being worked on right now |
| \`changelog.md\` | Append-only record of completed work |
| \`prompts/ docs/ research/ clients/\` | Supporting material |
`;
}

export function objectiveTemplate(today: string): string {
  return `---
horizon: ""
updated: ${today}
---

Describe the objective of this project in one paragraph. The first paragraph
is the "one-liner" that ProjectOS includes in every AI context package.

## Constraints

- List standing constraints here (budget, deadlines, tech, scope).
`;
}

export const ARCHITECTURE_TEMPLATE = `# Architecture

Free-form description of how this project is built. ProjectOS reads this file
(trimmed) when building AI context; it never writes to it.
`;

export const DECISIONS_TEMPLATE = `# Decisions

Append-only. Each entry:

<!--
## D-001 — YYYY-MM-DD — Title

**Context**: why the decision came up.
**Decision**: what was decided.
**Consequences**: what follows from it.
-->
`;

export const BACKLOG_TEMPLATE = `# Backlog

Tasks live on single lines: \`- [ ] T-001 (p1, ~30m) Title — optional note\`.
Priorities p1–p3, effort like ~30m or ~2h. Anything else you write here is
preserved untouched.

## Now

## Next

## Later

## Inbox

## Done
`;

export const CURRENT_TASK_TEMPLATE = `---
task_id: ""
status: none
started_at: ""
---

No active task. Run \`projectos next\` to pick one.
`;

export const CHANGELOG_TEMPLATE = `# Changelog

Append-only record of completed work, grouped by day.
`;

export const PROJECTOS_GITIGNORE = `cache/
`;
