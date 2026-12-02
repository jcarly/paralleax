# Staging Environment Plan

Status: PAR-21 implementation prepared; operational proof is pending.

Last reviewed: 2026-12-02

Tracking: PAR-21. Decision record: [ADR-051](../decisions/ADR-051-isolated-railway-staging.md).

## Purpose

Staging validates a release candidate in a production-shaped stack that cannot
read, write or delete production data or credentials. It satisfies the "separate
staging and production projects" gate in the
[alpha deployment runbook](alpha-deployment.md#provider-gates).

The repository changes prepare the isolation, workflows, IaC and Basic Auth
checks. They do not create or configure Railway resources. Do not provision
until the operator has reviewed and approved the resource, cost and credential
plan below.

## Audit Of The Current Setup

Checked on 2026-12-01 (read-only).

| Area                | Finding                                                                                                                                                                                                                                                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Railway projects    | One project, `fearless-warmth`, with one `production` environment: `@paralleax/api`, `@paralleax/web`, `Postgres` (`postgres-ssl:18`) and `postgres-volume` (500 MB). There is no staging project or environment.                                                                                                                                                   |
| PostgreSQL runtime  | The read-only inventory reports the custom image tag `postgres-ssl:18`. Railway's managed-database inspection actions reject this custom template (`INVALID_ARGUMENT`), and the available deployment logs do not report the server version. The actual `SHOW server_version` result is unverified; the image tag is not proof. No credentials were read or exposed. |
| Application sources | Both services run immutable `ghcr.io/jcarly/...@sha256:` images. Today the tag workflow builds them and immediately deploys them to production.                                                                                                                                                                                                                     |
| IaC                 | `.railway/railway.ts` declares `project('fearless-warmth')` and the `paralleax-apps` partial, with `domains: paralleax.app` and a GitHub `main` bootstrap source. It cannot be reused for another project as is.                                                                                                                                                    |
| Release workflow    | On current `main`, tag run `46638589053` for `0.0.9` published images and deployed both digests directly to production. The PAR-21 branch replaces that path with tested candidate publication and separate manual staging/promotion workflows; the new path is not active until merged and configured.                                                             |
| Token scope         | The production release currently uses `RAILWAY_API_TOKEN`. Staging should use a project-scoped `RAILWAY_TOKEN` secret in the same workspace; it must never receive the production `RAILWAY_API_TOKEN`. Use a separate workspace only if the project token cannot perform the required image deployment.                                                             |
| Web image           | PAR-26 now generates `/runtime-config.json` at container startup from validated public runtime variables. The same web digest can use separate Sentry/PostHog settings per environment; the bundle contains no environment-specific DSNs, tokens or hosts. The CSP is derived from that effective configuration.                                                    |
| Sentry release      | The web image carries the immutable release value used for its source maps. Runtime configuration reads that image value, not a stale runtime override. `SENTRY_AUTH_TOKEN` is only a BuildKit build secret.                                                                                                                                                        |
| Email               | `TEST_EMAIL_OUTBOX` and the `/api/test/auth/emails/latest` route exist only under `NODE_ENV=test`. `NODE_ENV=production` is the only mode with `Secure` cookies, the exact-`Origin` guard on mutations, helmet CSP and JSON logs.                                                                                                                                   |
| Acceptance suite    | `npm run test:acceptance` against `PARALLEAX_ACCEPTANCE_BASE_URL` needs the test outbox, hence `NODE_ENV=test`, so it cannot validate production cookie or origin behaviour.                                                                                                                                                                                        |

## Target Topology

```text
browser → Railway edge (HTTPS, generated staging domain)
        → web service (public, port 8080, required staging Basic Auth, /api proxy)
        → api service (no public domain, railway.internal only)
        → staging-only Postgres (own volume)
```

Everything lives in a new Railway project, for example `paralleax-staging`, with
a single `staging` environment. Services keep the production names
(`@paralleax/api`, `@paralleax/web`, `Postgres`) so reference variables and the
runbook stay identical.

### Isolation rules

1. A separate Railway project in the existing workspace (D1). Use a
   project-scoped `RAILWAY_TOKEN` for staging and keep the production
   `RAILWAY_API_TOKEN` in the production promotion job only. Do not share
   variables, cross-project references or PostgreSQL connections with
   production. Use a separate workspace only if the project token's actual
   scope is insufficient; that adds a plan subscription.
2. The API has no public domain. The web proxy reaches it through
   `API_HOST=${{api.RAILWAY_PRIVATE_DOMAIN}}` and `API_PORT=3000`.
3. Staging secrets are generated for staging. Nothing is copied from production:
   separate Railway database variables form an encoded connection URL at API
   startup, the Brevo key is separate, and no database dump from production is
   restored.
4. Browser configuration is public and environment-specific at runtime. The
   web image generates `/runtime-config.json` at startup from validated
   `VITE_SENTRY_*` and `VITE_POSTHOG_*` values; none are image build arguments
   or defaults. Empty or invalid integration settings disable that integration.
   A configuration-fetch or parse failure leaves the application usable with
   optional browser monitoring and feedback disabled. The CSP origins come from
   the same accepted settings. Never put private credentials in these browser
   variables; they are visible to every visitor.
5. The Sentry browser release is embedded in the immutable web image from the
   release tag used for source-map upload. Runtime settings cannot change it,
   so the release identifier remains consistent with the maps when the same
   digest is promoted. Keep `SENTRY_AUTH_TOKEN` as a build-only secret and keep
   API `SENTRY_DSN`/credentials in API runtime configuration.
6. Staging data is disposable. It is never a source for valuable projects, and
   its backups are not part of the production recovery chain.

## Immutable Images

The goal is build/publish once, validate those immutable artifacts in staging,
then manually promote the exact same API and web digests to production. Runtime
configuration may differ by environment; rebuilding for staging or production
breaks this guarantee.

### Release path implemented by PAR-21

Current `main` retains the audited tag behavior until this branch is merged. Do
not create a production tag to exercise the new workflows. After merge, use
this path:

1. **Release target and exhaustive validation:** the tag must be semver and
   point to a commit reachable from `main`. Require `Release target`, every
   Main-readiness-equivalent check and `Release readiness` to pass on that
   exact commit. `Production images` runs migrations on synthetic PostgreSQL 18,
   API/web readiness, Nginx Basic Auth, runtime configuration, upload and proxy
   checks against the candidate images.
2. **Publish tested images once:** `Production images` archives the same Docker
   image IDs it tested. `Publish release` loads those images, validates their
   commit/version labels, pushes them to public GHCR without rebuilding, then
   pulls each digest anonymously and compares its image ID with the tested ID.
   It attaches a run-attempt-specific immutable Actions artifact containing the
   source commit, tag, publication run id and both full
   `ghcr.io/...@sha256:...` references. It has no Railway token and does not
   deploy.
3. **Manual staging deploy:** an operator dispatches `Manual staging deployment`
   from `main` with the publication run id. The workflow downloads that run's
   manifest and verifies the source run, every required CI job, commit/tag and
   digest pair before it receives staging credentials. It validates the target,
   starts PostgreSQL from its reviewed image source if D6 removed its deployment
   (keeping the attached volume), deploys the API digest with pre-deploy
   migrations, then the web digest after Railway's `/api/ready` gate succeeds.
   It requires staging Basic Auth configuration before any Railway mutation,
   checks that only web has the configured public domain, verifies the API and
   PostgreSQL have none, and probes the public web with no credentials, wrong
   credentials and correct credentials. It writes the active API/web deployment
   IDs and runtime image digests into the automated record.
4. **Manual functional validation:** dispatch `Record manual staging
validation` with phase `begin` and the successful staging run id before the
   browser checks. After it captures the active IDs, run registration/email,
   authoring/reload, simulation and Secure-cookie/origin guard checks. Then
   dispatch the same workflow with phase `complete`, the begin run id and the
   check results. Staging deployment and validation workflows share one GitHub
   concurrency group. The complete phase compares active IDs and digests at
   both ends and fails if either service redeployed, including a redeploy of the
   same digest. Complete the window within four hours.
5. **Manual production promotion:** an operator dispatches `Manual production
promotion` with that successful manual-validation run id. Before the
   production job receives the production token, it verifies publication,
   staging and functional run metadata plus all matching commits, tags and
   digests. It deploys the same API digest then web digest and runs the
   production HTTPS/health/readiness smoke check. No manually retyped image is
   accepted.

The publication, automated staging, manual functional and production records
are separate artifacts. The functional artifact carries both deployment
snapshots and the begin-run metadata. Run ids, deployment IDs and digest pairs
are checked at each handoff. Neither deployment workflow rebuilds or
substitutes an image tag.

### Railway CLI deployment evidence

The workflows pin Railway CLI 5.68.0. In that version, `service list --json`
distinguishes `source.image` (configured image source) from `deploymentId` (the
deployment currently serving) and `latestDeployment`. The workflow requires the
active and latest IDs to match and both statuses to succeed. It then finds that
exact ID in `deployment list --json` and compares `meta.imageDigest` with the
release manifest. It never uses the configured source as proof of the running
image. Missing IDs, a rollout in progress, an absent runtime digest or a
mismatch fail closed. Railway currently exposes `meta.imageDigest` in this CLI
response, but does not document it as a stable audit guarantee; operational
readiness remains gated on a live first-run verification of the returned value.
A new deployment ID is a different target even if the image digest is unchanged.

The manual window uses two short workflow runs around the operator's tests,
without a new service: `begin` verifies the target before testing, and
`complete` checks it again afterward. The shared concurrency group prevents a
GitHub-triggered staging deployment from overlapping either capture. A
deployment between the two runs is detected by its changed ID at completion.
Out-of-band Railway deployments are also detected at the next capture. The
staging API healthcheck uses `/api/ready`, which checks PostgreSQL and the latest
migration before the web deployment begins. Production promotion currently
waits on the API process healthcheck and checks database readiness in its final
smoke step; the workflow title and runbook reflect that order.

The staging validation job uses `contents: read` and `actions: read` to verify
run metadata and download artifacts. The deploy job runs from `main` in the
branch-restricted GitHub Actions `staging` environment and receives only the
project-scoped `RAILWAY_TOKEN`; the published GHCR images are public, so it does
not need `packages: read`. See Railway's
[token scopes](https://docs.railway.com/integrations/api#choosing-a-token-type).
Production promotion runs separately, and only its deploy job receives the
existing `RAILWAY_API_TOKEN`. The manual dispatch is the single operator's
deployment control; no additional GitHub environment approver is required.
The staging token is restricted to the separate staging project in the same
workspace (D1). Verify it can list staging deployments and deploy a public GHCR
digest after provisioning. Never give the staging job the production token.

### Runtime browser configuration (implemented by PAR-26)

`deploy/sentry-csp.envsh` generates the allowlisted browser config at web
container startup; Nginx serves the same-origin `/runtime-config.json` with
`Cache-Control: no-store`. `deploy/runtime-config.jq` validates and serializes
only the public Sentry DSN, optional tracing rate, PostHog project token, host
and feedback survey id, plus the immutable release file copied into the image.
The source bundle has no environment-specific observability values. CSP
connect origins are derived from this generated config, and the web application
continues to start when configuration cannot be loaded. Incomplete Sentry or
PostHog settings leave the relevant integration disabled. Development continues
to use Vite's local `.env` values; the container-generated config applies to the
production image.

Before the first deployment of this image, migrate the intended public Sentry
and PostHog values from build configuration to the web service's runtime
environment. Keep source-map upload credentials in the build secret only. D4
is decided: staging and production can use the same web digest.

## Railway Configuration

Staging IaC is implemented separately from `.railway/railway.ts` in
[`infra/railway/staging.ts`](../../infra/railway/staging.ts). It describes the
`paralleax-staging` project, `staging` environment, a private PostgreSQL
service with a separate 500 MB SFO volume, empty API/web services for immutable
image deployment, private networking, runtime variables, migration command and
healthchecks. It declares no GitHub source, production domain or production
resource id. SDK graph tests cover those boundaries. The file has not been
planned against or applied to Railway because the staging project does not yet
exist. Keep it outside `.railway/` so the production-linked CLI cannot select it
implicitly. Review an explicit staging-only plan before applying it.
Run the plan with the Railway CLI explicitly linked to the staging project and
the separate file selected, for example:

```bash
railway config plan --file infra/railway/staging.ts --environment staging --json
```

Confirm the plan targets the staging project id before reviewing or applying it;
do not use `--show-values` for secret variables. This repository branch has
only run offline IaC graph tests, not a provider plan, because the project does
not exist yet.

Railway-provided domains are not represented in Railway IaC. After the approved
staging plan creates the web service, generate exactly one Railway HTTPS domain
on that service's Networking settings and route it to port `8080`. Record the resulting
`https://<name>.up.railway.app` value as the GitHub Actions variable
`STAGING_DEPLOYMENT_URL`; the web service reference then supplies the matching
`RAILWAY_PUBLIC_DOMAIN` value to the API's exact `CORS_ORIGIN`.

### Variables

API service (keep these references separate so the API percent-encodes reserved
characters in database names and credentials when it constructs the URL):

```dotenv
RUNTIME_TARGET=api
PORT=3000
NODE_ENV=production
DATABASE_HOST=${{Postgres.RAILWAY_PRIVATE_DOMAIN}}
DATABASE_PORT=5432
DATABASE_NAME=${{Postgres.POSTGRES_DB}}
DATABASE_USER=${{Postgres.POSTGRES_USER}}
DATABASE_PASSWORD=${{Postgres.POSTGRES_PASSWORD}}
POSTGRES_SSL=true
CORS_ORIGIN=https://${{web.RAILWAY_PUBLIC_DOMAIN}}
REGISTRATION_MODE=open
BREVO_API_KEY=<staging-only Brevo API key>
EMAIL_FROM=Paralleax Staging <accounts@staging.<domain>>
```

Web service:

```dotenv
PORT=8080
API_HOST=${{api.RAILWAY_PRIVATE_DOMAIN}}
API_PORT=3000
# Optional public browser settings; set per environment at runtime, never at build.
VITE_SENTRY_DSN=<staging-public-sentry-dsn>
VITE_SENTRY_TRACES_SAMPLE_RATE=0
VITE_POSTHOG_PROJECT_TOKEN=<staging-public-project-token>
VITE_POSTHOG_API_HOST=https://<staging-posthog-host>
VITE_POSTHOG_FEEDBACK_SURVEY_ID=<staging-survey-id>
# Required in provisioned staging. Store only the hash on Railway, never the
# plaintext password.
STAGING_BASIC_AUTH_USER=<staging-proxy-user>
STAGING_BASIC_AUTH_PASSWORD_HASH=<crypt-hash-generated-from-the-staging-password>
```

Leave optional browser monitoring values empty to disable that integration. These are browser-visible
public values, not secrets. Never set `TEST_EMAIL_OUTBOX`,
`DEV_SKIP_EMAIL_VERIFICATION`, a production credential, `SENTRY_AUTH_TOKEN`, or
the API's `SENTRY_DSN` on the web service.

### Domain, cookies and CORS

- Use the Railway-generated web domain (`*.up.railway.app`) at first, with a
  custom staging subdomain only after decision D3. Do not generate a public
  domain for the API.
- `CORS_ORIGIN` must equal the exact browser origin, with scheme and no path or
  trailing slash. The API rejects unsafe-method requests whose `Origin` differs.
  After a domain change, update it and redeploy the API.
- The session cookie is `paralleax_session`, `HttpOnly`, `SameSite=Lax`,
  `Secure` only when `NODE_ENV=production`. Because the browser sees a single
  origin through the web proxy, no cross-site cookie setting is needed. Keep
  `NODE_ENV=production` so the `Secure` flag, origin guard and CSP are tested as
  they ship.
- Do not set a cookie `Domain`. The cookie then stays host-only and is not sent
  to any other host, so a staging subdomain of `paralleax.app` would not receive
  the production cookie. The generated Railway domain is still chosen (D3).

### Migrations

The API pre-deploy command runs `node apps/api/dist/main.js --migrate` before
traffic moves, as in production. Migrations are forward-only. A new release
candidate is applied to staging first, on the staging database, which at least
contains data created by the previous release. Do not seed staging from a
production dump.

### Healthchecks

| Probe         | Purpose                                    | Used by                           |
| ------------- | ------------------------------------------ | --------------------------------- |
| `/api/ready`  | API, PostgreSQL and latest migration ready | Staging API healthcheck; web gate |
| `/healthz`    | Web process listening                      | Railway healthcheck               |
| `/api/health` | API process listening                      | `smoke:deployment`                |

The staging workflow's smoke step must pass before browser validation. It checks
401 for anonymous and incorrect credentials on `/`, `/runtime-config.json`, API,
SSE and import routes; correct credentials reach protected web/API routes; only
exact `/healthz` stays anonymously accessible. Credentials are supplied through
environment variables, never logged or written to artifacts. The proxy test
also confirms Basic Auth is removed before requests reach the API while
Paralleax cookies are preserved. Production and development use the same image
with Basic Auth unset and disabled.

## Verification Email And Test Accounts

The API sends verification messages through the Brevo HTTPS API. Production
mode has no outbox, and the test outbox route is not available there. D2 is settled: use a staging-only Brevo key and sender with operator-controlled
mailboxes; keep this environment in `NODE_ENV=production`.

Recommended default: real Brevo delivery to mailboxes controlled by the
operator.

- Use a Brevo key and sender dedicated to staging, with the staging name in the
  `EMAIL_FROM` display name and subject lines visible to testers.
- Test accounts use plus-addressed or aliased mailboxes owned by the operator,
  for example `operator+staging-author1@<domain>`. Nobody outside the
  operator's list is invited.
- Share test credentials through the team secret manager, never in the
  repository or an issue. Delete accounts at the end of a test campaign.
- Keep `REGISTRATION_MODE=open` only while a campaign runs. Set it to `closed`
  between campaigns. Staging then accepts no new accounts; existing test
  accounts can still sign in.
- Automated acceptance does not run against this staging stack. It runs on an
  ephemeral `NODE_ENV=test` stack with the outbox (as in the current runbook),
  and never on a stack holding real mailboxes, because the outbox route returns
  verification tokens to anyone who knows an address.

## Staging HTTP Protection (D8)

**Accepted and implemented in this branch:** use Nginx's built-in
[HTTP Basic Auth module](https://nginx.org/en/docs/http/ngx_http_auth_basic_module.html)
at the public web proxy. Keep TLS enabled. Apply auth to the app, static assets, `/runtime-config.json` and all
same-origin API locations, including the special import and SSE locations.
Leave only the exact `/healthz` location unauthenticated for Railway's web
healthcheck. The Railway API healthcheck calls the private API directly.

The web image runs as the unprivileged `nginx` user. Its entrypoint already
generates runtime files in `/tmp/nginx`, which is created writable by `nginx`;
do not assume `/run` is writable. Store one pre-hashed htpasswd line as a
staging-only runtime secret. When enabled, write it to `/tmp/nginx/htpasswd`
during startup with `umask 077` and mode `0600`, then point Nginx at that file.
Do not bake credentials or hashes into the image or log them. The common image
keeps Basic Auth optional: when the secret is unset, it explicitly disables
auth and removes any stale file, so production and local development remain
unauthenticated. A provisioned staging deploy requires both GitHub Basic Auth
credentials and a matching Railway web username/hash before it can mutate
Railway; the plaintext password is never sent to Railway or the API.

### Compatibility requirements

- Browser requests can use the proxy's Basic challenge and continue sending the
  Paralleax session `Cookie`/`Set-Cookie` headers. Verify login, logout,
  registration, and cookie flags through the protected staging origin.
- Preserve streaming behavior on the comments, story events, import progress
  and QSP progress SSE paths: `/api/stories/:storyId/comment-threads/events`,
  `/api/stories/:storyId/events`, `/api/imports/:importId/events`, and
  `/api/stories/imports/qsp/progress/:progressId`. Keep their current
  unbuffered proxying and long read timeout. Verify EventSource reconnects
  after the browser has authenticated.
- Preserve request size limits, request buffering and long timeouts on native,
  QSP and ChoiceScript import paths: `/api/stories/imports/choicescript`,
  `/api/stories/imports/native/preview`, `/api/stories/imports/native`,
  `/api/stories/imports/qsp`, and `/api/stories/imports/qsp/admin`. Verify
  representative uploads succeed through the protected proxy.
- Keep `/api/ready` protected. The staging smoke probes require no credentials,
  wrong credentials and correct credentials. Neither the smoke command nor the
  proxy logs print the secret. CI exercises both protected and unprotected
  image modes.
- The local MCP API client currently authenticates to Paralleax using a session
  cookie and does not send an `Authorization` header. Its non-browser HTTP
  requests cannot answer a Basic challenge, so add an optional staging-only
  Basic credential to its transport if MCP validation must go through this
  proxy. At `http` scope, map Basic auth to an empty upstream value and apply
  `proxy_set_header Authorization $api_authorization` in every proxied API,
  SSE and import location. The [Nginx `map` directive](https://nginx.org/en/docs/http/ngx_http_map_module.html)
  is valid at `http` scope, and an empty value in
  [`proxy_set_header`](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header)
  is omitted upstream. This consumes the proxy credential while preserving the
  app session cookie; verify the API receives no Basic credentials. Remote
  OAuth/Bearer authentication is not implemented by the current MCP client; if
  introduced later, Basic Auth and Bearer both need the `Authorization` header,
  so they must not be combined on the same protected route without an explicit
  separate-route/auth design.

A shared rotating secret adds no hosting service but has no per-user audit,
SSO or identity lifecycle. It is the simplest option if the single operator
accepts those limits and can distribute it securely. If the MCP credential
change or shared-secret limits are unacceptable, defer public staging access or
evaluate an identity-aware proxy as a separate decision; that adds a provider,
configuration and likely a paid plan.

### Production-mode regression checks when auth is disabled

Before enabling Basic Auth in staging, run the production-mode web container
with the secret unset. Verify `/healthz`, `/runtime-config.json`, static assets,
login/API cookie traffic and the deployment smoke check behave as before; API
responses do not contain a Basic challenge; `/tmp/nginx/htpasswd` is absent.
Keep these checks in CI. After implementation, run the existing production
smoke path as a read-only verification, without changing production settings or
deploying from this plan.

## Browser Validation Journeys

Run after the smoke check, in a clean browser profile, on the staging domain.
When staging Basic Auth is enabled, supply its staging-only credentials through
the browser's HTTP-auth mechanism; do not store them in the repository or in
browser test output. Also exercise the MCP HTTP client with its optional proxy
credentials, without logging either Basic credentials or session cookies.

1. **Transport and headers:** the page loads over HTTPS, HTTP redirects to
   HTTPS, `/api` has no direct public route, response headers include the CSP
   and `X-Frame-Options`.
2. **Reporting isolation:** in DevTools, no request goes to the production
   Sentry or PostHog hosts; blocked requests appear as CSP violations only.
3. **Registration:** register a new test account, confirm sign-in is refused
   before verification, open the verification email, follow its link, and
   confirm sign-in works. Confirm the cookie is `HttpOnly`, `Secure`, `SameSite=Lax`.
4. **Origin guard:** from a different origin, a mutation is refused (HTTP 403);
   the same mutation from the staging origin succeeds.
5. **Authoring:** create a Story, add and edit an Interaction, reload the editor.
6. **Simulation:** run Simulation Mode and confirm reader progress is unchanged.
7. **Persistence:** sign out, sign in again, confirm the Story persists.
8. **Migration:** the first journey after deploying a new digest confirms data
   created before the deploy is intact.
9. **Isolation proof:** an account created on staging cannot sign in to
   production and conversely.

Record digests, migration id, smoke result, operator and time, as for
production.

## Resources And Costs

An isolated staging project adds three single-replica services (API, web and
PostgreSQL `postgres-ssl:18`), a PostgreSQL volume (500 MB starting assumption),
a generated public web domain, network egress, and a staging mail sender/key.
Image builds and GHCR image storage do not incur Railway resource charges.

The current [Railway pricing](https://docs.railway.com/pricing) lists
$10/GB-month of RAM, $20/vCPU-month, $0.15/GB-month for volumes and $0.05/GB of
egress. Hobby has a $5/month subscription including $5 of resource usage; Pro
has a $20/month subscription including $20 of usage. Recheck before
provisioning.

For planning only, assume the complete active stack averages 1–2 GB RAM and
0.5–1 vCPU. That is about $20–$40/month for compute, plus about $0.08/month for
a 500 MB volume and egress. Actual cost depends on observed resource use; the
current plan's included usage offsets the first $5 or $20. A separate workspace
can add another plan subscription.

### D6 options

| Mode                                                        | Resource estimate                                                                                                                                                                                                  | Ready again                                                                                                                                                                        | Data retention and trade-off                                                                                                                                                           |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Always on                                                   | About $20–$40/month compute plus $0.08 storage and egress in the example above.                                                                                                                                    | Immediate.                                                                                                                                                                         | Database and test accounts remain between campaigns; cleanup and retention are still required.                                                                                         |
| Explicitly remove deployments, keep project/services/volume | No deployment compute while stopped; about $0.08/month for a 500 MB volume, within the plan usage allowance; the paid plan minimum remains.                                                                        | Plan 5–15 minutes to redeploy the saved database image and pinned API/web images, then run readiness and smoke checks. This is an estimate, not an SLA; measure the first restore. | Test data remains on the attached PostgreSQL volume. Retention, access and backup rules still apply.                                                                                   |
| Railway Serverless sleep                                    | Potentially no compute while each service is asleep, plus volume storage, egress and plan costs. If PostgreSQL stays awake, its illustrative 0.5–1 GB RAM and 0.25–0.5 vCPU profile is $10–$20/month plus storage. | Railway samples inactivity after 5 minutes; practical sleep is about 5–10 minutes. The first request has a cold start and can return 502.                                          | Data persists. API database connections, private-network traffic and telemetry can prevent API/web sleep; API connections can wake a sleeping database. Must be measured, not assumed. |
| Campaign-only, destroy project and volume                   | Four 4-hour campaigns/month at the example profile: roughly $0.45–$0.88 compute plus egress; subscription minimum still applies.                                                                                   | Plan at least 5–15 minutes to recreate, deploy, migrate and smoke check; estimates are not guarantees.                                                                             | Deleting the volume deletes staging data. Volume deletion is queued and becomes permanent within 48 hours; configuration and accounts need recreating too.                             |

**Recommended for one operator:** after a campaign, explicitly remove the latest
successful deployment from the web, API and PostgreSQL services with Railway's
[`railway down`](https://docs.railway.com/cli/down), while keeping the project,
services and PostgreSQL volume. The CLI removes the deployment, not the service;
the volume is independently attached to the service. Redeploy from the immutable
release manifest and pinned image digests, never from a repository build. Start
PostgreSQL from its saved image source, confirm its volume, then deploy the API
digest (pre-deploy migration and readiness), followed by the web digest and
smoke check. This avoids assumptions about network-idle detection and retains
test data for the next campaign. The operator must confirm the
project/environment before each command.

Railway documents that deployment deletion does not delete the service and
describes the [volume lifecycle](https://docs.railway.com/volumes/reference)
separately. Volume attachment and data integrity after stopping/redeploying this
custom `postgres-ssl:18` service remain an operational validation gate. During
the first staging campaign, verify the volume remains attached, run a read-only
data check after redeployment, and record the actual restoration time before
adopting the procedure.

Railway [Serverless](https://docs.railway.com/deployments/serverless) is the
alternative if automatic wake is worth the uncertainty. Railway detects
outbound activity, not simply absence of inbound browser requests. Database
pools, telemetry, NTP and private-network traffic may prevent sleep; a sleeping
service wakes on traffic, can have a cold start, and the first request may return 502. Do not assume the app, API, database connections or telemetry permit
automatic sleep. Full destruction is simpler on storage cost but deletes the
volume and test data and takes more operator steps to restore.

Possible extra spending:

- a new subscription if a separate workspace is chosen;
- retained volume storage between campaigns (about $0.08/month at 500 MB,
  within the plan usage allowance; the paid plan minimum remains);
- volume growth from test data or imports;
- network egress during large imports or load tests;
- Brevo plan limits if staging emails share the production quota (use a
  separate key, and check the sender limit);
- a custom domain registration, if one is chosen.

## Risks

| Risk                                              | Mitigation                                                                                                       |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Staging token modifies production                 | Project-scoped token on the separate staging project; verify scope and image deployment before first use (D1).   |
| Browser events reach production Sentry or PostHog | Use only per-environment runtime values; verify effective `/runtime-config.json`, CSP and browser requests (D4). |
| Verification emails reach real users              | Dedicated Brevo key and sender; operator-owned mailboxes only; registration closed between campaigns.            |
| Test outbox exposes tokens                        | `NODE_ENV=test` only on ephemeral stacks without real mailboxes.                                                 |
| Staging cookie collides with production           | No cookie `Domain` (host-only); generated Railway domain (D3).                                                   |
| IaC planned against the wrong project             | Separate partial and file outside `.railway/`; confirm the linked project before every plan.                     |
| Staging data treated as valuable                  | Disposable notice, no valuable projects, retention decision and reset procedure (D6).                            |
| Forward-only migration breaks staging             | Rebuild from an empty database; production rollback is image-only.                                               |
| Unauthorized browsing or signup                   | Web-tier Basic Auth (D8), plus closed registration between campaigns.                                            |
| Forgotten running stack                           | `railway down` after a campaign, written service order and monthly cost review; volume storage still accrues.    |

## Teardown

Do this in order. Each step is destructive; confirm the project id first.

1. Confirm the target is the staging project, not `fearless-warmth`, by name and id.
2. Set `REGISTRATION_MODE=closed` and tell testers.
3. Export anything worth keeping (logs, screenshots, findings). Decide whether
   to retain tester accounts/data for the next campaign or delete them under the
   agreed retention period (D6).
4. Remove the custom domain (if any) and its DNS record, so the name cannot be
   taken over.
5. Revoke the staging Brevo key and the staging Railway token, and delete the
   GitHub `staging` environment secrets and variables.
6. For full teardown, delete the staging project and explicitly verify that its
   PostgreSQL volume is deleted as well. Railway queues volume deletion and
   permanently deletes it within 48 hours; do not confuse `railway down` (which
   removes only a deployment) with deleting the persistent data.
7. If a separate workspace was created only for staging, delete or downgrade it.
8. Verify in Railway that no volume, domain or usage line remains, and that the
   production project and workspace token are unaffected.

Between campaigns, the D6 recommendation is to remove deployments and keep the
project, services and PostgreSQL volume. Volume storage continues to accrue;
compute does not accrue for removed deployments. Follow the first-cycle
operational validation above before relying on data retention or the measured
reactivation time.

## PAR-21 Implementation Status

The implementation is prepared as two stacked review PRs from `dev` as of
2026-12-02. The first adds isolated staging infrastructure and optional Basic
Auth support in the shared image; the staging workflow requires that auth before
deployment. The second adds the publication gate, immutable candidate archive
and manifest, and manual staging and production workflows on top of the first.
These changes are not active on
`main` until reviewed and merged.
No Railway project, service, volume, domain, real secret, production tag or
Railway deployment was created as part of this work.

D1, D6 and D8 have been confirmed:

| Decision               | Accepted choice                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------- |
| D1 — Railway isolation | Separate project in the existing workspace, with a project-scoped staging token.   |
| D6 — Between campaigns | Remove staging deployments and retain the project, services and PostgreSQL volume. |
| D8 — HTTP protection   | Mandatory for staging; Nginx Basic Auth over HTTPS, with MCP support.              |

D2 remains real Brevo delivery to operator-controlled mailboxes; D3 uses the
Railway-generated HTTPS domain; D4 uses runtime browser configuration on the
same promoted web digest; D5 uses a single operator and manual dispatch, without
an additional approver. D7 is a separate pending operational verification: the
actual production result of `SHOW server_version` is unknown. The `postgres-ssl:18`
image tag does not establish the running server version.

### Before the first staging deployment

1. Merge and configure the PAR-21 implementation. Protect `main` with PR review
   and required CI checks; restrict the `staging` and `production` deployment
   environments to `main`. Keep environment secrets scoped: the project-scoped
   staging `RAILWAY_TOKEN` only in `staging`, and the production
   `RAILWAY_API_TOKEN` only in `production`. Workflow `GITHUB_TOKEN` permissions
   stay at `contents: read`; evidence validation jobs also need `actions: read`.
   Do not add a production token to staging or publication.
2. Review and approve a Railway plan explicitly linked to the new
   `paralleax-staging` project. The IaC graph must contain only its PostgreSQL,
   separate 500 MB volume, private API and public web services. Confirm no
   production project id, domain, service reference, database URL or credential
   appears in that plan. Apply only that reviewed plan. Railway's generated
   HTTPS domain is a separate operator action: create it on the staging web
   service at port `8080`, then set the GitHub variables
   `STAGING_RAILWAY_PROJECT_ID` and `STAGING_DEPLOYMENT_URL` to the staging
   project id and exact generated URL. Make both GHCR packages public so the
   workflow can pull immutable digests anonymously. The workflow uses service
   names from reviewed IaC; it does not need service IDs or a Railway
   environment ID as GitHub variables.
3. Configure `STAGING_RAILWAY_PROJECT_ID` and `STAGING_DEPLOYMENT_URL` as
   `staging` environment variables. Configure `RAILWAY_TOKEN`,
   `STAGING_BASIC_AUTH_USER` and `STAGING_BASIC_AUTH_PASSWORD` as `staging`
   environment secrets. On Railway, set only the staged database references,
   API/session secrets, separate Brevo key and sender, exact generated-domain
   CORS origin, optional public Sentry/PostHog values, and web
   `STAGING_BASIC_AUTH_USER` plus `STAGING_BASIC_AUTH_PASSWORD_HASH`. Generate
   the hash with `openssl passwd -6 -stdin`. Never set the plaintext password
   on Railway or the API. Preflight compares the username, requires the hash
   key, and rejects Basic Auth values on the API. Live smoke checks verify the
   password without logging or persisting it.
   MCP clients that need the protected API set
   `PARALLEAX_PROXY_BASIC_USER` and `PARALLEAX_PROXY_BASIC_PASSWORD` in their
   own environment. Never pass a password as a command argument or copy
   production secret values or data.
4. Check the production PostgreSQL version through the authorized read-only
   `SHOW server_version` query and record only the returned version. This check
   is separate from the staging implementation and does not block its review.
5. Review the projected cost and campaign suspension procedure below before
   provisioning. At the example profile, an active stack uses about
   $20–$40/month compute plus volume storage and egress. The 500 MB volume is
   about $0.08/month. Removing all three deployments between campaigns leaves
   volume storage and the Railway plan minimum; the 5–15 minute restoration
   estimate is not an SLA. Recheck current Railway pricing and observe actual
   usage.

After provisioning, verify the project-scoped token can deploy a public GHCR
image digest. For the first publication, create a version tag only on the
intended protected `main` commit after required CI succeeds; record the
successful `Publish release` run id. Dispatch `Manual staging deployment` with
that id and verify its record contains active API/web deployment IDs and runtime
digests. Dispatch `Record manual staging validation` with phase `begin` and the
staging run id. Perform browser/MCP checks only after the begin run succeeds,
then dispatch phase `complete` with the begin run id and all checklist results.
A changed deployment ID invalidates the run even when the image digest is the
same.

After the first campaign, set registration to closed and remove the web, API
and PostgreSQL deployments with `railway down`, in that order. Keep the staging
project, services and attached PostgreSQL volume. Confirm the volume remains
attached and test rows remain readable. For the next campaign, dispatch staging
deployment with the last successful publication run: it starts PostgreSQL from
the saved source if needed, keeps the volume, runs explicit API migrations,
waits for `/api/ready`, then deploys web. Recheck data and record actual
restoration time. Until those live checks pass, PAR-21 remains In Progress and
no staging validation record should be treated as operational proof.
