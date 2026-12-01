# Exam data and question content

## Exam persistence

`TrainingTest` is the durable exam/session record. Its `TrainingTestQuestion` rows freeze the question IDs, order, and choice order for that attempt. The create endpoint writes the test and all question rows in one Prisma transaction, so a partially created exam is not returned as successful.

Answers are sent in batches with client request IDs. The browser keeps pending answers in local storage and mirrors them into IndexedDB; it retries on reconnection and on a timer. The server journals each accepted answer in `TrainingTestAnswerMutation` and updates the current answer and counters in a transaction. Request IDs make retries idempotent. The answer journal and canonical answer update now share the test-row lock used by finalization, so finishing cannot race a detached answer write. Once acknowledged, the browser removes the pending request from both local stores.

The runner re-fetches a window around the current position and merges it with locally pending answers. The server remains authoritative for the selected course, exam ownership, question membership, answer correctness, timer, and completion state. Expired electronic tests are finalized by the server. Finishing computes totals from canonical saved answers in the same transaction that claims the active test.

Question editing is versioned after a question has appeared in a test. The old row remains available to historical tests; the next version becomes available to future tests. Foreign-key restrictions prevent deleting a question still referenced by a test, answer, mutation, or review box. Deleting an exam from history intentionally cascades its answers and answer journal.

### Recovery boundaries

- Offline answers survive reloads in the same browser profile while its local/IndexedDB data remains available; they sync when connectivity returns.
- If both browser stores are unavailable, the runner attempts a direct save and warns the student. A network failure at that point cannot be guaranteed recoverable by the browser.
- Clearing browser storage, using another device before synchronization, or losing the device before an offline answer reaches the server can still lose that unsynced answer. The server cannot recover data it has not received.
- Expired or already completed tests acknowledge stale queued answers without applying them. This prevents old edits from changing a final score.

## Question content v1

The four legacy string fields remain the compatibility and search representation. New nullable JSON fields (`promptContent` and one for each option) hold a versioned sequence of text, inline formatting marks, ordered or unordered lists, math, and image nodes. Existing LaTeX text is converted to this format when a teacher saves the question. The shared `QuestionContent` renderer reads v1 documents and falls back to the legacy strings, so old rows remain readable.

The question prompt and answers A–D use the same Tiptap React editor component. Each structured editor document is converted into Question Content v1 before save, so the current server validation, legacy text search, asset ownership, and shared renderer remain in use. MathLive provides an in-browser visual math input and KaTeX renders the resulting equation; teachers do not need to enter LaTeX manually. The editor has a Word-style toolbar for formatting, lists, direction, math, and inline images, plus category tabs for common math, chemistry, and physics symbols. It starts right-to-left; answer labels follow the active language. Ready-made math templates replace any unfilled MathLive placeholders with ordinary math variables before the equation is saved and rendered. The question, answers A–D, and overall settings keep separate tabs. Pasting Word rich content preserves supported text formatting, lists, tables, inline images, and equations encoded as Presentation MathML or common Office Math (fractions, scripts, roots, delimiters, sums/products/integrals, and matrices). Clipboard data is sanitized; embedded images are restricted to the accepted raster formats and 8 MB per image, then saved as owned assets. Ordinary image clipboard items and file drag-and-drop also work. External image URLs are intentionally removed rather than fetched. Word's Office Math format has many specialized constructs, so teachers should inspect pasted equations in the editor preview before saving, especially uncommon accents or equation arrays. Tables are stored in the versioned question content document and rendered in both student content and the local Word-import review. Switching tabs or closing the editor hides the math keyboard; question editor content is mounted only while its modal is open so closing discards its unsaved draft. Image bytes are stored as question-owned assets, served only to authenticated users who can access a related course/test, and deleted with the owning question. When an edited question has already appeared in a test, both the rich content and its referenced assets are copied to the new version so historical attempts stay stable. The migration is additive and does not rewrite existing question rows.

The course test-bank entry page offers one Word-import action for all lessons. The import dialog uses the shared admin modal and card components, groups lessons by subject, curriculum, and section, and provides search. Teachers can either queue separate Word files and choose a lesson for each, or use one combined file and choose a destination lesson for each question during review. The multi-lesson save is committed in one database transaction.

## Word import requirements and status

The question bank now has a local DOCX import flow. It renders a preview in a sandboxed iframe, lets a teacher select five table cells per question, select the two answer-key rows by dragging, skip pages, and review the extracted content and correct options before saving. The source Word file is not uploaded; only the reviewed questions and referenced image assets are sent to the server. Batch creation and asset writes are transactional.

DOCX is an OOXML package. The importer uses `docx-preview` in the browser and captures rendered pictures, SVG figures, math, and supported inline shape containers as PNG/image assets at the point they occur in a selected cell. Unsupported embedded objects and image conversion failures block saving. Page boundaries come from explicit or Word-saved page breaks; the renderer does not perform Word's full live pagination. A document without saved page breaks may appear as fewer preview pages than it has in Word. Check every imported question in the review list, and run representative Arabic, English, equation, floating-image, and DrawingML/VML shape documents through the flow before treating it as production-ready.

## Migration and operation

Apply `20261124150000_question_content_engine_v1` through the normal Prisma migration deploy process before running code that reads/writes the new fields or asset table. Do not use `prisma db push` in production. The existing test answer tables and existing question text are unchanged by this migration.
