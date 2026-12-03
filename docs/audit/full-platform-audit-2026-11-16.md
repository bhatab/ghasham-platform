# Ghasham Platform — Technical, Product, Security and Growth Audit

**Assessment:** 16 November 2026
**Baseline examined:** uploaded `ghasham-platform.zip` (1,696 ZIP entries, including macOS metadata; Next.js 16 / React 19 / Prisma 7 / MariaDB / Redis).
**Scope:** static source review; original snapshot tested locally with Node 22; selected current official guidance consulted for monitoring, web vitals, mobile and Saudi privacy regulation.
**Important version caveat:** This source archive predates the later Docker, QA-seeding, environment and login patches discussed in the project. Those later local files and a current matching Git repository were **not** available for direct inspection. An issue marked *baseline* might have been fixed by one of those patches. Production behavior, true usage statistics and live security cannot be established from this source snapshot.

## Current branch reconciliation — 3 December 2026

This reconciliation covers the current `main` source and the implementation changes prepared on 3 December 2026. It supersedes the 30 November note where later repository evidence is available; it does not claim production deployment or live QA verification. The original assessment below remains a historical static audit, and its baseline caveats still apply. The companion action-items CSV now includes current status and deferred product work.

- **Removed as resolved:** F03, the access-token path that skipped the ban check. `getCurrentUser` now checks the ban on both access-token and refresh-token paths.
- **Implemented in code, operational verification pending:** F04, AI allowance and cost governance. Atomic monthly global/user reservations and usage records exist and are used by both current AI routes. Route QA, provider-cost reconciliation, and production monitoring still need verification.
- **Partly resolved:** F06, Sentry SDK integration, privacy scrubbing, health checks, and an external monitor script now exist. An alert receiver and successful alert-delivery check still need configuration.
- **Partly resolved:** F15, uploaded AI images are now signature-checked against their declared MIME type; user-supplied bounded chat history remains untrusted input and needs adversarial evaluation.
- **P0 release gate, still partial:** F23, offline mode. A service worker, encrypted local question/book storage, attempt synchronization, and a separate offline mock-test entry path now exist in the working tree. Lesson/video downloads remain unavailable while the video provider is YouTube; actual network-interruption QA is still outstanding.
- **Product features already present:** student notifications and scheduled sends, teacher-uploadable free explanation lessons, weighted university rules in MariaDB, unit conversion, the study timer with server-synced seven-day statistics, periodic-table baseline, and Sentry event scrubbing. This turn adds university logo blobs and MIME metadata to MariaDB with admin uploads, plus volume, speed, and energy conversion. These changes pass source tests and type/lint checks; the logo migration still needs isolated MariaDB validation.
- **Still open:** isolated database migration QA, including university logo storage (F01/F09/F11), capacity and browser QA (F07/F18/F22/F23), data-processing and legal review (F08/F20), remaining AI guardrails and cost reconciliation (F04/F14), general feature rollout controls (F05/F25), security headers and proxy trust (F12/F13), and the other items in the companion CSV.
- **Deferred by the user:** study plans, a teacher interface from scratch, AI quality improvements, student onboarding refinement, and an integrated store. The scientific calculator proposal is cancelled. Periodic-table refinements wait for the user’s reference dataset. See `docs/product-roadmap.md`.

Recommended staging work, in order: (1) isolated fresh and upgraded database checks, including the new logo migration; (2) target-browser offline, notification, and large-video upload/replacement smoke checks; (3) AI route, quota, failure-settlement and output-safety QA; (4) alert delivery and trusted-proxy verification; (5) capacity and privacy/content-release reviews. Do not run QA resets against production volumes.

## Executive summary

**Ghasham is functionally substantial but operationally immature.** Its educational workflows are much further along than its release-management, monitoring, AI-cost governance and deployment assurance. The next investment should be in confidence and control rather than wholesale rewriting or adding another large feature.

**What stands out:** 44 Prisma models, 44 API endpoints, 71 `page.tsx` files, extensive teaching/test administration, protected documents, web-based PDF/OMR exams, a multi-provider AI integration and localized Arabic/English UI. There are 46 source test files; locally on this baseline, **177 of 180 tests passed**. The three failures match issues described and reportedly repaired during earlier patching; this run does **not** represent the current deployment.

**High-value recommendations:** (1) verify database bootstrap and migration paths on the current branch; (2) regression-test authentication and permissions, including the now-present ban check; (3) add operational monitoring; (4) verify AI budget reservations, provider-cost settlement and feature controls; (5) run representative load and browser QA; (6) finish and validate offline workflows before expanding offline content.

**Status legend:** **Implemented (baseline)** = the behavior has identifiable source code; **Partial** = implemented but incomplete, limited or not production-verified; **Absent in baseline** = no evidence of an implementation found in source; **Needs verification** = possible issue not proven by static inspection; **Historical** = observed in original snapshot but subsequently addressed by a discussed patch, without live source verification.

## 1. Inventory and implemented capabilities

| Area | Status | Evidence and present behavior | Acceptance check before calling it production-complete |
|---|---|---|---|
| Accounts and authentication | Implemented | `features/auth/actions/*`, `lib/auth.ts`, `features/auth/server/session.ts`, `lib/jwt.ts`: phone/password, bcrypt, JWT + server-side refresh sessions, device management and revocation | Test login, refresh, ban, inactive users, multiple tabs, secure cookies over production HTTPS |
| Roles and admin permissions | Implemented | `lib/admin.ts`, `lib/permissions.ts`: persisted permissions bitset; course-scoped access guards | Negative tests with restricted admins across every write endpoint |
| Registration and sales activation | Implemented | `features/auth/actions/registration-actions.ts`, `lib/salla.ts`, `app/api/webhooks/salla/route.ts`, allowlist and pending registration | Test webhook replay, duplicate orders, purchase-to-access and refunds if relevant |
| Courses and curricula | Implemented | `AvailableCourses`, `Curriculum`, `CurriculumSection`, `Lesson`; admin course/content/lesson pages and write actions | Validate naming, subject, instructor and course-group invariants end to end |
| Teachers and explanations | Implemented | `Instructor`, `LessonVideo`, `PracticeQuestionExplanationVideo`; YouTube video references and student player | Verify all real video IDs/rights, disabled videos, subject-scoped teacher assignment |
| Protected books | Implemented | `Books`, `BookDownload`, `lib/pdf-tracking.ts`, protected download route | Confirm authorization, audit tracking and downloads under load |
| Practice question bank | Implemented | `PracticeQuestion`, image blobs, teacher explanation videos; per-course bank management | Test import validation, bad image payloads, question-version integrity |
| Learning/tests | Implemented | Training, quick, mock and paper exams, result pages, retries, answer sync and review boxes | E2E mobile tests, concurrent saves/submissions, lost network recovery |
| Printed exam/OMR | Implemented | `lib/paper-pdf-renderer.ts`, `components/tests/paper/omr-client.ts`, checked-in OpenCV bundle | Real printed-paper scans across devices, lighting, rotations and languages |
| Lesson questions and discussions | Implemented | `LessonQuestion`, `LessonQuestionAnswer`, student question UIs and admin moderation | Moderation workflow, abuse/spam handling, notification expectations |
| Learning progress and analytics | Implemented | `LessonProgress`, `lib/student-analytics.ts`, student analytics dashboard | Compare results with database truth and benchmark under historical volume |
| Gamification | Implemented | `StudentXpEvent`, `lib/xp.ts`, competition pages, badges | Audit rules against farmable/repeated actions; coach against cheating |
| Free learning content | Implemented | `FreeBook`, `FreeExplanation`, `FreeTestSource`, `features/free-content` | Verify access rules and clarify paid/free cross-navigation |
| AI tutor and test coach | Partial | `lib/ai/provider.ts` and two live AI endpoints; education-specific prompts and guardrails | Need quotas, spend monitoring, consent/privacy review, failure modes and evaluations |
| Telegram | Implemented, operational validation required | `TelegramBot*` tables, `lib/telegram-webhook.ts`, admin settings and dispatch | Real bot credentials and all webhook/teacher/submission scenarios |
| Localization, SEO, legal pages | Implemented | `messages/{ar,en}.json`, `i18n/`, `app/(site)/{privacy,terms,cookie-policy}`, metadata, sitemap/manifest | Native-speaker UX check, legal review, actual contact details, RTL keyboard tests |
| Error/audit logging | Partial | `lib/logger.ts`, `AuditLog`, `/api/errors/report`, `/admin/errors` | Missing correlation, operational timeseries, retention, alerting, performance metrics |
| Containerized single-service hosting | Historical / needs verification | Not in uploaded ZIP. Later project patches introduced one-image web + MariaDB + Redis + Chromium deployment | Verify latest Dockerfiles, persistent volumes, secrets, crash recovery and upgrades |

**Do not confuse “implemented code” with “used and working in production”.** External integrations and operational tasks require real credentials, representative data and end-to-end tests.

## 2. Incomplete, partially complete and problematic areas

The following findings are ordered by risk and value. Severity estimates are **recommendations**, not measured incident rates.

| ID | Priority | Finding | Evidence / confidence | Recommendation |
|---|---|---|---|---|
| F01 | **P0 (verify)** | Fresh-database bootstrap and populated-database migration safety need current-branch verification | The current Docker entrypoint runs `docker/bootstrap-fresh-db.sh`, which only uses `prisma db push` when the schema has no application tables, rejects unexpected migration history, records the baseline, and then runs `migrate deploy`. This is fail-closed by inspection; fresh bootstrap and existing-database upgrade were not exercised in isolated databases in this turn. | Keep schema push restricted to a proven empty database; add isolated checks for fresh bootstrap, populated upgrade, unexpected migration history, and interrupted migration recovery. Never test against production data. |
| F04 | **P1 (current branch: partial)** | AI allowance and cost governance need route coverage and reconciliation | Current branch adds atomic monthly global/user reservations, usage events, and feature/exam/question attribution. Full route coverage, reservation settlement after failures, provider-cost accuracy and production monitoring remain unverified. | Exercise every AI route, concurrent limits, provider failures, settlement, admin blocking and provider cost reconciliation before wider rollout. |
| F05 | **P1** | No centralized feature flags / cohort controls | No `FeatureFlag`/`FeatureOverride` models or centralized evaluator in baseline | Design global `disabled / beta / enabled`, student/course overrides and deterministic rollout |
| F06 | **P1** | Operational monitoring and alerting are thin | AuditLog and client error references exist, but no app `instrumentation.ts`, dashboard of request latency, uptime, AI spend, or DB/Redis health in original ZIP | Add health probes and structured errors, external uptime checks, basic telemetry, privacy-safe product events |
| F07 | **P1** | Deployment capacity for 100–500 students is unproven | No load-test scripts in the ZIP; single-machine resource sharing and Chromium workloads known | Load-test authenticated browse/save/test actions at 100, 250, 500 sessions; establish p95 and error-rate targets |
| F08 | **P1** | AI may send student questions/images/history to third-party APIs without a dedicated processing inventory | `app/api/tools/ai/route.ts`, `lib/ai/provider.ts`. Privacy notices exist but contractual/data-flow adequacy not audited | Minimize outbound personal data; document providers, retention, transfer basis, terms/consent and minors policy |
| F09 | **P1 (review)** | Account removal uses manual child cleanup plus temporarily disables MySQL foreign-key checks | `lib/account-deletion.ts` transaction and `SET FOREIGN_KEY_CHECKS = 0`. Intent is documented, not proof of a vulnerability | Integration-test that there are zero orphan records after delete and exceptions; validate race conditions and audit retention |
| F10 | **P2** | Student analytics only load 240 recent completed tests for a two-window analysis | `lib/student-analytics.ts:219–249` uses `take: 240` with nested answers + prompts | Explicitly label sample size, or redesign with indexed aggregates/cursor paging; test high-volume accounts |
| F11 | **P2** | One webhook path lacks an explicit event idempotency ledger | `app/api/webhooks/salla/route.ts` authenticates HMAC but uses events without a dedicated unique webhook-event record. Some target upserts reduce duplication | Add durable event ID/deduplication and audit replay outcomes; avoid resetting activation timestamp on repeated delivery |
| F12 | **P2** | Client IP trust depends on reverse proxy configuration | `lib/security/client-ip.ts` trusts forwarding headers; code explicitly requires trusted edge rewriting | Verify Caddy/nginx/edge overwrites `X-Forwarded-For`; record trusted proxy chain; test spoofed header behavior |
| F13 | **P2** | CSP includes `script-src 'unsafe-inline'` | `next.config.ts` in original ZIP | Move toward nonces/hashes when Next.js architecture permits; regression-test legitimate embeds/OMR |
| F14 | **P2** | AI prompt-injection guards are mostly text/regex + output heuristics | `app/api/tests/training/[testId]/coach/route.ts`, `lib/ai/profiles/tahsili-test-coach.ts` | Add systematic adversarial evaluation and safety fallback, not just matching known phrases |
| F15 | **P2** | AI chat accepts user-supplied history and checks image declared MIME type | `app/api/tools/ai/route.ts` validates bounds but accepts `history` array from FormData and client-reported `image.type` | Keep a trusted context policy; validate image decoding/signatures; limit abuse and oversized decoded payloads |
| F16 | **P2** | Free-content AI coach endpoint explicitly unavailable | `app/api/free-content/tests/[sourceId]/coach/route.ts` responds 403 `FREE_AI_UNAVAILABLE` | Product decision: remove affordance, expose beta feature flag, or implement tightly budgeted free allowance |
| F17 | **P2** | Very large route/UI modules increase regression risk and mobile performance variability | `actions/admin/courses/write.ts` >1,000 lines; `lib/telegram-webhook.ts` >1,000; `components/tests/{TrainingTestRunner,PaperTestPrint,TestBuilder}.tsx` ~770–835 | Extract domain services, hooks and panels by workflow; test state transitions rather than source text |
| F18 | **P2** | Existing test coverage does not prove end-to-end behavior | 46 test files, many source-text checks; baseline run 177/180 passed; no Playwright E2E configuration found | Add HTTP+DB integration and a minimal browser QA suite using real MariaDB/Redis/QA Docker |
| F19 | **P2** | Product admin dashboard is primarily counts, not usage/engagement | `app/admin/(panel)/page.tsx`; per-course `/stats` counts records | Add course activation funnel, active learners, completion, retention, error rate, AI utilization |
| F20 | **P2** | Legal/compliance processes need an operational audit | Privacy, terms and cookie pages exist; schema stores phone, activity, answers, IP/download metadata, uploaded data; EU VPS considered | Review Saudi PDPL obligations, rights workflows, processing inventory and cross-border transfers with counsel |
| F21 | **P2** | Course allowlist codes are also stored as comma-delimited strings | `KnownAllowed.courseShortCode` and Salla webhook concatenation | Eventually normalize to a join table to simplify validation, deletion and reporting; migrate safely |
| F22 | **P2** | Some forms/navigation are dense and multi-step | `Header.tsx`, `AdminSidebar.tsx`, `TrainingTestRunner.tsx`, `TestBuilder.tsx`; no real user session evidence | Usability sessions and mobile accessibility tests before a redesign |
| F23 | **P0 release gate (current branch: partial)** | Offline practice and mock paths exist; target-browser interruption QA remains open | Current branch includes a service worker, encrypted local question/book storage, idempotent attempt sync, and a mock path that checks the configured bank and subject quotas. Actual network-interruption and resume/sync QA remains outstanding; lesson/video downloads are unavailable with the current YouTube provider. | Verify training/mock start, timers, resume after browser close, answer durability, active-attempt behavior during content updates/removal, invalid-set rejection and retry-safe sync. Do not mark complete until target-browser QA passes. |
| F24 | **P3** | No public, versioned API designed for mobile clients | Backend primarily Server Actions and web-focused auth cookies; some `/api/*` test endpoints | Add versioned authenticated mobile-facing API/BFF and API contract tests before native application |
| F25 | **P3** | No formal feature request/evaluation framework | No central experiments/exposure event model | Define rollout success/guardrail metrics, per-student assignment and rollback procedures |
| F26 | **P3** | No clear content-quality release gate | Admin CRUD and question versions exist; no formal draft/review/publish state across all media | Add publish checklist and reviewer sign-off for books, lessons, videos and questions |

### Known historical test failures — not current-code findings

The uploaded snapshot's Node 22 test execution yielded **180 tests, 177 passed and 3 failed**: badge catalog assertion (`tests/competition-global-xp.test.ts`), missing metadata on one admin competition page (`tests/home-page-metadata.test.ts`), and a brittle mock-test timing regex (`tests/mock-test-system.test.ts`). Earlier project work reportedly fixed all three and later reported passing suites. Those patches are not part of this ZIP. Validate by rerunning tests on the current working tree rather than reopening already fixed issues.

## 3. User experience and accessibility assessment

**Strengths visible in code:** Arabic and English string catalogs with parity tests; RTL-aware layout patterns; theme switching; onboarding flow; clear student feature areas (books, lessons, tests, tools, analytics, competition); error pages and reference IDs; device management; mobile-specific paper-test checks; shared UI primitives.

**Likely friction points to investigate, not proven usability failures:**

1. **Navigation overload:** The desktop header exposes books, lessons, plans, tests dropdown, competition, tools, free content, then profile/device menus. On small screens this becomes nested menus. Test whether first-time students can find “resume last lesson” and “start a 20-question test” without help.
2. **Test-builder choice complexity:** `components/tests/TestBuilder.tsx` (~773 lines) and `TrainingTestRunner.tsx` (~802) indicate extensive state and options. Reduce initial decision load with recommended defaults and an Advanced section.
3. **Recovery during interrupted tests:** Offline/slow-network saves need visible sync status, automatic retry and a verified no-duplicate submission contract. Some answer-queue functionality exists; validate real disconnects and refreshes.
4. **Teaching video controls:** The custom YouTube player offers teacher selection and progress, but test actual mobile Safari, keyboard focus, captions, playback errors, source removals, and analytics correctness.
5. **Paper OMR:** An intrinsically high-friction feature; guide scanning with overlays, lighting checks, manual corrections and an explicit confidence score before final submission.
6. **Admin cognitive load:** Course hierarchy, content banks, instructors, video explanations and Telegram integration are spread across multiple pages. Consider a contextual course workspace with a content-status checklist and bulk operations.
7. **Permission and empty states:** Test what users see when no course, inactive enrollment, missing video, missing PDF, AI unavailable, partial admin rights or account deletion pending.

**Practical usability study:** recruit 5–8 Saudi Arabic-first students on midrange Android phones and 2–3 teachers/admins. Observe (without coaching) sign-up/login, course selection, starting a lesson, switching teacher, creating a quick test, correcting a wrong answer, downloading a PDF, and reporting a problem. Track task success, time, retries, wrong turns, and verbal confusion. Repeat with English and keyboard/screen-reader paths as relevant. A static code review cannot replace this.

**Performance and accessibility acceptance targets (proposed):** 75th-percentile field LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 (Google Core Web Vitals). Minimum WCAG 2.2 AA audit on login, navigation, test runner and admin forms, including RTL focus order and accessible error feedback. Sources: https://developers.google.com/search/docs/appearance/core-web-vitals.

## 4. Feature flags: feasible and strongly recommended

A centralized feature-flag engine is compatible with the current Next.js + Prisma + Redis stack, costs little to run, and does not need a separate service.

### Behavioral contract

Every flag has a **global state**: `disabled`, `beta`, or `enabled`.

- **disabled:** hard kill switch; deny the feature server-side for everyone unless a separate explicitly audited emergency override mechanism is designed. This prevents accidental exposure of unsafe features.
- **beta:** feature is served only to eligible accounts (explicit allowlist, course cohort, stable percentage rollout), with explicit student-level deny overrides taking precedence.
- **enabled:** generally available, except explicit student/course denies and underlying authorization/capability restrictions.

For targeted tests, permit `allow` / `deny` overrides independently of the three global states; overrides are **not** a fourth feature state. A student's override can allow them into a beta, not bypass the global safety kill switch. Product/administrators can preview through a separately authenticated capability if needed.

### Suggested model and decision order

`FeatureFlag(key unique, state, rolloutPercent, seed, rulesJson, updatedBy, updatedAt)`; `FeatureOverride(flagKey, userId?, courseId?, treatment allow|deny, expiresAt?, reason, createdBy)`; `FeatureExposure(eventId, featureKey, assignedVariant, userId pseudonym, firstSeenAt)`; `FeatureFlagAuditLog`. Ensure uniqueness and documented precedence.

Decision order: **permissions + enrollment and account status → global disabled → student deny → student allow if beta → course eligibility → stable hash cohort → enabled fallback**. Decide in the backend for protected, paid, or sensitive features. Sending a boolean to the UI is only presentation. Use salted deterministic hashing of a stable user ID; never `Math.random()` per request. Keep assignment stable across devices and server restarts.

Cache evaluation in-process/Redis for ~30–60 seconds with invalidation on updates; provide emergency invalidation. When flag data is unavailable, default *new/paid-sensitive* features off while preserving previously stable functionality only under an explicitly documented fail-safe policy. Store flag administration in AuditLog; allow rollback in seconds.

### Rollout example

Launch new AI explanation v2: `disabled` for deployment → `beta` and allow 5 named staff students → 1% stable cohort → 5% → 25% → 100% → `enabled`. At every step evaluate error rate, AI cost per lesson, student satisfaction and abandonment. Apply student-specific disable for abuse or troubleshooting without banning their entire account.

## 5. AI: quality, allowance, distribution and global account limits

**Existing:** `lib/ai/provider.ts` supports several provider adapters and bounded output tokens, `app/api/tools/ai/route.ts` supports text/images, `app/api/tests/training/[testId]/coach/route.ts` uses course/question context and answer-leak prevention. Redis offers per-feature per-user/day and IP rate limits. **Missing:** combined global AI budget, cost ledger, student allowance/plan controls, admin visibility and accurate refund/reconciliation of failed requests.

Separate **four distinct controls**:

| Control | Purpose | Suggested storage |
|---|---|---|
| Global account request limit | Stop any account flooding API, regardless of feature | Atomic Redis sliding-window/token bucket keyed `userId` |
| Global AI request concurrency | Avoid one account issuing many AI calls simultaneously | Redis semaphore/lease keyed `userId` |
| AI allowance / entitlement | Daily/monthly request or token/credit budget; optionally per course/plan | MySQL policy + immutable usage ledger; fast reserved balance in Redis |
| Feature-specific anti-abuse | Preserve stricter guardrails for login/OTP/webhooks/PDF/AI | Existing limiter classes |

**Recommended accounting flow:** authenticate → check enrollment/flag/account ban → check global rate → resolve entitlement → atomically reserve estimated AI credits → call provider with timeout → reconcile actual tokens/cost from provider response → release unused reservation or refund on verified failure → persist privacy-safe ledger and trace ID. Idempotency key is required for retries. Use monthly budget ceilings in money as well as token limits because provider prices and input modalities vary. Store provider/model, prompt/completion tokens, estimated cost, status, latency, and pseudonymous student ID; avoid storing entire student messages/images by default.

**Initial policy examples, not product facts:** trial students may receive 5 calls/day, paid students 20–40/day and ~2–3 calls/minute, with a separate finite monthly platform spend ceiling. Tune from observed token-cost distributions; do not promise unlimited AI under a €8 VPS budget because model API spend is separate from hosting.

**Quality improvement sequence:** create a vetted test set by subject (math, physics, chemistry, biology), dialect/language, answer correctness, hints vs direct answers, image interpretation, hallucination, refusal, prompt injection and latency. Score with teachers before changing prompts/models. Give “show a hint / next step / explain mistake” modes, cite question/lesson source context where possible, and clearly indicate when AI is uncertain. For live exams, never leak answers while active. A regex alone does not establish prompt-injection safety.

**Privacy:** AI messages/images may flow outside the hosting country to external providers. Inventory processors, minimize phone/identity data, establish retention and transfer safeguards, and provide student-facing notices. Avoid adding model training or history retention without explicit review.

## 6. Monitoring, analytics and observability

The current AuditLog and client error-reference capability are useful but do not tell you **whether the platform is healthy**, **which features help**, or **where users fail**.

| Measurement layer | Events / metrics | Privacy-preserving method | Action trigger |
|---|---|---|---|
| Availability | `/health/live`, `/health/ready`, external HTTP checks | No user data in endpoint | Alert if unavailable twice consecutively / recovery event |
| App health | Request rate, HTTP error rate, p50/p95/p99 latency, route class | Use route templates, not raw IDs/URLs | Prioritize slow endpoints, 5xx spikes |
| Infrastructure | CPU, memory, OOM, disk, IO wait, MySQL connections/query latency, Redis ping and memory, PDF queue | Aggregate time-series only | Scale or optimize before saturation |
| Student lifecycle | Signup start/completion, activation, login success, onboarding completion, course selection | Pseudonymous account ID; never raw phone | Diagnose onboarding drop-off |
| Education | Lesson started/completed, video playback errors, practice submitted, answer sync, mock-test finished, review box reused | Aggregate course/content identifiers | Identify learning and usability issues |
| Feature flags | Eligible, exposed, engaged, converted, errored, disabled | Sampled exposure events; include cohort | Rollout decision/rollback |
| AI | Allowed/denied, tokens, cost, latency, provider failure, helpfulness vote | No raw prompt by default | Prevent budget overruns, choose models |
| Admin/content | Draft-to-published time, missing video/PDF, bad question flags, failed imports | Business identifiers with access control | Improve content pipeline |
| Security | Login anomaly, OTP throttles, repeated failures, permission denials, unexpected admin writes | Redacted IP / phone, retained for set period | Investigate abuse |

**Lean implementation for a €6–€8 server:** a JSON structured logger with request IDs; `/api/health` exposed carefully; one external uptime monitor; remote error tracking or small retention-limited error store; `instrumentation.ts` for tracing; periodic aggregate DB queries; a private admin dashboard. Avoid deploying an entire Prometheus + Grafana + Elasticsearch stack inside your same 4–8 GB instance. Next.js supports `instrumentation.ts` and an `onRequestError` hook: https://nextjs.org/docs/app/guides/instrumentation.

**High-value dashboards:** daily active learners (DAU), weekly active learners (WAU), return rate, lesson completion, test finish rate, unsubmitted tests, first-success time, course activation funnel, most-missed questions, errors by feature, p95 route latency, AI spend by feature, and active feature-flag cohorts. Define denominators carefully (e.g., `test_finish_rate = completed tests / tests started in same eligible cohort`, with cohort date and user identity rules specified). For privacy, avoid verbatim student question messages, answer text, uploaded photos, full phone numbers, or session tokens in telemetry.

## 7. Security, student data and regulatory posture

### Existing strengths

- Bcrypt password checks, short-lived JWT access, opaque hashed refresh sessions and device revocation (`features/auth/*`, `lib/security/refresh-token.ts`).
- Permissions bitset and course-scoped guards (`lib/admin.ts`, `lib/permissions.ts`).
- Input schemas and some explicit upload bounds; HMAC verification of Salla webhooks (`features/integrations/salla/webhook-schema.ts`, `/api/webhooks/salla/route.ts`).
- Authenticated private PDF streaming and tracking; `proxy.ts` denies legacy `/uploads` URLs.
- AES-GCM encryption for new external integration tokens, documented legacy key handling.
- Account deletion with a 14-day recovery flow, privacy and terms pages.

### Must-do verification and hardening

1. **Verify F01 and F09**: safe migrations, deletion-integrity tests and authorization verification.
2. **Deployment edges:** production HTTPS, TLS renewal, `Secure` cookie rules for production domains, true trusted client IP, correct CSP, HSTS, firewalled MariaDB/Redis, no root remote DB access, appropriate filesystem ownership.
3. **Secrets:** secrets file not in Git/images; avoid `docker compose config` sharing; rotate exposed integration credentials; stable persistent JWT/encryption keys; key-rotation runbook. Build-time public variables only.
4. **Uploads:** validate real file signatures and decode, maximum size/dimensions, safe filenames, image manipulation limits, PDF parser protections, non-public storage and retention.
5. **Admin governance:** ensure permission checks on Server Actions and API routes independent of navigation; protect critical setting changes and high-privilege accounts with stronger authentication, ideally MFA for staff.
6. **Webhooks:** signatures/secrets, idempotency, replay window or event dedupe, bounded payloads and request timeouts.
7. **Dependency/CI:** lockfile-based builds, supply-chain scanning (`pnpm audit` / dependency alerts) and secret scanning. Review actual dependencies rather than automatically updating major versions.
8. **Incident readiness:** contact, detection, containment, key rotation and notification decision tree.

### Saudi Arabia data-protection implications

Ghasham processes personal data such as phone numbers, names, progress records and possibly student-uploaded images, and may host Saudi users on an EU VPS. SDAIA's official PDPL guidance states that the law applies to relevant processing of individuals in the Kingdom, including processing from outside it. Saudi regulations also address transfers outside the Kingdom and safeguards; **European hosting is not automatically prohibited**, but should receive a documented cross-border processing/transfer review with competent legal advice. Relevant official sources: https://dgp.sdaia.gov.sa/ (PDPL guidance and Regulation on Personal Data Transfer outside the Kingdom). See also https://dgp.sdaia.gov.sa/wps/portal/pdp/knowledgecenter/details/PDPL2/.

For a student platform, additionally document whether students under 18 are users; obtain an appropriate policy for minors and any guardian requirements; control third-party AI/Telegram/YouTube processors, personal-data retention and exports, and deletion from retained operational logs and aggregated data. Legal pages existing in code is not proof of compliance.

## 8. Performance and the low-cost VPS target

### Existing efficiency choices

- Server-rendered Next.js routes, selective DB projections, bounded API responses and Redis caching/rate limiting.
- Lazy-loading of the large local OpenCV script for OMR (`components/tests/paper/omr-client.ts`), mitigating ordinary page-download cost.
- Persistent paper-PDF cache and PDF rendering queue, reducing duplicate Chromium work.
- Prisma singleton and course-scoped queries; multiple `Promise.all()` calls in aggregate screens.

### Potential bottlenecks to benchmark

- **Next.js + MariaDB + Redis + Chromium in one container**: convenient and economical but competes for memory. Never rely on speculative concurrency capacity.
- **Student analytics:** 240-test capped nested select with answer and question relations (`lib/student-analytics.ts:219+`); potentially expensive and incomplete for heavy users. Precompute summaries / indexed aggregates.
- **Admin and content screens:** inspect `findMany()` response width and pagination for student and question lists; profile slow queries with EXPLAIN and real counts.
- **Answer synchronization:** test 100–500 authenticated simulated users with short synchronized bursts and interruptions; verify idempotency and queue behavior.
- **Paper PDFs:** gate Chromium concurrency to one at a time on an 8 GB VPS; size cache and disk with explicit eviction/backpressure.
- **Database images:** `PracticeQuestion.imageData` stores `LongBlob` inside MariaDB; keep large blob columns out of list queries and plan database storage growth. Object storage can be evaluated later, but introduces expense/complexity.
- **Client JS/UI complexity:** route-level bundle reports, long runner components, unnecessary hydration and forms. Measure rather than guessing.

### Suggested load-test scenarios and guardrails

1. 100 authenticated students reading course content and lesson lists; 5–10 requests/s normal mix.
2. 250 browsing plus progress saves, test start/answer saves; add synchronized burst when class begins.
3. 500 active sessions with the worst real workflow: test creation, multiple answer saves, simultaneous finish, one queued paper PDF.
4. Recovery tests: restart container mid-test, Redis unavailable, DB reconnect, disk nearing capacity, browser refresh after unsynced answer.

Proposed launch thresholds (tune with actual UX): interactive API p95 under 500–800 ms for ordinary endpoints, 5xx errors under 0.5%, no lost answers, no OOM, no sustained swapping, database connection headroom, and explicit PDF queue latency targets. These are **goals**, not measured present metrics.

**Budget decision:** begin with the candidate Netcup 4 shared vCore / 8 GB system if the actual order and location are acceptable. Benchmark the exact server; shared CPU can fluctuate. Don't expand to multiple services unless isolation becomes necessary.

## 9. Mobile app feasibility

**Feasible, but not one-click native conversion.** The present application is a Next.js/React website with Tailwind, DOM-dependent controls, server components, cookie-based sessions and extensive browser OMR/YouTube integration. These cannot all be reused unchanged inside iOS/Android native views.

**Best low-cost path:**

- **Phase A — excellent mobile web/PWA:** `app/manifest.ts` already exists. Add tested install UX, optimized mobile navigation, caching for public/static content, offline draft answer queue and reconnection status; do not cache protected personal content insecurely. This preserves the single Docker backend and costs least.
- **Phase B — mobile-ready API contracts:** share Zod DTOs/business policies; version `/api/v1` endpoints; use native-appropriate auth with protected token storage rather than copying web cookies blindly; API pagination, stable errors and logout/revocation.
- **Phase C — selective Expo/React Native:** reimplement highest-value native screens (login, courses, lesson list, progress, notifications, simple test runner), reusing safe domain contracts but not server components/Tailwind DOM or OMR JS automatically. Keep complex paper scanner as a linked web flow until rewritten or validated natively.

Expo's current documentation explicitly notes that Next.js + Expo is not a full native universal rendering solution; see https://docs.expo.dev/guides/using-nextjs/ . Ship native only when you have clear requirements for push, offline learning, camera experience or app-store distribution.

## 10. High-impact product opportunities beyond requested infrastructure

| Feature | Why it could matter | Suggested timing |
|---|---|---|
| Continue-learning home | One-tap resume most recent lesson/test; measurable re-engagement | After instrumentation |
| Adaptive practice | Recommend next five questions from repeated errors and confidence, using existing analytics | After data validation |
| Teacher content-quality queue | Draft → review → publish with broken-link and missing-asset checks | Early: reduces student-facing failures |
| Student study plan | Small daily target tied to exam date and current mastery | After reliable progress metrics |
| Smart low-stakes hints | First hint before full AI explanation, reducing costs and encouraging learning | With AI allowance/quality evaluation |
| Student feedback per lesson/question | Flag outdated answers, unclear images, inaccessible videos | Early: data quality lever |
| Announcements/notifications | Target by course / rollout cohort; in-app first, then email/push | After feature flags |
| Accessibility mode | Larger type, reduced motion, keyboard-first quiz navigation, caption support | Early if user testing identifies need |
| Content integrity scanner | Nightly scan for missing PDFs, invalid YouTube IDs, orphaned media, zero-question tests | Early: low cost, high operational value |
| Teacher/student support center | Context-aware error reference, reproducible support report without personal-data leakage | After monitoring |
| Study groups/challenges | Existing XP/competition base; opt-in fair leaderboards by course | Later; prevent gaming/privacy risks |
| Personalized learning insights for staff | Aggregated course weak spots and disengagement; restrict identities by permissions | Later after privacy controls |

## 11. Proposed delivery roadmap

| Stage | Work | Exit criteria |
|---|---|---|
| **0 — Verify latest code** | Sync actual branch, compare patches, run `pnpm test`, `pnpm check`, `pnpm build`, QA `init`/`test`, diff DB schema/migrations | Baseline status matrix is current; previous issues marked resolved or open |
| **1 — Protect and stabilize** | Access-token ban check; admin authorization tests; migration/upgrade proof; HTTPS/secret/volume review; health/readiness | Fresh bootstrap and populated upgrade are safe; critical permission tests pass; basic production alerts work |
| **2 — Measure** | External uptime, structured errors, p95 latency, DB/Redis/disk metrics, privacy-safe student events, admin operational dashboard | Team can answer “is it up?”, “what's slow?”, “what do students use?”, “how much AI costs?” |
| **3 — Govern releases and AI** | Adopt OpenRouter as the production AI gateway; define explicit feature-to-model routing and fallback policy; add feature flags with cohorts and overrides, account-wide atomic usage ledger, admin kill switch and cost budget | One-click AI disable; approved model route per feature; per-student allow/deny; global AI budget enforced atomically; provider/model, latency, usage and cost visible without logging raw student prompts |
| **4 — Optimize UX and performance** | Real student task studies; query/bundle profiling; 100/250/500 load tests; targeted navigation and test-runner simplification | Response and task success improve without VPS overspend |
| **5 — Expand product** | Adaptive practice, content-quality publishing, PWA offline drafts, optional native API and Expo pilot | New features have measured engagement, privacy plan and rollback |

### Release gates before accepting a production change

**Security gate:** authorization and ban tests, no secret exposure, validated migrations, tested rollback.
**Data gate:** no orphan records; question/teacher/course invariants hold; clean QA seeding.
**Performance gate:** API latency, memory/disk and representative request mix.
**UX gate:** mobile Arabic task completion, keyboard navigation, actionable errors.
**Feature rollout gate:** flag owner, eligibility, logging, success and rollback metrics.

## 12. What still must be verified against your real deployment

The report does not include live HTTP probes, actual browser screenshots, live UI interaction, endpoint fuzzing, a vulnerability scan, full dependency CVE check, production DB statistics, web-vitals field telemetry, security penetration test, or audited native-app prototype. I did not connect to Ghasham's production domain or fetch student data. The later Git patches were discussed but their final applied state was not available in this session.

For a definitive current-state sign-off, inspect the latest branch/commit, current Docker Compose, runtime environment variable names **without values**, the deployed migration state, sanitized health/log summaries, and anonymized course/user counts. These are follow-up evidence requests rather than reasons to delay the findings above.

## Appendix A — Reproducible inventory from the reviewed ZIP

- 44 Prisma `model` definitions in `prisma/schema.prisma`.
- 44 Next.js `app/api/**/route.ts` endpoints.
- 71 `app/**/page.tsx` files (some admin route wrappers reuse another page).
- 29 SQL migration directories, plus lock file.
- 46 `.test.ts` files in `tests/`.
- Local source-snapshot test command: `node --experimental-strip-types --test tests/*.test.ts` → 180 tests, 177 passed, 3 failed (2.1 seconds); not a current-build test.
- Large original modules: `actions/admin/courses/write.ts` 1,031 lines; `lib/telegram-webhook.ts` 1,023; `components/tests/PaperTestPrint.tsx` 835; `components/tests/TrainingTestRunner.tsx` 802; `components/tests/TestBuilder.tsx` 773; `lib/student-analytics.ts` 610.
- `public/vendor/opencv.js` approximately 13 MB on disk; OMR code loads it dynamically, so it should not be treated as a 13 MB download on every page.

## Appendix B — Source and confidence rules

**Primary source:** user-uploaded `ghasham-platform.zip`, extracted and inspected locally, including `README.md`, `prisma/schema.prisma`, `app/`, `features/`, `lib/`, `components/`, and `tests/`. File references above identify inspectable baseline evidence; no access to the user's Mac or latest source was assumed.

**External references consulted:** Next.js instrumentation https://nextjs.org/docs/app/guides/instrumentation ; Google's Core Web Vitals https://developers.google.com/search/docs/appearance/core-web-vitals ; Expo/Next.js https://docs.expo.dev/guides/using-nextjs/ ; SDAIA's PDPL and cross-border guidance https://dgp.sdaia.gov.sa/ . These inform recommendations rather than prove behavior of Ghasham.

**Interpretation:** A missing file or model in the baseline means *no implementation observed in this baseline*, not proof it is absent in a newer version. Security issues identified by static reasoning require tests and, where appropriate, independent professional review. Roadmap targets and budgets are suggested operating policies, not observed platform statistics.
