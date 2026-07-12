import fs from 'node:fs';
import path from 'node:path';

import { ProjectOSError } from '../core/errors.js';
import { now, type EventBus } from '../core/events.js';
import { CANONICAL_DIRS, CANONICAL_FILES, STATE_DIR, statePath } from '../core/paths.js';
import { DEFAULT_CONFIG, DEFAULT_STATE } from '../memory/state.js';
import {
  ARCHITECTURE_TEMPLATE,
  BACKLOG_TEMPLATE,
  CHANGELOG_TEMPLATE,
  CURRENT_TASK_TEMPLATE,
  DECISIONS_TEMPLATE,
  PROJECTOS_GITIGNORE,
  objectiveTemplate,
  readmeTemplate,
} from './templates.js';

export interface ScaffoldOptions {
  name?: string;
  force?: boolean;
}

export interface ScaffoldResult {
  root: string;
  created: string[];
  skipped: string[];
}

export function scaffoldWorkspace(
  targetDir: string,
  bus: EventBus,
  options: ScaffoldOptions = {},
): ScaffoldResult {
  const root = path.resolve(targetDir);
  const stateDirPath = path.join(root, STATE_DIR);

  if (fs.existsSync(stateDirPath) && !options.force) {
    throw new ProjectOSError(`${root} is already a ProjectOS workspace.`, {
      hint: 'Use --force to re-create missing files (existing files are never overwritten).',
    });
  }

  const name = options.name ?? path.basename(root);
  const today = new Date().toISOString().slice(0, 10);
  const created: string[] = [];
  const skipped: string[] = [];

  const writeIfAbsent = (relative: string, content: string) => {
    const file = path.join(root, relative);
    if (fs.existsSync(file)) {
      skipped.push(relative);
      return;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, 'utf8');
    created.push(relative);
  };

  writeIfAbsent(CANONICAL_FILES.readme, readmeTemplate(name));
  writeIfAbsent(CANONICAL_FILES.objective, objectiveTemplate(today));
  writeIfAbsent(CANONICAL_FILES.architecture, ARCHITECTURE_TEMPLATE);
  writeIfAbsent(CANONICAL_FILES.decisions, DECISIONS_TEMPLATE);
  writeIfAbsent(CANONICAL_FILES.backlog, BACKLOG_TEMPLATE);
  writeIfAbsent(CANONICAL_FILES['current-task'], CURRENT_TASK_TEMPLATE);
  writeIfAbsent(CANONICAL_FILES.changelog, CHANGELOG_TEMPLATE);

  for (const dir of CANONICAL_DIRS) {
    const dirPath = path.join(root, dir);
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
      fs.writeFileSync(path.join(dirPath, '.gitkeep'), '', 'utf8');
      created.push(`${dir}/`);
    } else {
      skipped.push(`${dir}/`);
    }
  }

  writeIfAbsent(path.join(STATE_DIR, '.gitignore'), PROJECTOS_GITIGNORE);
  if (!fs.existsSync(statePath(root, 'config.json'))) {
    fs.writeFileSync(
      statePath(root, 'config.json'),
      JSON.stringify(DEFAULT_CONFIG, null, 2) + '\n',
      'utf8',
    );
    created.push(`${STATE_DIR}/config.json`);
  }
  if (!fs.existsSync(statePath(root, 'state.json'))) {
    fs.writeFileSync(
      statePath(root, 'state.json'),
      JSON.stringify(DEFAULT_STATE, null, 2) + '\n',
      'utf8',
    );
    created.push(`${STATE_DIR}/state.json`);
  }
  fs.mkdirSync(statePath(root, 'cache'), { recursive: true });

  bus.publish({ type: 'WorkspaceInitialized', at: now(), path: root });

  return { root, created, skipped };
}
