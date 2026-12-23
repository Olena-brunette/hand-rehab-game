---
paths:
  - "specs/**"
---

# Rules for SDD artifacts

- Templates live in `.claude/skills/sdd-artifacts/templates/`. A new artifact is created only from its template.
- Feature folder: `specs/NNN-slug/` (NNN is a three-digit number, slug is lowercase kebab-case).
- `spec.md` describes WHAT and WHY: users, scenarios, acceptance criteria. No technologies, libraries, files or APIs.
- Every acceptance criterion is testable and has an id `AC-N`. EARS format: "When <event>, the system shall <response>".
- Ambiguity is marked `[NEEDS CLARIFICATION: question]`. No guessing. While markers remain, the spec cannot be approved.
- Every clinical statement cites its source: `(src: .source-docs/<file>#<section>)` or `(src: docs/knowledge/<file>)`.
- `plan.md` references the `AC-N` from the spec and passes the "Constitution Check".
- `tasks.md`: every task has an id `T-NNN`, links to `AC-N`, files and a check command. Tests come before implementation.
- After approval (`.approvals.json`), spec and plan are not silently rewritten. A change = a new version
  with a "Changelog" section and a fresh `/sdd-approve`.
- `specs/progress.md` is append-only. Old entries are never edited.
