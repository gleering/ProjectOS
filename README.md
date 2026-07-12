# ProjectOS

**An open-source execution layer between you, your projects, and any AI model.**

The project — not the chat history — is the source of truth.

ProjectOS does not manage tasks. It protects context, reduces cognitive load,
and helps you keep going until projects are actually **finished**.

## Mission

ProjectOS is not a productivity tool. Its mission is to **maximize the
probability that you finish the projects you already decided to start** — it
optimizes continuity of work, not the count of completed tasks.

Every feature must contribute to at least one of three permanent objectives:

1. **Reduce the user's cognitive load.**
2. **Reduce the context and tokens sent to the AI.**
3. **Increase the probability of completing the current project.**

If a proposed feature serves none of these, it does not belong in ProjectOS.
This is the acceptance criterion for every contribution.

## How it works

```
Human → Project Workspace → Context Engine → Execution Engine → AI Adapter → any model
```

- Your project lives in a **canonical workspace** of plain, hand-editable
  markdown files. AI is replaceable; the files are permanent.
- The **Context Engine** builds the *minimal* context package from those files
  — budgeted, deduplicated, cache-aligned — before anything is sent to a model.
- The **Execution Engine** decides *which* action comes next and shows exactly
  **one executable next action** — never a wall of pending items.
- The **Cognitive Engine** decides *how* to present that action: it detects
  oversized tasks, protects your focus when ideas strike, and adapts to your
  energy, available time, and working mode.
- **AI Adapters** (Anthropic, OpenRouter, and a deterministic mock today) all
  receive the same normalized context. Adding a provider is one interface.

## Quickstart

```bash
npm install
npm run build

cd ~/my-project
node /path/to/ProjectOS/dist/cli.js init   # or link it: npm link → `projectos init`

# describe your goal
$EDITOR objective.md

# the loop
projectos next                    # ONE next action (activates current-task.md)
projectos done --note "shipped"   # complete → changelog → next action
projectos idea "shiny thing"      # capture without losing focus
projectos decide "SQLite for storage" --why "zero-ops"   # append-only memory

# tell it how you are / what you're doing
projectos checkin --energy low --time 15
projectos mode planning

# ask any AI with minimal, project-grounded context
export ANTHROPIC_API_KEY=...      # or OPENROUTER_API_KEY
projectos ask "what should the landing page contain?"
projectos ask --dry-run "..."     # inspect the context package, send nothing
```

Try it instantly on the bundled example: `cd examples/demo-project && projectos status`.

## Commands

| Command | Purpose |
| --- | --- |
| `init [--name] [--force]` | Scaffold the canonical workspace (never overwrites existing files) |
| `status [--json]` | Objective, current task, backlog **counts** (never long lists), streak, context health |
| `next` | Show and activate the ONE next executable action |
| `done [--note]` | Complete the current task, log to changelog, show what's next |
| `idea "<text>"` | Capture to the backlog Inbox — never lost, never interrupts |
| `decide "<title>" [--why <text>]` | Record a decision (D-###) in decisions.md; retrieved into `ask` context by relevance |
| `checkin [--energy] [--time] [--focus]` | Update your cognitive state; `next` adapts to it (readings decay — see below) |
| `mode [intent]` | Show or set the working mode: `execution` `planning` `research` `maintenance` `review` |
| `ask "<q>" [--provider] [--model] [--dry-run] [--verbose] [--json]` | Build minimal context and ask the configured AI |
| `config [get\|set <key> <value>]` | `provider`, `model`, `tokenBudget`, `maxOutputTokens` |

API keys are **environment-only** (`ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`);
they are never written to disk, and `config set` refuses key-shaped values.

## The canonical workspace

```
my-project/
├── objective.md      # what you're trying to achieve (first paragraph = the one-liner)
├── architecture.md   # how it's built (free-form, machine-read only)
├── decisions.md      # append-only: ## D-007 — 2026-07-12 — Title
├── backlog.md        # ## Now / Next / Later / Inbox / Done
├── current-task.md   # the ONE active task (machine-managed frontmatter)
├── changelog.md      # append-only record of completed work, by day
├── prompts/ docs/ research/ clients/
└── .projectos/       # machine state: config.json, state.json, cognitive.json, cache/ (gitignored)
```

Backlog line format (the regex is the contract; anything else you write is
preserved verbatim):

```
- [ ] T-012 (p1, ~30m) Title — optional note
- [ ] T-013 (blocked) Waiting on API access
```

Two independent pieces of user state, deliberately kept apart:

- **Cognitive state** (`.projectos/cognitive.json`) — *how you are*: energy,
  available time, focus, streak, context switches. Versioned; evolves without
  breaking older files. Check-in readings are moment-bound: the available-time
  window shrinks in real time and energy/focus expire after ~6 hours, so
  yesterday's `--time 15` never filters today's tasks.
- **Intent** (`.projectos/state.json`) — *what you're trying to do*:
  `execution | planning | research | maintenance | review`.

## Token optimization

- Deterministic context selection with a hard **token budget** (default 8000):
  objective > current task > constraints > relevant decisions > trimmed
  architecture > backlog snapshot. Trims cut at paragraph boundaries, never
  mid-sentence.
- Decisions are selected by relevance to your question (keyword retrieval
  today; the `Retriever` interface is the seam where embeddings plug in).
- The stable prefix is byte-stable and ordered first, so **provider prompt
  caching** works: the Anthropic adapter sets a `cache_control` breakpoint and
  `ask --verbose` shows `cache read` tokens saving you money on consecutive
  asks. Per-segment content hashes also avoid recomputing trims locally.

## Event-driven architecture

Modules collaborate through typed domain events on an in-process bus — not
through direct dependencies. The Cognitive Engine consumes `TaskSelected` /
`TaskCompleted` / `IdeaCaptured` to maintain streaks and detect context
switching; nothing calls it imperatively for that. Future extensions
(telemetry, plugins, sync, GUIs, automation) subscribe without touching the
main flow. Run any command with `--events` to watch the bus.

Current event catalog (`src/core/events.ts`):
`WorkspaceInitialized` · `TaskSelected` · `TaskCompleted` · `IdeaCaptured` ·
`DecisionRecorded` · `CognitiveStateChanged` · `IntentChanged` · `ContextBuilt` ·
`CompletionReceived`

## Module map

```
src/
├── core/               shared contracts: types, errors, tokens, paths, events, render
├── workspace/          canonical files: templates, markdown round-trip parser, scaffold
├── memory/             decisions (D-###), config/state persistence
├── context-engine/     builder, keyword retriever, compression, segment cache
├── cognitive-engine/   CognitiveEngine interfaces, persistent CognitiveState, v0 strategy
├── execution-engine/   backlog parsing (T-###), pickNext prioritization
├── adapters/           Adapter contract: anthropic, openrouter, mock, registry
└── cli/                composition root: commands, session wiring, output
```

Boundary rule: modules import only from `core/` and themselves; only `cli/`
composes everything. The Execution Engine depends on the `CognitiveAdvisor`
*interface* — never on cognitive logic.

## Development

```bash
npm install
npm test          # unit tests (vitest)
npm run lint
npm run smoke     # build + end-to-end CLI smoke in a temp dir (uses the mock provider;
                  # makes one real call per provider if API keys are present)
```

## Roadmap (deliberately deferred)

- Semantic retrieval / embeddings (plugs into the existing `Retriever` seam)
- LLM-powered compression of large documents (hook in `compress.ts`)
- Advanced cognitive strategies: AI-assisted micro-task splitting, fine-grained
  context-switch detection, learning the user's patterns
- More providers: OpenAI, Gemini, Ollama, LM Studio (implement `Adapter`)
- Multi-turn `chat`, server, web UI, VS Code / Cursor / Claude Code integrations
- GitHub sync, team collaboration, local-first mode

## Non-goals

Not another TODO app. Not another chatbot. Not a medical product. Not tied to
a single AI provider.

## License

MIT
