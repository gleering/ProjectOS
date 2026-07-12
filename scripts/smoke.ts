/**
 * End-to-end smoke test: drives the BUILT CLI as a subprocess in a temp dir.
 * Run with `npm run smoke`. CI-safe: real provider calls only happen when an
 * API key is present in the environment.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cliPath = path.join(repoRoot, 'dist', 'cli.js');
assert.ok(fs.existsSync(cliPath), 'dist/cli.js missing — run `npm run build` first');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'projectos-smoke-'));
let step = '';

function cli(args: string[], expectFailure = false): string {
  let output: string;
  try {
    output = execFileSync('node', [cliPath, ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1' },
    });
  } catch (error) {
    if (expectFailure) return String((error as { stderr?: string }).stderr ?? '');
    throw error;
  }
  // Outside the try: this assertion must not be swallowed by the catch above.
  assert.ok(!expectFailure, `expected failure but succeeded: ${args.join(' ')}`);
  return output;
}

function read(relative: string): string {
  return fs.readFileSync(path.join(dir, relative), 'utf8');
}

try {
  step = 'init';
  const initOut = cli(['init', '--name', 'Smoke']);
  assert.match(initOut, /workspace ready/);
  assert.ok(fs.existsSync(path.join(dir, '.projectos', 'config.json')));

  step = 'seed backlog';
  const backlog = read('backlog.md').replace(
    '## Now\n',
    '## Now\n- [ ] T-001 (p1, ~10m) Write intro paragraph\n- [ ] T-002 (p2, ~2h) Build full prototype\n',
  );
  fs.writeFileSync(path.join(dir, 'backlog.md'), backlog);

  step = 'status';
  const statusOut = cli(['status']);
  assert.match(statusOut, /2 now/);

  step = 'mode';
  cli(['mode', 'execution']);
  assert.equal(cli(['mode']).trim(), 'execution');

  step = 'checkin';
  const checkinOut = cli(['checkin', '--energy', 'low', '--time', '15']);
  assert.match(checkinOut, /quick wins/i);

  step = 'idea';
  const ideaOut = cli(['idea', 'try a dark color scheme']);
  assert.match(ideaOut, /not be lost/);
  assert.match(read('backlog.md'), /- \[ \] T-003 try a dark color scheme/);

  step = 'next (quick win under constraints)';
  const nextOut = cli(['next']);
  assert.match(nextOut, /T-001 Write intro paragraph/);
  assert.doesNotMatch(nextOut, /T-002/, 'next must present ONE action, not a list');
  assert.match(nextOut, /10 minutes/i, 'low-energy hint expected');
  assert.match(read('current-task.md'), /task_id: T-001/);

  step = 'idea while active (focus protection)';
  const focusOut = cli(['idea', 'add testimonials section']);
  assert.match(focusOut, /back to T-001/);

  step = 'done';
  const doneOut = cli(['done', '--note', 'first pass']);
  assert.match(doneOut, /T-001 .*done/);
  assert.match(doneOut, /Next up:/);
  assert.match(read('backlog.md'), /- \[x\] T-001/);
  assert.match(read('changelog.md'), /\[T-001\] Write intro paragraph \(first pass\)/);

  step = 'cognitive state persisted';
  const cognitive = JSON.parse(read('.projectos/cognitive.json')) as {
    streak: { current: number };
    energy: string;
    checkedInAt?: string;
  };
  assert.equal(cognitive.streak.current, 1);
  assert.equal(cognitive.energy, 'low');
  assert.ok(cognitive.checkedInAt, 'checkin must record its timestamp');

  step = 'decide';
  const decideOut = cli(['decide', 'Use SQLite for storage', '--why', 'zero-ops local persistence']);
  assert.match(decideOut, /D-001 recorded/);
  assert.match(read('decisions.md'), /## D-001 — \d{4}-\d{2}-\d{2} — Use SQLite for storage/);

  step = 'ask --dry-run';
  const dryOut = cli(['ask', '--dry-run', 'What is the objective?']);
  assert.match(dryOut, /Total ≈ \d+ tokens/);

  step = 'ask --dry-run retrieves the relevant decision';
  const decisionDry = cli(['ask', '--dry-run', 'Which storage engine did we pick?']);
  assert.match(decisionDry, /decision:D-001/);

  step = 'ask (mock)';
  const askOut = cli(['ask', '--provider', 'mock', 'What is the objective?']);
  assert.match(askOut, /\[mock\] query: What is the objective\?/);
  assert.match(askOut, /objective/);

  step = 'drain quick tasks until only oversized work remains';
  cli(['done']); // completes the auto-activated inbox idea
  const drainOut = cli(['done']); // completes the last inbox idea; T-002 (~2h) does not fit 15 min
  assert.match(drainOut, /none fit your current window/);

  step = 'done without active task fails cleanly';
  const failOut = cli(['done'], true);
  assert.match(failOut, /No active task/);

  step = 'real providers (optional)';
  for (const [env, provider] of [
    ['ANTHROPIC_API_KEY', 'anthropic'],
    ['OPENROUTER_API_KEY', 'openrouter'],
  ] as const) {
    if (process.env[env]) {
      const realOut = cli(['ask', '--provider', provider, '--verbose', 'Summarize the objective in one line.']);
      console.log(`[smoke] real ${provider} ask ok:\n${realOut.split('\n').slice(-2).join('\n')}`);
    } else {
      console.log(`[smoke] ${env} not set — skipping real ${provider} call`);
    }
  }

  console.log('\n[smoke] all steps passed ✔');
} catch (error) {
  console.error(`\n[smoke] FAILED at step: ${step}`);
  throw error;
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
