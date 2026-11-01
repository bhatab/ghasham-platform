@AGENTS.md

<!-- ghasham-oobe-tour-content-loading-v2 -->
For Ghasham student UX: use "الصورة الرمزية" in Arabic; preserve the OOBE profile-image draft when navigating back; activation is step 1 and OOBE continues as steps 2-4; exam dates are edited per course in "محتواي التعليمي" via a calendar control, never on Profile; tour copy must be formal Arabic and the tour card must follow the highlighted UI target, including opening the mobile navbar when needed; confetti runs only after tour completion; async buttons use StableButtonContent with the animated Ghasham mark while retaining their original dimensions. Dev account reset/hard-delete helpers must remain development-only and guarded.

<!-- ghasham-training-test-prep-v3 -->
For tests: only implement the training-test experience until mock tests are explicitly designed. The menu may show a disabled mock-test option. Training setup is test type → content → subjects → curriculum and lessons → settings. Always show all four subjects and disable unavailable ones. Curriculum/lesson choices are sourced from the active course.

<!-- ghasham-training-test-prep-v4 -->
Training tests use a separate dashboard (`/tests/training`) and builder (`/tests/training/new`). Content options must come from the active course's online-test curricula in the DB; unified rows group by groupId. Flow: type → content → subjects → lessons → settings. Step 4 is lessons only. All four subjects remain visible, unavailable ones disabled, and subject colors remain visually distinct.

<!-- ghasham-test-builder-v5 -->
Use `components/tests/TestBuilder.tsx` as the reusable test creation UI. Modes: `training` (current 5 steps), `mock` (future, no route yet), and `external` (future free-content/special tests; starts at lesson selection as step 1 titled `اختر المحتوى` and supports contextual titles like `إنشاء اختبار تدريبي في التسريبات`). Match `/books` and `/lessons` layout/typography. Subject buttons stay neutral with subject-colored icons; lesson headings use subject icons.

<!-- ghasham-training-dashboard-v6 -->
Training dashboard order: title, conditional unfinished-test/resume card, create-new-test, Quick Options, then 3 cards (history/review boxes/analytics), max 3 rows each. Quick Options: 10/20/30/40 questions, four subjects, and mistake windows today / yesterday / 3 days / 7 days. Future rule: "أخطاء أمس" includes today + yesterday. Current V6 entries/interactions are presentation-only until attempts/analytics persistence is implemented.

<!-- ghasham-training-experience-v7 -->
Training V7: keep the electronic runner full-width; Notes Board is a top-sheet stylus/pointer canvas with vector-stroke autosave, not text. The active-test tutor is Sami and must remain a real server-side AI integration with no correct-answer query, no fake fallback, bounded untrusted input, ownership/origin checks, and fail-closed user/daily/IP rate limits. Competition XP is a site-wide idempotent StudentXpEvent ledger (currently lessons/tests/books), never course/test-only. Test analytics stays separate and recency-weighted. Competition/analytics/empty states must use the same simple rounded-2xl Books/Lessons/Test design language.
