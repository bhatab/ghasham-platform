@AGENTS.md

<!-- ghasham-oobe-tour-content-loading-v2 -->
For Ghasham student UX: use "الصورة الرمزية" in Arabic; preserve the OOBE profile-image draft when navigating back; activation is step 1 and OOBE continues as steps 2-4; exam dates are edited per course in "محتواي التعليمي" via a calendar control, never on Profile; tour copy must be formal Arabic and the tour card must follow the highlighted UI target, including opening the mobile navbar when needed; confetti runs only after tour completion; async buttons use StableButtonContent with the animated Ghasham mark while retaining their original dimensions. Dev account reset/hard-delete helpers must remain development-only and guarded.

<!-- ghasham-training-test-prep-v3 -->
For tests: only implement the training-test experience until mock tests are explicitly designed. The menu may show a disabled mock-test option. Training setup is test type → content → subjects → curriculum and lessons → settings. Always show all four subjects and disable unavailable ones. Curriculum/lesson choices are sourced from the active course.

<!-- ghasham-training-test-prep-v4 -->
Training tests use a separate dashboard (`/tests/training`) and builder (`/tests/training/new`). Content options must come from the active course's online-test curricula in the DB; unified rows group by groupId. Flow: type → content → subjects → lessons → settings. Step 4 is lessons only. All four subjects remain visible, unavailable ones disabled, and subject colors remain visually distinct.
