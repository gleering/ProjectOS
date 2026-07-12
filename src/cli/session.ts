import { attachCognitiveSubscriber, DefaultCognitiveEngine } from '../cognitive-engine/engine.js';
import { loadCognitiveState } from '../cognitive-engine/state.js';
import type { CognitiveEngine, Presentation } from '../cognitive-engine/types.js';
import type { EventBus } from '../core/events.js';
import type { CognitiveState } from '../core/types.js';
import { readConfig, readState, type ProjectConfig, type ProjectState } from '../memory/state.js';
import { Workspace } from '../workspace/workspace.js';
import { out } from './output.js';

export interface Session {
  workspace: Workspace;
  config: ProjectConfig;
  state: ProjectState;
  engine: CognitiveEngine;
  cognitive(): CognitiveState;
}

/**
 * Composition point for workspace commands: loads the workspace and wires the
 * cognitive engine to the event bus, so publishing domain events is all a
 * command needs to do for cognitive state to evolve.
 */
export function openSession(bus: EventBus, cwd = process.cwd()): Session {
  const workspace = Workspace.load(cwd);
  const engine = new DefaultCognitiveEngine();
  attachCognitiveSubscriber(bus, workspace.root, engine);
  return {
    workspace,
    config: readConfig(workspace.root),
    state: readState(workspace.root),
    engine,
    cognitive: () => loadCognitiveState(workspace.root),
  };
}

export function printPresentation(presentation: Presentation): void {
  out.headline(presentation.headline);
  if (presentation.detail) out.dim(presentation.detail);
  for (const hint of presentation.hints) out.hint(hint);
}
