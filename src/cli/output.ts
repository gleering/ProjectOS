import pc from 'picocolors';

import { ProjectOSError } from '../core/errors.js';
import type { DomainEvent } from '../core/events.js';

export const out = {
  headline(text: string): void {
    console.log(pc.bold(text));
  },
  line(text = ''): void {
    console.log(text);
  },
  dim(text: string): void {
    console.log(pc.dim(text));
  },
  ok(text: string): void {
    console.log(pc.green(`✔ ${text}`));
  },
  warn(text: string): void {
    console.log(pc.yellow(`⚠ ${text}`));
  },
  hint(text: string): void {
    console.log(pc.cyan(`→ ${text}`));
  },
  json(value: unknown): void {
    console.log(JSON.stringify(value, null, 2));
  },
};

export function printError(error: unknown): number {
  if (error instanceof ProjectOSError) {
    console.error(pc.red(`✖ ${error.message}`));
    if (error.hint) console.error(pc.cyan(`→ ${error.hint}`));
    return error.exitCode;
  }
  console.error(pc.red(`✖ ${error instanceof Error ? error.message : String(error)}`));
  return 1;
}

export function debugEventLogger(event: DomainEvent): void {
  const { type, at, ...payload } = event;
  console.error(pc.dim(`[event] ${type} ${at} ${JSON.stringify(payload)}`));
}
