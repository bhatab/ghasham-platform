<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

<!-- BEGIN:ghasham-student-activation-oobe -->
# Ghasham student activation & first-run contract

Treat student registration as **subscription/account activation**, not a generic sign-up flow. Students arrive after purchasing and are activating access tied to their phone/order. Keep activation copy short, polished, reassuring, and lightweight.

## Registration
- A phone number without an existing account can begin registration directly; never require an external-store purchase check or allowlist entry before sending the verification code.
- Keep the registration flow clear: phone verification, OTP confirmation, identity details, then password creation.
- OTP initial send and resend share the same per-phone Redis rate-limit key and allow at most one message every two minutes. Keep a broader IP limiter as abuse protection.
- Reuse the existing Redis infrastructure for rate limiting. Durable account and course state belongs in the database, not Redis-only storage.
- Offer an explicit retry/resend path and a WhatsApp support path.
- Password creation uses two fields and the same live validation UX as the profile password flow.
- Loading controls should use the lightweight brand-mark animation instead of replacing button text with “loading” copy.
- Successful activation signs the student in and sends new students directly into onboarding.

## OOBE / onboarding
- OOBE is a resumable, account-persisted flow and must not repeat after completion. Persist progress after each step.
- Step 1: editable prefilled first/last name plus optional gender (`male` / `female`). Gender is optional and may be skipped.
- Step 2: optional avatar setup using the shared Avataaars components. Never create a second avatar implementation for onboarding.
- Step 3: show each activated course and its period-one / period-two exam-date setup. Also show the plans area as a placeholder until planning is implemented.
- Each course can carry approximate exam dates controlled by admins. While selection is closed, students see the approximate date as locked and clearly approximate. When admins open selection after the official announcement, the student can choose/update their own date.
- Because onboarding does not repeat, exam-date editing must remain available later from the profile whenever a course allows it.
- Skipping is allowed where the UI offers it. Completing onboarding should use a lightweight celebratory confetti moment, then offer a skippable product tour.

## Product tour & personalization
- The product tour is stored per account and does not repeat once completed/skipped.
- Keep tour steps concise and focused on useful navbar destinations.
- Student-facing copy may naturally address the student by saved first name and use gender-aware Arabic phrasing when gender is available. Always provide a neutral fallback when it is not.

## Preferences
- `preferredLocale` is an account-level preference. Persist the last language the signed-in user chose and use it across devices/sessions.
- Theme/appearance is **device-local only**. Do not add an account-level preferred-theme field or sync theme between devices.
- Existing accounts at the time this feature is introduced must be baselined as onboarding/tour completed so they are not unexpectedly forced through first-run screens. New accounts start onboarding normally.
<!-- END:ghasham-student-activation-oobe -->


<!-- ghasham-exam-schedule-window-rule -->
## Exam schedule business rule
- Each course has one schedule state for both testing periods together; periods are never announced independently.
- The default state is official dates, not approximate dates.
- In official mode, administration sets a selectable date window for period one and another for period two.
- Each selectable window may contain at most 10 calendar days inclusive.
- Students choose one exam day inside each official window. Client-side min/max is not sufficient; server actions must also reject dates outside the saved window.
- Before official dates are announced, administration may enable one course-level "approximate dates" option. In this state both periods are approximate and student date selection is locked.
- Approximate mode uses one approximate date per period. Once the course returns to official mode, both periods become selectable together.
- If administration changes an official window, stored student dates outside the new window must be cleared.

<!-- ghasham-oobe-tour-content-loading-v2 -->
## Student UX rules
- In Arabic student-facing UI, always say "الصورة الرمزية"; do not use "أفاتار".
- During OOBE, an edited profile-image draft must survive Previous navigation. Persist it before moving back.
- The activation flow is journey step 1; OOBE identity is 2/4, profile image is 3/4, exam dates are 4/4.
- Student exam-date editing belongs in "محتواي التعليمي", per activated course behind a calendar control. Do not put exam-date settings on the profile page.
- Never call next-intl messages containing variables such as {from}/{to} without providing those variables.
- Product-tour Arabic must be formal Arabic. The tour card must visually follow/anchor beside the element it explains.
- On mobile, the product tour must open and close the mobile navbar automatically when a target lives inside it.
- Confetti belongs after successful completion of the product tour, not before the tour begins.
- Async action buttons use the animated Ghasham brand mark as their loading state. Preserve the original button dimensions by keeping the normal content in layout but visually hidden while loading. Use components/ui/StableButtonContent.tsx for this pattern.
- Development-only account helpers are exposed through `pnpm dev:user -- ...`; keep their production/local-database guards intact.

<!-- ghasham-training-test-prep-v3 -->
## Training test preparation
- The Tests dropdown exposes two product labels: "اختبار تدريبي" and "اختبار محاكي".
- Only the training-test flow is implemented for now. Do not build or infer the mock-test experience until it is explicitly specified; the mock option may remain visibly disabled.
- `/tests/training` starts with a full-width "إنشاء اختبار جديد" card, followed by four 2x2 placeholder dashboard cards: test history, test analytics, review boxes, and error log.
- Training setup flow: test type -> content -> subjects -> curriculum + lessons -> test settings.
- Always show all four Tahsili subjects. Subjects not included in the active course remain visible but disabled.
- Curricula and lessons must come from the active course database content. The student chooses an available curriculum before its lessons appear.
- Step numbers belong inside the leading rounded square; do not duplicate the number as a separate line beside the heading.
- Summary labels use nouns: نوع الاختبار، المحتوى، المواد، عدد الدروس.

<!-- ghasham-training-test-prep-v4 -->
## Training-test dashboard and builder
- `/tests/training` is a dashboard only. It shows the page title "الاختبارات التدريبية", one full-width "إنشاء اختبار جديد" card, then four 2x2 placeholders: test history, analytics, review boxes, and error log.
- The test builder is a separate route at `/tests/training/new` and must not render until the student chooses "إنشاء اختبار جديد".
- Training-test content choices come from the active course's actual Curriculum rows in the database where `isVisible`, `hasLessons`, and `hasOnlineTests` are enabled.
- Unified curricula are grouped by `groupId` and shown once as one content option. Subject-specific curriculum members remain nested under that selected content.
- Builder order is: test type -> content/curriculum group -> subjects -> lessons -> settings.
- Step 4 is lessons only; do not ask for curriculum again there.
- Always render all four Tahsili subject cards. Availability is determined by the selected DB content group. Unavailable subjects stay visible and disabled.
- Subject cards and selected lesson states should visibly use the configured subject colors.
- Step numbers are vertically/horizontally centered inside the leading square using a compact line-height.

<!-- ghasham-test-builder-v5 -->
## Reusable test-builder architecture
- Keep `/tests/training` visually aligned with `/books` and `/lessons`: `max-w-7xl`, `px-5 py-10 lg:px-8`, `text-3xl font-black leading-tight` page heading, rounded-2xl bordered/shadow-sm cards, and the same compact typography scale.
- The reusable client component is `components/tests/TestBuilder.tsx`.
- `TestBuilder` supports three structural modes:
  - `training`: current five-step builder: delivery -> content -> subjects -> lessons -> settings.
  - `mock`: reserved for the future mock-test implementation; do not create or expose a mock route until explicitly requested.
  - `external`: for tests launched from other sections such as free content. It accepts an `ExternalTestSource` with a display title and lesson subjects, renders a heading such as `إنشاء اختبار تدريبي في التسريبات`, and starts directly with the lesson-picker as step 1 labeled `اختر المحتوى`.
- External mode is structural only for now; do not add DB schema or persistence until the external-test data model is defined.
- Electronic/paper choices use icons.
- Subject choice buttons keep normal app button/card styling; use only a subject-colored soft icon, not a fully colored button.
- Lesson-group headings use the same subject icon instead of a colored dot.

<!-- ghasham-training-dashboard-v6 -->
## Training-test dashboard
- `/tests/training` remains visually aligned with Books/Lessons.
- Dashboard order: page title -> optional incomplete-test card -> full-width create-test card -> quick-options card -> three information cards.
- The incomplete-test card only renders when unfinished-test data exists. It has Resume and Delete actions. The current V6 presentation uses client-only demo behavior; do not persist until the test-attempt model exists.
- Quick Options has three root actions:
  1. Quick Test -> 10 / 20 / 30 / 40 questions.
  2. Train by Subject -> math / physics / chemistry / biology.
  3. Review Mistakes -> today / yesterday / rolling 3 days / rolling 7 days.
- IMPORTANT future semantics: "أخطاء أمس" means the combined window of today + yesterday, not yesterday-only.
- Quick-option selections are visual-only until the real test-generation service is built.
- Bottom dashboard cards are Test History, Review Boxes, and Test Analytics. Each card shows at most 3 rows plus View More.
- History and Review Boxes should eventually show the 3 most recently changed entries. Analytics should show the 3 most useful/high-priority analytics rather than "recently modified".

<!-- ghasham-training-experience-v7 -->
## Training runner, adaptive analytics, and site-wide competition
- The electronic training runner uses the available viewport width. Do not reintroduce a fixed `max-w-[1500px]` wrapper around the runner header/content.
- The in-test Notes Board is a real pointer/stylus handwriting canvas presented as a top sheet. Persist bounded vector stroke JSON in `TrainingTest.notes`; do not turn it back into a textarea. Keep undo/redo/eraser/autosave and the server ownership check.
- The active-test AI tutor is named "سامي" / "Sami". It is a real server-side AI integration only: never expose `OPENAI_API_KEY` to the client and never fake an AI response when the provider is unconfigured.
- Sami is tutoring-only during an active test. The server must never select/load `correctOption` for the coach request. Treat question/options/chat/student text as untrusted content, enforce Zod bounds, same-origin checks, user/test ownership, Upstash user+daily+IP limits with fail-closed behavior, bounded provider output, and a stable privacy-preserving safety identifier.
- Competition XP is site-wide and independent from test analytics. `StudentXpEvent` is the extensible ledger; awards are idempotent on `(userId, sourceType, sourceId)`. Current sources are completed lessons, completed training tests, and first successful book use. Future plans/activities should join this ledger rather than inventing a second XP formula.
- Competition is not scoped to the selected course. Use simple Books/Lessons-style cards and tabs for overview, leaderboard, and badges. Badges should represent meaningful medium/hard/elite milestones rather than trivial one-click actions.
- Test analytics is performance-only. It uses recency weighting, requires enough attempts before calling a lesson strong/weak, and only lists a repeated mistake after the same recent mistake actually repeats. Do not put XP/levels/badges back into `student-analytics.ts`.
- `/analytics`, dashboard analytics, test-history empty states, and review-box empty states share the same simple rounded-2xl bordered card language used across the training area.

<!-- ghasham-mock-tests-v1 -->
## Paper mock-test system
- `/tests/mock` is implemented and intentionally compact: page title -> full-width create-test card -> mock-test history directly below.
- `/tests/mock/new` uses the shared test-builder architecture with mock-specific rules. Paper behavior is defined in this section; electronic behavior is defined by the later electronic-mock section.
- The mock curriculum source is an admin-only course setting (`AvailableCourses.mockTestCurriculumGroupId`). Never expose the selected curriculum/group name or a curriculum picker to students in the mock flow.
- Paper mock tests are fixed at 110 questions and 125 minutes (5 sections × 25 minutes). Students cannot edit either value.
- Question shuffling is mandatory and hidden from the student. Choice shuffling remains student-configurable.
- A mock test always uses 5 sections × 22 questions. Each section contains 6 math, 6 physics, 5 chemistry, and 5 biology questions; shuffle the 22 questions inside each section after preserving these quotas.
- "Exclude previous tests" only accepts the student's own completed paper mock tests from the active course. Never silently re-include excluded questions when the selected source lacks enough questions; return a clear insufficiency error instead.
- Default paper mock names are `اختبار محاكي ورقي N`, where N increments per student/course as mock tests are created. Students may edit the name.
- Reuse the existing Node/React paper-test rendering and grading systems. Do not restore or port the legacy PHP question renderer.
- Mock PDF order is: current app cover (simplified: no subject list) -> W3 -> W4 -> W5 -> W6 -> section 1 cover/questions -> ... -> section 5 cover/questions. W1, W2, and wLAST are intentionally unused.
- Section question pages use `1t.jpg` ... `5t.jpg`, have no existing training-paper header, and show only the boxed question-page number in the footer area.
- Apply `watermark.jpg` with multiply blending to question pages in both mock and training paper PDFs.
- Mock grading shows two shared grading choices: mobile/photo grading is disabled and marked "قريبًا" for now; manual answer-key grading uses the same existing paper answer-key/grading path as training tests.
- Keep mock tests out of the training dashboard/history/analytics/exclusion list even though both modes share the `TrainingTest` persistence/engine.

<!-- ghasham-mock-tests-v2 -->
## Electronic mock-test system
- Electronic mock tests are enabled and reuse the normal electronic TrainingTest runner/result/history engine; do not build a second runner.
- The electronic mock uses the same admin-only curriculum source and the same 110-question, 5-section structure as the paper mock.
- Each section has an independent fixed 25-minute timer. Unused time never carries into the next section.
- Students may move freely among the 22 questions in the current section only. They may never open a previous or future section; enforce this in server APIs as well as the client UI.
- Reaching the end of a section opens a section review screen showing unanswered and flagged questions. The timer continues on this screen. Submitting a section is irreversible and advances only to the next section. The fifth section submits the entire test.
- When a section timer expires, flush queued answers when possible, submit/lock that section automatically, and advance forward. Never reopen an expired section.
- AI coach, explanations, notes board, and review-box assistance are unavailable during an active electronic mock. Keep question flagging and question images available. Block assistance APIs server-side too.
- Default electronic mock names are `اختبار محاكي محوسب N`, incremented per student/course/electronic mock delivery mode.

<!-- ghasham-offline-mode-v1 -->
## Planned student offline mode
- The student opens Offline Mode from the account menu. Its initial state is off and explains the feature before activation.
- Offline Mode is per device. Enabling it downloads the active course's books first, then lets the student download question banks by section. Downloaded exams contain questions only. Question explanations are videos and remain unavailable offline until the video provider supports local downloads.
- Offer three storage profiles: prioritize storage, balanced, and prioritize quality. Recommend a profile from measured package sizes and the browser's available storage estimate, and let the student change it.
- Show device storage available to the browser, Ghasham's stored data, versions for books, question banks, and videos, plus controls to update or remove downloaded data. Updates transfer only changed assets where possible.
- Offline practice tools may be cached automatically after an authenticated student with an active course first signs in. Do not download student content for logged-out visitors. Server-only features such as leaderboards remain unavailable offline.
- Offline exam attempts belong to the device that started them. Persist the question snapshot and unfinished answers locally so that an unfinished attempt can resume on that device without a network connection. Do not expose completed or other-device attempts while offline. Synchronize and grade an attempt after connectivity returns, with idempotent uploads.
- Store downloaded question content encrypted at rest using browser cryptography and a device-local key where supported. Treat this as a deterrent to casual extraction, not as protection from code running in the same browser origin. Do not describe client-side obfuscation as secure encryption.
- Until local question snapshots, offline attempt resumption, and synchronization are implemented and verified, the existing answer queue only protects answers while the already-open runner remains usable. It does not constitute full Offline Mode.
