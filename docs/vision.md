# ProjectOS (working title)

## Vision

ProjectOS is an open-source execution layer that sits between a human, their projects, and any AI model.

The project itself—not the chat history—is the source of truth.

Goals:
- Work with any AI provider.
- Minimize token usage.
- Preserve long-term project memory.
- Help users execute projects without losing focus.
- Adapt to users who struggle with context switching (including ADHD), without being a medical product.

---

# Core Principles

1. The project owns the context.
2. AI is replaceable.
3. Never send more context than necessary.
4. Always propose the highest-impact next action.
5. Preserve every important decision.
6. One canonical project structure.

---

# High-Level Architecture

Human
↓
Project Workspace
↓
Context Engine
↓
Execution Engine
↓
AI Adapter
↓
ChatGPT / Claude / Gemini / OpenRouter / Local Models

---

# Modules

## Workspace

Standard project layout.

- README.md
- objective.md
- architecture.md
- decisions.md
- backlog.md
- current-task.md
- changelog.md
- prompts/
- docs/
- research/
- clients/

---

## Context Engine

Responsibilities:
- Read project state.
- Build minimal context.
- Remove duplicated information.
- Compress large documents.
- Select only relevant knowledge.

Output:
A compact prompt package for the selected AI.

---

## Execution Engine

Responsibilities:
- Determine current objective.
- Break work into micro-tasks.
- Show only one actionable task.
- Detect blockers.
- Recalculate priorities after completion.

---

## Cognitive Layer

Designed for users who lose focus.

Features:
- Detect context switching.
- Suggest returning to current objective.
- Store new ideas in backlog automatically.
- Adapt work based on available time and energy.
- Avoid overwhelming task lists.

---

## AI Adapter Layer

Support:
- OpenAI
- Anthropic
- Gemini
- OpenRouter
- Ollama
- LM Studio
- Future providers

Each adapter receives the same normalized context.

---

## Memory System

Persistent knowledge:

- Decisions
- Constraints
- Architecture
- Business rules
- Mistakes
- Lessons learned
- Completed milestones

Memory belongs to the project.

---

## Token Optimization

Objectives:
- Reuse existing summaries.
- Cache stable context.
- Semantic retrieval.
- Context compression.
- Incremental updates.

Never resend unchanged information.

---

## Project Progress

Track:
- Objective completion
- Milestones
- Blockers
- Technical debt
- Context health

Measure real project advancement rather than completed tasks.

---

## Future Features

- VS Code extension
- Cursor integration
- Claude Code integration
- Cloud Code integration
- GitHub synchronization
- n8n workflows
- Docker deployment
- Team collaboration
- Local-first mode
- Offline AI support

---

# Repository Structure

projectos/
    core/
    context-engine/
    execution-engine/
    adapters/
    workspace/
    memory/
    cli/
    server/
    web/
    docs/
    examples/

---

# Non Goals

- Not another TODO application.
- Not another chatbot.
- Not a medical product.
- Not tied to a single AI provider.

---

# Mission

Create an open standard for structured AI-assisted project execution that reduces token costs, preserves knowledge, and helps people consistently finish meaningful work regardless of the AI model they choose.
