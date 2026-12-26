---
name: sdd-ingest
description: Digest the source documentation in .source-docs/ and build or update the knowledge base docs/knowledge/ via the domain-researcher agent. Run when the user has added or updated documents.
argument-hint: "[file or topic — defaults to the whole corpus]"
---

# /sdd-ingest

Goal: `docs/knowledge/` holds a verifiable digest of all documents with source references.

1. List the documents: `find .source-docs -type f ! -name README.md ! -path '*/agent-factory-spec/*'`.
   `.source-docs/agent-factory-spec/` is the harness process spec, not customer domain documentation: never digest it into `docs/knowledge/`. If empty, tell the user where to put
   files (`.source-docs/`) and stop.
2. Compare the list with `docs/knowledge/index.md` (if present): which documents are new or changed.
3. Brief `domain-researcher` using the template in `.claude/rules/orchestration.md`. Scope: $ARGUMENTS
   (if empty — new and changed documents). If there are many documents (more than ~5 large ones), split them across
   2–3 parallel instances by topic, then merge `index.md`, `glossary.md` and `open-questions.md` in one final run.
4. Read `docs/knowledge/open-questions.md`. Ask the user the most important questions that block the constitution or the first features
   via `AskUserQuestion` (up to 4 at a time). Record the answers in `docs/knowledge/decisions.md`
   marked `(src: user, YYYY-MM-DD)`.
5. Append an entry to `specs/progress.md`.
6. Briefly tell the user: what was extracted, what remains unclear, the next step (usually `/sdd-constitution`).
