---
paths:
  - ".source-docs/**"
  - "docs/knowledge/**"
---

# Source documentation

- `.source-docs/` holds the customer's documents: requirements, clinical methods, exercise and equipment descriptions.
  **Read-only.** Do not rename, convert in place or delete.
- The folder is hidden (Windows hidden attribute) and excluded from git, so Glob and Grep may skip it: list files with
  `ls -la .source-docs` or `find .source-docs -type f`.
- Read PDFs with Read using the `pages` parameter. For .docx, .xlsx and .pptx use the corresponding skills.
- Write everything you extract to `docs/knowledge/` with its source (file, page or section). A statement without a source is not accepted.
- If documents contradict each other, record the contradiction in `docs/knowledge/open-questions.md` and don't pick a side.
- Medical parameters (ranges of motion, duration, repetitions, contraindications) come **only**
  from the documents or from the user. Never from the model's general knowledge.
