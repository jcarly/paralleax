# Creator Alpha Deployment

Status: Required operator runbook

Last reviewed: 2026-12-01

## Scope

This runbook prepares Paralleax for a small creator alpha. Account creation is
open while enabled, but every new account must verify its email address before
sign-in. This runbook does not authorize public story publication or anonymous
reading. The deployment remains provider-neutral: a hosting provider, managed
PostgreSQL service, public domain, and operator contact must be selected before
production registration is enabled or user projects are retained as valuable
data.

Guided usability sessions may use explicitly disposable test Stories in a
controlled non-production environment after the alpha notice and standard
account, access, and privacy safeguards are ready. Do not use those sessions to
accept valuable project data. Complete the provider and operator gates below
before authors rely on the service to retain their projects.

The authoring guide stores only its step and active Story pointer in the
browser's account-scoped `localStorage`; it does not send guide activity to an
analytics service. Do not enable journey milestones or a post-Simulation survey
until an explicit consent flow and the alpha notice describe the purpose, fields,
provider, and retention. The separate PostHog feedback survey is voluntary and
sends only sanitized answers with normalized context, but PostHog receives the
client IP address. Review the [PostHog runbook](posthog-feedback.md) and reflect
it in the tester notice before collecting responses.

## Required Topology

Use one public HTTPS origin for the browser and API:

```text
browser → TLS edge → Paralleax web container → /api proxy → API container → managed PostgreSQL
```

The web container serves the Vite build, applies browser security headers, and
proxies `/api` to the private API service. The API rejects production mutations
whose `Origin` header does not exactly match `CORS_ORIGIN`. Do not expose the API
container directly to the public Internet.

The hosting edge must terminate TLS, redirect HTTP to HTTPS, and add HSTS after
the domain and certificate have been verified. Keep the web and API containers
on a private network.

## Provider Gates

Before accepting valuable user-created project data, record evidence for all of
the following. Test accounts and feedback remain subject to the alpha notice and
the service's normal security, access, and privacy controls:

- separate staging and production projects (the accepted [staging plan](staging-environment.md) is implemented in PAR-21; staging is not provisioned yet);
- a managed PostgreSQL database, configured as Railway `postgres-ssl:18` (confirm the running version with `SHOW server_version`; the repository verifies backups on 17 and 18) with encrypted connections;
- automated encrypted backups in a separate failure domain;
- a completed restore drill following the PostgreSQL recovery runbook;
- secret-manager entries for every production environment value;
- application logs, error reporting, uptime probes, and alert recipients;
- the operator identity, contact address, retention period, and incident channel
  in the alpha-test notice;
- a validated account-data request procedure and staging rehearsal following
  the [Account Data Requests runbook](account-data-requests.md). The current
  draft records implementation gaps and does not authorize real data changes;
- a tested application-image rollback and a separate database recovery decision.

## Environment

Use `.env.production.example` only as a list of required names. Store real values
in the provider secret manager, never in a deployed file or the repository.

For the private alpha, use:

```dotenv
NODE_ENV=production
CORS_ORIGIN=https://alpha.example.com
REGISTRATION_MODE=open
BREVO_API_KEY=<brevo-api-key-kept-in-the-secret-manager>
EMAIL_FROM=Paralleax <accounts@alpha.example.com>
# EMAIL_REPLY_TO is optional.
POSTGRES_SSL=true

# API runtime DSN; the API release identity is embedded in its immutable image.
SENTRY_DSN=https://<api-public-key>@o<organization>.ingest.sentry.io/<project>
# Web runtime monitoring. Public browser configuration; never pass these as build arguments.
VITE_SENTRY_DSN=https://<web-public-key>@o<organization>.ingest.sentry.io/<project>
```

`BREVO_API_KEY` must contain a Brevo API key, not an SMTP key. The API sends
transactional messages over HTTPS so deployment plans that block outbound SMTP
do not require a mail-port exception.

To enable the optional contextual feedback button, also set
`VITE_POSTHOG_PROJECT_TOKEN`, `VITE_POSTHOG_API_HOST`, and
`VITE_POSTHOG_FEEDBACK_SURVEY_ID` on the running web service. Sentry and PostHog
browser values are public runtime settings, not server secrets. Follow the
[PostHog feedback runbook](posthog-feedback.md) before collecting tester
responses.

Open registration does not grant a session immediately: the user must consume
the verification link delivered to their email address. Set
`REGISTRATION_MODE=closed` whenever no more accounts should be created. The API
rejects the removed `access-code` mode and `REGISTRATION_ACCESS_CODE` setting;
delete both legacy values from the deployment environment before release.

## Build And Release

The multi-stage `Dockerfile` uses Node 26, matching the repository and CI.
`npm run test:operations` fails when the Node major of the production or
development Docker image or of CI differs from `engines.node` in `package.json`,
and CI runs it for every Dockerfile or workflow change, so a Node upgrade changes
all of them together.

The `Dockerfile` has two production targets. Each compiles the shared
package and only the application in its target, so web source changes do not
affect the API image build and vice versa:

```bash
docker build --target api --tag registry.example/paralleax-api:<commit> .
docker build --target web --tag registry.example/paralleax-web:<commit> .
```

Use immutable commit or digest references. Normal pull requests target `dev` or
`release/*` and run affected-area validation (including lint, typechecking,
workspace coverage and builds, PostgreSQL and browser/MCP checks as applicable).
Docker, production Compose, deployment, or dependency-manifest changes also
trigger production image validation. The `Integration readiness` check requires
all applicable jobs to succeed.

Only promotion PRs from this repository's `dev` or `release/*` may target
`main`. They and pushes to `main` run exhaustive validation, including
performance, stress, restore, large-story acceptance and production image
checks. The `Main readiness` check requires every validation job to succeed.
Protect `main` with required PRs, up-to-date branches, no force pushes, and
the required `Main readiness` check; protect `dev` and `release/*` with
required PRs and `Integration readiness`. Configure these repository rules
outside the workflow. Use merge commits for promotion, then synchronize
`main` back into integration branches.

Create a version tag only on the intended commit of `main` after its
Main-readiness checks succeed. The tag release must also pass `Release target`,
all Main-readiness-equivalent jobs on that exact commit, production image tests
against the exact candidate image IDs, and `Release readiness`. The publication
workflow pushes those tested image IDs without rebuilding, verifies anonymous
digest pulls, records the commit, tag, run id and API/web digests in an immutable
manifest, and has no Railway credential or deploy step.

Staging and production deployments are separate manual workflows dispatched
from `main`. Staging verifies the publication run and manifest before its
project-scoped token becomes available, deploys API migrations and waits for
`/api/ready` before the web digest, and records automated smoke results
separately from the human author checklist. Manual staging validation has two
phases: capture active deployment IDs before browser tests, then compare them
afterward before recording results.
Production promotion requires that successful functional checklist and verifies
all run ids, source commit, tag and both digests before its production-only token
is available. It deploys the same digests without rebuilding. Deployment
workflows are serialized and validate their Railway project and environment.

Until these PAR-21 changes are reviewed, merged and configured, `main` retains
the audited tag workflow: it publishes and deploys directly to production. Do
not create a production tag to test the new path. No tag or Railway deployment
was created by the PAR-21 implementation work.

See the [staging plan](staging-environment.md#immutable-images) for artifact
validation, manual records, token boundaries and pre-provisioning cost review.

The release tags each image with the version and source commit for discovery,
but Railway receives `ghcr.io/...@sha256:...` references. The web image stores
the version tag used for its source-map upload and serves it as the browser
release at startup. It travels with the digest and cannot be overridden by a
stale runtime `VITE_SENTRY_RELEASE`. The API image also embeds the version tag
as `SENTRY_RELEASE`. For local Compose builds, `VITE_SENTRY_RELEASE` is an
optional build argument; without it browser monitoring falls back to the package
version and uploaded source maps need a matching release.
If browser source maps are enabled, store `SENTRY_AUTH_TOKEN` as a GitHub Actions
secret. Only the web image build mounts it as a BuildKit secret; it is not passed
to the API build, a build argument, or the final image. Local production Compose
uses the same build-secret mount when `SENTRY_AUTH_TOKEN` is present in the
operator environment. Since BuildKit does not include secret contents in its
cache key, use `docker compose build --no-cache web` after adding or rotating the
local token so a cached web layer cannot skip the upload.

Run the API image once as a migration job before replacing application traffic:

```bash
node apps/api/dist/main.js --migrate
```

Only start the new API after the migration succeeds. Readiness must remain out
of service until PostgreSQL is reachable and the latest migration is present.

For a local production-shaped smoke environment connected to a non-production
managed database:

```bash
docker compose --env-file .env.production -f compose.production.yaml up --build
```

The Compose file runs the migration container first, then the API, then the web
container after API health succeeds. It intentionally does not create a
PostgreSQL service. Valuable alpha projects must use the selected managed
service; disposable session data must stay in the isolated test environment and
follow its stated reset/retention limit.

### Railway

Railway does not run this Compose topology as one container. The production
project contains PostgreSQL, `@paralleax/api`, and `@paralleax/web`; the app
services run immutable GHCR images selected by the release workflow. Native
GitHub auto-deploy must not replace a validated image.

The production project is `fearless-warmth`, environment `production`; the
application services are `@paralleax/api` and `@paralleax/web`. A read-only
inventory on 2026-12-01 found both services using immutable public GHCR image
digests and PostgreSQL using the custom `postgres-ssl:18` image tag. There is no
staging project. The actual PostgreSQL server version remains unverified; the
tag is not proof. No database credentials were read. The new manual workflows
are not active on `main` until PAR-21 is merged and their environments and
secrets are configured.

The `.railway/railway.ts` production partial owns only the API and web services.
PostgreSQL and its volume remain outside that partial. The production partial
was not applied as part of PAR-21. The app settings are authored in
`.railway/railway.ts` as the named
`paralleax-apps` partial. It owns only `@paralleax/api` and `@paralleax/web`.
Postgres and `postgres-volume` remain outside IaC ownership, so a plan for this
partial must not list either resource. For the initial migration, the file
explicitly declares the existing `jcarly/paralleax` `main` source for both
services: the tested CLI plan would otherwise replace each `source.repo` and
`source.type` with `null`. GitHub Actions still selects immutable image digests
for tagged releases; this GitHub declaration is a one-time migration bootstrap,
not a permanent release source. The file declares the existing app variable
names with `preserve()` so Railway keeps their values, including secrets and
service references, without exposing them in Git. Add or remove a
name in that preserve list whenever an app variable is added or retired.
Existing private network endpoints and the `paralleax.app` web domain are also
represented in IaC; Railway-generated service domains remain provider-managed.

The production partial still declares GitHub `main` as the bootstrap source,
while the audited live application services now use immutable GHCR image
digests. This is known source drift. Do not run `railway config apply` against
the production project or accept a plan that changes either image source. No
production settings, variables, domains or services were changed by PAR-21.
Reconcile this source-of-truth mismatch in a separately reviewed production IaC
change before any future production plan/apply.

Configure the GitHub Actions environments before the new workflow path is
activated:

- Protect `main` with PR review and required CI checks; restrict `staging` and
  `production` deployment environments to `main`. Add a project-scoped
  `RAILWAY_TOKEN` only to `staging`; add the existing `RAILWAY_API_TOKEN` only
  to `production`. Never expose the production token to staging or publication.
- Set only `STAGING_RAILWAY_PROJECT_ID` and `STAGING_DEPLOYMENT_URL` as staging
  variables. Add `RAILWAY_TOKEN`, `STAGING_BASIC_AUTH_USER`, and
  `STAGING_BASIC_AUTH_PASSWORD` as staging environment secrets; set only the
  username and pre-hashed password on the Railway web service. Database/session
  and Brevo secrets belong to the staging Railway services, not GitHub. Do not
  copy production values. The workflow does not require service ids or an
  environment id.
- If browser source-map uploads are enabled, keep `SENTRY_AUTH_TOKEN` in the
  publication workflow as a BuildKit secret and `SENTRY_ORG`, `SENTRY_PROJECT`,
  and optional `SENTRY_URL` as Actions variables. Railway does not need the
  build token.
- Keep both GHCR packages public if the workflows are expected to pull without
  a registry credential. The publication workflow checks anonymous digest pulls
  before it records the manifest.

The workflows are inactive on `main` until merged and configured. The staging
project and its required secrets/domain have not been created. Review and approve the
project-only IaC plan and cost estimate in the [staging plan](staging-environment.md)
before provisioning.

The promotion workflow deploys a digest but does not create Railway
credentials. The production IaC partial keeps the API migration pre-deploy command
`node apps/api/dist/main.js --migrate`, the `/api/health` API healthcheck, and
the `/healthz` web healthcheck configured for the image source.

Configure the `api` service with these variables:

```dotenv
RUNTIME_TARGET=api
PORT=3000
NODE_ENV=production
DATABASE_URL=${{Postgres.DATABASE_URL}}
POSTGRES_SSL=true
CORS_ORIGIN=https://${{web.RAILWAY_PUBLIC_DOMAIN}}
REGISTRATION_MODE=open
SENTRY_DSN=<api-sentry-dsn>
```

Do not override `SENTRY_RELEASE` at runtime. The API image gets the version tag
at build time, just as the web image stores the release used for source-map
upload.

The `Postgres` and `web` names in reference variables are case-sensitive and
must match the Railway service names. A custom public domain may replace the
generated web domain in `CORS_ORIGIN`. Do not generate a public domain for the
API service. The IaC API config runs migrations as a Railway pre-deploy command,
then uses `/api/health` to verify that the HTTP process is listening. The
production promotion workflow deploys web after this process healthcheck and
checks database/schema readiness through `/api/ready` in the final smoke step.

Keep the `web` service's public domain on container port `8080` and set:

```dotenv
PORT=8080
API_HOST=${{api.RAILWAY_PRIVATE_DOMAIN}}
API_PORT=3000
```

Configure browser monitoring on the web service at runtime, before deploying a
new image: `VITE_SENTRY_DSN` and optionally `VITE_SENTRY_TRACES_SAMPLE_RATE`. To enable feedback, set all three
`VITE_POSTHOG_PROJECT_TOKEN`, `VITE_POSTHOG_API_HOST`, and
`VITE_POSTHOG_FEEDBACK_SURVEY_ID`. These values are public. Missing or invalid
values disable the corresponding integration. The container generates a
same-origin `/runtime-config.json` with `Cache-Control: no-store`, and derives
CSP origins from the validated configuration. No production value is a default.
Use different projects and surveys for each environment.

Before promotion, verify the web service has the intended public
`VITE_SENTRY_DSN`, `VITE_POSTHOG_PROJECT_TOKEN` and `VITE_POSTHOG_API_HOST` in
its runtime environment; migrate any values still present only in old build
configuration. Set
`VITE_POSTHOG_FEEDBACK_SURVEY_ID` for that project, and set
`VITE_SENTRY_TRACES_SAMPLE_RATE` only if tracing is wanted. These names remain
for compatibility with Vite and local `.env` files; production Docker builds no
longer bake their values into the bundle. Leave an integration's values empty
to disable it. The 2026-12-01 audit did not inspect these runtime values; confirm
the effective configuration with `/runtime-config.json` and CSP before promotion. Remove stale
runtime `VITE_SENTRY_RELEASE`; the web image ignores it and uses the immutable
release identifier stored alongside the source maps for that digest. Verify the
generated JSON, effective CSP, and reporting in a safe environment before
promoting the same API and web digests. The source-map upload continues to use
`SENTRY_AUTH_TOKEN` as a BuildKit secret; never put it or a PostHog private key
in a browser variable.

Nginx listens on `PORT`, and both image and Railway healthchecks use that same
value. Keep the public-domain target port and `PORT` aligned; `8080` is the
documented default.

`API_HOST=api` is only the Docker Compose default. Railway private DNS uses a
name under `railway.internal`; leaving the Compose default in Railway makes
the `/api` proxy target invalid. Nginx resolves that target at request time so
the web process and `/healthz` can start while the API service or its private DNS
is still converging. The web image explicitly enables the official Nginx
entrypoint's local-resolver discovery so this runtime resolution uses Railway's
container DNS. API requests remain unavailable until the target resolves. Deploy
the API successfully before the web service, then run the release verification
below.

## Release Verification

After every deployment:

1. Confirm the provider reports both containers healthy.
2. Run `npm run smoke:deployment -- https://alpha.example.com`.
3. On an isolated test stack and database, run the real-stack browser acceptance
   path. Its API must run with `NODE_ENV=test` and `TEST_EMAIL_OUTBOX=true` so the
   harness can follow a verification link without exposing test messages from the
   production deployment:
   `PARALLEAX_ACCEPTANCE_BASE_URL=https://acceptance.example.com npm run test:acceptance`.
   It creates a uniquely named test account and Story and must not target the
   production user database.
4. On staging, complete the recorded manual validation workflow: verify email
   registration, create and reload authored content, run Simulation Mode, and
   confirm production Secure-cookie and Origin behavior.
5. On production, confirm the image digests, migration id, backup identifier,
   smoke result, operator and deployment time. Do not use production for staging
   acceptance journeys.

## Monitoring And Alerts

Probe `/healthz` for the public web path, `/api/health` for API liveness, and
`/api/ready` for PostgreSQL/schema readiness. Alert on sustained non-2xx results,
HTTP 5xx spikes, repeated restarts, database saturation, backup age, failed
backups, and disk or connection exhaustion.

Application logs contain request ids but intentionally exclude request bodies,
cookies, tokens, and query strings. Configure an error-reporting service to keep
the request id while applying the same redaction rules.

### Sentry

Sentry is optional and disabled until its DSN is configured. Use separate API
and browser projects where practical, and set the same immutable release value
for both so an incident can be tied to one deployed image. The integration sends
only error type, stack location, release, environment, request id, method,
status, and stable application error code. It removes users, story content,
request/response data, cookies, headers, query parameters, breadcrumbs, local
variables, source context, and exception messages before delivery.

Tracing is off unless `SENTRY_TRACES_SAMPLE_RATE` or
`VITE_SENTRY_TRACES_SAMPLE_RATE` is explicitly set to a number from `0` to `1`.
Begin with a small rate such as `0.05`, review the resulting data and volume,
then adjust deliberately. Browser trace headers are restricted to same-origin
`/api` requests.

Browser source maps are generated and uploaded only when all of
`SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` are present during the
web build. The build fails if only a subset is configured, deletes `.map` files
after a successful upload, and disables the plugin's own telemetry. Do not serve
source maps publicly.

## Rollback And Recovery

Application rollback means redeploying the previous immutable API and web image
digests. It does not reverse database migrations. Migrations are forward-only.

If a release fails without data corruption, stop the new application instances,
restore the previous image digests, and verify readiness and the smoke suite. If
data corruption is possible, stop writes and follow the PostgreSQL recovery
runbook: restore into a separate database, verify it, and switch the secret-managed
connection only after validation.

Never perform the first restore drill during an incident.

## Remaining Boundary

This foundation does not provide provider-managed scheduling, TLS, DNS, secrets,
monitoring, an executable manual account export/deletion procedure (see
[Account Data Requests](account-data-requests.md)), account self-service export
or deletion, or legal approval.
Transactional email is required for registration, verification, and recovery;
operating the Brevo account, its authenticated sender domain, API credentials,
deliverability monitoring, and retention policy remains an operator responsibility
before registration is enabled.
