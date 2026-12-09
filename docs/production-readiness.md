# Production Readiness

Status: Current

Last reviewed: 2026-11-04

Implemented: Partial

## Purpose

This document is the project-wide operational and product-readiness baseline.
Feature work must not silently move Paralleax toward public production while
leaving data recovery, security, observability, scalability, accessibility, or
publication semantics undefined.

The current application supports demonstrations and guided, invited alpha
sessions on disposable test projects. Do not ask authors to rely on Paralleax for
valuable project data until the provider restore drill and operator prerequisites
below are complete. The open creator alpha and public reading have additional
gates.

The November 2026 first-story and access-control stabilization improves the
authoring journey and permission feedback. It does not establish release
readiness: the open creator alpha still requires its P1 provider, abuse,
performance, and manual accessibility gates; public reading still requires its
P2 publication, moderation, and licensing gates.

Implemented baseline: unlisted URL visibility, aggregate Story size/entity
quotas, data-router navigation blocking for pending saves, and cancellable
import-job lifecycle handling. See [Current scope](current-scope.md) for product
behavior and its current verification evidence.

The optional authoring guide keeps its progress in browser storage and does not
send activity to an analytics service. Automatic journey milestones and
post-Simulation surveys remain disabled until an explicit consent flow and the
alpha privacy notice cover that collection. The separate PostHog feedback
survey is user-initiated and sends only sanitized answers, but PostHog still
receives the client IP address; enable the project's IP discarding and disclose
the provider before collecting tester responses.

## Non-Negotiable Priorities

### Release-stage boundaries

- **Demo/development:** use synthetic or disposable projects.
- **Guided private alpha:** invited external authors may test disposable projects
  now in a controlled test environment, after the alpha notice and normal
  account, access, and privacy safeguards are ready; state data lifetime and
  recovery limits.
- **Valuable user projects:** require every applicable P0 gate below, including a
  successful provider restoration drill and completed operator procedures.
- **Open creator alpha:** additionally close the P1 provider, abuse, performance,
  and manual accessibility gates below.
- **Public story reading:** close the publication, moderation, and licensing
  requirements in P2. Conflict-safe collaboration remains a separate P3 scope.

### P0 — Before Valuable User Projects

- Implemented foundation: historical JSON stories, graph relationships,
  conditions, and ownership are converted instead of deleted; unit tests forbid
  wholesale story deletion and PostgreSQL tests cover the upgrade path.
- Implemented foundation: migrations execute through an explicit command rather
  than from repositories or user requests.
- Implemented foundation (PAR-20): a chronological migration test seeds
  synthetic legacy Stories at the schema version where each entity first
  existed and verifies rows, ownership, graph routes and every foreign key
  after each of the 49 migrations (see "Migration history test" below).
- Implemented foundation: repository backup/restore commands validate archives,
  require an explicit restore target, and CI restores into a temporary database
  and compares migrations and core row counts. The integration job installs the
  PostgreSQL 17 and 18 clients explicitly and restores on a PostgreSQL 17 and a
  PostgreSQL 18 service (production is configured for 18, running version to be confirmed); the commands refuse a client
  older than the server (PAR-19).
- Implemented PAR-22 foundation, tested locally with synthetic data: a
  standalone cron image reuses `npm run db:backup`, validates before `age`
  encryption, verifies each unique staging object before promoting it to one
  canonical daily key and optional weekly key, and reports structured events
  through an external heartbeat. The batch requires enabled bucket versioning
  and cannot delete objects. Provider lifecycle retains staging for one day,
  daily objects for 14 days, and weekly objects for 56 days. Real-child tests
  cover interruption, process-group escalation and cleanup; CI exercises the
  built image through PostgreSQL 18, S3Mock, age decryption and a synthetic
  restore. IAM, lifecycle, and a 24-hour monitor with six-hour grace still
  require operational configuration.
  No cron service, bucket, or monitor has been created; no real external backup
  exists. Keep the recovery gate open until one is verified and monitored.
  Confirm the effective Railway SQL version with `SHOW server_version` and
  `SHOW server_version_num` before scheduling it (PAR-19). A complete restore
  drill remains PAR-23.
- Implemented foundation: production requires an exact CORS origin, secure
  cookies, an explicit registration mode, and matching `Origin` headers for
  mutations. Add provider-managed staging/secrets and verify the complete HTTPS
  proxy path in the selected environment.
- Implemented foundation: process health and PostgreSQL/schema readiness
  endpoints.
- Implemented foundation: CI runs a browser golden path against the real API and
  PostgreSQL for invited registration, authoring, reload, reconnection, and
  Simulation Mode. The same real-stack project verifies content undo/redo across
  reloads and an offline failed-save path with guarded navigation and canonical
  recovery. It also verifies independent reader and Simulation autosaves plus a
  named save crossing from reading into Simulation, as well as reader-state
  reconstruction for variables, runtime inventory and item stats, Story time,
  seeded probability, and timers. A two-user scenario also verifies reader/editor
  invitations, effective UI permissions, reader redirection, collaborator edits,
  live SSE invalidation, and persistence. Real-response transport reordering also
  verifies that pending/error state remains accurate and graph creation, movement,
  and deletion survive reloads. A two-account review scenario now covers an
  anchored reader comment, author navigation/reply/resolution, bidirectional live
  updates, and reload persistence. Small repository-owned ChoiceScript and QSP
  `locations` fixtures are imported, opened, and traversed in Simulation through
  separate real-stack scenarios. A weekly/manual stress lane also runs the
  PostgreSQL baseline and a 599-interaction real-stack journey through import,
  complete graph loading, search navigation, edit/reload, and Simulation.
- Implemented foundation: structured production logs, request identifiers,
  request completion logs, and stable API error envelopes that hide unexpected
  internal details.
- Implemented foundation: required non-unique display names protect multi-user
  Story, comment, and history surfaces from exposing email as a public identity.
  Email remains limited to the account owner, administrators, and explicit
  access-management workflows.
- Implemented foundation: repository authorization remains the access boundary,
  and inaccessible direct Story/editor/player/access URLs return to the library
  without rendering private metadata. Reader-only editor access redirects to the
  player.
- Implemented foundation: interaction bodies are capped at 64,000 characters
  with editor feedback, HTTP request bodies at 128 KiB, and story mutations at
  60 requests per minute; aggregate Story size and entity-count quotas also
  apply. Add provider-level abuse controls.
- Implemented foundation: the private-alpha runbook documents monitoring,
  rollback, recovery, and operator evidence, and a privacy-notice template lists
  export/deletion requirements. Complete the operator identity, provider facts,
  communication channels, and actual request procedure before inviting authors
  to rely on Paralleax for valuable project data. Disposable guided sessions may
  proceed under the limits stated above.

### P1 — Before an Open Creator Alpha

- Implemented foundation: verified-email registration, password reset/change,
  one-use expiring account-action tokens, and session revocation.
- Implemented foundation: story listing uses a lightweight `StorySummary`
  aggregate query rather than assembling every complete graph. Retain measured
  query-count, payload, and latency budgets before the open creator alpha.
- Implemented foundation: a deterministic 600-interaction browser benchmark now
  isolates frontend work with instant paginated projections in both development
  and production builds. It retains explicit first-render, ready, selection,
  drag, context-creation, request-count, and payload budgets. The scheduled real-
  stack journey records API response timing and bytes for the same common
  operations, while the PostgreSQL stress lane records query counts as well as
  durations. A test-only React commit profile now records and budgets load,
  selection, drag, and context-creation commits and rendered fibers in both
  builds. The profile waits for commit-free operation boundaries, retains three
  samples per build, and guards direct navigation to distant graph results so
  virtualized intermediate nodes are not mounted along an animated path. The
  revised six-sample profile now passes in scheduled CI, completing the
  large-Story performance audit baseline; future failures remain release-gating
  regressions rather than missing evidence.
- Implemented foundation: common field, graph-position, and entity mutations use
  targeted contracts. Continue removing remaining complete-story reads or
  responses only where those profiles show a meaningful cost.
- Implemented foundation: pending or failed editor saves protect browser
  closing/reloading, internal links, and browser back/forward navigation through
  the data router. Retain real-browser coverage for late responses and blocked
  navigation.
- Implemented foundation: critical library, editor, reader, and modal routes run
  automated WCAG A/AA checks. Complete the manual keyboard/focus audit.
- Implemented foundation: CI runs a high-severity production dependency audit;
  clean-install, build, test, coverage, install-script, and web-runtime output is
  classified in [npm warning triage](npm-warning-triage.md). Full and production
  npm audits currently report zero findings. The single remaining deprecated
  package is isolated to the development test chain and has an explicit upstream
  removal condition. Add repository secret scanning and production-container
  vulnerability scans.
- Implemented foundation: separate production API/web images, a migration-first
  Compose shape, smoke checks, and CI image builds are available. Connect them to
  the selected provider and complete a recorded rollback drill.
- Add scheduled expired-session cleanup; Story size/entity quotas are already
  implemented.
- Task 8 is split: the alpha first lot returns a bounded preview without server
  report retention. Full report delivery with bounded memory is a separate
  follow-up after validation of that first lot; truncated reports cannot yet be
  downloaded in full.

### P2 — Before Public Story Reading

- Separate editable drafts from immutable published versions.
- Validate a story before publication and expose stable public reader URLs.
- Keep author simulation and public reading as separate product surfaces.
- Add publication metadata, reporting, moderation, and content licensing rules.
- Before enabling author-facing reader analytics, complete the privacy and
  operating controls in [Roadmap V0.9](roadmap-history.md#reader-journey-analytics-p1-before-wider-public-reading):
  participant notice and legal-basis review (including any cookie or local
  storage consent), explicit per-Story/publication purpose, access control,
  abuse limits, small-cohort suppression, retention and purge, and the handling
  of participant requests. Do not presume a pseudonymous session id is
  anonymous or consent-exempt.

### P3 — Before Conflict-Safe Collaboration

- Implemented foundation: Story reader/editor grants, comment policies,
  process-local live invalidation, anchored review discussions, and durable
  authored change history with undo/redo.
- Implement field-scoped concurrency so unrelated fields can change independently;
  merge concurrent text edits and explicitly resolve overlapping atomic values.
- Add durable offline authoring for the already-open Story, with local mutation
  recovery and reconnect synchronization. Follow
  [ADR-034](decisions/ADR-034-collaborative-offline-authoring.md); its transport,
  text protocol, and persistence implementation remain to be selected.
- Add proposal/approval workflows and any contributor roles they demonstrably require.

## Architecture Constraints

### Persistence and Migrations

- A production request must never be responsible for schema migration.
- Production migrations must be observable, repeatable, and backed by a tested
  recovery path.
- New migrations must be forward-only and preserve user data.
- Bulk import is a separate workflow with validation, progress, audit output,
  and rollback; it must not reuse ordinary one-row-at-a-time editor writes.

### Story Projections

Use different projections for different workloads:

- `StorySummary` for lists;
- a lightweight graph projection for navigation;
- on-demand interaction details for editing;
- an immutable complete snapshot for published reading and simulation.

Do not introduce viewport loading before measurements justify it. First remove
known full-graph work from list and targeted mutation paths.

### Mutation Scope

Prefer direct entity updates for titles, bodies, positions, locations, and stat
values. Complete graph loading and story-level locking remain acceptable for
complex structural mutations until their invariants have narrower transactional
commands.

Before real-time collaboration, independent entities need revisions so unrelated
edits do not serialize through one story lock.

### Operational Errors

API errors should have stable machine-readable codes and request identifiers.
Production responses must not expose SQL details or stack traces. Logs should be
structured and redact credentials, cookies, tokens, and authored sensitive
content.

## Performance Baselines

Measure before architectural optimization, but include representative large
stories rather than assuming manual-size graphs:

- story list query count, response size, and latency;
- story graph load time and payload size;
- common field-save and node-move latency;
- writer complexity and number of SQL round trips;
- import throughput;
- editor responsiveness with hundreds and thousands of interactions;
- PostgreSQL connection utilization;
- API p50, p95, and p99 latency.

Replace repeated order searches with identifier maps where profiling confirms
quadratic behavior. Use batched insert or PostgreSQL `COPY` for large imports
and templates.

### Large-story baseline (2026-08-02)

On the local Docker PostgreSQL 17 development environment, the reproducible
1,000-interaction fixture (approximately 759 kB of story JSON, 20 locations, 20
characters, 100 item instances, 1,000 triggers, and linked conditions) measured:

- complete initial relational save: 3.19 s;
- complete relational load: 316 ms;
- one node-position mutation, including repository read/diff/write: 688 ms;
- React Flow projection of 2,000 linked interactions: 647 ms in Vitest/jsdom.
- real-stack import of 300 QSP locations producing 599 interactions: 1.29 s;
- initial browser editor projection of those 599 interactions: 9.00 s;
- complete browser journey through search, edit, reload, and Simulation: 2.5 min.

Before batched graph insertion, the same initial save took 68.7 s. These are
developer-machine regression baselines, not production p95/p99 claims. The
weekly/manual CI stress lane retains structured PostgreSQL and browser
measurements; compare those results before setting provider-specific service
objectives.

## Security and Abuse Baseline

- Implemented for the documented same-origin topology: production mutations
  require an exact `Origin` match. Reassess CSRF tokens if the final topology
  separates the frontend and API origins.
- Keep exact credentialed CORS origins and secure production cookies.
- Implemented foundation: enforce DTO input lengths, aggregate Story quotas, and
  application-level story mutation throttling. Add provider-level rate controls
  and import limits.
- Clean expired sessions with scheduled maintenance rather than a global cleanup
  on every authenticated request.
- Account recovery and session revocation are implemented. Account export and
  deletion are required before open registration; they must include
  reader-progress JSON as personal user data. Decided 2026-11-19: for the open
  creator alpha, a documented and tested **manual operator procedure** is
  enough; self-service export and deletion in the account dialog are required
  for V1.0. The procedure:
  - is reachable through a contact named in the alpha notice and privacy
    policy, verifies that the request comes from the account holder, and is
    answered within one month;
  - **export:** gives the account data, owned Stories and reader progress as
    JSON;
  - **owned Stories:** are deleted by default. When an owned Story has
    collaborators (`story_user_permissions`), the operator tells the requester
    before deleting and offers to transfer it to a collaborator they name, with
    that collaborator's agreement; the transfer changes `creator_user_id`
    through a documented script. In-app ownership transfer is not in scope;
  - **edits in other people's Stories:** stay in those Stories; change history
    shows a deleted user (`actor_user_id` set to `NULL`, current behavior);
  - **comments:** text stays, attributed to a deleted user; a message is deleted
    on request when it contains personal data. `created_by` and
    `author_user_id` currently use `ON DELETE RESTRICT`, so the procedure
    reassigns them first; self-service deletion needs a migration;
  - **everything else** (sessions, reader progress, permissions, account action
    tokens, the user row) is deleted; copies leave `pg_dump` backups when their
    retention window expires, as the privacy policy states;
  - is rehearsed once on staging before the alpha opens.
    The current implementation gaps and staging checklist are recorded in the
    [Account Data Requests runbook](operations/account-data-requests.md); it is
    not yet executable for real requests and does not close this gate.

## Accessibility and Device Support

- Desktop editing is the primary fully supported authoring surface.
- Tablet landscape may have partial editing support.
- Mobile should prioritize reading; limited editing must be communicated
  honestly.
- Respect `prefers-reduced-motion`.
- Test login, story list, reader, and editor with automated accessibility checks.
- Audit keyboard navigation, focus restoration, dialogs, icon labels, live save
  announcements, graph selection state, and non-drag alternatives.

## Product Reliability

The editor already provides durable undo/redo, global search/filter navigation,
rectangular multi-selection, and visible recovery for slow, failed, and
out-of-order saves. Remaining reliability work includes Story validation with a
visible problem list, broader bulk-authoring workflows, consistent route-level
error/loading presentation, and the manual keyboard/focus audit.

Simulation should expose current state, failed conditions, pending effects, and
author-controlled state overrides. Public readers must not expose these debug or
editing tools.

## Delivery Sequence

1. Data safety: migrations, backup, restoration, health, and readiness.
2. Operations: structured logs, request IDs, stable errors, staging, and a
   production image.
3. Efficient persistence: summaries, targeted updates, order maps, and bulk
   writes.
4. Account safety: verification, recovery, revocation, CSRF review, and quotas.
5. Publication: validation, immutable versions, visibility, and public reading.
6. Collaboration: roles, entity revisions, conflicts, history, and review.

This sequence takes precedence over adding broad simulation complexity when the
intended milestone is public hosting.

## Migration history test (PAR-20)

`database.migration-history.postgres.spec.ts` (with `migration-history.*.ts`)
upgrades a dedicated test database one migration at a time through the real
`DatabaseMigrator`; it only restricts the registered list to a prefix for each
step, so there is no second migration engine and no historical migration is
modified. It reuses `postgres-test-database.ts`, so it refuses any database
whose name does not end with `_test`. All data is synthetic.

Fixture: a legacy JSON Story with a duplicate input, an invalid condition, an
interaction missing its title and position, and two Triggers sharing one route;
an empty legacy Story; a Story owned by a real account; accounts, a session,
a location, a character, a stat and its effect, reader progress, a comment
thread anchored on a Trigger, Groups, a history event, and incoherent access
settings. Each entity is seeded just before the migration that transforms it.

After every migration:

- every foreign key in the catalog is validated and has no orphan row;
- Stories (owner, title, creation time), Interactions (text, position, order)
  and reachability routes (inputs and ordered conditions, whatever the storage
  layout of the step) equal the expected graph; routes are keyed by source set,
  so the intentional Trigger merge must not lose or reorder a condition, and
  once Triggers store condition groups their exact group boundaries are
  compared as well;
- the seeded users, sessions, locations, characters, stats, comment threads and
  Groups still exist, and reader progress rows (user, Story, visited Interactions) match exactly.

Intentional transformations are asserted instead of preserved: JSON
normalisation defaults, placeholder owner, input de-duplication, invalid
condition removal, admin promotion, comment policy mapping, typed stat values,
save slots, Trigger merge with comment anchor retargeting, display names,
verified accounts, exclusive Group membership, coherent access policies and
proposal columns.

Also covered: the upgraded schema (columns, constraints, indexes, triggers)
equals a fresh install (columns, constraints, indexes and trigger names only,
not every PostgreSQL object, such as sequences, functions or privileges); re-running the migrator changes nothing; a failing
migration rolls back completely (data, schema, history) and the upgrade resumes
afterwards; earlier committed migrations survive a later failure.

Versions: CI runs the spec on PostgreSQL 17 (integration job) and on
PostgreSQL 18, the configured production major. Run time is about 10 seconds.

Limits:

- Item instances, item relationships and location item roots are covered only
  by the targeted scenarios in `database.migrations.postgres.spec.ts`, not by
  the chronological fixture.
- Graph decorations, trigger positions and timers, conditional text blocks,
  account tokens and story-user permissions are checked for relational
  integrity only, without seeded rows.
- The placeholder-owner deletion branch (no Story left on `migration-user`)
  is not exercised.
- Synthetic data cannot reveal production-only anomalies; run a restoration
  drill against a recent backup before a risky migration.
- Large-data performance and lock duration are not measured.
