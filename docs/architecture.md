# Architecture

Paralleax is a TypeScript monorepo for the Story, Interaction, Trigger, and
Reader MVP.

The codebase has three runtime workspaces:

- `apps/web`: React, Vite, and React Flow. It contains the authoring editor,
  player reader, Simulation Mode, UI components, web unit tests, and Playwright
  tests.
- `apps/api`: NestJS. It exposes story endpoints and persists MVP story data in
  PostgreSQL behind a repository abstraction.
- `packages/shared`: framework-independent domain types, reader rules, story
  operations, trigger cleanup rules, stale-response merge rules, graph placement
  helpers, and deterministic demo-story catalog generation.

## Architecture Rule

The narrative engine must stay independent from the interface.

The UI creates, visualizes, and edits a story. The engine must be able to
evaluate a story without depending on React, React Flow, or NestJS, so it can be
reused by other renderers: web app, game, Unity, interactive film, or external
tooling.

Domain behavior that must be shared by the editor, API, reader, tests, or future
exporters belongs in `packages/shared`. UI-only projection, selection, and
gesture behavior belongs in `apps/web`. HTTP orchestration, validation boundaries,
and temporary persistence belong in `apps/api`.

## Workspace Responsibilities

### `packages/shared`

`packages/shared/src/model/` owns the framework-independent model types, grouped
by domain responsibility. `packages/shared/src/index.ts` remains the stable
public facade and re-exports those types alongside the current domain behavior,
so consumers continue importing from `@paralleax/shared`. The package exports:

- story model types: `Story`, `Interaction`, `Trigger`, `TriggerCondition`, and
  shared input/update shapes;
- story operations: `updateInteractionInStory`, `updateTriggerInStory`,
  `deleteTriggerInStory`, and `deleteInteractionFromStory`;
- response merge behavior: `mergeServerStory`, including protection against
  stale responses restoring deleted triggers or trigger inputs;
- graph placement helpers: `getNextRootPosition`, `getNextChildPosition`, and
  `getNextParentPosition`;
- recursive item-graph helpers for authored-item indexing, structural
  reachability, descendant collection, validation, and subtree-preserving moves;
- anchored-comment validation and the shared manager/editor/thread-creator
  authorization rule;
- reader and simulation helpers: `getAvailableInteractions`,
  `getInputReachableInteractions`, `getTriggerConditionFailures`, and
  deterministic story-calendar reconstruction;
- `createDemoStory`, the deterministic local story used for manual testing and
  regression-friendly sample data.

Story-local calendar types, validation, arithmetic, journey reconstruction, and
temporal-condition matching live in `packages/shared/src/time/`. Reader and
trigger logic consume this module instead of owning duplicate calendar rules.

Trigger condition types and deterministic evaluation live in
`packages/shared/src/triggers/`. This module owns input matching, condition
matching, available-interaction selection, and failure diagnostics while
preserving story interaction order and the documented trigger OR/AND semantics.

Pure authored-story mutations live in `packages/shared/src/operations/`, split
between interaction cleanup, trigger mutation, and stale-response merge rules.
API and web orchestration call these operations instead of redefining domain
cleanup or optimistic persistence behavior.

Deterministic reversible authored deltas live in `packages/shared/src/history/`.
They project canonical Story content without access, runtime, ownership,
timestamp, or capability fields. Nested id-bearing entity collections are
matched by stable ids and changed fields carry before/after preconditions, so an
inverse can preserve unrelated later edits and report overlapping conflicts.

Recursive authored-item graph behavior lives in `packages/shared/src/items/`.
The reader uses its structural reachability projection, the API maps its typed
placement failures to HTTP errors, persistence uses its stable owner/index
projection, and the web editor uses the same descendant calculation to exclude
invalid parents.

Reusable stat-assignment target projection and author-facing rich-text reference
resolution live in `packages/shared/src/stats/`. The web editor uses that target
projection for effects and its progressive rich-text variable picker. Rich-text
tokens persist stable assignment and exact-item ids, then project their readable
owner/item/variable path from the current Story so renames require no marker
rewrite. Their editor-only controls support in-content drag-and-drop and are
flattened back to the same inert marker before emitting authored HTML. The API
lowers uniquely resolved `{{owner.variable}}` shorthand to the same stable
assignment markers consumed by the reader.

Inline interaction links use a separate inert rich-text marker containing the
authored label and stable target interaction id. The API sanitizer keeps only
same-Story targets, the editor projects the current target title into a reusable
token/dialog UI, and the reader delegates activation to its existing available
choice transition. New conditional text frames keep only a stable block id in
HTML; structured `ConditionalTextBlock` data is stored on the Interaction and
reuses the shared Trigger condition union, API validation, editor fields, and
deterministic AND evaluator. Legacy target-based frames retain their availability
projection. Links do not reuse either frame format as canonical markup.

The proposed author-facing Code view is a source projection of this same content,
not a second persistence or execution format. Its parser/serializer must map to
sanitized `Interaction.body` and canonical conditional records through the
existing Interaction update path. CodeMirror and Tiptap adapters belong in
`apps/web`; a framework-independent parser could move to `packages/shared` only
if API validation, import/export, or another non-web consumer needs the exact
same conversion. No source document is persisted, and no database migration is
part of the current proposal. The grammar and its supported rich-content subset
remain open in [ADR-043](decisions/ADR-043-ink-inspired-narrative-source.md).

Default interaction placement lives in `packages/shared/src/graph/`, while the
deterministic sample story lives in `packages/shared/src/demo/`. The public
`index.ts` facade re-exports both modules and owns no implementation for either
responsibility.

Experimental external-source adapters live in `packages/shared/src/import-export/`.
The ChoiceScript adapter separates typed source parsing, draft graph compilation,
canonical Story mapping, and compatibility reporting behind a thin pipeline
orchestrator. The QSP adapter follows the same workflow, uses the official format
converter at its source boundary, and adds a stable feature coverage matrix for
its substantially broader runtime gaps. Both reuse the shared deterministic
import graph layout. They map representable concepts without importing a foreign
runtime. Source state that shares Paralleax semantics must use generic typed stats,
items, effects, and Trigger conditions instead of parallel models. API
orchestration supplies IDs and persists the complete mapped Story in one
transaction; web code owns only local file selection and report presentation.
QSP and ChoiceScript run in cancellable workers. Each worker counts every
issue but retains at most 50, prioritizing blocking errors, and returns that
preview with the result. The browser can download the preview as JSONL. A
truncated report cannot currently be downloaded in full; no report is retained
server-side. Warning confirmation repeats analysis before atomic persistence.
Infrastructure failures are surfaced as execution errors rather than fabricated
diagnostics. Full bounded-memory report transfer remains unfinished (task 8).
The standard QSP route retains its small JSON/base64 request boundary. An
administrator-only binary route streams larger source files past the global JSON
parser and reuses the same QSP mapping and persistence service. The production
Nginx proxy disables its otherwise global 128 KiB body limit and request buffering
only for that exact authenticated route, with extended transfer and processing
timeouts. A hosting platform in front of Nginx may still impose its own transport
limit. The browser uses upload progress events for this route, then presents
server-side analysis and any atomic persistence as an indeterminate phase rather
than inventing a completion estimate. Warning confirmation repeats the upload and
analysis because no source or preview is retained server-side.

Runtime reconstruction lives in `packages/shared/src/reader/`.
Its replay pipeline derives progress, location, typed stat values, and owned item
instances from the authored story plus ordered journey. Trigger timers additionally
consume explicit persisted choice-step timestamps and wall-clock evaluation time.
Non-item and exact-item
stat replay helpers currently remain colocated there pending their incremental
extraction into dedicated domain modules.

Shared code must not import React, React Flow, NestJS, browser APIs, or server
storage. It should be deterministic and unit-testable.

### `apps/api`

The API exposes story operations through `StoriesController`.

The NestJS application is organized by feature rather than technical layer:

- `auth/` owns credentials, sessions, guards, decorators, and auth endpoints;
- `email/` owns transactional-email delivery through a Brevo HTTPS adapter behind
  the application-owned `EmailService`; product features own their templates and
  delivery timing without depending directly on the provider SDK;
- `stories/` owns story DTOs, application behavior, persistence, and endpoints;
- `comments/` owns anchored review-thread endpoints, applies the shared thread
  authorization rule, and persists comments without extending the canonical
  story aggregate;
- `database/` owns the shared PostgreSQL connection and migration lifecycle;
- `config/` validates environment configuration and exposes typed runtime values.

`AppModule` composes these modules without registering their internal providers
directly. Feature modules export only providers required by another module.

`StoriesService` is the thin controller-facing compatibility facade. It preserves
the existing controller contract while delegating every responsibility to focused
application services.

`stories/application/story-metadata.ts` owns paginated story lists, complete
compatibility reads, staged editor read projections, creation, demo creation,
title/start-time updates, deletion, and editor-only SSE access.
`story-runtime.ts` owns authorized runtime bootstraps, context pages, and targeted
option/journey slices for the reader and Simulation Mode. `story-access.ts` owns
access settings and collaborator orchestration.
`story-mutations.ts` is the single API application coordinator for authorized
story mutations: it normalizes legacy positions, updates timestamps and revisions,
and publishes the resulting story change.

`story-history.ts` owns authorized history reads and undo/redo orchestration.
`StoriesRepository.mutate` records a reversible event atomically with every
revisioned content write. The relational `story_change_events` stream is
append-only: inverse events reference the event they reverse, and a reversal
locks the Story, verifies delta preconditions, persists the relational
difference, increments the revision, and publishes the normal live invalidation.
Comments, access changes, Story creation/deletion, and reader progress do not use
this path.

`story-graph.ts` owns interaction, trigger, and graph-decoration orchestration,
including same-story reference validation and compact entity mutation results.
`story-context.ts` owns locations, characters, typed-variable definitions and
assignments, item definitions and instances, and their reference cleanup. Both
reuse the focused shared and API application operations instead of reimplementing
their domain rules.

`stories/application/story-reader-progress.ts` owns authenticated save-slot
reads, same-story journey and item validation, deterministic state
reconstruction, manual-save limits, and save persistence/deletion.
`StoriesService` retains compatibility methods for the controller but delegates
this responsibility to the focused service.

The API Webpack build maps emitted `.js` module specifiers back to TypeScript
sources when it follows workspace aliases. This keeps the shared package's
NodeNext-compatible internal imports valid in both its emitted package and the
API source build. Nest packages are bundled together so HTTP adapter loading
resolves inside the API bundle and the application and Express adapter share
framework classes, including streamed-file responses.

`AuthController` exposes registration, verification, credential recovery, login,
logout, session revocation, and current-user endpoints. New registrations do not
receive a session until their email-verification action succeeds, except in
local development where `DEV_SKIP_EMAIL_VERIFICATION` defaults to `true`; that
path writes the verification timestamp with the new account and returns a
session. Configuration rejects the bypass in test and production environments.
The account action table stores only SHA-256 hashes of random, URL-safe verification/reset
values, scopes each value to one purpose, expires it, and consumes it atomically
with the corresponding user update. Resetting or changing a password deletes
previous sessions before a fresh session is issued; revoking other sessions keeps
the cookie that authorized the request. The account-security migration marks
pre-existing accounts verified at their original creation time so an upgrade does
not lock out existing users.
`AuthService` derives password hashes with scrypt and issues random opaque session
tokens; only token hashes are stored. `SessionGuard` resolves the HTTP-only session
cookie and protects every route unless it is explicitly public. Expired sessions
are deleted opportunistically during session creation and resolution. User
creation relies on an atomic unique-email insert rather than a prior lookup alone.
The same user row owns a required normalized display name. Collaborative
projections join the current name by stable user id and omit email, while
self-service, administration, and explicit Story access management retain it.
Renaming therefore updates future reads without rewriting Story, comment, or
history rows and without introducing a separate profile model.
Production chooses an explicit `open` or `closed` registration mode. Open
registration in production and test creates an unverified account; the emailed
verification action must be consumed before a session can be issued. A global origin guard rejects
mutative production requests unless their `Origin` exactly matches the configured
public origin, while safe and local/test requests remain unchanged.

`StoriesRepository` owns PostgreSQL reads and writes. Every query, including a
transactional mutation, resolves creator ownership, global administrator status,
story defaults, and any per-user grant in SQL so knowledge of a story id cannot
bypass authorization. Public reads use optional authentication; all mutation
routes still require a session. It assembles relational story,
interaction, trigger, and input rows plus Trigger condition-group JSONB and
appearance probability and nullable timer into the domain `Story` expected
by the service and writes field-level differences for mutations.
`stories/persistence/stories.persistence.writer.ts` owns the relational write plan: full graph
replacement for initial saves and entity-level differences for mutations. The
repository remains responsible for ownership-scoped reads and transaction
orchestration, while the writer has no NestJS or connection-pool dependency.
`DatabaseMigrator` owns schema evolution, and `DatabaseConnection` owns the
shared PostgreSQL pool. Migrations run only through the explicit migration
command before the API starts; repositories and user requests never initiate
schema changes. The service does not depend on the physical relational shape,
so storage and query projections can evolve without moving endpoint behavior or
shared domain rules.

Story listing uses a separate paginated `StorySummary` projection. Its aggregate
queries return metadata and an interaction count without loading interactions,
Triggers, context entities, or item graphs. Search, access/ownership filters, and
sorting execute before pagination in PostgreSQL. The authenticated
`GET /api/stories` projection resolves stories accessible to the requesting
account while respecting discovery policy. Unlisted Stories remain absent for
accounts without ownership, administrator status, or a direct grant, even when
their edit policy allows all signed-in users. The anonymous
`GET /api/stories/public` projection filters
to public visibility, omits owner account identifiers, and resolves capabilities
as a signed-out reader; unlisted Stories remain readable through their direct
player URL. Creation endpoints still return the created complete story;
the web workspace converts that one result to a summary locally. Both story and
summary projections include resolved capabilities so the interface can hide
unavailable actions without becoming the security boundary.

Initial editor reads use a staged projection instead of the complete aggregate:
an authorized bootstrap supplies metadata, revision, and collection counts;
paginated endpoints then return context lists, interaction summaries, Trigger
structures, interaction content/effects, and Trigger conditions/probability/timer
content in that order. Every page repeats the Story revision. The browser retries
the complete staged read when a concurrent mutation would otherwise mix
revisions and enables authoring only after the content stage is complete. Page
queries read and strip one lookahead row, so continuation metadata remains exact
when a collection ends on a full page without requiring a count query per page.

Player reads use an optional-auth runtime projection. Context definitions and
assignments are paginated independently from the graph. A runtime slice contains
the requested journey interactions plus one page of option outputs and only the
Triggers structurally relevant to the current input, including contextual
inputless Triggers. Long journeys use bounded id chunks without rediscovering
options. The browser discards candidates from the previous step and applies the
existing shared replay and Trigger evaluation to the partial transport
projection. See ADR-027.

The first account becomes the first administrator through a serialized database
transaction. Administrator role updates use the same lock, and the final
administrator cannot be demoted. Story access settings live on `stories`;
unlisted URL reading is resolved separately from library discovery. Direct
viewer/editor grants live in `story_user_permissions` and target existing local
accounts. See ADR-017.

Repository queries enforce these rules through one set of SQL predicates in
`stories/persistence/story-access-sql.ts`: readable, discoverable, anonymously
discoverable, editable, commentable, and manageable. They are SQL projections of the shared
`resolveStoryAccess` and `canDiscoverStory` rules; queries must reuse them
rather than restate visibility or policy conditions. The PostgreSQL parity spec
`story-access.postgres.spec.ts` compares every repository access path with the
shared rules across all visibility, edit-policy, and comment-policy combinations
for anonymous, unrelated, viewer, editor, owner, and administrator subjects.
It checks the stored state as well as returned results, so a refused operation
must leave the database unchanged and a refused read must hide rows that exist.

Authenticated saves use one `story_reader_progress` row per user, story, and
slot. The slot id, optional manual-save name, and timestamps are relational; the
versioned JSONB state contains the ordered journey, materialized runtime values,
probability seed, and choice-step wall-clock starts. Reserved ids keep reader and Simulation Mode autosaves separate, while
named manual slots are shared between both modes.
`StoryReaderProgressService` validates same-story references and rebuilds time,
location, visits, stats, and character item inventory before saving. Simulation
autosave access additionally requires effective story edit permission. Loading
any slot replays it against the current authored story and the web client then
writes that result to the current mode's autosave. Progress reads, lists, and
deletions authorize through a metadata-only runtime access projection rather than assembling a full
Story. Progress writes reuse the runtime context plus only their requested
journey interactions, so autosaving does not reconstruct unrelated graph
branches on the API server.

**Accepted target, not yet implemented (ADR-040):** ordinary save writes and
loads must preserve and restore the materialized state at the current
Interaction rather than replaying the complete journey. Reader and Simulation
share this checkpoint rule. Full journey replay remains an explicit automated
comparison against a checkpoint and must not replace it. The current API
replay-on-write/load behavior above is a known gap tracked in the
[P1 Performance and Persistence backlog](code-quality-backlog.md).

`HealthModule` exposes an unauthenticated process liveness check at
`GET /api/health` and a readiness check at `GET /api/ready`. Readiness requires
PostgreSQL connectivity, the migration table, and the latest known migration.
It does not apply missing migrations.

Every HTTP request receives an `X-Request-Id`. A syntactically safe identifier
from an upstream proxy is preserved; otherwise the API generates one. Completion
logs contain only the request id, method, path without its query string, status,
and duration. They never log request or response bodies.

`ApiExceptionFilter` returns one stable error envelope:

```json
{
  "status": 404,
  "code": "NOT_FOUND",
  "message": "Story not found",
  "requestId": "..."
}
```

Known operational errors may provide a more specific code. Unexpected errors
return a generic message and never expose exception, stack, or SQL details.
Production Nest logs use JSON output. The web client preserves status, code, and
request id on `ApiError`. User-facing failures pass through one localization
boundary: known application and generic HTTP codes resolve to bundled interface
copy, while generated HTTP codes use the operation's localized fallback instead
of exposing server text. A message may be shown directly only for an explicit,
unknown application code (forward compatibility) or for a browser-side error;
React still escapes that text. This keeps transport diagnostics available for
support without coupling Nest services to an interface language.

Successful response schemas stay in a dynamically loaded web chunk to preserve
the initial bundle budget. GET/HEAD reads load the schema beside the request;
read-only POST projections opt into the same parallel path. State-changing JSON
requests and binary uploads wait for their response schema before sending. A
schema-chunk failure uses `RESPONSE_SCHEMA_UNAVAILABLE` and asks the user to
reload; the app does not automatically retry a mutation or reload the page.
HTTP response schemas validate known fields and strip unknown fields throughout
authored Story data. They are derived from the same shared field definitions as
the strict native-import schema, which continues to reject unknown fields.
Required fields, values, and identifier constraints remain validated on both
boundaries. See [ADR-052](decisions/ADR-052-http-response-schema-boundaries.md).

External-story conversion failures keep the same localized stable-code summary,
but the import dialog additionally renders the bounded diagnostic preview carried
in explicit `STORY_IMPORT_FAILED` error details. Arbitrary generic server messages
remain hidden.

The global throttler defaults to 100 requests per minute. Story reads retain
that limit, while story mutation routes use a stricter 60-per-minute policy.
Authentication registration and login keep their separate lower limits.
The locally managed real-stack acceptance server raises only the registration
limit through a validated test-environment setting because its isolated scenarios
create more than five accounts from one CI address; production keeps the normal
five-per-minute limit.
Interaction HTML is rejected above 64,000 characters before sanitization and
persistence. Express JSON and form parsing is configured explicitly at 128 KiB.
Parser rejections pass through the API exception filter as a stable
`413 PAYLOAD_TOO_LARGE` envelope without exposing parser details.

`AppConfigService` is the only runtime boundary for application environment
values. It validates database and browser origins, port, verified SSL settings,
and environment during startup. Production endpoints must be explicit. Consumers
do not read `process.env` directly.

Story mutations currently execute inside a transaction and lock their story row
before reading the graph. The repository compares the loaded domain snapshot
with the mutated result, then updates only changed story or interaction fields
and changed trigger structures. Independent concurrent field updates therefore
do not rewrite an unrelated story document. A later same-field save is currently
authoritative. The accepted target replaces this behavior with collaborative
text merging, explicit resolution for overlapping atomic fields, and durable
offline authoring; see [ADR-034](decisions/ADR-034-collaborative-offline-authoring.md).

Every successful authored-story transaction currently publishes a process-local
SSE invalidation after persistence. The editor and Simulation Mode subscribe only
with effective edit permission, coalesce short mutation bursts, and reload the
normal authorized `Story` projection. The event contains no authored payload and
cannot bypass repository authorization. A ready event recovers changes missed
during reconnection, while a heartbeat keeps the reverse-proxy connection alive.

The web editor defers an incoming projection while a local input, drag, or save
is active, then applies the authoritative server story. Simulation instead
rebuilds all runtime values by replaying its current journey against that story
through shared deterministic operations. This covers interaction and trigger
content and positions, context entities, items, stats, and graph decorations
without making React Flow or simulation state canonical. This is the current
behavior; the accepted target preserves the current runtime checkpoint and uses
updated authored behavior on later steps in both Reader and Simulation. Simulation
Back must also cross a restored checkpoint without per-step snapshots, preserving
stats, inventory, story time, and location while shortening the journey. See
ADR-020 for live invalidation and ADR-040 for the checkpoint target.

Interaction and trigger create/update routes do not return the complete story.
They return the saved entity plus the owning story revision and update timestamp.
Trigger creation accepts its initial inputs and conditions in the same request,
so creating a graph link does not require a dependent create-then-patch sequence.
Delete routes may still return the story because their cleanup can affect several
interactions and triggers.

### `apps/web`

`StoryEditor` is the page-level composition component for the editor. It wires
React Flow, selection state, inspectors, and focused editor controllers to the
persistence actions.

React Flow's local deletion shortcut is disabled. Inspector deletion, the
editor-level `Delete` shortcut, and element context-menu deletion all route
through the same persisted Story operations and confirmation policy. A contextual
action first selects its canonical Interaction, Trigger, or graph decoration;
automatic placement therefore reuses the existing selection-scoped layout.
Frame resizing exposes only right and bottom resize controls and persists the
existing top-left position with its new dimensions, so resizing cannot silently
move the authored frame origin.

The root route renders the unified story library. Without a session it uses the
anonymous public-summary endpoint; with a session it uses the authorized list of
every story that account can read and exposes filters derived from resolved edit,
comment, and ownership data. Changing sessions clears the previous projection
before loading the next one. The former `/stories` workspace redirects to the
root library for compatibility. Editor, access, and administration routes redirect
signed-out visitors to authentication. Sign-in and registration carry a validated
same-origin `returnTo` path, including its query and fragment. Registration ends
with a verification-email notice rather than an authenticated session; successful
verification and password reset create the replacement session and replace the
authentication history entry. The product navigation does not expose the internal
design-system reference.

The editor route also checks the loaded story capability and redirects any
authenticated non-editor to the player. Simulation Mode requires the same
effective edit capability; player query parameters cannot upgrade a reader to
author tooling. Comment-capable readers use an interaction-contextual discussion
panel in `StoryPlayer`, while editors retain the complete graph review layer.
Story configuration is composed inside the editor by `features/story-settings/`:
all editors retain access to Story-level properties, while the access-policy tab
is projected only for accounts with `canManage`. Story-library access links open
that tab through an editor query parameter, and the former standalone access URL
redirects to the same surface for compatibility. Policy and collaborator writes
continue to use the existing access API operations; the modal is not a parallel
domain or persistence model.

Administrators receive an `Administration` navigation entry backed by the
protected `/admin/users` route. Its account list, summary, search, role filter,
and last-administrator affordance are client projections of the API state. Role
changes always use the administrator endpoints; hiding or disabling a control is
not treated as authorization or concurrency protection.

`apps/web/src/i18n/` owns interface localization through `i18next` and
`react-i18next`. English, French, and Italian resources are bundled with the web build,
so rendering does not depend on a translation request. Startup selects a saved
interface language first, then a supported browser language, and finally the
English fallback. The selection is stored only in browser local storage and
updates the document language for accessibility; it is not story state and is
never sent to the API.

Translation applies to product copy, including labels, controls, status text,
accessibility names, and reader condition diagnostics. Story titles,
interaction titles and bodies, and the names and descriptions of authored
locations, characters, stats, and items remain exactly as written. Components
compose translated diagnostic phrases around those authored values without
mutating them.

`apps/web/src/features/feedback/` owns the optional PostHog survey adapter and
its header control ([ADR-048](decisions/ADR-048-posthog-survey-feedback.md)).
`PostHogFeedbackClient` is the only importer of `posthog-js`: it loads the
bundled, no-external SDK on the first click, opens the configured survey with
`displaySurvey()`, and filters every outgoing event through a `before_send`
allowlist (survey answers, normalized non-content context, minimal ingestion
fields). It deliberately does not identify the signed-in account or send
authored story content, and keeps no persistent identity. PostHog remains a
browser integration and has no dependency on the shared domain, API, or
persistence layers. The production Nginx template adds the configured PostHog
API host to `connect-src` only; `script-src` stays `'self'`.

Supporting editor modules keep pure or focused behavior outside the page
component:

- `hooks/useStoryEditorPersistence.ts`: the thin composition facade and single
  optimistic `Story` state owner. It preserves the editor-facing action contract.
- `features/story-editor/persistence/useStoryPersistenceLifecycle.ts`: loading,
  save status and error recovery, live invalidation deferral, and stale-response
  tombstones. It receives the facade's story setter and owns no parallel Story.
- `features/story-editor/persistence/storyGraphPersistence.ts`: interaction,
  trigger, connection, and graph-decoration workflows. It reuses shared story
  operations and the existing mutation-result adapters.
- `features/story-editor/persistence/storyContextPersistence.ts`: location,
  character, typed-variable, and item mutation orchestration. It receives the
  facade's story setter and lifecycle save tracker instead of owning parallel state.
- `features/story-editor/persistence/storyPersistenceTypes.ts`: the small shared
  setter, merger, and save-tracker contracts shared by the collaborators.
- `features/story-editor/history/useStoryHistory.ts`: session-scoped history
  status loading and serialized undo/redo actions. Successful local authored
  saves mark undo as available through the existing persistence facade instead
  of reloading history after every Story revision; revisions not reported by a
  local save resynchronize availability after collaborative changes. Successful
  non-graph inverses reuse the lifecycle's canonical Story replacement path;
  position-only inverses apply their compact shared graph patch to the same
  parent-owned Story state. Both reuse lifecycle save-state reporting instead of
  owning parallel Story state.
- `features/story-editor/graph/useStoryConnectionController.ts`: transient React
  Flow connection gestures, empty-canvas parent/child placement, and the
  new-trigger versus existing-trigger choice. It delegates connection validity to
  `storyConnection.ts` and persistence to the existing graph actions.
- `features/story-editor/selection/useStoryEditorSelection.ts`: the single owner
  for transient inspector targets and rectangle-selection gestures. It resolves
  selected entities from the canonical Story and deliberately preserves context
  references only for interaction navigation that requires them.
- `features/story-editor/runtime/`: page composition root.
  `useStoryEditorBaseRuntime.ts` owns route, persistence, and local UI state and
  composes the React Flow canvas state from `graph/useStoryEditorCanvasState.ts`;
  `useStoryEditorRuntime.ts` composes the focused graph, comment,
  selection, and action controllers; `storyEditorPageModels.ts` builds the
  canvas and inspector view models from the loaded Story. React Flow imports stay
  in `graph/` (`react-flow-only-in-graph`).
- `features/story-editor/graph/`: canvas state, projections, pointer handling,
  layout, synchronization, canvas rendering, and canvas comment navigation.
- `features/story-editor/inspectors/StoryEditorInspector.tsx`: inspector and
  contextual comment composition; `StoryInspectorContent.tsx` renders the
  selected authoring or review target.
- `features/comments/`: editor comment projections, permissions, actions, and
  thread focus/target navigation reuse the existing comment state and
  persistence hooks.
- `features/story-editor/graph/useStoryEditorNodeDragHandlers.ts`: graph drag
  previews and persisted positions, including comment-pin reanchoring.
- `features/story-editor/graph/storyCommentPinNodes.ts`: canvas comment-pin
  projection from comment threads and drafts.
- `features/story-editor/inspectors/`: inspector layout and review target views.
- `features/story-editor/useStoryEditorEntityActions.ts`: context entity creation
  and local inspector updates using the existing persistence operations.
- `features/story-editor/navigation/StoryContextPanel.tsx`: context-panel rendering,
  search controls, entity sections, and group navigation, composed with the
  existing navigation, selection, and persistence actions.
- `features/story-editor/navigation/useStoryContextNavigation.ts`: context-panel
  visibility, section state, entity filters and categories, reference summaries,
  text occurrences, and previous/next interaction focus. It consumes the pure
  `storyNavigation.ts` projections and never copies authored entities into local
  state.
- `hooks/useStoryRealtime.ts`: authorized story SSE lifecycle, reconnect status,
  and short-burst invalidation coalescing shared by editor and Simulation Mode.
- `features/realtime/`: invalidation priority, API-not-found recognition, and
  editable-target detection shared by editor and Simulation Mode.
- `features/story/storyMutationResults.ts`: pure mutation metadata and entity
  adapters shared by persistence and Simulation Mode. Graph, character-stat,
  and leaf-item deletions return compact identifier/metadata contracts and reuse
  the same `packages/shared` cleanup operations on both sides; remaining
  complete-story legacy responses retain their caller-specific merge policy.
- `features/story/storyProjectionLoading.ts`: framework-light assembly of
  paginated context rows into the existing Story model, plus revision mismatch
  signaling shared by editor and player loaders.
- `storyGraph.ts`: projection from the domain story model to React Flow
  interaction nodes, trigger nodes, and trigger edges.
- `features/graph-decorations/`: focused projection, rendering, resizing, and
  inspector UI for authored frame and text decorations.
- `features/feedback/`: optional PostHog survey configuration, route-context
  normalization, event privacy filter, SDK isolation, and the global feedback
  control.
- `features/story-settings/`: tabbed Story-property and access configuration,
  including the reusable access-policy and collaborator-grant form.
- `storySelection.ts`: selected interaction and trigger lookup helpers.
- `storyConnection.ts`: canvas connection validation and created-trigger lookup.
- `storyTriggerInput.ts`: deletion planning for one trigger input link.
- `storyNavigation.ts`: interaction text occurrences, context-reference lookup,
  reusable context-list filtering/category projections, and compact reference
  counts consumed by context navigation for locations, characters, stat
  definitions, and item definitions.
- `components/InteractionInspector.tsx`: interaction content editing.
- `components/RichTextEditor.tsx` and `RichTextContent.tsx`: rich-body authoring
  and defense-in-depth sanitized rendering, including conditional body blocks
  projected from outgoing trigger availability.
- `components/TriggerInspector.tsx`: Trigger probability, timer, and owned OR
  condition-group editing.
- `components/InteractionNode.tsx`, `TriggerNode.tsx`, and `TriggerEdge.tsx`:
  React Flow rendering surfaces.

Supporting reader modules keep session and presentation responsibilities outside
the route component:

- `features/story-player/useReaderSessionState.ts`: the single React owner of the
  current `ReaderProgressState`. Loads, restarts, step backs, and live Simulation
  Mode refreshes use shared deterministic replay; choices apply the same shared
  operations incrementally. Journey-derived values are not maintained as
  parallel React states.
- `features/story-player/useReaderProgressPersistence.ts`: the ordered,
  authenticated save/delete queue and its presentation status. Simulation Mode
  never calls it.
- `features/story-player/storyPlayerPresentation.ts`: translated condition
  summaries and first-failure labels, including probability and timer failures.
  It consumes shared trigger diagnostics and
  does not evaluate narrative conditions independently.
- `features/story-player/storyRuntimeLoader.ts`: paginated runtime-context and
  current-option loading. It retains journey interactions, replaces stale option
  candidates per step, and chunks long saved journeys without owning narrative
  evaluation rules.
- `features/story-player/loadStoryPlayerRuntime.ts`: initial bootstrap,
  authorized progress lookup, runtime-context loading, and first-slice assembly.
- `features/story-player/runtime/useStoryPlayerLoading.ts`: initial request
  cancellation, retry/error state, and the loaded-route key. The route applies the
  loaded result to its one `Story` projection and replays the reader session.
- `features/story-player/runtime/useStoryPlayerRuntimeSlice.ts`: current-step
  option loading, request-key tracking, cancellation, and localized slice-load
  errors. `StoryPlayer` remains the owner of the mutable `Story` state and passes
  it to this hook for slice updates. The loader helper and slice hook both reuse
  `storyRuntimeLoader.ts` rather than duplicating its paging logic.
- `features/story-player/runtime/loadLatestRuntimeSliceForSession.ts`: repeats
  the realtime slice request if the reader journey changes while loading, so the
  caller applies a slice for the latest session.
- `features/story-player/runtime/useStoryPlayerRealtimeRefresh.ts`: owns refresh
  generations, latest-session requests, invalidation coalescing, and deferral
  while a Simulation edit or mutation is active. The route still applies the
  refreshed projection and handles access recovery.
- `features/story-player/navigation/useReaderNavigationGuards.ts`: per-step choice
  commit, stale-navigation version, and automatic-cycle guards. The page keeps
  transition eligibility, rendering checks, and choice selection.
- `features/story-player/navigation/restoreReaderSave.ts`: hydrates the saved
  journey's runtime slice and replays it through the existing session owner. The
  route applies the resulting Story projection, session, and progress write.
- `features/story-player/navigation/useAutomaticReaderTransitions.ts`: owns the
  queued opening choice and empty-body pass-through effects. It reuses the page's
  choice callback, navigation guards, and browser-side rich-text visibility
  projection.
- `features/story-player/navigation/useReaderChoiceNavigation.ts`: revalidates
  a selected choice at action time, prevents duplicate commits for one step, and
  advances/persists through the existing session and progress owners.
- `features/story-player/simulation/useSimulationAuthoringCommands.ts`: owns
  local interaction patches, current-content and option-title saves, option
  creation, and canonical reload after uncertain creation. Mutation status and
  retry behavior remain in `useSimulationMutationPersistence`; the route keeps
  the single mutable `Story` projection.
- `features/story-player/ChoiceTimerBar.tsx`: accessible CSS-driven countdown
  projection. The route schedules only expiration and focus synchronization,
  avoiding continuous whole-player rerenders.
- `features/story-player/components/PlayerChoices.tsx`: renders the already
  projected Reader and Simulation choices, timer bars, inline title editing,
  Simulation option creation action, and Reader ending state. Availability,
  navigation, and authoring mutations remain owned by the route and their
  existing feature modules.
- `features/story-player/components/PlayerScene.tsx`: renders the current
  location, story time, and present-character projection supplied by the route.
- `features/story-player/components/PlayerContextPanels.tsx`: renders the
  playable-character profile and stats, inventory, Simulation force-unavailable
  control, and encountered characters from the current Story and reader state.
- `features/story-player/components/PlayerToolbar.tsx`: renders mode, realtime,
  persistence, save, navigation, comment, and editor-exit controls while keeping
  their route-owned actions and dialog focus ref intact.

The web app may map a story into React Flow nodes and edges, but it must not
store story semantics as React Flow data. React Flow data is a projection of the
domain model.

Vite loads the editor and reader as separate route chunks. The story library and
application shell therefore do not download React Flow until an author opens the
editor. Route imports remain literal so Vite can analyze and split them
deterministically. Edit and reader links preload their corresponding chunk on
hover or keyboard focus so explicit navigation intent hides most of the added
route-loading latency.

The React Flow stylesheet is imported by the two graphical routes rather than
the application entry. Each route imports its local graph overrides after the
library stylesheet so custom handle positioning and hit-testing remain the last
word in the CSS cascade. Vite emits a production manifest, and every web build
checks its complete static import graph using compressed asset sizes. Production
JavaScript uses Terser minification to stay within the entry and route budgets. The
initial JavaScript and stylesheet budgets are 150 KiB and 24 KiB; incremental
Story Editor and Story Player assets are limited to 147.5 KiB and 95 KiB. The
editor budget includes about 1 KiB of release-build headroom for metadata-dependent
bundle changes; the cap remains enforced. Build variables change chunk hashes
and so shift compressed sizes by tens of bytes across chunks, so the CI Quality
build uses the same empty build variables as the production image and both
measure the same bundle. On 2026-11-18 the editor measured 143.5 KiB in that
configuration. On 2026-11-23, the local Node 24 build measured 146.1 KiB after
library-only link handling and icon paths were moved out of the shared editor
bundle; the supplied Node 26 CI run before that extraction measured 146.4 KiB.
The remaining synchronous `FieldHelpTooltip` code supports accessible editor
field descriptions on first keyboard focus. Deferring it would delay the help
text when an author focuses a field. A budget increase must state in this
section what grew and why the growth cannot load on demand. The editor preloads its click-creation
helper and ELK adapter during the existing idle preparation; create and organize
actions also load them on demand. The Story settings dialog loads when it
opens; the styles of its always-visible toolbar button load with the icon.
The interaction inspector loads when an interaction is selected. The contract
also fails if either route stops being a dynamic entry or becomes a static dependency of the application entry.

## Automated Architecture Checks

`npm run lint:architecture` analyzes only the three production source roots and
runs in CI. It rejects web-to-API and API-to-web imports, application imports
that bypass the `@paralleax/shared` facade, API controllers that import
repositories or persistence/database modules, and React Flow imports outside
the configured graph projection and presentation modules. The shared package
also uses ESLint to reject framework, browser, and HTTP dependencies. These
rules preserve the workspace ownership described above; they do not ban the
existing editor/player collaboration with shared web features.

The 2026-10-26 dependency graph contained 560 modules and 2,030 edges. Its only
known cycle was the email service and test outbox importing the email message
type from each other. That cycle was removed by moving the email contracts into
`email.types.ts`; the dependency baseline is now empty. New cycles, including
type-only cycles, fail the architecture check.

ESLint blocks cyclomatic and cognitive complexity above 10, nesting above 3,
more than 4 parameters, and functions longer than 50 nonblank/noncomment lines.
Source, tests, scripts and configurations receive these guards. Dedicated
lint-only TypeScript projects extend selective typed safety rules to tests.
The initial strict-rule migration records 4,404 historical findings across 387
tracked files. The 2026-10-25 threshold-20 measurements remain historical in
ADR-039 and the backlog, rather than describing current configuration.

Native ESLint/Stylelint suppressions still count per file and rule by explicit
author choice. Count increases and new baseline entries fail unless a reviewed
transition records exact previous/new digests and rationale. Equal-count
replacements and worsening an existing violation can still pass; changed-code
review is essential. Dependency Cruiser uses an exact dependency baseline and
now errors on stale entries. Stylelint checks stale counts across all source CSS.

`npm run lint` includes ESLint, CSS, the production clone gate and baseline-growth
checks. `npm run lint:baseline:prune` shrinks all baselines without adding new
violations. Review the diff; no generation runs in CI. Git comparison uses the
PR base or previous push commit, with `HEAD` as the local default. Run
`npm run lint:baseline -- <ref>` for an explicit local comparison.

jscpd 4.3 detects production clones of at least 100 tokens and 10 lines. A small
JSON-report adapter identifies clones by content and file pair, preserving line
movement and rejecting stale/new entries. Tests remain outside the clone corpus,
and broad semantic duplication remains a review concern. File limits include
the large editor/reader orchestrators, with scanned-file coverage checked.

The dependency map and the audit exceptions are summarized in
[`architecture-map-ai.md`](architecture-map-ai.md). The tool and baseline
decisions are recorded in [ADR-039](decisions/ADR-039-automated-architecture-guardrails.md)
and [ADR-041](decisions/ADR-041-strict-quality-gates-and-native-baselines.md).
Commands, counts and limitations are in the [quality audit](audits/2026-10-26-quality-gates.md).

## React Flow Boundary

React Flow is currently a good fit for the editor because Paralleax needs custom
interaction nodes, graph edges, dragging, zooming, panning, and connection
gestures. These needs match React Flow's native primitives without forcing the
narrative model into a UI-specific shape.

Canvas panning uses the middle mouse button directly, or the primary button while
the Space key is held. Primary dragging remains available for authored graph
elements and does not pan an empty canvas by itself. This is web interaction
configuration only and is never persisted in the story model.

The important boundary is that React Flow must remain a canvas interaction and
rendering layer. Stories, interactions, triggers, and reader rules must stay in
the Paralleax domain model and shared packages. The application may map domain
objects to React Flow nodes and edges, but it should not store stories as React
Flow data.

The graph is therefore a representation of the narrative model, not the product
itself. Other surfaces, such as simulation, navigation, filtering, review, or a
future reader platform, must be able to use the same story model without
duplicating it.

### Planned Workbench projection direction

The next product direction extends this boundary rather than replacing it. Future
Structure, Character, Location, Time, State, Group, and dependency views should
reuse one generic Workbench query/projection layer over the canonical Story. A
projection should return stable domain identifiers classified as focused,
contextual, or background, plus lightweight logic markers and optional layout
hints. React Flow remains the renderer for graph-shaped projections and never
becomes the query model or persistence source.

An Interaction has at most one direct neutral Group. Creating or updating a
Group transfers its assigned Interactions through shared operations, and the web
applies the same operation to compact mutation results. Transfers form one
reversible authored mutation across all affected Groups. A deferred unique
constraint on `(story_id, interaction_id)` enforces direct membership at commit;
migration `202610190043` retains the first persisted Group for legacy duplicates,
regardless of nesting depth. Group membership
is authored organization metadata, not a consequence of canvas overlap and not a
reader rule. Groups support one optional same-Story parent through a deferred
composite foreign key; shared validation rejects cycles, including history replay.
Group mutations reuse Story authorization, history and invalidation. Per-author
collapse, visibility, and combined-filter state must not
be inserted into the canonical Story until an ADR establishes their ownership and
collaboration semantics. Separate `CharacterView`, `LocationView`, `StateView`,
and `TimeView` implementations with duplicated filtering rules are explicitly not
the intended architecture. See [Workbench product direction](workbench.md).

Group tree moves extend that same mutation with a destination sibling, changing
parent and `Story.groups` order atomically. Existing `sort_order` persistence and
entity-order history deltas retain both across reload and Undo/Redo. The compact
response projects committed order without a drag-specific canonical store. The
web loads the tree and its `@dnd-kit/core` mechanics only for Stories containing
Groups; empty Stories keep the lightweight navigation state. See
[ADR-037](decisions/ADR-037-group-tree-authoring.md).

Current trigger rendering is a projection: a linked trigger is shown as a small
React Flow trigger node between its input interactions and its output
interaction. Each input edge connects an interaction to that trigger node, and
the trigger node connects to the output interaction. Root triggers remain markers
on the interaction itself. The underlying domain model still owns trigger
semantics; React Flow nodes only make the relationships easier to manipulate.

While an interaction is dragged, `StoryEditor` leaves the canonical Story and
the complete React Flow projection unchanged. A focused graph helper replaces
only connected trigger nodes whose positions actually change; the dragged
interaction and React Flow then keep their existing node identities. Automatic
markers use their transient geometric midpoint. A marker with a saved position
follows the displacement of that midpoint through a distance-sensitive elastic
ratio: nearby markers follow more closely, while deliberately distant markers
retain more of their manual placement. Connected edge handles are projected from
the same transient positions so their routing matches the canonical projection
before the mouse is released. Unrelated nodes and edges keep their existing
references. When the drag ends, the final interaction position and any adjusted
saved trigger positions are optimistically persisted; automatic placement is not
converted into authored trigger positions.

React Flow mounts only nodes and edges intersecting the current viewport. For a
Story of at most 250 interactions the initial viewport still fits the complete
graph; above that threshold it opens around at most eight root interactions, or
the first interaction when no root exists. Search, context-reference navigation,
explicit organization, and click-created interaction actions can still focus any
projected node. A newly created root, child, or parent is selected and brought
into view. This limits the initial DOM without removing graph data from the
staged Story projection.

When selection, search emphasis, comments, or a targeted mutation rebuilds the
projection, the editor structurally reconciles it with the current React Flow
state. Unchanged nodes and edges keep their object identity, and changed nodes
keep transient measurements. This prevents an inspector selection or context
entity creation from invalidating every card and edge while leaving the domain
Story as the sole canonical state.

The initial staged load is scheduled on the next browser task and cancelled if
the mounting effect is immediately cleaned up. React Strict Mode can therefore
replay the development effect without issuing the complete paginated projection
twice; explicit retry and realtime refresh still start fresh loads.

Graph decorations cross the same boundary as authored graph positions but do not
carry narrative meaning. The shared `GraphDecoration` union and pure update/delete
operations are framework-independent; the API persists them in the relational
`graph_decorations` table; and the web app projects them as React Flow nodes with
a negative layer beneath interactions and trigger markers. Frame dimensions are
saved when React Flow resizing ends. React Flow node data remains a projection,
not the persistence source of truth.

A warning sign would be changing trigger semantics only to match React Flow
constraints. In that case, the integration should be revisited before the UI
starts shaping the engine.

## Runtime Flows

### Loading a Story in the Editor

1. `StoryEditor` reads the story id from the route.
2. `useStoryEditorPersistence` calls the API client in `apps/web/src/api.ts`.
3. `StoriesController` delegates the request to `StoriesService`.
4. The facade delegates the authorized read to `StoryMetadataService`, which
   reads the story from `StoriesRepository`.
5. Before returning the story, the service normalizes missing interaction
   positions with `ensureStoryInteractionPositions`.
6. The web app stores the returned domain story in React state.
7. `storyGraph.ts` maps the story into React Flow nodes and edges for rendering.

The loaded state remains a domain `Story`. React Flow nodes and edges are
recomputed projections.

### Editing Story Content

1. The user edits an interaction title, body, or position in the editor.
2. `useStoryEditorPersistence` and its focused persistence collaborators apply
   an optimistic local update through shared story operations and adapters.
3. The hook sends the API request.
4. `StoriesService` delegates graph writes to `StoryGraphService`, which applies
   them through the shared `StoryMutationService` coordinator and repository.
5. The API returns the saved interaction and story mutation metadata.
6. The hook applies that entity to the current local story without replacing
   unrelated interactions or trigger structures.

Story-level and delete responses still use `mergeServerStory`. Entity-scoped
responses avoid carrying unrelated stale graph state in the first place. When
adding or changing editor persistence behavior, keep both entity application and
stale story merge regressions covered. A complete response or realtime projection
whose revision is older than the same Story already held by the editor is ignored;
transport completion order must never roll canonical client state backward.

React Flow renders only visible graph elements. Click-created interactions are
selected immediately, but viewport focus waits until node reconciliation has
registered the new id so an off-screen virtualized node can be brought into view.

Every revisioned mutation also appends its shared reversible delta inside the
same repository transaction. `GET /stories/:storyId/history` returns recent
event summaries and the current author's undo/redo availability. Undo and redo
apply inverse events on the server. General changes return the complete already
validated authoritative Story. Position-only changes return the shared minimal
interaction/Trigger position patch plus revision metadata, which the editor
applies without replacing untouched entities. Entity-array delta construction
and application build id/placement indexes once, so a graph-wide position change
remains linear in the number of interactions and triggers. Recent entries and
undo/redo availability share one history read query after the repository's
access check. A position-only delta persists all existing interaction positions
and all existing Trigger positions through at most two JSON-backed bulk updates.
Undo and redo store the directly inverted source delta, avoiding both a complete
second diff and a second relational assembly. Deltas compare exactly with the
assembled Story, so an authored mutation records its history event as the
difference between the Story read before and after the write: the read-back
form omits empty optional values that the mutation may have set, such as an
empty image URL, a false playable flag, or a missing Interaction location, and
every read path projects a stored Interaction without a location without
`locationId`. Events recorded before then can hold those values;
`story-history-compatibility.ts` reads them as absent when it loads an undo or
redo candidate, without rewriting the persisted events. The editor ignores initial SSE readiness and change events whose revision is already local, preventing a second
full Story reload after its own inverse. Graph projection indexes interactions by
id once per immutable Story object so trigger placement and edge routing remain
linear instead of repeatedly scanning every interaction. After a successful local
graph-position save, the editor retains a bounded pair of forward/inverse patches.
Undo and redo apply the matching patch to the parent-owned Story state before the
HTTP response, then reconcile it with the durable response. A different local or
remote revision invalidates this cache; a failed reversal rolls the projection
back and reloads the authoritative Story. The cache changes perceived latency
only and never replaces server-side event selection, precondition checks, or
persistence.

Interaction bodies are HTML. The API sanitizes them before persistence with a
strict element, attribute, protocol, and iframe-host allowlist. The web renderer
sanitizes the stored HTML again before using `dangerouslySetInnerHTML`.
Structured conditional blocks persist their own condition groups in allowed
data attributes. Legacy target-based blocks persist a target interaction id;
`StoryPlayer` derives their connection availability and diagnostics from the
current story graph instead of persisting duplicate route rules.

### Editing Trigger Links

Trigger link behavior crosses the graph projection and the domain model, so it is
split deliberately:

- `storyGraph.ts` decides how triggers appear as trigger nodes and edges.
- `storyGraphElkLayout.ts` is the canonical automatic-layout adapter. It asks ELK
  for deterministic, cycle-tolerant vertical placement and routed edges for the
  complete graph or an explicit target list.
- `storyGraphLayout.ts` owns the engine-independent scope projection shared by
  ELK and the explicitly named historic fallback. The fallback remains covered
  for comparison and emergency reuse. The canonical adapter invokes it for an
  exceptionally large projection that would exceed ELK's safe synchronous budget,
  or when ELK still exhausts the JavaScript call stack; other ELK failures remain
  visible to the author.
- `storyGraphCreationLayout.ts` projects a temporary interaction and its linked
  trigger, then asks the scoped layout for their creation position. Click-based
  root, child, parent, and Simulation Mode option creation use this projection;
  the editor preloads it during idle preparation and requests it on demand, and
  it retains its deterministic fallback if the ELK adapter or layout fails. If
  the deferred helper cannot load, creation actions use their shared placement
  defaults. Connection drops keep their explicit pointer-derived position.
- `storyConnection.ts` validates whether a graph connection can become a
  Trigger input. Shared validation rejects a directed source → target pair
  already owned by another Trigger, and the API repeats the check inside the
  serialized Story mutation. Historical conflicts remain loadable and removable.
  This is an application policy, not a database constraint.
- `storyTriggerInput.ts` decides the local mutation plan for deleting one input
  link.
- `useStoryEditorPersistence` performs optimistic updates and API writes.
- `packages/shared` owns the actual trigger mutation and cleanup rules.

A linked graph edge represents one trigger input. Several graph edges may point
to the same trigger marker when one trigger has several inputs. Each Trigger has
its own marker even when another Trigger has the exact same input set. This
preserves independent probability gates, selection, and comments in the graph
projection.

Linked trigger markers are draggable. Their optional saved position belongs to
the authored graph projection, is persisted on its Trigger,
and has no reader semantics. Triggers without a saved position retain the stable
automatic placement derived from their inputs and output interaction. Root
trigger markers remain attached to their interaction cards. Moving a connected
interaction can elastically adjust an existing saved marker position, using the
automatic midpoint movement as its reference without discarding the author's
manual offset.

Automatic layout persists only the interaction and linked-trigger positions it
changes. A complete layout includes disconnected components and reserves separate
layers for trigger markers; a scoped layout treats non-target graph nodes as fixed
anchors and obstacles. The web projection supplies each rendered interaction's
measured dimensions so variable-height cards remain separated; base card dimensions
are used until React Flow has measured a card. Decorations and comment pins are
excluded. Layer sweeps retain the ordering with the fewest measured edge crossings,
then use total normalized horizontal connection span as a deterministic tie-breaker.
An adjacent-transposition pass then tests local option inversions that the median
sweeps can miss, accepting only lexicographic improvements to those same metrics.
Within that order, a bottom-up horizontal pass aligns each trigger with its output
interaction and centers each parent interaction on the median of its successor
triggers. This preserves option bundles instead of centering every layer as an
independent compact row.
Edges sharing a vertical interval receive distinct routing lanes immediately above
or below their trigger row so horizontal segments do not pass through unrelated
trigger markers. Edges always
leave an interaction from its bottom-center routing handle and enter an interaction
through its top-center routing handle. Trigger markers are approached vertically
when their endpoints are on different rows.

The focused Story Editor connection controller maps a drop on an interaction's
input `+` directly to the existing new-Trigger persistence action. Dropping on a
trigger marker remains the explicit shortcut for extending that Trigger; no
connection-choice dialog is needed.

Every editor mutation passes through the persistence hook's save tracker. The
toolbar exposes saving, saved, and failed states. A failed mutation leaves a
visible error with an action that reloads the persisted story, which also
recovers from optimistic local state that the server did not accept. Concurrent
mutations form one pending batch: the tracker reports saved only after every
request completes, and any failure in that batch remains visible even if a later
request succeeded first.

Story writes, imports, and history reversals validate configurable aggregate
quotas on the in-memory Story already assembled for the operation, before any
relational write. The defaults are 2,000 Interactions, 8,000 Triggers, 1,000
Characters, 1,000 Locations, 2,000 stat definitions, 8,000 stat assignments,
2,000 item definitions, 10,000 exact item instances, 1,000 Groups, 2,000 graph
decorations, and 32 MiB of authored Story JSON encoded as UTF-8. The serialized
size excludes response-only owner and capability projections. Each default can
be overridden by `PARALLEAX_STORY_QUOTA_<UPPER_SNAKE_CASE_RESOURCE>` using a
positive integer; the byte limit is `PARALLEAX_STORY_QUOTA_SERIALIZED_BYTES`.
Exceeding a quota returns HTTP 422 with `STORY_QUOTA_EXCEEDED` and the resource,
limit, current, and attempted measurements. A preexisting Story above a limit
may keep or reduce that resource, but cannot increase it. The existing per-body
and HTTP request limits remain independent.

The web entry uses `createBrowserRouter` and `RouterProvider`; the existing
component routes, authentication decisions, Story projection loading, and lazy
editor/player imports remain in place. While an editor save or reader/simulation
save is pending or failed, `usePendingSaveGuard` uses the data router's
`useBlocker` for internal links, code navigation, and browser back/forward. An
accessible shared dialog lets the user stay or leave. The guard also retains
`beforeunload` for browser reload, closing, and external navigation. Editor URL
query changes do not discard its Story; player changes to the requested mode or
simulation start interaction do reload the runtime session and are guarded.
The initial JavaScript budget is 150 KiB compressed to account for the data
router's history-blocking code; the editor and player remain lazy entries.

### Running the Reader

The player reader and Simulation Mode both rely on shared reader helpers.

- `StoryPlayer` calls `getAvailableInteractions` to list playable choices.
- Simulation Mode can call `getInputReachableInteractions` to show interactions
  whose input rule matches even when conditions block them.
- Simulation Mode can call `getTriggerConditionFailures` to explain why an
  interaction is not currently available.

Reader semantics are documented in [Reader semantics](reader-semantics.md). Any
change to these helpers should update that document and the shared tests in the
same change.

### Creating Demo Data

An administrator can request the local demo catalog from the story library. The
API enforces the administrator role before calling `createDemoStories` from
`packages/shared`, storing all five generated stories atomically through
`StoriesRepository`, and returning them to the web app. Hiding the action for
ordinary users is only an interface adaptation and is not the authorization
boundary.

The ordered catalog progresses from unconditional paths to visited-interaction
conditions, Story-owned variables, character stats with flat items, and a nested
body/equipment item tree with per-instance stats. Demo data stays deterministic
apart from generated globally unique ids. It is used for manual exploration and
as a stable source of regression-friendly sample structures.

## Where To Put New Code

- Put reusable model behavior in `packages/shared`.
- Put React component state, rendering, and browser-only behavior in `apps/web`.
- Put API route handling, request/response boundaries, and PostgreSQL storage
  access in `apps/api`.
- Put pure editor projection helpers near the editor in `apps/web/src` when they
  exist only to support React Flow or inspector behavior.
- Add tests close to the behavior: shared Vitest tests for domain rules, API
  Jest/Supertest tests for endpoints, web Vitest/Testing Library tests for UI
  behavior, and Playwright tests for critical editor flows.

Before adding a new concept, check [MVP scope](mvp.md), [Domain model](domain-model.md),
and [Non-goals](non-goals.md). Locations, characters, typed stored variables,
and player save persistence are implemented context/runtime verticals; calculated
calculated variables and AI-driven runtime behavior remain outside the narrative model.

## Storage

Authored stories are persisted in PostgreSQL during the MVP.

Deployment, progressive loading, normalization signals, and operational growth
are documented separately in [Hosting and scale](hosting-and-scale.md).

The API accesses storage through `StoriesRepository` instead of coupling
application services to SQL calls. `StoriesService` only preserves the
controller-facing contract; focused services own application orchestration,
while shared story operations own trigger cleanup, normalization, reader rules,
and merge semantics.

The current PostgreSQL schema stores Story, Location, Character, reusable typed
Stat Definition (including its hourly change rate), owner-bound Stat Assignment,
Item Definition, story-local Item Instance, Interaction, Interaction Stat Effect, Trigger, trigger
input, and Graph Decoration state in
relational tables. Interaction-to-location, interaction-character, and stat
effect references use same-story composite foreign keys. Time-based stat changes
are calculated in the shared engine from interaction durations rather than
stored as runtime events. Ordered typed trigger conditions are
stored as JSONB on their owning trigger and their references are validated by
the application service. Story-local start time and interaction durations are
relational fields; temporal alternatives remain typed trigger-condition JSONB.
Stat definitions and assignments are relational and constrained to one Story.
Their JSONB values preserve the declared scalar type; owner-shape checks
distinguish Story, character, location, and item-definition assignments. Exact
item-instance stat targets and all other same-story references are validated before
transactional persistence. The writer compares the normalized assignment projection
before replacing those rows, so an unrelated interaction move or text edit does not
rewrite definitions, assignments, or effects. Character characteristics and item
stats are projections of this same stat model, not separate tables or runtime paths.
Reader-progress JSON contains the replayed non-item and per-instance stat values.
Context entity categories and image references use relational text columns.
Categories are organizational metadata only. Image binaries and their upload
lifecycle are not stored by the application.

`item_instances` is now the persistence source of truth for exact authored
items. A root belongs to a character or location; nested instances use typed
parent/child relationships in `item_instance_relationships`. The API projects
each root and its descendants through `Character.items` or `Location.items`.

The former `character_items` data remains archived as
`character_items_legacy` for parity and rollback inspection; repositories and
new writes no longer use it. Transfers are diffed globally by instance id so
moving a subtree between characters, locations, or item containers does not
delete its instances or cascade its exact effects. Reader state reconstructs
inventories and recursive relationships deterministically.
The repository reconstructs
the existing domain `Story`, so persistence normalization does not leak into the
shared engine or the HTTP contract. JSON remains a future versioned import/export
format rather than the database source of truth.

Review discussions use `story_comment_threads` and `story_comment_messages`.
Their JSONB anchor is validated against the current same-story target by the
application service; it is not inserted into `Story` or React Flow's canonical
data. The web editor projects canvas anchors as comment nodes and entity/text
anchors through one inspector-integrated comment list and one translucent
contextual rail. Entity badges on graph and context-list entries open that rail
explicitly; text anchors reuse the same threads through field-local
title/body/name/description markers. The rail keeps discussions visible together
and treats the selected thread only as reply-editor state, so a blur can collapse
the reply without closing its context. The global list is nested in the standard
inspector pane, while explicit grid areas keep navigation, canvas, and inspector
ordering stable. At the narrow breakpoint, navigation and inspector panes overlay
a single full-width canvas column, including every contextual-comment layout
variant. The Inspector width is transient editor state: its vertical separator
supports pointer dragging and keyboard resizing, and maximize spans the graph
area while leaving the navigation column available. The global list is one
inspector mode rather than a competing panel:
the shared editor selection entry points close it before projecting an element
inspector. Moving a canvas post-it calls the existing
thread-anchor update and reprojects its returned position; a failed mutation
restores the prior anchor rather than retaining an unsaved graph coordinate.
Thread deletion is recoverable: PostgreSQL retains the thread and messages with
deletion metadata, normal list requests exclude them, and an explicit authorized
projection feeds the global deleted-discussion view. Only the thread author or a
Story manager may delete or restore the discussion. An authorized signed-in
player requests the same resource but projects only active threads on the current
interaction; anonymous public reading never requests or renders it.

Authenticated editor and authorized reader clients keep one Server-Sent Events
connection to the story's comment event endpoint. Successful thread mutations
publish a story-local invalidation containing only the thread id, mutation type,
and timestamp. Clients then reload the authorized HTTP projection, so SSE never
becomes a second source of comment data or a way around object-level authorization.
A heartbeat keeps the connection alive through the production reverse proxy, and
the browser reconnects automatically before reloading to recover events missed
while disconnected.

The current story and comment event brokers are process-local. A deployment with
several API replicas must add a shared fan-out transport, such as PostgreSQL
`LISTEN`/`NOTIFY`, before it can guarantee that clients connected to different
replicas receive the same invalidation immediately.

Schema changes must always go through migrations. Do not create, alter, or drop
tables from repositories or services. Add a new migration to the migration list,
make it forward-only, and keep any required data transformation in that migration
so deployed data evolves predictably.

Run migrations as a separate deployment step with `npm run migrate`. Production
starts use `npm run migrate:prod -w @paralleax/api` against the already-built
API bundle. A failed migration must prevent the API deployment from becoming
ready.

Historical JSON stories are converted into relational rows in place. The
conversion preserves their disabled legacy owner until an administrator assigns
them to a real account. Migration tests prohibit wholesale story deletion and
exercise the complete legacy-to-current path against PostgreSQL.

## Styling

The web app uses plain CSS with shared custom properties for colors and elevation.
`apps/web/src/styles.css` owns the token foundation, base controls, application
shell, generic pages, and story-list rules. Feature styles live beside editor,
inspector, graph, review-comment, reader, and Simulation Mode code, while
`responsive.css` contains the final cross-feature media overrides.

Product dialogs render through `apps/web/src/components/ModalPortal.tsx` into a
shared body-level layer. `modalDialogIsolation.ts` makes the other body roots
inert, locks page scrolling, keeps focus within the active dialog, and restores
the opening control when it closes. Nested dialogs share the same layer and
restore the underlying dialog as the active surface. `modalDialogKeyboard.ts`
owns Tab wrapping and Escape handling; feature styles continue to own each
dialog's appearance. The shared `--z-modal` token places the portal above the
application shell without relying on feature stacking contexts.

`main.tsx` imports these sheets in their deliberate cascade order. Inspector
layout and inspector controls remain two files around the review-comment sheet
because those rule groups were separated in the original cascade; regrouping
them would be a presentation change rather than a module extraction.

Tailwind CSS is a candidate to evaluate once the UI surface justifies a
design-system decision. React Flow-specific styles, such as node handles and
trigger markers, remain in dedicated graph CSS because they target third-party
classes directly.

## Tests and CI

- API: Jest and Supertest, in two layers with no parallel repository
  implementation:
  - HTTP boundary specs (`stories.http.spec.ts`) cover validation, body limits,
    rate limiting, and error mapping. They boot the full Nest application with a
    per-spec repository stub that answers only what each request needs, so any
    unexpected storage call fails the request. They need no database.
  - API e2e specs (`stories.e2e.spec.ts`, `comments.e2e.spec.ts`) exercise
    behavior that depends on persistence (access, history, concurrency,
    pagination, quotas) through the real repositories on the dedicated
    PostgreSQL test database. Each test starts from emptied tables with the
    accounts that the mocked `AuthService` authenticates.
    The former in-memory `StoriesRepository` fake was removed because e2e specs
    verified it rather than the SQL.
- PostgreSQL integration: Jest against PostgreSQL 17 (backup/restore also on 18), including persistence
  across repository instances and concurrent row mutation coverage. Specs that
  need PostgreSQL are skipped when `POSTGRES_TEST_DATABASE_URL` is unset, and
  destructive setup refuses a database whose name does not end with `_test`.
- Web: Vitest and Testing Library.
- Shared: Vitest for narrative rules and pure story operations.
- Functional UI: fast Playwright suites with controlled API responses.
- Accessibility: strict Axe WCAG A/AA checks cover representative loaded states
  of the Story library, editor, and reader, including creation, import, and save
  dialogs. `ModalPortal` tests cover background isolation, nested dialogs,
  late-added body portals, scroll restoration, focus containment, and opener
  restoration. Browser flows verify pointer hit-testing, Tab/Shift+Tab, Escape,
  and restoration to the opening control where one exists.
- Alpha acceptance: a small sequential Playwright suite against the real API and
  PostgreSQL. Core flows do not intercept Paralleax endpoints; the explicit
  transport-reordering case holds and forwards a real API response without
  fabricating its payload. The project can start a local stack or target a
  separately configured test stack through `PARALLEAX_ACCEPTANCE_BASE_URL`. A shared test-only
  harness owns registration, Story creation, mutation response checks, and common
  editor/access interactions without replacing the production HTTP boundary. The
  locally started acceptance stack enables an in-memory email outbox only under
  `NODE_ENV=test`; an external acceptance target must enable the same test-only
  outbox. Automated acceptance continues to exercise the normal verification
  link and account-action endpoint.
  Isolated browser contexts exercise account-specific permissions, live
  collaboration, and the anchored reader-to-author review loop without sharing
  authentication state. Small ChoiceScript and QSP `locations` fixtures also
  cross the production import endpoints before their generated graph and one
  Simulation path are inspected. A gated large-Story case uses the same boundary
  and logs structured browser timings; it and the PostgreSQL stress suite run on
  the weekly/manual stress lane rather than every push.
- Browser performance: a separate 600-interaction Playwright fixture runs against
  instant controlled API projections in both development and production builds.
  It isolates browser work by recording first-card and ready times, mounted
  node/edge counts, selection, drag, location/character creation, projection
  request count, response bytes, and per-operation React commit/rendered-fiber
  counts from a test-only DevTools hook. Each operation boundary waits for a
  short commit-free window so late loading work and viewport animations are not
  attributed to the following action. The weekly/manual stress lane records
  three samples per build with explicit per-sample budgets and retains every
  structured measurement as a JSON test attachment.
- Coverage: Jest coverage for the API, Vitest V8 coverage for shared and the web app,
  with per-workspace thresholds enforced by the coverage commands. API coverage
  runs in the PostgreSQL CI job because the API e2e specs need the database.
- Bundle contract: the production web build checks the Vite manifest, dynamic
  route boundaries, and compressed initial/editor/player budgets.
- Code style: ESLint with zero-warning enforcement, Stylelint on
  `apps/web/src/**/*.css`, and Prettier. The Stylelint glob covers all current
  web source stylesheets, including feature, graph, Simulation, and prototype
  styles, while excluding dependencies and generated/build output by scope.
  `styles.css` is the cross-file reference for global CSS tokens; component
  custom properties remain declared beside their use.
- Architecture: dependency-cruiser workspace and cycle checks via
  `npm run lint:architecture`, plus ESLint complexity and shared-layer rules.
- GitHub Actions: lint, formatting, affected-workspace builds and coverage,
  PostgreSQL 17 integration, Playwright, production dependency audit, and
  production image validation through the event and change policy below.

### GitHub Actions validation policy

`CI` runs for pull requests targeting `dev` or `main` and for pushes to those
branches. Feature-branch pushes do not start a second workflow beside the pull
request run. Newly created tags matching `x.y.z` also run the exhaustive
validation lane; only after every required check succeeds does the release job
publish API/web images and deploy their immutable digests to the Railway alpha.
The workflow does not use top-level path filters, so the stable `Quality` check
remains present for documentation-only and workflow-only pull requests. An
event-specific concurrency group cancels stale runs for the same pull request
or branch without letting a scheduled run cancel a branch push.

| Previous behavior                                                                 | Current behavior                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Every push on every branch and every pull request ran the full five-job workflow. | Pull requests to `dev`/`main` run once per update; branch pushes are limited to `dev`/`main`.                                                                                                                                                                                                    |
| Railway's connected `main` branch deployed directly on pushes.                    | GitHub Actions releases only newly created `x.y.z` tags after exhaustive CI; it publishes and deploys API then web by digest and runs the deployment smoke check.                                                                                                                                |
| Every run collected coverage and built both production images.                    | Code changes build `shared` plus the affected workspace(s) and collect their coverage. Production images build for Docker, production Compose, deployment, or dependency-manifest changes.                                                                                                       |
| PostgreSQL integration and backup restoration ran for unrelated changes.          | API/shared/dependency changes run PostgreSQL integration and migration tests. Backup restoration runs for its scripts and in the exhaustive lane.                                                                                                                                                |
| E2E, real-stack acceptance, and stress checks ran together on each event.         | Web/shared/dependency changes run browser E2E. Real-stack acceptance runs for relevant pull requests and pushes to `dev`/`main`, failing fast (30 s actions, 90 s tests, stop after three failures); full acceptance, stress, and performance checks run for version tags, weekly, and manually. |
| Production dependency audit ran on each workflow run.                             | The production audit runs when dependency manifests change and in the exhaustive lane.                                                                                                                                                                                                           |

The `Quality` job always checks formatting. Application or tooling changes also
run the strict lint and architecture gates; tooling changes run the
operational-script tests. Workflow changes run `actionlint`. Application changes
use targeted workspace `build` commands as TypeScript and production-build
checks instead of running `typecheck` and `build` separately. Coverage thresholds remain
enforced for `shared` and each affected application workspace; dependency
changes and the weekly/manual lane cover all workspaces. The PostgreSQL
integration job includes migration tests; the separate backup-restore check
does not run for every API source change. `setup-node` retains the npm package
cache, although each isolated job still runs `npm ci`. Browser setup is shared by
E2E and acceptance in a run. Their installs took 24 sec and 31 sec in the
measured run, so Playwright's browser cache is not persisted; its storage and
maintenance do not justify that short saving.

Railway's native branch auto-deploy must be disabled for the alpha API and web
services. The release job changes each service source to the published GHCR
digest and waits for Railway success, keeping the API migration and healthcheck
before web deployment. The workflow links both GHCR packages to the public
repository and verifies anonymous pulls before deployment; public packages need
no Railway registry credentials. The alpha deployment runbook documents the
one-time visibility check.

Railway service settings are authored in `.railway/railway.ts` as the named
`paralleax-apps` partial. It manages only `@paralleax/api` and `@paralleax/web`;
the Postgres service and its persistent volume remain outside IaC ownership.
This is a deliberate lifecycle boundary: GitHub Actions controls the app source
digests during tagged releases, while the database and its data are not part of
this app release configuration. The IaC services omit `source`, so applying
build and deploy settings cannot switch a service back to its GitHub branch.
The current app variables are declared with `preserve()` so Railway keeps their
values, including secrets, without storing them in source. Keep those preserved
names in sync when service variables change. The existing private network
endpoints and custom web domain are retained in the partial, while generated
Railway domains stay provider-managed. Review `railway config plan` before
applying and reject any change outside the two application services.

The weekly schedule runs Monday at 04:00 UTC. Manual dispatch runs the same
exhaustive lane: all workspace coverage and builds, PostgreSQL integration and
stress, backup restoration, E2E and performance samples, real-stack acceptance
including the large-Story case, production dependency audit, and both production
image builds. The two Docker targets reuse their common local BuildKit layers;
no remote Docker cache is maintained.

#### Measured baseline and expected change

The latest successful main-branch run inspected (2026-10-28, run 328) took
7 min 14 sec elapsed. Its five job durations summed to about 20 min 37 sec:
Quality 7 min 10 sec, production images 4 min 55 sec, PostgreSQL 1 min 14 sec,
E2E 3 min 29 sec, and acceptance 3 min 49 sec. The Actions timing endpoint did
not provide usable billable totals, so these are job elapsed times, not a claim
about rounded invoice minutes.

The expected range for an ordinary single-workspace PR is 6–9 cumulative job
minutes; a change spanning both applications and shared code can exceed that
range. This is an estimate based on the measured baseline and selective jobs,
not a measured post-change result. Several comparable runs are needed to confirm
the target or the monthly savings. The principal expected savings are removing
feature-branch push duplicates and skipping unrelated Docker, database, browser,
and acceptance jobs.

One scheduled run on 2026-11-02 had 12 acceptance tests pass and the large-Story
case fail twice because the expected QSP compatibility dialog was absent. The
failure remains visible in the weekly/manual lane with traces and screenshots;
one observation is not enough to classify it as intermittent or to change its
retry policy.

At this audit, GitHub reports `main` as unprotected with no required status
checks. `Quality` is kept stable for a future required check, but GitHub branch
protection must be enabled separately before merge blocking can be relied on.

## Verification Commands

Use the narrowest relevant command while developing, then run the broader checks
before finishing a behavior change.

```bash
npm run test -w @paralleax/shared
npm run test -w @paralleax/api
npm run test -w @paralleax/web
npm run test:e2e -w @paralleax/web
npm run test:performance -w @paralleax/web
npm run test:acceptance -w @paralleax/web
RUN_LARGE_STORY_ACCEPTANCE=true npm run test:acceptance -w @paralleax/web -- large-story.scheduled.spec.ts
npm run typecheck
npm run coverage
npm run build
```

Documentation-only changes do not require the full test suite unless they also
change implementation semantics. They should still keep links and terminology
aligned with `docs/README.md`, `docs/domain-invariants.md`, and `CHANGELOG.md`.
