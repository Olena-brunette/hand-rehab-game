# .source-docs — customer source documentation

Put any materials here: requirements, clinical methods, exercise descriptions, equipment requirements,
papers, spreadsheets, presentations (PDF, DOCX, XLSX, PPTX, MD, images).

- The folder is hidden (Windows hidden attribute) and read-only for agents (`permissions.deny` in `.claude/settings.json`).
- Its contents are excluded from git (`.gitignore`); only this README is tracked.
- After adding or changing files, run `/sdd-ingest` in Claude Code.
- Agents never take medical parameters from general knowledge: anything missing here becomes a question to you.
