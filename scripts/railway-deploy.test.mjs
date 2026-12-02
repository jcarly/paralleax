import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertExpectedWebDomainOutput,
  assertImageForService,
  assertNoPublicDomainsOutput,
  assertStagingBasicAuthConfiguration,
  requireDeploymentToken,
  validateRailwayTarget,
} from './railway-deploy.mjs';

const stagingTarget = () => ({
  DEPLOYMENT_TARGET: 'staging',
  DEPLOYMENT_URL: 'https://paralleax-staging.up.railway.app',
  RAILWAY_PROJECT_ID: '98b48abe-394c-4c79-9691-000000000001',
  RAILWAY_ENVIRONMENT: 'staging',
  RAILWAY_API_SERVICE: '@paralleax/api',
  RAILWAY_WEB_SERVICE: '@paralleax/web',
  RAILWAY_DATABASE_SERVICE: 'Postgres',
});

test('Railway target validation accepts the isolated staging project and generated HTTPS domain', () => {
  assert.deepEqual(validateRailwayTarget(stagingTarget()), {
    target: 'staging',
    projectId: '98b48abe-394c-4c79-9691-000000000001',
    environment: 'staging',
  });
});

test('staging deployment requires its project-scoped token', () => {
  const environment = { ...stagingTarget(), RAILWAY_TOKEN: 'staging-token' };
  const target = validateRailwayTarget(environment);
  assert.equal(requireDeploymentToken(target, environment), 'RAILWAY_TOKEN');
  assert.throws(() => requireDeploymentToken(target, stagingTarget()), /RAILWAY_TOKEN is required/);
});

test('Railway deploy binds each service to its own immutable image repository', () => {
  const api = `ghcr.io/jcarly/paralleax-api@sha256:${'a'.repeat(64)}`;
  const web = `ghcr.io/jcarly/paralleax-web@sha256:${'b'.repeat(64)}`;
  assert.equal(assertImageForService('@paralleax/api', api), api);
  assert.equal(assertImageForService('@paralleax/web', web), web);
  assert.throws(() => assertImageForService('@paralleax/api', web), /mismatched image/);
  assert.throws(
    () => assertImageForService('@paralleax/web', web.replace('@sha256:', ':')),
    /mismatched image/,
  );
});

test('Railway CLI domain responses keep the API and PostgreSQL private', () => {
  assert.doesNotThrow(() => assertNoPublicDomainsOutput({ domains: [] }, '@paralleax/api'));
  assert.doesNotThrow(() => assertNoPublicDomainsOutput({ domains: [] }, 'Postgres'));
  assert.throws(
    () =>
      assertNoPublicDomainsOutput({ domains: [{ domain: 'https://api.example.com' }] }, 'Postgres'),
    /must not have a public domain/,
  );
  assert.doesNotThrow(() =>
    assertExpectedWebDomainOutput(
      { domains: [{ domain: 'paralleax-staging.up.railway.app' }] },
      'https://paralleax-staging.up.railway.app',
    ),
  );
  assert.throws(
    () =>
      assertExpectedWebDomainOutput(
        {
          domains: [
            { domain: 'paralleax-staging.up.railway.app' },
            { domain: 'other.example.com' },
          ],
        },
        'https://paralleax-staging.up.railway.app',
      ),
    /only the configured staging domain/,
  );
});

test('staging Basic Auth preflight requires complete web credentials and never accepts API credentials', () => {
  const credentials = { username: 'operator', password: 'synthetic-secret' };
  assert.doesNotThrow(() =>
    assertStagingBasicAuthConfiguration(
      {
        STAGING_BASIC_AUTH_USER: 'operator',
        STAGING_BASIC_AUTH_PASSWORD_HASH: null,
      },
      {},
      credentials,
    ),
  );
  assert.throws(
    () =>
      assertStagingBasicAuthConfiguration({ STAGING_BASIC_AUTH_USER: 'operator' }, {}, credentials),
    /missing, incomplete, or do not match/,
  );
  assert.throws(
    () =>
      assertStagingBasicAuthConfiguration(
        {
          STAGING_BASIC_AUTH_USER: 'operator',
          STAGING_BASIC_AUTH_PASSWORD_HASH: null,
        },
        { STAGING_BASIC_AUTH_USER: 'operator' },
        credentials,
      ),
    /must stay on the web proxy and out of the API/,
  );
  assert.throws(
    () =>
      assertStagingBasicAuthConfiguration(
        {
          STAGING_BASIC_AUTH_USER: 'operator',
          STAGING_BASIC_AUTH_PASSWORD_HASH: null,
        },
        {},
        { username: 'operator', password: '' },
      ),
    /GitHub credentials are missing or incomplete/,
  );
});

test('Railway target validation rejects production IDs, custom domains, and production credentials in staging', () => {
  assert.throws(
    () =>
      validateRailwayTarget({
        ...stagingTarget(),
        RAILWAY_PROJECT_ID: '824b247d-54c8-4e23-b194-a2476c2ac11e',
      }),
    /own Railway project/,
  );
  assert.throws(
    () => validateRailwayTarget({ ...stagingTarget(), DEPLOYMENT_URL: 'https://paralleax.app' }),
    /dedicated HTTPS Railway domain/,
  );
  assert.throws(
    () => validateRailwayTarget({ ...stagingTarget(), RAILWAY_API_TOKEN: 'must-not-be-set' }),
    /credentials must not be available to staging/,
  );
  assert.throws(
    () => validateRailwayTarget({ ...stagingTarget(), RAILWAY_API_SERVICE: 'production-api' }),
    /service names do not match/,
  );
});

test('Railway target validation binds production to the reviewed production project and URL', () => {
  const production = {
    DEPLOYMENT_TARGET: 'production',
    DEPLOYMENT_URL: 'https://paralleax.app',
    RAILWAY_PROJECT_ID: '824b247d-54c8-4e23-b194-a2476c2ac11e',
    RAILWAY_ENVIRONMENT: 'production',
    RAILWAY_API_SERVICE: '@paralleax/api',
    RAILWAY_WEB_SERVICE: '@paralleax/web',
    RAILWAY_DATABASE_SERVICE: 'Postgres',
  };
  assert.equal(validateRailwayTarget(production).target, 'production');
  assert.throws(
    () =>
      validateRailwayTarget({
        ...production,
        RAILWAY_PROJECT_ID: '98b48abe-394c-4c79-9691-000000000001',
      }),
    /does not match the reviewed Railway project/,
  );
  assert.throws(
    () => validateRailwayTarget({ ...production, RAILWAY_TOKEN: 'must-not-be-set' }),
    /credentials must not be available to production/,
  );
  assert.equal(
    requireDeploymentToken(validateRailwayTarget(production), {
      ...production,
      RAILWAY_API_TOKEN: 'production-token',
    }),
    'RAILWAY_API_TOKEN',
  );
});
