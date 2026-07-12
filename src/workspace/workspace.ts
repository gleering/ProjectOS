import fs from 'node:fs';

import { NotAWorkspaceError } from '../core/errors.js';
import { canonicalPath, findWorkspaceRoot } from '../core/paths.js';
import type { CanonicalName, WorkspaceFile } from '../core/types.js';
import { parseMarkdown, serializeMarkdown } from './markdown.js';

/**
 * Read/write access to the canonical files of one workspace. Machine writes
 * are limited to objective/current-task frontmatter and the append/line-level
 * mutations done by the execution engine; free-form files are read-only.
 */
export class Workspace {
  private constructor(readonly root: string) {}

  static load(startDir: string): Workspace {
    const root = findWorkspaceRoot(startDir);
    if (!root) throw new NotAWorkspaceError(startDir);
    return new Workspace(root);
  }

  pathOf(name: CanonicalName): string {
    return canonicalPath(this.root, name);
  }

  exists(name: CanonicalName): boolean {
    return fs.existsSync(this.pathOf(name));
  }

  readRaw(name: CanonicalName): string {
    return fs.readFileSync(this.pathOf(name), 'utf8');
  }

  writeRaw(name: CanonicalName, raw: string): void {
    fs.writeFileSync(this.pathOf(name), raw, 'utf8');
  }

  read(name: CanonicalName): WorkspaceFile {
    const path = this.pathOf(name);
    const raw = fs.readFileSync(path, 'utf8');
    const { frontmatter, body, sections } = parseMarkdown(raw);
    return {
      path,
      name,
      raw,
      frontmatter,
      body,
      sections,
      mtimeMs: fs.statSync(path).mtimeMs,
    };
  }

  /** Rewrite a canonical file preserving its body verbatim, updating frontmatter. */
  write(name: CanonicalName, frontmatter: Record<string, unknown>, body: string): void {
    this.writeRaw(name, serializeMarkdown(frontmatter, body));
  }

  append(name: CanonicalName, text: string): void {
    const raw = this.readRaw(name);
    const separator = raw.endsWith('\n') ? '' : '\n';
    this.writeRaw(name, raw + separator + text);
  }
}
