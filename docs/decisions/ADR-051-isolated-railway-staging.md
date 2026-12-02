# ADR-051 - Isolated Railway Staging Project

**Status:** Accepted; operational rollout pending

**Date:** 2026-12-01

## Context

The alpha currently runs in Railway project `fearless-warmth` with one
production environment. It has no staging project. The 2026-12-01 read-only
audit found production API/web services on immutable GHCR image digests, a
PostgreSQL custom image tagged `postgres-ssl:18`, and no staging resources. The
actual PostgreSQL server major remains unverified. No credentials were read.

The existing tag release workflow has published and deployed directly to
production. PAR-21 replaces that flow with a Main-readiness-equivalent tag gate,
validated immutable image publication, manual staging validation and a separate
same-digest production promotion. The implementation is prepared on
`task/par-21-staging-isolation`; it is not active on `main` before merge and has
not been provisioned or exercised against Railway.

PAR-26 generates public browser observability configuration at web-container
startup from validated runtime values and derives CSP origins from that
configuration. The web image carries the immutable Sentry release used for its
source maps.

## Decision

- Use a separate Railway project in the existing workspace, with a
  project-scoped staging `RAILWAY_TOKEN`. Keep the production
  `RAILWAY_API_TOKEN` available only to the protected production promotion job.
  Do not share services, databases, volumes, secrets or cross-project
  references.
- Give staging its own PostgreSQL service and volume, private API, public web
  service and Railway-generated HTTPS domain. Run it in `NODE_ENV=production`
  and send real transactional email only to operator-controlled mailboxes using
  a staging-specific Brevo key and sender.
- Require every Main-readiness-equivalent check, including production image
  validation, to pass on the exact tagged commit before publishing. Build each
  API and web candidate once, validate those image IDs, publish those exact
  artifacts without rebuilding, and record commit, tag, publication run id and
  immutable GHCR digests in a manifest. Publication does not deploy.
- Dispatch staging manually from `main`. Verify the publication run, required
  CI jobs, manifest and digests before staging credentials are available. Deploy
  API first with explicit migrations, then web; run HTTPS, health, readiness and
  smoke checks. Keep automated smoke evidence separate from human author
  validation.
- Dispatch production promotion separately after successful manual staging
  validation. Verify publication, staging and functional records refer to the
  same commit, tag and API/web digests. Deploy those exact digests without
  rebuilding. Serialize deployment workflows and check the exact production
  project/environment before mutation.
- Configure public Sentry/PostHog browser values at runtime. Promote the same
  web digest so the Sentry release remains paired with its source maps. Keep
  `SENTRY_AUTH_TOKEN` as a build-only secret.
- Between campaigns, remove staging deployments while retaining the project,
  services and attached PostgreSQL volume. Do not rely on Serverless sleep.
  Measure volume retention, data integrity and restoration time during the first
  campaign. Full project and volume deletion is a separate teardown choice.
- Protect the public web proxy with Nginx Basic Auth over HTTPS. Store only a
  pre-hashed staging credential as a runtime secret, create the temporary
  htpasswd file with restrictive permissions, and disable auth when unset.
  Protect application, runtime-config, API, SSE and import routes; exempt only
  exact `/healthz`. Strip Basic Authorization before proxying API requests while
  preserving Paralleax cookies. Optional smoke and MCP client support must not
  log or persist the credentials. Do not add OAuth work to solve this proxy
  requirement.

The implementation lives in the PAR-21 changes, including the staging plan in
[`docs/operations/staging-environment.md`](../operations/staging-environment.md).

## Decisions and Gates

D1 (same-workspace separate project and project-scoped token), D6 (remove
deployments but retain the PostgreSQL volume), and D8 (Nginx Basic Auth with
MCP support) were confirmed on 2026-12-01. D2 (dedicated Brevo delivery and
operator-controlled mailboxes), D3 (generated Railway domain), and D5
(single-operator manual workflow without an extra approver) are settled. D4 is
implemented by PAR-26.

D7 remains an operational prerequisite: the production image tag
`postgres-ssl:18` does not prove the server version. An operator with authorized
read-only database access must run `SHOW server_version` and record only the
result. Do not bypass missing access or use production credentials from staging.

No Railway resource, domain, real secret or deployment may be created until the
operator reviews the resource/cost plan, token boundaries and first-campaign
checks in the staging runbook. Do not close PAR-21 when code is merged; keep it
open until an isolated staging deployment, human validation, same-digest
promotion evidence and volume-retention check are available.

## Consequences

- On this branch, the release workflows, staging IaC, automated evidence checks
  and Basic Auth compatibility are implemented and covered by local/CI tests.
  The release change must be reviewed and merged before tag publication stops
  deploying directly to production and the manual workflows become active.
- No Railway environment has been provisioned and no live staging or promotion
  check has run. The accepted architecture does not claim operational readiness.
- The staging project is isolated by project boundary and token scope, but still
  shares the same Railway workspace and its plan subscription.
- Staging has real email delivery and no test outbox. The smoke workflow cannot
  verify mailbox registration, editor behavior, simulation or persistence;
  those require the separately recorded human validation checklist.
- The retained volume continues to store test data and incur storage charges.
  Apply a retention period and measure recovery before relying on preservation.
- Basic Auth has one shared rotating secret, without per-user audit, SSO or
  identity lifecycle. When the secret is unset, production and local development
  remain unauthenticated.
