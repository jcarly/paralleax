# ADR-052 - HTTP Response Schema Boundaries and Mutation Preflight

**Status:** Accepted  
**Date:** 2026-11-30

## Context

The web client validates successful HTTP responses with Zod schemas loaded from
a separate chunk to keep initial and route bundles within budget. Starting a
mutation before this chunk loads can apply the operation on the server, then
report failure in the browser if the chunk is missing after a deployment. A
retry may repeat a non-idempotent operation.

The web response schemas also reused the native Story import schema at every
depth. Native imports must reject unknown properties, but applying that policy
to HTTP responses makes an additive server field fail an otherwise valid
response, including while a cached web client is still running.

## Decision

- Load success-response schemas before sending state-changing JSON requests and
  binary uploads. GET/HEAD reads keep schema loading parallel with the request.
  A read-only POST must opt into parallel loading explicitly.
- Report module-load failures as `RESPONSE_SCHEMA_UNAVAILABLE`, separately from
  network failures, HTTP errors, and invalid successful responses. Do not retry
  mutations automatically and do not reload the page automatically; a page
  reload can discard unsaved local edits.
- Define the authored Story fields once in `packages/shared`. Derive a strict
  schema for native import and a response schema that strips unknown properties
  at every object level. HTTP validation still enforces required fields,
  primitive types, enum values, and identifier constraints.

## Consequences

- A schema-module failure happens before a state-changing request is sent, so
  that failure cannot leave an uncertain server outcome.
- If a server applies a mutation but returns a malformed success body, the
  client still reports `INVALID_SERVER_RESPONSE`; callers must not assume the
  operation was rolled back or retry it blindly.
- Additive HTTP response fields are ignored by an older client. Changes to
  fields that affect existing behavior still require coordinated API and web
  updates.
- Native Story import stays strict and does not accept unknown authored fields.
- The dynamic response-schema chunk remains lazy, and its existing bundle
  budgets remain in force. A user can reload manually after a stale-chunk error.
