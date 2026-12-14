# Reader Semantics

This page defines the MVP reader behavior implemented by `getAvailableInteractions`.
It is the behavioral contract for executing a story outside the editor.

## Interaction Presentation

The Reader presents the current Interaction's option label (`Interaction.title`)
in a compact bubble above its location and present characters, followed by the
narrative content. Pictograms replace visible category labels while location,
character, and story-time values remain available. The label is not a separate
story heading. Effects remain hidden in the Reader. Available next Interactions
remain below the current content. The Simulation uses the same label, context,
story-time, and narrative order while showing effects and author diagnostics.

An untitled Interaction has no authored label, so the Reader shows none above
its content and never shows an authoring placeholder such as the editor's
`Title (optional)` hint or the content excerpt used in editor lists. As a choice, an untitled destination reads `Continue` when it
is the only choice and `Option N` (its position among the shown choices) when
several follow. This is a presentation fallback: nothing is stored and authored
titles are unchanged. `Option N` is a Reader fallback only: the graph,
Simulation and Inspector leave the label of each untitled option among several
empty and show it as an error (red outline and an alert icon whose tooltip
explains it), on both the option and the destination Interaction's title. This
error never blocks drafting, saving, or testing. On the start screen, a lone
untitled starting Interaction reads `Start` instead of `Continue`. In Simulation,
the current untitled Interaction's title hint follows how it was reached during
the session: `Start` for the starting point, `Continue` after a lone option, and
an empty, flagged label after several options. The Simulation loads only part of
the graph, so it remembers this in memory only; after a reload, an untitled
Interaction past the start shows no hint. Requiring labels is deferred to the
validation of a future version publication (see the roadmap, V0.9). Authors customize the label by writing the
destination Interaction's title.

## Function Shape

The shared reader function evaluates a story from the current interaction and the
visited history:

```ts
getAvailableInteractions(
  story: Story,
  currentInteractionId: string | null,
  visitedIds: string[],
  currentLocationId?: string | null,
  currentCharacterIds?: string[],
  statValues?: Readonly<Record<string, number | boolean | string>>,
  currentDateTime?: string,
  ownedItemDefinitionIds?: readonly string[],
  itemStatValues?: Readonly<
    Record<string, Readonly<Record<string, number | boolean | string>>>
  >,
  evaluationContext?: {
    randomSeed: string;
    step: number;
    forcedTriggerIds?: readonly string[];
    elapsedTimeMs?: number;
  },
): Interaction[];
```

`currentInteractionId` is `null` before the reader has selected an interaction.
`visitedIds` is the list of interactions already chosen by the reader.
`currentLocationId` is the reader's current authored location, or `null` before
one has been established.
`currentCharacterIds` lists the characters present in the current interaction.
`statValues` contains the current typed value of each non-item stat assignment.
`currentDateTime` is the current story-local calendar value. When omitted, the
story's authored `startDateTime` is used.
`ownedItemDefinitionIds` contains the definitions represented in the current
reader inventory. `itemStatValues` is keyed first by exact item instance and then by its
item-definition assignment id.
`evaluationContext` identifies the saved run and current narrative step. It
keeps the Trigger roll stable across rendering, reload, backward replay, and
Simulation diagnostics. Its explicit elapsed wall-clock time applies Trigger
timers without coupling the shared engine to browser APIs.

## Trigger Eligibility

A trigger is eligible when:

1. its input rule matches;
2. every condition in at least one of its condition groups matches;
3. its one deterministic appearance roll succeeds.
4. its optional availability timer has not expired.

For input rules:

- a trigger with no inputs and no conditions matches only when
  `currentInteractionId` is `null`;
- a trigger with no inputs and at least one condition has no input constraint and
  can match during reading when its conditions match;
- a trigger with inputs matches when `currentInteractionId` is one of its input
  interaction ids.

For conditions:

- every `hasBeenVisited: true` condition must be present in the visited history;
- every `hasBeenVisited: false` condition must be absent from the visited history;
- every `isCurrentLocation: true` condition must reference the current location;
- every `isCurrentLocation: false` condition must reference a different location;
- every `isPresent: true` condition must reference a character in the current
  interaction;
- every `isPresent: false` condition must reference a character absent from the
  current interaction;
- typed stat conditions compare their current value with a typed literal, a
  same-Story assignment, or a deterministic typed expression. Expressions see
  the replay state at that journey step and exact-item references resolve only
  against the identified item instance. Matching values support `=` or `!=`; numeric stats
  additionally support `<`, `<=`, `>`, and `>=`. A missing or mismatched value
  fails the condition;
- temporal conditions compare the current story-local date, weekday, and time
  with their authored alternatives;
- conditions inside one group are evaluated as AND;
- groups on the same trigger are evaluated as OR.

Trigger inputs are alternative reachability sources: the current Interaction
matches when it is any one of the Trigger's input interactions. This input rule
is checked separately from the condition groups; it is not another Boolean
condition expression.

The appearance probability is an integer from 0 through 100 and defaults to 100.
The roll is derived from the progress seed, narrative step, and the Trigger's
stable probability identity (its id when no separate identity is present). It is
performed only after the input rule and one condition group match. If several
Triggers target the same interaction, they roll independently and any successful
Trigger makes the interaction available. Simulation Mode reports probability
failure and may explicitly force an unavailable path; normal reading cannot.

The Trigger timer is either `null` or a non-negative integer number of seconds.
`null` has no deadline. Zero expires immediately. A timed Trigger starts from the
persisted timestamp of the current choice step after its preceding gates match.
If several Triggers expose one interaction, any active Trigger is sufficient. An
eligible untimed Trigger removes the countdown; otherwise the option bar follows
the eligible Trigger with the longest remaining window. The normal reader removes
an expired option. Simulation keeps it disabled with an expiration diagnostic and
can force it through the existing author control.

## Inline Interaction Links

Rich-text interaction links are an alternative presentation of an available
choice, not a separate transition mechanism. A link may reference another
interaction, but selecting it advances the journey only when that interaction is
present in the normally evaluated available-choice set. An unavailable,
disconnected, or missing target is rendered inert and cannot bypass its triggers.
Conditional text frames remain a separate rich-text projection. A structured
frame references a block owned by the current interaction. Its conditions use
the exact Trigger condition types and evaluator, are combined as AND, and inspect
the same visited interactions, current context, typed values, inventory, and
story-local time. The reader removes a frame when any condition fails. Simulation
Mode keeps it visible with unavailable styling and a condition summary. Legacy
target-based frames continue to project normal outgoing choice availability.

## Inputless Triggers

Inputless triggers have no input interactions. The MVP distinguishes two cases:

- an inputless trigger without conditions is a starting trigger;
- an inputless trigger with conditions is a contextual trigger.

Starting triggers are evaluated only at the start of reading, when there is no
current interaction. They are not re-offered after the reader has selected an
interaction unless another trigger also makes the same interaction available.

Contextual inputless triggers are evaluated during reading. They can use visited
history, the current authored location, and the current interaction's cast.

## Initial Reader Entry

In Reader mode, when the journey is empty, the Reader evaluates available
inputless Interactions using the normal Trigger rules. If exactly one Interaction
is available, it starts that Interaction automatically. If several are available,
the Reader presents them as opening choices; if none are available, it remains at
the opening screen.

When a playable character must be selected, that selection happens before the
Reader starts a unique available Interaction. Automatic entry uses the normal
interaction selection path, so the Interaction becomes the first journey entry
and its effects and duration apply as usual. Restarting or loading a saved empty
journey follows the same rule. Simulation Mode keeps its explicit opening choice
so authors can inspect and add root Interactions before entering one.

## Empty Interaction Pass-through

After entering an Interaction in Reader mode, the Reader automatically selects
its only destination when the current body has no visible output and exactly one
unique Interaction is currently available under the normal Trigger rules.
Several eligible Triggers to the same destination still count as one available
Interaction. A structurally connected but unavailable destination is not
selected.

Visibility uses the same rich-text projection as the Reader: visible text,
resolved stat values, and embedded media count as content; empty markup, hidden
conditional frames, and unresolved values that render empty do not. The title is
not part of this check.

Automatic pass-through uses the normal selection path for every Interaction. It
applies duration and typed stat and item effects, updates location, appends the
Interaction to the ordered journey, and saves progress. It continues through
empty Interactions until the current body has visible output, no destination is
available, or multiple destinations are available. If the next destination has
already been traversed during this automatic chain, the Reader stops before
repeating it and leaves the current Interaction's choices available. Simulation
Mode never skips these Interactions, so authors can inspect each step.

## Current Location

Selecting an interaction with a `locationId` changes the reader's current
location to that location. Selecting an interaction without a location preserves
the previous current location. Starting directly from an interaction in
simulation initializes the current location from that interaction, if present.

Stepping backward reconstructs the location by scanning the remaining journey
and taking the most recent interaction that defines one.

## Character Presence

Each interaction has an authored set of present characters. Unlike location,
presence does not carry over: the reader evaluates character conditions against
the current interaction only. Before an interaction has been selected, the
current cast is empty.

## Typed Stats

Reader stat state starts from every authored assignment's `initialValue`. Story,
character, and location assignments are keyed directly by assignment id. Every
exact item instance independently starts with the assignments on its item
definition and is keyed first by instance id and then by assignment id. A
character assignment is a characteristic in the interface but follows these
same replay rules.

Selecting an interaction applies each numeric stat definition's positive or
negative hourly change for the interaction duration. It then applies explicit
effects in authored order: `add` increments a numeric value and `set` replaces a
number, boolean, or string with a matching value. The next choices are evaluated
against the resulting values. A rate is prorated by minutes, so `-2` per hour
changes a numeric stat by `-0.5` during a 15-minute interaction.

Starting simulation from a specific interaction applies that interaction's
time-based change, stat effects, and inventory effects. Restart rebuilds the
same direct-start state, and stepping backward replays the remaining journey so
changes are reversible without maintaining an inverse log.

### Exact item values

Every item instance starts with an independent copy of the initial values
assigned by its item definition. Reusing one definition for several instances
does not share their runtime values. The reusable stat definition's hourly rate
is applied to every matching instance as story time advances, then the selected
interaction applies its ordered stat `add` or `set` effects.

Item stat effects target an exact item instance and one stat exposed by that
instance's definition. The values are replayed for the complete authored set of
instances; the inventory only decides which instances are currently displayed
to the player. Authored instances are resolved from character or location roots
and their descendants, so moving an instance within that graph does not detach
it from its definition or runtime stat defaults. A location root is not
automatically treated as reader-owned inventory.

Replay keys values by assignment id so two owners can use the same reusable
definition without sharing state. Item values additionally require an exact item
instance id. Rich-text interpolation reads these replayed maps through sanitized
inert markers and does not evaluate expressions.

Interaction content may author a marker with `{{owner.variable}}`. `story` is
the reserved Story owner; a character or location may use its unique name or
technical id, while an item requires its exact authored instance id. The
variable part accepts its unique author-facing name or technical definition or
assignment id. Matching ignores case. The API lowers a uniquely resolved
reference to stable ids when saving, so later renames do not change its target.
An unknown, malformed, or ambiguous reference contributes an empty string in
reader output and never falls back to an initial value or executable expression.

## Story Time

Every story has an authored `startDateTime` in `YYYY-MM-DDTHH:mm` form. It is a
floating narrative calendar value, not an instant in the reader's system time:
the engine does not apply a browser timezone, daylight-saving transition, or
locale conversion.

Every interaction has a non-negative integer `durationMinutes`. Selecting an
interaction advances story time by that duration before the following choices
are evaluated. The first choices are evaluated at `startDateTime`. Starting
simulation directly from an interaction includes that interaction's duration.
Restart resets the clock, and stepping backward reconstructs it by replaying the
remaining journey. Repeated visits advance time on every selection even though
visited-history conditions retain set semantics.

A temporal trigger condition can contain:

- exact dates;
- inclusive date ranges;
- weekdays;
- time slots.

Entries inside one category are OR alternatives. Non-empty categories are ANDed:
for example, a Monday/Tuesday filter plus 09:00-12:00 and 14:00-18:00 slots
means either slot, but only on Monday or Tuesday. Exact dates and date ranges
form one calendar-date category and are alternatives to each other.

Time-slot starts are inclusive and ends are exclusive. A slot whose end is
earlier than its start crosses midnight. Equal start and end values are invalid,
rather than implicitly meaning either zero time or a full day.

A contextual inputless trigger can be offered at the same time as normal linked
transitions. For example, after interaction `A`, interaction `B` may be
available because `A` is one of its trigger inputs, while interaction `X` may
also be available because its inputless trigger condition, such as `C has been
visited`, is already true.

## Available Interaction List

The reader returns each available interaction at most once.

If several triggers on the same interaction are eligible, the interaction still
appears only once in the returned list. The interaction is available when any one
of its triggers is eligible.

The order of available interactions follows the order of `story.interactions`.
There is no separate ordering, priority, sorting, or randomization rule in the
MVP.

## Conditional Body Text

An interaction body can contain a conditional block linked to one outgoing
target interaction. In player reading, the block is rendered only when that
target is connected from the current interaction and is currently available
under the target's trigger conditions.

The block remains authored content of its source interaction. Following its
target link commits the source body before navigation and never copies that
body into the target interaction.

Simulation Mode always renders stored conditional blocks. A disconnected or
condition-blocked block is dimmed and exposes the reason. Simulation choice
buttons expose their condition summary on hover whether they are available or
blocked.

## History

The current web reader stores visited interaction ids in first-visit order and
does not add duplicates when the same interaction is selected again.

The shared reader converts `visitedIds` to a set for visited-history conditions.
Those conditions care only whether an interaction has been visited at least once,
not how many times it was visited or when it was visited. Location, character,
typed-stat, inventory, and temporal conditions inspect their corresponding
replayed state; see [Trigger semantics](triggers.md).

## Persisted Saves

Authenticated play stores versioned progress snapshots in database-backed save
slots. Every user/story pair has one reserved reader autosave, one reserved
Simulation Mode autosave, and up to 20 named manual saves. Manual saves and both
autosaves appear in the same save manager and may be loaded into either mode;
Simulation Mode itself still requires effective edit permission. The snapshot is
JSON because runtime state evolves as typed conditions and effects are added,
while `user_id`, `story_id`, `slot_id`, optional `name`, and timestamps remain
relational columns.

Version 1 historically stores:

- the complete ordered journey, including repeated interaction visits;
- the current interaction and unique visited-interaction list;
- current story-local date and time;
- current location;
- current numeric character-stat values;
- owned item-instance ids.
- current item-stat values, keyed independently by item instance and stat
  definition.

Version 2 generalizes those fields: `statValues` contains typed non-item
assignment values, while `itemStatValues` contains typed values keyed
independently by exact item instance and assignment id.

Version 3 adds the run seed used by deterministic Trigger probability. Version 4
adds `stepStartedAt`: one wall-clock timestamp before the first interaction and
one after every ordered journey entry. Closing, reloading, or backgrounding the
reader does not pause these timers. Old saves receive current timestamps when
reconciled and are persisted in version 4 on the next autosave update.

Current implementation: the API treats the ordered journey as authoritative for
state that can be replayed. It derives current interaction, visited ids, story
time, location, and stats from that journey before writing JSON; clients cannot
provide trusted derived values. Supplied owned item ids are accepted only when
they are authored instances from the same Story or deterministic runtime
instances produced by replaying that journey; the canonical saved inventory is
still rebuilt from the journey.
Interaction item effects target a reusable item definition. Obtaining creates a
new instance owned by the effect's target character, so the same definition can
be obtained several times by one or several characters. Losing removes one
instance of that definition owned by the target character; losing an absent
item is a no-op. Legacy exact-instance and unassigned effects remain replayable.
Deterministic runtime ids preserve both instance and owner across replay,
backward navigation, and saved progress.
The same replay currently reconstructs non-item and exact-item stat values from
their authored defaults, time-based rates, and explicit interaction effects.
Existing version 1 snapshots remain readable and are rematerialized as version 2
after a subsequent save.

**Accepted target (ADR-040; not implemented yet):** the saved runtime snapshot is
a checkpoint. Reader and Simulation restore the saved current interaction and
materialized state directly, without replaying the full journey during an ordinary
save or load. Later interactions apply the current Story rules to that checkpoint;
editing a previously visited effect does not rewrite state already produced.
Full replay remains available as an explicit automated validation that compares
a clean, replayable run against its checkpoint and never overwrites it. A mismatch
after authored Story changes or intentional Simulation debugging is not by itself
proof of a corrupt save, so validation must use the authored revision intended
for comparison and avoid debug-diverged journeys.

Current implementation: the reader and Simulation Mode reconcile loaded saves
with the authored story they fetched:
interaction and item ids that no longer exist are removed, and replayable
derived values are rebuilt without a full-graph browser read. Loading a save
continues in the current mode and writes subsequent progress to that mode's
autosave; it does not overwrite the loaded source slot. Restart deletes only the
current mode's autosave and returns to its configured starting state. Named saves
remain until explicitly overwritten or deleted. Stepping backward in Simulation
Mode replays the shortened journey, restores the choice-step timestamp aligned
with that journey position, and updates only the simulation autosave. Checkpoint
reconciliation for changed or deleted authored entities remains open.

**Accepted Back target (ADR-040; not implemented yet):** after restoring a save,
Simulation Back can move before the saved Interaction without persisting
per-step states. It shortens the journey and changes the current Interaction,
but preserves stats, inventory, story time, and location as the current debug
state. The next choice continues from those retained values, even when replaying
the shortened journey would produce a different state.

## Runtime Read Projection

The web reader and Simulation Mode do not load the complete authored graph.
They load Story metadata and context in revisioned pages, then request one
targeted slice for the current narrative step. A slice contains the requested
ordered-journey interactions and paginated option outputs. For each option it
contains only Triggers whose input matches the current interaction, plus
condition-bearing inputless Triggers; before the Story starts, all inputless
Triggers are candidates. Small id/title references are included when a condition
names another interaction.

This is a transport and memory projection, not a second reader implementation.
Once assembled, availability, OR/AND groups, typed conditions, seeded
probability, timers, effects, and replay still use the shared deterministic
operations described above. Moving to another interaction replaces the previous
option candidates, while the ordered journey remains available for replay. Long
journeys are fetched in bounded chunks. A page from another authored revision is
never combined silently with the current projection.

## Repeated Interactions and Cycles

The MVP reader does not forbid cycles.

An interaction that has already been visited can be offered again if an eligible
trigger makes it available. Selecting it again does not add another duplicate id
to the current web reader history.

## Branch Ending

If no interaction is available after the current interaction, the branch ends.

The Reader can pass through empty Interactions as described above, but it does
not automatically restart, jump to another root Interaction, or choose among
multiple available Interactions.

This is not a permanent story-completion rule. Later versions should distinguish
between a branch that currently has no available interaction and an explicit
story ending, likely represented by a final interaction or a play-session
completion state.

## Player and Encounter Presentation

When a playable character is configured, a new reading session asks the reader
to select it before showing root interactions. The current vertical allows at
most one playable character. Its image and current stats are shown in a left
panel. The inventory section appears only when the Story defines at least one
item; otherwise the left panel keeps the character profile and stats. When there
is no character profile, the player omits the context panel if there are no item
definitions and no Simulation controls to show. Other characters assigned to the
current interaction are shown as encounter cards in a right panel.

Reader Mode presents authored Interaction content and destination titles as
navigation choices. It does not display the current Interaction's technical
title in the narrative scene. That title remains a screen-reader heading for
scene orientation and remains editable in Simulation Mode. The Reader does not
substitute the previous choice label when it enters a scene, so root entries,
automatic pass-through, and converging routes use the same presentation rule.
Titles explicitly written into the Interaction body remain part of its content.
Reader condition hints and save-list scene labels use an authored Interaction
title when available, or a generic localized label when it is not; they do not
derive labels from body excerpts that may contain conditionally hidden content.
Authoring lists may use compact body excerpts to identify untitled Interactions.

Simulation keeps unavailable choices visible for inspection except when their
matched route fails a location condition; location-blocked choices are hidden to
avoid presenting impossible movement from the simulated scene.

When the current Interaction changes in Reader or Simulation Mode, the Player
cross-fades its scene and narrative card. The change is immediate for browsers
without same-document view transitions and for readers who prefer reduced motion.
Reader pass-through Interactions are advanced before the browser paints, so they
do not appear as intermediate screens.

## Reader Comments and Author Tools

An authenticated reader receives comment controls only when the story's resolved
capabilities grant commenting. The player lists discussions anchored to the
current interaction, including text anchors on that interaction, and creates new
threads anchored to the current interaction. Canvas, trigger, context-entity, and
other-interaction threads are not projected in the player. Comments remain
collaboration metadata and do not affect availability, the journey, saved
progress, or replay.

The graph editor and Simulation Mode are authoring tools and require effective
edit permission. A simulation query or requested starting interaction is ignored
for a reader without that permission, who receives the normal player and saved
reader progress behavior instead.

An open Simulation Mode session subscribes to authored-story invalidations. When
another editor commits a change, the simulation reloads the authorized story and
replays its current ordered journey. Availability, time, location, typed stats,
inventory, item values, and the current interaction are reconstructed through the
same deterministic shared operations used for reader progress. Its persisted
journey remains isolated in the simulation autosave unless the author explicitly
creates or overwrites a named save.

## Out of Scope

The MVP reader does not support:

- calculated/read-only stats, reactive formulas, or dependency graphs;
- delayed or probabilistic automatic choices;
- final interactions;
- weighted or prioritized choices;
- anonymous or offline play sessions;
- ordered or repeated history semantics.

These can be added later only after the current Story / Interaction / Trigger /
Reader behavior is stable and covered by tests.

## Author Test Mode Direction

The author-facing test mode may expose more controls than the player reader. It
may eventually be presented as Simulation Mode.

Future test tooling may let authors start from any interaction, list relevant
unavailable interactions in a disabled state, explain failed trigger evaluation,
force an unavailable interaction for inspection, edit or jump back to the graph
from a tested interaction or trigger, and override visited preconditions
manually.

Simulation state should distinguish interactions actually selected during the
test journey from interactions manually marked as simulated preconditions. The
engine may evaluate availability against their union, but the UI should keep them
visually separate.

These controls are debugging and authoring tools. They should not change the
player reader contract unless the reader semantics are explicitly updated.
