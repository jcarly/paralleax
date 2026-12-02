# Architecture Decision Records

This folder records accepted architecture and product-shaping decisions.

## Decisions

- [ADR-001 - Minimal MVP](ADR-001-minimal-mvp.md)
- [ADR-002 - React, NestJS, and TypeScript](ADR-002-stack.md)
- [ADR-003 - Engine First](ADR-003-engine-first.md)
- [ADR-004 - React Flow Boundary](ADR-004-react-flow-boundary.md)
- [ADR-005 - PostgreSQL Story Persistence](ADR-005-postgresql-story-persistence.md)
- [ADR-006 - Users, Sessions, and Story Ownership](ADR-006-users-and-sessions.md)
- [ADR-007 - Relational Story Persistence](ADR-007-relational-story-persistence.md)
- [ADR-008 - Authored Locations and Runtime Location State](ADR-008-location-state.md)
- [ADR-009 - Characters as Current-Interaction Context](ADR-009-character-presence.md)
- [ADR-010 - Character Stats as Reconstructable Reader State](ADR-010-character-stats.md)
- [ADR-011 - PostgreSQL Logical Recovery Baseline](ADR-011-postgresql-recovery.md)
- [ADR-012 - Versioned Reader Progress JSON](ADR-012-versioned-reader-progress-json.md)
- [ADR-013 - Recursive Item Instance Graph](ADR-013-recursive-item-instance-graph.md)
- [ADR-014 - Items Are Not Owned by Locations](ADR-014-items-are-not-owned-by-locations.md)
- [ADR-015 - Restore Location-Owned Item Roots](ADR-015-location-owned-item-roots.md)
- [ADR-016 - Client-Side Interface Internationalization](ADR-016-interface-internationalization.md)
- [ADR-017 - Global Administration and Story Access Control](ADR-017-story-access-control.md)
- [ADR-018 - Anchored Review Comments](ADR-018-anchored-review-comments.md)
- [ADR-019 - Editor-only Graph and Reader Comments](ADR-019-editor-graph-reader-comments.md)
- [ADR-020 - Live Story Collaboration by Authorized Invalidation](ADR-020-live-story-collaboration.md)
- [ADR-021 - Generalize Stats into Typed Story Variables](ADR-021-typed-story-stats.md)
- [ADR-022 - Reader and Simulation Save Slots](ADR-022-reader-and-simulation-save-slots.md)
- [ADR-023 - Durable Authored Story Change History](ADR-023-durable-story-change-history.md)
- [ADR-024 - Structured Conditional Rich Text](ADR-024-structured-conditional-rich-text.md)
- [ADR-025 - Trigger Condition Groups and Seeded Probability](ADR-025-trigger-condition-groups-and-seeded-probability.md)
- [ADR-026 - Persisted Trigger Choice Timers](ADR-026-persisted-trigger-choice-timers.md)
- [ADR-027 - Paginated Story Read Projections](ADR-027-paginated-story-read-projections.md)
- [ADR-028 - Brevo HTTPS Transactional Email Delivery](ADR-028-brevo-transactional-email-api.md)
- [ADR-029 - Flat Persisted Groups](ADR-029-flat-persisted-groups.md)
- [ADR-030 - Optional Privacy-Preserving Sentry Monitoring](ADR-030-sentry-observability.md)
- [ADR-031 - Verified-Email Registration Without a Shared Access Code](ADR-031-verified-email-registration.md)
- [ADR-032 - Complete Import Reports and Warning Confirmation](ADR-032-import-report-confirmation.md)
- [ADR-033 - Unlisted Story Visibility](ADR-033-unlisted-story-visibility.md)
- [ADR-034 - Collaborative Editing and Offline Authoring](ADR-034-collaborative-offline-authoring.md)
- [ADR-035 - Nested Group Navigation](ADR-035-nested-group-navigation.md)

- [ADR-036 - Exclusive Direct Group Membership](ADR-036-exclusive-group-membership.md)
- [ADR-037 - Group Tree Authoring](ADR-037-group-tree-authoring.md)
- [ADR-038 - Deterministic Typed Stat Expressions](ADR-038-typed-stat-expressions.md)
- [ADR-039 - Automated Architecture Guardrails](ADR-039-automated-architecture-guardrails.md)
- [ADR-040 - Reader and Simulation Runtime Checkpoints](ADR-040-reader-simulation-runtime-checkpoints.md)
- [ADR-041 - Strict Quality Gates and Native Baselines](ADR-041-strict-quality-gates-and-native-baselines.md)
- [ADR-042 - Tiptap and CodeMirror for Rich Text Authoring](ADR-042-tiptap-and-codemirror-rich-text-authoring.md)
- [ADR-044 - Railway App Services as a Named IaC Partial](ADR-044-railway-apps-partial-iac.md)
- [ADR-045 - Shared Interaction Presentation Across Authoring and Reading Views](ADR-045-shared-interaction-presentation.md)
- [ADR-046 - Target Project Structure: Pragmatic Ports and Adapters](ADR-046-target-project-structure.md)
- [ADR-047 - Local MCP Adapter over the HTTP API](ADR-047-local-mcp-adapter-over-http-api.md) (prototype)
- [ADR-048 - PostHog Surveys for Voluntary In-App Feedback](ADR-048-posthog-survey-feedback.md)
- [ADR-049 - Portable Trigger Probability Identity](ADR-049-portable-trigger-probability.md)
- [ADR-050 - Editorial Change Batches: Preview, Diff and Commit](ADR-050-editorial-change-batches.md)
- [ADR-051 - Isolated Railway Staging Project](ADR-051-isolated-railway-staging.md) (operational rollout pending)
- [ADR-052 - HTTP Response Schema Boundaries and Mutation Preflight](ADR-052-http-response-schema-boundaries.md)

## Proposals

- [ADR-043 - Ink-Inspired Narrative Content Source](ADR-043-ink-inspired-narrative-source.md) (Proposed)

## Maintenance

Add or update an ADR when a decision changes the product scope, architecture,
domain model, persistence strategy, test strategy, or long-term technical
direction.
