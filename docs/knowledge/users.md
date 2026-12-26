# Users and roles

## Target user
- An adult who needs to practise fine motor skills and hand movements after an injury, within a programme already agreed with a specialist (src: .source-docs/space-workshop-harness.md#1). Owner confirms: adults after a hand/finger injury (src: user, 2026-12-26).
- Design context (no personal data): finger mobility is present, but end positions of flexion and extension, hand opening, opposition of the thumb to the far fingers and some wrist movements are limited (src: .source-docs/space-workshop-harness.md#1).
- The user already works with real objects and resistance according to a permitted programme (src: .source-docs/space-workshop-harness.md#1).
- The user should be able to return to a comfortable level on their own, on phone, tablet or PC; progress is saved (src: .source-docs/space-workshop-harness.md#1).
- The interface must be for adults: not a children's medical interface (src: .source-docs/space-workshop-harness.md#2).
- iOS Safari is the main user entry point (src: .source-docs/space-workshop-harness.md#2).
- UI language for MVP: Ukrainian (src: .source-docs/space-workshop-harness.md#2).

## Roles
- **Player:** the only in-app role. Configures permitted fingers/combinations (G2), finger availability (G3), wrist/finger options (G4), objects, their parameters and movement types (G5) per their own programme; selects the hand (src: .source-docs/space-workshop-harness.md#3 G2–G5).
- **Specialist (rehabilitation therapist):** outside the app; agrees the programme the player follows. The app does not replace them (src: .source-docs/space-workshop-harness.md#1, #5). A doctor's dashboard is out of MVP (src: .source-docs/space-workshop-harness.md#1).
- **Caregiver:** not mentioned in the document (src: .source-docs/space-workshop-harness.md, whole document). See `open-questions.md` Q-06.
- **Volunteer tester:** real camera movements are checked only on a volunteer, without patient data (src: .source-docs/space-workshop-harness.md#3 G3 AC).
- **Owner:** decides on publishing, external services, purchases, secrets (src: .source-docs/space-workshop-harness.md#header, #8). Source says the owner does the final merge (src: .source-docs/space-workshop-harness.md#6 step 2); superseded: the owner gives `/sdd-approve <id> result`, then the Lead opens and merges the PR (src: user, 2026-12-26; see decisions.md D-05).

## Explicitly excluded
- Accounts, social features, competitions, leaderboards (src: .source-docs/space-workshop-harness.md#1 «Не входит в MVP»).
