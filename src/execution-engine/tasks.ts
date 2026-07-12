import type { Bucket, Priority, Task, TaskStatus } from '../core/types.js';
import type { Workspace } from '../workspace/workspace.js';

/**
 * backlog.md parsing and surgical rewrites. The regexes below ARE the format
 * contract: `- [ ] T-012 (p1, ~30m, blocked) Title — optional note`. Any line
 * that does not match is user content and is preserved verbatim on rewrite.
 */

const BUCKET_HEADING_RE = /^##\s+(Now|Next|Later|Inbox|Done)\s*$/i;
const TASK_LINE_RE = /^- \[( |x)\] (T-\d+)(?:\s+\(([^)]*)\))?\s+(.*)$/;
const EFFORT_RE = /^~(\d+(?:\.\d+)?)\s*(m|h)$/i;

export interface Backlog {
  tasks: Task[];
  /** Raw lines of backlog.md; the tasks reference these by index. */
  lines: string[];
}

export function parseEffortMin(effortRaw: string): number | undefined {
  const match = EFFORT_RE.exec(effortRaw.trim());
  if (!match) return undefined;
  const value = Number(match[1]);
  return match[2]!.toLowerCase() === 'h' ? Math.round(value * 60) : Math.round(value);
}

function parseTaskLine(line: string, index: number, bucket: Bucket): Task | undefined {
  const match = TASK_LINE_RE.exec(line);
  if (!match) return undefined;

  const checked = match[1] === 'x';
  const id = match[2]!;
  const annotations = (match[3] ?? '')
    .split(',')
    .map((token) => token.trim())
    .filter(Boolean);
  const rest = match[4]!;

  let priority: Priority = 2;
  let effortRaw: string | undefined;
  let blocked = false;
  for (const token of annotations) {
    if (/^p[123]$/i.test(token)) priority = Number(token.slice(1)) as Priority;
    else if (EFFORT_RE.test(token)) effortRaw = token;
    else if (/^blocked$/i.test(token)) blocked = true;
  }

  const dashIndex = rest.indexOf(' — ');
  const title = dashIndex === -1 ? rest.trim() : rest.slice(0, dashIndex).trim();
  const note = dashIndex === -1 ? undefined : rest.slice(dashIndex + 3).trim();

  let status: TaskStatus = 'todo';
  if (checked || bucket === 'done') status = 'done';
  else if (blocked) status = 'blocked';

  return {
    id,
    title,
    status,
    priority,
    effortRaw,
    effortMin: effortRaw ? parseEffortMin(effortRaw) : undefined,
    bucket,
    note,
    line: index,
  };
}

export function parseBacklog(raw: string): Backlog {
  const lines = raw.split('\n');
  const tasks: Task[] = [];
  let bucket: Bucket | undefined;

  lines.forEach((line, index) => {
    const heading = BUCKET_HEADING_RE.exec(line);
    if (heading) {
      bucket = heading[1]!.toLowerCase() as Bucket;
      return;
    }
    if (!bucket) return;
    const task = parseTaskLine(line, index, bucket);
    if (task) tasks.push(task);
  });

  return { tasks, lines };
}

export function formatTaskLine(task: {
  id: string;
  title: string;
  priority?: Priority;
  effortRaw?: string;
  note?: string;
  done?: boolean;
}): string {
  const annotations: string[] = [];
  if (task.priority && task.priority !== 2) annotations.push(`p${task.priority}`);
  if (task.effortRaw) annotations.push(task.effortRaw);
  const paren = annotations.length > 0 ? ` (${annotations.join(', ')})` : '';
  const note = task.note ? ` — ${task.note}` : '';
  return `- [${task.done ? 'x' : ' '}] ${task.id}${paren} ${task.title}${note}`;
}

/** Insert a task line right under a bucket heading; creates the heading if missing. */
export function addTaskToBucket(raw: string, bucket: Bucket, taskLine: string): string {
  const lines = raw.split('\n');
  const headingIndex = lines.findIndex((line) => {
    const match = BUCKET_HEADING_RE.exec(line);
    return match !== null && match[1]!.toLowerCase() === bucket;
  });
  if (headingIndex === -1) {
    const separator = raw.endsWith('\n') ? '' : '\n';
    const capitalized = bucket.charAt(0).toUpperCase() + bucket.slice(1);
    return `${raw}${separator}\n## ${capitalized}\n\n${taskLine}\n`;
  }
  lines.splice(headingIndex + 1, 0, taskLine);
  return lines.join('\n');
}

/** Flip a task line to done and move it under ## Done. */
export function completeTaskInBacklog(raw: string, task: Task): string {
  const lines = raw.split('\n');
  const line = lines[task.line];
  if (line === undefined || !line.includes(task.id)) {
    // Backlog changed under us; fall back to searching by id.
    const found = lines.findIndex((l) => TASK_LINE_RE.exec(l)?.[2] === task.id);
    if (found === -1) return raw;
    task = { ...task, line: found };
  }
  const doneLine = lines[task.line]!.replace('- [ ]', '- [x]');
  lines.splice(task.line, 1);
  return addTaskToBucket(lines.join('\n'), 'done', doneLine);
}

// ---------------------------------------------------------------------------
// changelog.md
// ---------------------------------------------------------------------------

/**
 * Prepend an entry under the day's heading, creating the heading at the end
 * of the file when the day is new. Line-exact splicing on purpose:
 * String.replace would mangle notes containing `$&`-style patterns and match
 * the day inside longer headings.
 */
export function addChangelogEntry(raw: string, isoDate: string, entry: string): string {
  const lines = raw.split('\n');
  const dayHeading = `## ${isoDate}`;
  const headingIndex = lines.findIndex((line) => line.trim() === dayHeading);
  if (headingIndex === -1) {
    const separator = raw.endsWith('\n') ? '' : '\n';
    return `${raw}${separator}\n${dayHeading}\n${entry}\n`;
  }
  lines.splice(headingIndex + 1, 0, entry);
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// current-task.md
// ---------------------------------------------------------------------------

export interface CurrentTask {
  taskId?: string;
  status: 'active' | 'blocked' | 'none';
  startedAt?: string;
}

export function readCurrentTask(workspace: Workspace): CurrentTask {
  const file = workspace.read('current-task');
  const taskId = String(file.frontmatter['task_id'] ?? '');
  const status = String(file.frontmatter['status'] ?? 'none');
  const startedAt = String(file.frontmatter['started_at'] ?? '');
  return {
    taskId: taskId || undefined,
    status: status === 'active' || status === 'blocked' ? status : 'none',
    startedAt: startedAt || undefined,
  };
}

export function setCurrentTask(workspace: Workspace, task: Task, startedAt: string): void {
  const body = [
    '',
    `# ${task.id} — ${task.title}`,
    '',
    task.note ? `${task.note}\n` : '',
    '## Working notes',
    '',
    '',
  ].join('\n');
  workspace.write(
    'current-task',
    { task_id: task.id, status: 'active', started_at: startedAt },
    body,
  );
}

export function clearCurrentTask(workspace: Workspace): void {
  workspace.write(
    'current-task',
    { task_id: '', status: 'none', started_at: '' },
    '\nNo active task. Run `projectos next` to pick one.\n',
  );
}
