import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createRailwayContext } from 'railway/iac';

const readRepositoryFile = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('staging IaC is isolated, has its own persistent PostgreSQL volume, and has no GitHub source', async () => {
  const { default: defineProject, partial } = await import('../infra/railway/staging.ts');
  const definition = await defineProject(createRailwayContext({ environment: 'staging' }));
  const { resources } = definition;
  const api = resources.find(({ name }) => name === '@paralleax/api');
  const web = resources.find(({ name }) => name === '@paralleax/web');
  const postgres = resources.find(({ name }) => name === 'Postgres');
  const volume = resources.find(({ name }) => name === 'staging-postgres-volume');

  assertStagingProject(definition, partial, resources);
  assertStagingDatabase(postgres, volume);
  assertStagingServices(api, web, postgres);
  assertStagingEnvironment(api, web);
  assertNoProductionReferences(resources);
});

function assertStagingProject(definition, partial, resources) {
  assert.equal(partial, 'paralleax-staging');
  assert.equal(definition.name, 'paralleax-staging');
  assert.deepEqual(definition.environments, ['staging']);
  assert.deepEqual(
    resources.map(({ name }) => name),
    ['Postgres', 'staging-postgres-volume', '@paralleax/api', '@paralleax/web'],
  );
}

function assertStagingDatabase(postgres, volume) {
  assert.equal(postgres.source.image, 'ghcr.io/railwayapp-templates/postgres-ssl:18');
  assert.equal(
    postgres.volumeAttachments['staging-postgres-volume'].mountPath,
    '/var/lib/postgresql/data',
  );
  assert.deepEqual(volume.config, { sizeMB: 500, region: 'sfo' });
  assert.equal(postgres.networking.privateNetworkEndpoint, 'paralleaxstagingpostgres');
  assert.equal(postgres.networking.customDomains, undefined);
  assert.equal(postgres.networking.publicDomain, undefined);
}

function assertStagingServices(api, web, postgres) {
  assert.ok(api && web && postgres);
  assert.equal(api.source.type, 'empty');
  assert.equal(web.source.type, 'empty');
  assert.equal(api.networking.privateNetworkEndpoint, 'paralleaxstagingapi');
  assert.equal(web.networking.privateNetworkEndpoint, 'paralleaxstagingweb');
  assert.equal(api.networking.customDomains, undefined);
  assert.equal(api.networking.publicDomain, undefined);
  assert.equal(web.networking.customDomains, undefined);
  assert.equal(api.deploy.preDeployCommand[0], 'node apps/api/dist/main.js --migrate');
  assert.equal(api.deploy.healthcheckPath, '/api/ready');
  assert.equal(web.deploy.healthcheckPath, '/healthz');
}

function assertStagingEnvironment(api, web) {
  assert.equal(api.variables.NODE_ENV.value, 'production');
  assert.equal(api.variables.REGISTRATION_MODE.value, 'open');
  assert.match(api.variables.CORS_ORIGIN.value, /web\.RAILWAY_PUBLIC_DOMAIN/);
  assert.equal(api.variables.DATABASE_URL, undefined);
  assert.match(api.variables.DATABASE_HOST.value, /Postgres\.RAILWAY_PRIVATE_DOMAIN/);
  assert.match(api.variables.DATABASE_NAME.value, /Postgres\.POSTGRES_DB/);
  assert.match(api.variables.DATABASE_USER.value, /Postgres\.POSTGRES_USER/);
  assert.match(api.variables.DATABASE_PASSWORD.value, /Postgres\.POSTGRES_PASSWORD/);
  assert.equal(api.variables.DATABASE_PORT.value, '5432');
  assert.equal(web.variables.API_HOST.resource, api.address);
  assert.equal(web.variables.STAGING_BASIC_AUTH_PASSWORD_HASH.type, 'preserve');
  assert.equal(api.variables.BREVO_API_KEY.type, 'preserve');
}

function assertNoProductionReferences(resources) {
  for (const service of resources.filter(({ name }) => name !== 'staging-postgres-volume')) {
    assert.ok(
      service.source?.type !== 'github',
      `${service.name} must not auto-deploy from GitHub`,
    );
  }
  assert.ok(!JSON.stringify(resources).includes('fearless-warmth'));
  assert.ok(!JSON.stringify(resources).includes('paralleax.app'));
  assert.ok(!JSON.stringify(resources).includes('TEST_EMAIL_OUTBOX'));
}

test('staging Basic Auth stays optional, protects all routes, and preserves application auth', async () => {
  const dockerfile = await readRepositoryFile('Dockerfile');
  const nginx = await readRepositoryFile('deploy/nginx.conf.template');
  const basicAuthScript = await readRepositoryFile('deploy/staging-basic-auth.envsh');

  assert.match(nginx, /include \/tmp\/nginx\/staging-basic-auth\.conf;/);
  assert.match(nginx, /location = \/healthz \{\s*auth_basic off;/);
  assert.match(basicAuthScript, /auth_basic_user_file \/tmp\/nginx\/htpasswd;/);
  assert.match(basicAuthScript, /chmod 0600 "\$basic_auth_file"/);
  assert.match(basicAuthScript, /STAGING_BASIC_AUTH_PASSWORD_HASH/);
  assert.match(basicAuthScript, /return$/m);
  assert.match(basicAuthScript, /auth_basic off;/);
  assert.match(nginx, /map \$http_authorization \$paralleax_api_authorization/);
  assert.equal(
    (nginx.match(/proxy_set_header Authorization \$paralleax_api_authorization;/g) ?? []).length,
    5,
  );
  assert.match(dockerfile, /COPY --chmod=755 deploy\/staging-basic-auth\.envsh/);
  assert.match(dockerfile, /COPY --chmod=644 deploy\/nginx\.conf\.template/);
  assert.match(dockerfile, /COPY --chmod=644 deploy\/runtime-config\.jq/);
  assert.match(dockerfile, /COPY --chmod=755 deploy\/sentry-csp\.envsh/);
  assert.match(dockerfile, /COPY --chmod=755 deploy\/staging-basic-auth\.envsh/);
  assert.doesNotMatch(nginx, /STAGING_BASIC_AUTH_PASSWORD/);
});
