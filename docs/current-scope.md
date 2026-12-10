# Current Scope

This page describes the implemented product baseline that agents should assume today.
It exists because older MVP and roadmap documents contain historical sequencing that
no longer matches the current repository.

## Implemented baseline

Paralleax currently includes:

- Interaction presentation follows one order across the graph, Inspector,
  Simulation, and Reader: option label, location and cast, narrative content,
  then effects where the view supports them. Graph cards stay compact. The
  Inspector shows readable values first and opens existing editors on request;
  its outgoing-options list is derived from Trigger links and lists each
  destination once. Adding an Inspector option uses canonical child Interaction
  and Trigger creation.
- Reader displays the current Interaction option label above its scene context
  and narrative. Simulation shares that presentation, adds current effects and
  author diagnostics, and keeps unavailable conditional text visible with its
  reason. Reader continues to hide effects, author tools, and unavailable
  conditional text.
- An optional first-Story authoring guide: a non-modal floating four-step card
  for graph exploration, scene writing, branching, and Simulation. It does not
  change page layout and outlines the new-Story action or the current editor or
  Simulation target while leaving other controls interactive. New Stories start
  the guide; authors can pause, skip, restart, or reopen it. Progress is saved
  only in browser storage scoped by the signed-in account, and completion follows
  loaded or successfully saved state. Guide activity is not sent to an analytics
  service. See [Authoring guide architecture](onboarding.md).
- An optional PostHog feedback survey in the product header when configured.
  The SDK loads only after a user clicks it, and only sanitized survey answers
  with normalized, non-content context are sent; see the
  [feedback runbook](operations/posthog-feedback.md). Automatic journey
  milestones and post-Simulation surveys are not enabled pending explicit
  consent and privacy-notice coverage.
- Story authoring and PostgreSQL persistence.
- Interactions with rich content, graph positions, location context, character cast,
  typed stat effects, item effects, and duration. Rich content supports editable,
  removable, and movable inline interaction-link tokens with separate authored
  text and stable target ids; reader navigation still requires the target to be
  available through normal trigger evaluation. Rich content also supports
  structured conditional frames whose editable condition tokens reuse Trigger
  condition types, fields, validation, and deterministic AND evaluation. A
  selection is wrapped when the frame is created, adding/removing conditions
  preserves its content, and removing the final token unwraps the frame. Legacy
  target-based conditional frames remain readable.
- Interaction content is edited with Tiptap/ProseMirror. In the Inspector,
  existing content is readable at rest and selecting it opens the editor; its
  WYSIWYG toolbar appears on focus. Empty content shows only **Add content**;
  leaving an empty draft returns to that action. Simulation keeps its Reader
  projection interactive at rest; selecting the content opens Tiptap in place.
  Empty content shows only **Add content** and returns to it if left empty. The
  CodeMirror source mode is not available yet. A concise
  native content syntax inspired by Ink is a proposed direction in
  [ADR-043](decisions/ADR-043-ink-inspired-narrative-source.md), not an accepted
  grammar. No source-to-canonical conversion is implemented.
- Triggers with multiple input interactions, OR condition groups containing AND
  typed conditions, one 0–100 appearance probability, and optional saved positions
  for linked graph markers. Probability uses one deterministic roll per Trigger
  and narrative step, using a stable probability identity when present and the
  Trigger ID otherwise. A nullable non-negative timer limits how long an otherwise
  eligible Trigger exposes its option; active timers render as draining bars,
  while zero-second timers never appear in normal reading.
  Normal editor and API creation or input edits allow each directed source →
  target pair on only one Trigger. This app-level policy has no database unique
  constraint. Existing duplicate pairs remain loadable, can be edited without
  adding another duplicate, and can be removed. QSP and ChoiceScript adapters
  combine same-pair condition variants into OR groups while preserving
  source-specific route conditions.
  In the editor, authored condition rules are concise multi-line buttons that
  open uniform vertically stacked controls on click; Enter or focus leaving a
  condition closes its editor. AND/OR connectors stay explicit.
- Persisted visual graph decorations: movable, resizable colored frames and movable
  text with configurable color, size, family, weight, and style. Decorations stay
  behind interactions and trigger markers and have no reader semantics. Frame
  resizing keeps its authored top-left origin.
- Shared persisted graph actions back inspector controls, the `Delete` shortcut,
  and element context menus. Interaction and Trigger menus expose review,
  deletion, automatic placement, and child creation where applicable; decoration
  menus expose deletion. Keyboard deletion is disabled inside editable fields.
- The editor header uses icon actions with tooltips for Simulation from the
  beginning, Simulation from the selected Interaction, and the comments list.
  The comments action retains its open-thread count. One accessible sync indicator
  is green when saves are clear and realtime updates are connected; saving,
  connection loss, and save errors remain individually described. It reports
  save and update-stream status, not collaborator presence.
- Reader execution with authenticated database-backed saves: one reader
  autosave, one editor-only Simulation Mode autosave, and up to 20 named manual
  saves per user and story. Manual saves and both autosaves can be loaded in
  either authorized mode without merging their source slots.
  Saves preserve the random seed used by Trigger probability, so reload and
  backward replay reproduce the same result while restart creates a new run seed.
  Version 4 progress also preserves wall-clock choice-step starts, so timed options
  continue across reload and Simulation backward navigation. Current API writes
  and loads reconstruct runtime values by replaying the full journey in either
  mode; restoring the saved checkpoint directly is the accepted target in
  [ADR-040](decisions/ADR-040-reader-simulation-runtime-checkpoints.md), not yet
  implemented.
- Reader mode starts its single available opening Interaction automatically
  after any playable-character selection. Multiple opening choices remain
  selectable, and Simulation Mode keeps explicit start selection.
- In Reader mode, an Interaction whose body has no visible output in its current
  state advances automatically when exactly one destination is currently
  available. The normal Trigger rules and selection path still apply, so effects,
  duration, location changes, journey entries, and saves remain consistent.
  The Reader continues through such Interactions until content, a branch, an
  ending, or a repeated destination. Simulation Mode keeps them selectable.
- Reader and Simulation Mode cross-fade the Player scene and narrative card when
  the current Interaction changes. Reduced-motion preferences disable the effect;
  pass-through Interactions are advanced before display.
- Reader and Simulation share one responsive Player workspace. On desktop and
  tablet, the narrative card and side panels scroll independently within the
  viewport. On narrow screens, both use a document-scrolling column with a
  sticky Player toolbar.
- Story-local deterministic calendar time.
- Locations.
- Characters.
- Optional direct image URLs for locations, characters, reusable item definitions,
  and reusable stat definitions. Their inspectors share a large 16:9 image frame
  at the top and one URL-only editing dialog; managed media uploads remain out of scope.
- Reusable typed stat definitions and authored assignments on the Story,
  characters, locations, and item definitions. Number, boolean, and string values
  support deterministic replay, interaction effects, trigger conditions, and
  inert rich-text interpolation, including author shorthand lowered to stable
  assignment markers and a progressive editor dialog for Story, character,
  location, and nested exact-item targets. Saved markers remain selectable and
  replaceable and movable authoring tokens, with direct inline removal and
  readable paths projected from stable ids so target renames appear immediately;
  exact item instances keep independent values.
  Effects and Trigger comparisons may use deterministic typed expressions over
  stable same-Story assignment references, including exact item instances,
  arithmetic, comparisons, and parentheses. Expression results are replayed in
  journey order and are not stored as calculated variables.
  A stat assigned to a character is presented as a character characteristic,
  without creating a separate persistence or runtime model.
- Reusable item definitions.
- Exact authored item instances, including nested item relationships.
- Character- or location-rooted item placement and nested item relationships.
- Authentication, including verified email/password accounts and opaque
  revocable sessions (verification is skipped by default in local development),
  password recovery/change, self-service session revocation, creator ownership,
  required non-unique display names,
  self-service display-name editing, global user/admin roles, per-story
  visibility including unlisted link-readable stories, editing, and editor/reader
  comment policies, reader/editor grants,
  authenticated anchored review discussions, health/readiness, migrations, and
  production-oriented API error handling. Story-level properties and access use
  one tabbed configuration modal opened from the editor title; Story editors can
  change properties, while owners and administrators can also manage policies and
  add, update, or remove existing-account reader/editor grants. Story cards open
  the access tab directly. Story cards, comments, and change
  history project current display names by user id without exposing account
  emails; self-service, administration, and explicit access management retain
  email where needed. An inaccessible or missing direct Story editor or player
  shows a generic localized explanation with library and sign-in navigation,
  without rendering Story details; direct Access URLs explain when the account
  cannot manage sharing and offer a return to the Story. Accounts that can read
  a Story but cannot edit or manage it receive `403`; hidden or missing Stories
  remain `404`, and protected writes without a session remain `401`.
- Transactional-email delivery through the Brevo HTTPS API for account
  verification and recovery. The API uses the official Brevo Node.js SDK with a
  configured sender, disables automatic delivery retries, accepts no partial
  configuration, and keeps recipients, message content, credentials, and raw
  provider responses out of application logs. New registrations require a
  verified email before a session is created except in local development, where
  the development-only bypass marks the account verified and signs it in.
  Account-action tokens remain purpose-bound, stored only as hashes, expiring,
  and single-use; password
  resets and changes revoke prior
  sessions. Accounts predating this feature migrate as verified to avoid lockout.
- Story review post-its on the graph, interactions, triggers, characters, locations,
  item/stat definitions, selected title/body/name/description text, and stable
  non-text inspector field/section slots, with replies,
  open/resolved state, durable quote context, detached-anchor detection, and live
  SSE invalidation/reload for reviewers connected to the same API process. Editors
  use an inspector-integrated list, a translucent and explicitly collapsible
  contextual discussion rail, consistent graph/context-list counts, local
  title/body/name/description markers, navigable anchors, and expandable graph
  post-its. The global list occupies the existing inspector pane; on narrow
  screens the pane overlays a full-width, position-stable graph instead of
  creating compressed off-screen grid columns. Selecting any authored element
  while that global list is open immediately restores the selected element's
  inspector. Inspector fields scroll independently from the graph; the fixed
  header keeps its comment toggle and, when discussions already exist, a separate
  add-comment action visible and clickable across the pane border. Inspector
  panes can be resized with the pointer or keyboard and maximized over the graph
  area; restoring returns to the previous width while keeping the navigation visible.
  Their width has no fixed cap on wide screens (the graph keeps 280px), and
  widening an Inspector past 70% of the editor maximizes it, keeping the earlier
  width for Restore (not on screens of 800px or less). The selected Interaction,
  Trigger, or graph decoration is deleted from a trash icon in the Inspector
  header, beside Maximize and Close.
  Authorized thread managers can move a graph post-it by updating its
  existing canvas anchor; failed moves restore the persisted position and remain
  visible as an operational error. A discussion author or Story manager can
  soft-delete the complete thread from any anchor presentation; deleted threads
  leave normal badges and views, remain recoverable from the global comment
  panel, and restore with every reply intact. Discussions remain readable
  together while only the selected discussion exposes a reply field, which
  collapses when focus leaves it.
  Authorized readers see and create contextual interaction discussions in the
  player.
- An administrator-only account interface with role summaries, account search and
  filtering, global user/admin assignment, and visible last-administrator protection.
- A unified story library: anonymous visitors see public stories, while signed-in
  users see every story they can read with capability and ownership filters.
  Search, filtering, sorting, and incremental pagination use lightweight server
  summaries and do not load Story graphs. Creating a new Story from the library
  atomically seeds a root and child Interaction with empty titles and bodies.
  Empty title fields use one generic, localized `Title (optional)` hint;
  untitled Interactions stay blank on graph nodes. The PAR-7 proposal labels
  untitled authoring-list entries from their content, or with a short ID when
  empty. That short-ID fallback is pending visual comparison and product
  approval. Reader choice fallbacks remain as described in
  [Reader semantics](reader-semantics.md). Empty scene-body placeholders do not
  write translated copy into authored Story data.
  The editor opens with the root selected, centered, and shown in the Inspector.
  Local return-to-page navigation is preserved through sign-in and registration.
- Paginated, revision-consistent Story read projections. The editor displays
  context lists first, then interaction and Trigger structure, then bodies,
  effects, and conditions before enabling mutations. Reader and Simulation Mode
  load paginated context plus only their journey and the option interactions and
  Triggers structurally relevant to the current step; unrelated graph branches
  and graph decorations are not loaded into the player.
- Native Story JSON export is available to editors from the library. An
  authenticated author can preview a file and import it as a new private Story;
  validation and quota checks precede transactional creation. The versioned
  format, supported content, exclusions and limits are in
  [Story format](story-format.md). Collaborative comments, permissions and
  reader progress are deliberately excluded.
- Editorial change batches through the API: an ordered list of Interaction and
  Trigger creations and updates, with temporary references between them, is
  previewed without writing (diff and diagnostics), then committed against its
  revision in one transaction, one revision and one history entry. Stale and
  modified proposals are refused; a repeated commit is answered without writing
  again ([Story change batches](story-changes.md), ADR-050). The local MCP
  prototype writes only through these batches.
- An experimental small-project ChoiceScript importer in the signed-in story
  library. It converts prose, scenes, choices, labels, and jumps in one atomic
  Story creation. Simple declarations, assignments, comparisons, and variable
  substitutions map to Paralleax typed stats, while unsupported expressions
  and runtime commands are counted and returned in a bounded diagnostic preview.
  Warnings require explicit confirmation before persistence; confirmation repeats
  conversion in a worker. A truncated report cannot currently be downloaded in full.
- An experimental QSP importer in the same story-import workflow. It reads
  compiled `.qsp`/`.gam`, UTF-8 QSP text formats, or a selected collection of
  `.qsrc` location files. It converts locations and literal `ARGS[0]` variants,
  static actions, literal output and assignments (including literal-index array
  cells), action-only `IF` / `ELSEIF` / `ELSE` branches, and static navigation;
  a literal first navigation argument is connected to the matching imported
  `ARGS[0]` variant. It then returns occurrence-aware warnings and a complete
  feature coverage matrix. Static acyclic `GS` / `GOSUB` calls reuse shared
  interaction paths with ordered call-site effects, dedicated string return
  stats, and conditional continuation Triggers. This is interactive traversal,
  with explicit screen-composition and action-lifetime approximations; general
  arguments, local scope, conditional calls, recursion, and `FUNC` remain gaps.
  The response includes at most 50 diagnostics, prioritizing errors, along with
  complete counts. No report is stored on the server. The browser can download
  the preview, but a truncated report is not available in full.
  A failed conversion returns its diagnostic preview; a conversion
  with non-blocking warnings requires explicit confirmation before any Story is
  persisted. QSP state reuses Story
  stats, effects, and Trigger condition groups; unsupported runtime semantics do
  not become Paralleax engine behavior. Standard accounts retain the 80 KiB
  request limit; administrators
  use an authenticated binary upload without a Paralleax application-level limit.
  The import dialog reports measurable upload percentage, then live decoding,
  parsing, and mapping counts (with the current source file when available)
  through a user-private ephemeral stream. Closing the dialog aborts the client
  operation and requests cancellation of the active analysis worker. Server-side
  lifecycle arbitration prevents cancelled work from persisting or completing as
  successful, and terminal job metadata is cleaned up automatically. Durable
  Full bounded-memory report delivery remains open work.
  Warning confirmation repeats that upload and analysis before atomic persistence.
- Editor-only React Flow graph authoring. Dropping a connection on an
  interaction's input `+` creates a dedicated Trigger; dropping on a visible
  Trigger marker adds the input to that existing Trigger without a follow-up
  choice dialog. Creating an Interaction by clicking a creation action or
  dropping an unfinished connection on the canvas selects it and opens its
  inspector.
- Trigger condition inspectors show concise readable rules by default and open
  vertically stacked, full-width editing fields on demand. AND/OR connectors
  remain visible, and the combined rule appears on the graph marker's tooltip.
- Rectangular graph multi-selection for interactions and linked trigger markers,
  with a transient count inspector, group drag-and-drop, and outside-click clearing.
- Persisted Groups created from selected Interactions with Ctrl+G or as an empty
  root from the Groups section's **Add** action, with an immediately selected
  inline name in a compact searchable left-panel tree.
  Context menus, mouse/touch dragging and equivalent keyboard commands support
  renaming, subgroup creation, membership edits, nesting and sibling reordering.
  Parent and order changes reuse one authored mutation and existing relational
  sort order, history and collaboration; no migration is needed. Authors can move
  Groups under one acyclic same-Story parent. Each Interaction has at most one
  direct Group; creation and membership edits transfer it from its previous Group.
  A Group can contain both direct Interactions and child Groups. Deletion promotes
  children without
  deleting Interactions. Selection highlights recursive members; explicit centering
  adjusts only the viewport. Group selection never opens a right inspector.
  The Groups section also explores grouped and ungrouped Interactions. Expanded
  Groups show child Groups first, then their direct Interactions in saved order.
  The shared search matches Interaction titles and content, present characters,
  locations, effect targets, incoming Trigger sources, and Trigger conditions.
  Group-title matches stay collapsed; member matches expand the path and show
  only matching Interactions. Context-list selections do not yet filter this
  explorer.
  The browser-side search completed query, result navigation, and selection in
  1.85 seconds on one local development run with the existing 600-Interaction
  performance fixture, below its 5-second selection budget. This single run does
  not cover production or larger Stories; reconsider a hosted search service if
  supported Story sizes exceed that budget.
  The Groups, Locations, Characters, Variables and Items sections start collapsed
  and reopen after an entity is created in that section.
  Ctrl+click toggles interaction selection, and Shift/Alt rectangles add/remove
  selection. Tree collapse/expansion and search expansion are transient
  navigation state; they do not hide graph elements, alter membership, or enter
  Story history. Groups have no reader semantics or React Flow parent-node
  structure.
- Deterministic ELK-backed vertical graph auto-layout for the complete graph, one
  selected interaction/linked trigger, or a rectangular multi-selection, with
  grouped trigger-marker placement and fixed bottom-output/top-input interaction
  routing. Whole-graph organization renders transient ELK routes; reload and
  manual movement use the documented fallback renderer. Exceptionally large or
  deep graphs retain deterministic placement through the historic layout before
  ELK exceeds its synchronous budget or if it exhausts the JavaScript call stack.
- Durable authored Story change history. Every new content mutation stores a
  reversible field/entity delta with its actor and revision in the same database
  transaction. Authors can undo their latest compatible change with the canvas
  button or `Ctrl+Z`, and redo with the adjacent button, `Ctrl+Shift+Z`, or
  `Ctrl+Y`; shortcuts inside editable fields retain native text undo. Recent
  locally saved graph-position gestures keep a bounded in-memory inverse so
  undo/redo is projected immediately while PostgreSQL confirms the durable
  reversal; other, remote, reloaded, or conflicting changes use the authoritative
  server path. An icon-only canvas action opens the latest durable events grouped
  by day with localized operation labels, actor, time, revision, and reverted
  state; the panel reuses the same global undo/redo operations.
- Editor-only Simulation Mode diagnostics. Authored mutations made from a
  simulation expose saving, saved, and failed states. Safe updates can be retried;
  uncertain creations recover by reloading the canonical Story so a timeout cannot
  duplicate content. Navigation and unload protection includes unresolved authored
  simulation mutations as well as reader-progress saves. Internal links, code
  navigation, and browser back/forward use data-router blocking with an accessible
  stay/leave confirmation; browser reload and external departure use `beforeunload`.
  Simulation context panels show playable-character stat values and owned items;
  a unified current-value inspector across Story, Location, and exact item-instance
  assignments is not implemented.
- Live simultaneous editing for clients connected to the same API process. Every
  committed interaction, trigger, position, context entity, item/stat structure,
  and graph-decoration change invalidates open editor and Simulation Mode clients;
  editors reload the authoritative story without a page refresh, while simulations
  currently replay their journey after a Story update; preserving the existing
  checkpoint and applying updated behavior only to later steps is the accepted
  target in [ADR-040](decisions/ADR-040-reader-simulation-runtime-checkpoints.md).
  Active local drafts and drags
  finish before a remote refresh is applied. This is the current invalidation-and-
  reload implementation; collaborative text merging and a durable offline authoring
  queue are accepted future direction in [ADR-034](decisions/ADR-034-collaborative-offline-authoring.md),
  not implemented behavior.
- English, French, and Italian interface localization with browser detection, a persisted
  user preference, and English fallback. Authored story content is never
  translated by the interface layer. Operational API failures are presented
  through localized stable error codes across authentication, access, imports,
  authoring persistence, comments, administration, reader loading, and saves.
- An optional four-step authoring guide for exploring the graph, writing a scene,
  creating a branch, and testing the Story. It starts after a new Story is
  created, can be restarted from the authenticated header, saves progress in
  account-scoped browser storage, and advances from observed editor/Simulation
  actions. It can be skipped or closed and does not change the Story model.
- Optional PostHog survey feedback from the application header, with localized
  controls and non-content route, surface, version, viewport, and language
  context. The SDK loads only after a tester clicks the button and remains
  disabled when not configured. Its events are filtered to survey answers: no
  browser URL, Story id, session, or persistent identity is sent. Automatic
  journey events and the post-Simulation survey remain disabled until explicit
  consent exists.
- Unit, integration, PostgreSQL, component, fast mocked Playwright UI testing,
  and a real-stack Playwright alpha-acceptance path covering registration,
  authoring, reload, reconnection, persistence, Simulation Mode, durable content
  undo/redo, offline failed-save protection and recovery, independent reader and
  Simulation autosave resumption, cross-mode named-save loading, and rich reader
  replay across variables, runtime inventory, time, probability, and timers. A
  two-account path verifies reader/editor invitations, effective permissions,
  reader-only redirection, live collaborator invalidation, and reload durability.
  A transport-reordered real-response path verifies truthful concurrent save
  status and graph create/move/delete persistence across full reloads. A
  two-account review path verifies reader-created interaction comments, author
  navigation, replies, resolution, bidirectional live updates, and persistence.
  Small ChoiceScript and QSP `locations` paths verify import through the library,
  the generated graph, and Simulation traversal without API mocks. A gated
  weekly/manual path builds a 599-interaction Story and verifies complete loading,
  search navigation, editing, reload durability, and Simulation while retaining
  timing measurements in CI logs.
- Provider-neutral production API/web images, a migration-first Compose shape,
  exact production-origin enforcement, verified-email registration with an
  operator-controlled open/closed mode, deployment smoke checks, and operator
  runbooks for a creator alpha. GitHub Actions publishes immutable GHCR images
  and deploys the Railway alpha only after exhaustive CI succeeds for a newly
  created `x.y.z` version tag.

## UX Implementation Cross-check — 2026-11-04

Static source review at `dev` commit `8338468` anchors the open UX items in the
[Code quality backlog](code-quality-backlog.md#ux-quick-wins--préparation-des-tests).
This review did not run tests or inspect the pages in a browser; existing test
assertions are recorded as coverage references, not as passing results.

- Login and registration retain standalone routes. `AuthPage` still renders a
  decorative showcase panel on wide layouts; the auth modal is not implemented.
- Story cards display an abstract graph cover and the Interaction count to
  readers and authors. Story deletion asks for confirmation in the design-system
  `ConfirmDialog`, which names the Story, focuses Cancel first and stays open
  with a retry on failure; other confirmations still use the native prompt.
- Story creation seeds a linked root and child and focuses the root in the
  editor. No Interaction title is generated: titles stay empty. The graph
  creation helper's `New interaction` is a layout projection that is never
  stored or shown. The broader first-use discovery report has not been
  reproduced.
- The Interaction Inspector's Context and timing and Effects disclosures start
  open. Available Reader and Simulation choices receive a condition summary in
  their `title` attribute.
- Reader rendering omits the current Interaction title; the title remains
  editable in the editor and Simulation. `PlayerScene` still renders a visual
  placeholder without an authored location image and always displays Story
  time. The related component-test assertion was inspected but not run.
- The current Story-ended screen describes a branch end. An explicit
  Story-completion state remains outside the stable product contract.

The Reader title and Inspector presentation observations above describe the
2026-11-04 source snapshot. The interaction presentation update below supersedes
those observations for the current implementation.

## Interaction Presentation Update - 2026-11-08

The graph now places its option-label bubble and icon-marked location and cast
before the narrative excerpt and keeps effect indicators at the card bottom. The
Inspector shows title, location, cast, duration, narrative, effects, and
destinations as readable values, with category pictograms and editors revealed by
direct selection. Simulation and Reader place the current option label above the
shared scene context and narrative, with pictograms for location, cast, and story
time; Simulation also shows effects. Trigger conditions, timers, deterministic
availability, reader progress, and conditional-content evaluation remain on the
existing runtime paths.

## Not yet a stable product contract

The following remain future or incomplete unless a task explicitly implements them:

- calculated/read-only stats, reactive formulas, and dependency graphs;
- delayed or probabilistic automatic choices;
- explicit final/completed story semantics;
- anonymous or offline reader-progress saves;
- reader-journey event collection, author-facing aggregate analytics, CSV
  reporting, and graph overlays; existing authenticated Reader/Simulation saves
  and in-memory anonymous journeys are not analytics;
- reader-facing progress steps configured by authors; any future progress
  indicator is separate from analytics and must not assume graph length;
- collaborative text merging and durable offline authoring for an already-open
  Story, accepted as future direction in [ADR-034](decisions/ADR-034-collaborative-offline-authoring.md);
- managed media upload/storage;
- presence, remote cursors/selections, and horizontally distributed story events;
- suggestion workflow, message editing, mentions, notifications, and horizontally
  distributed comment events;
- lossless or runtime-equivalent ChoiceScript import and incremental re-import;
- lossless or runtime-equivalent QSP import, QSP re-export, and incremental re-import;
- executable/Unity/video exports;
- AI-driven narrative/runtime behavior.
- Remote or multi-user MCP access and scoped API credentials. Only the private
  local stdio MCP prototype exists ([MCP prototype](mcp.md), [ADR-047](decisions/ADR-047-local-mcp-adapter-over-http-api.md)).
- Deleting entities, and editing groups and items through change batches.
  Characters, locations, stat definitions and stat assignments are supported
  ([Story change batches](story-changes.md)).
- An author-facing content-source mode, an accepted narrative content grammar,
  and source round-trip conversion. The current Tiptap editor remains the only
  content authoring mode; the proposed syntax is tracked in
  [ADR-043](decisions/ADR-043-ink-inspired-narrative-source.md).
- A global Story Script editor, which is a separate future authoring surface and
  is not part of the Tiptap migration.
- Procedural/variant text and its deterministic selection, save, reload, and
  Simulation semantics.
- combined Group filters, advanced Group-focused Workbench projections, and
  filtering the Interaction explorer from selected characters, locations,
  variables, or items in the other context lists;
- configurable Workbench views for structure, character, location, time, and
  state, including combined filters and Focused / Context / Background treatment;
- connected-path selection, generic Focus, graph-level dependency navigation,
  and filterable logic markers;
- Workbench `Why unavailable?` explanations and live Simulation state projected
  directly on the authored graph. Simulation Mode already exposes deterministic
  condition diagnostics, but that capability has not yet converged with the
  Workbench.

The intended direction for these authoring capabilities is documented in
[Workbench product direction](workbench.md). That page is a product direction,
not evidence that its phases are implemented.

## Historical documents

`docs/mvp.md` and `docs/roadmap-history.md` are valuable product history, but their original
version sequencing is not authoritative evidence that already-implemented concepts
are still out of scope.

When an older document conflicts with current code, tests, accepted ADRs, or this
page, update the stale documentation as part of the next relevant documentation
maintenance task.
