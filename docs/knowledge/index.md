# Knowledge base index

Built 2026-12-26 by `domain-researcher` from `.source-docs/`. Every statement in this folder carries a `(src: …)` reference.
Source abbreviation used everywhere: `.source-docs/space-workshop-harness.md#<section>`.

## Source documents

| File | What it covers | Version / date |
|---|---|---|
| `.source-docs/space-workshop-harness.md` | «Космічна майстерня / Space Workshop»: a single input document combining product brief, PRD, engineering specification, acceptance criteria and a task for the orchestrator. Sections 1–8 plus Appendix A (HTML/CSS visual reference). Written in Russian, UI strings in Ukrainian. | Version 1.0, 23.12.2026 (src: .source-docs/space-workshop-harness.md#header, line 3) |
| `.source-docs/README.md` | Generic harness placeholder describing the folder; contains no domain content. | n/a (src: .source-docs/README.md) |
| `.source-docs/agent-factory-spec/` | Excluded: harness process spec, not domain documentation (per brief). | n/a |
| Owner answers | Answers given by the owner on 2026-12-26, recorded in `decisions.md`. | 2026-12-26 (src: user, 2026-12-26) |

## Section-to-file mapping

| Source section | Covered in |
|---|---|
| Header + "Команда оркестратору" box | `delivery.md` (Orchestrator instructions) |
| 1. Цель и границы (goal and scope, out of MVP) | `users.md`, `clinical-constraints.md`, `technical-requirements.md` (Out of scope), `ux.md` (visual concept link) |
| 2. UX, стилистика, адаптивность | `ux.md`, `technical-requirements.md` (browsers, responsive sizes) |
| 3. Мини-игры G1–G5 | `exercises.md`, `clinical-constraints.md` (tracking loss, camera) |
| 4. Процедурные генераторы, сложность и прогресс | `technical-requirements.md` (generator contract, state), `exercises.md` (difficulty bands), `clinical-constraints.md` |
| 5. Технические требования | `technical-requirements.md`, `clinical-constraints.md` (not a medical device, privacy) |
| 6. План исполнения для Harness (steps 0–2, slices S1–S5, roles) | `delivery.md` |
| 7. Definition of Done | `delivery.md`, `technical-requirements.md` (responsive sizes) |
| 8. Итоговое действие для Claude | `delivery.md` |
| Appendix A. HTML/CSS visual reference | `ux.md` (palette, components, screens) |

## Files

- `glossary.md`: terms.
- `exercises.md`: the five mini-games G1–G5 as the exercise catalogue.
- `clinical-constraints.md`: safety constraints and stop/pause behaviour.
- `users.md`: target user, roles.
- `technical-requirements.md`: stack, storage, PWA, browsers, privacy, architecture, generator contract.
- `ux.md`: visual style, screens, buttons, accessibility, Appendix A summary.
- `delivery.md`: slices, Definition of Done, orchestrator instructions.
- `decisions.md`: owner answers.
- `open-questions.md`: gaps, contradictions, questions for the owner.
