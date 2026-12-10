# PAR-30: create and link action discovery audit

- **Date:** 2026-12-10
- **Audited revision:** `5436d6b7855c292c5cf4099610d0bceb2a6cdeef` (`dev`)
- **Environment:** isolated local web/API stack, ephemeral PostgreSQL 17, synthetic author and story data, Node 26.15.0, Chromium 154.0.8037.57. No production data or services were used.

## Observed paths

- The root and child `+` handles are visible on the canvas. Clicking the bottom handle creates a child. Focusing it and pressing Enter also creates a child.
- The top handle is labeled “Create a source interaction or a new trigger connection” in English and “Créer une interaction source ou une liaison avec un nouveau déclencheur” in French. Dragging a source interaction's bottom `+` to the target's top `+` creates a trigger that links the existing interactions.
- The canvas context menu offers “Add child”; it does not expose a named “Link existing interaction” action. The observed link path is drag-based; no keyboard equivalent for linking an existing interaction was found.
- The created link remained after save and reload. An induced offline save failure was surfaced, blocked navigation, and recovered after reconnecting; reloading restored the saved version.
- The same top/bottom controls and corresponding accessible labels were present in English and French.

The current wording names creation and a trigger connection, but does not explicitly say that an existing interaction can be linked. This is a concrete point to validate with a new author. An agent can reproduce the gesture but cannot establish whether first-time authors infer it. A possible copy candidate for human review is “Create a source interaction or link an existing interaction” / “Créer une interaction source ou lier une interaction existante.” No UI change is recommended or included pending that observation.

## Evidence

![English canvas controls on a synthetic root and child](par-30-controls-en.png)

![English canvas after linking existing interactions](par-30-link-existing-en.png)

![French canvas controls on a synthetic graph](par-30-controls-fr.png)

## Validation

- `apps/web/tests/e2e/story-creation.spec.ts` — 1 passed (Chromium).
- `apps/web/tests/e2e/editor.connections.spec.ts` — 6 passed (Chromium; mocked API, covering creation and existing-link drop targets).
- `apps/web/tests/acceptance/author-golden-path.spec.ts` — 1 passed on the local stack (create, persist, reload, resume, simulate).
- `apps/web/tests/acceptance/editor-reliability.spec.ts --grep "a network failure is visible, blocks navigation, and can be recovered safely"` — 1 passed on the local stack.
- A temporary real-stack observation test — 1 passed (click and keyboard creation, existing-interaction link, reload persistence, EN/FR labels). The temporary test and Playwright config are not included in this audit change.

Browser evidence is from Chromium only; Firefox and WebKit were not run. Italian was not checked.

## Scope and follow-up

This audit changes no application code, tests, APIs, persistence, or design-system behavior. The open PR #277 touches `InteractionNode.tsx` and `story-creation.spec.ts`, so this evidence is pinned to the dev revision above and should be rechecked if that PR changes these controls. PR #285 adds a separate audit note; these assets use distinct `par-30-*` names.

Human observation with a new author is still needed to assess comprehension and decide whether to adjust the label or placement. Do not close PAR-30 on the basis of this implementation-only observation.
