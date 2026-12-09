import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import test from 'node:test';
import { checkDeployment, checkStagingIsolation } from './deployment-smoke.mjs';

test('deployment smoke checks require the web and both API probes', async () => {
  const requested = [];
  const fetchImpl = async (url) => {
    requested.push(url.toString());
    return url.pathname === '/healthz'
      ? new Response('ok\n', { status: 200 })
      : Response.json({ status: 'ok' });
  };

  await assert.doesNotReject(() =>
    checkDeployment('https://alpha.example.com', { fetchImpl, signal: AbortSignal.timeout(1000) }),
  );
  assert.deepEqual(requested, [
    'https://alpha.example.com/healthz',
    'https://alpha.example.com/api/health',
    'https://alpha.example.com/api/ready',
  ]);
});

test('deployment smoke checks send optional staging Basic Auth to all protected probes', async () => {
  const authorizations = [];
  const fetchImpl = async (url, init) => {
    authorizations.push(new globalThis.Headers(init.headers).get('authorization'));
    return url.pathname === '/healthz'
      ? new Response('ok\n', { status: 200 })
      : Response.json({ status: 'ok' });
  };

  await checkDeployment('https://staging.example.com', {
    fetchImpl,
    basicAuth: { username: 'operator', password: 'synthetic-secret' },
  });

  const expected = `Basic ${Buffer.from('operator:synthetic-secret').toString('base64')}`;
  assert.deepEqual(authorizations, [expected, expected, expected]);
});

test('deployment smoke rejects malformed Basic Auth credentials before network access', async () => {
  let called = false;
  await assert.rejects(
    () =>
      checkDeployment('https://staging.example.com', {
        fetchImpl: async () => {
          called = true;
          return new Response('ok');
        },
        basicAuth: { username: 'bad:user', password: 'synthetic-secret' },
      }),
    /credentials are invalid/,
  );
  assert.equal(called, false);
});

test('deployment smoke checks refuse insecure public URLs and unhealthy probes', async () => {
  await assert.rejects(() => checkDeployment('http://alpha.example.com'), /require HTTPS/);
  await assert.rejects(
    () =>
      checkDeployment('https://alpha.example.com', {
        fetchImpl: async () => new Response('unavailable', { status: 503 }),
      }),
    /returned HTTP 503/,
  );
});

test('staging smoke checks require missing and wrong credentials across protected routes', async () => {
  const requested = [];
  const credentials = { username: 'operator', password: 'synthetic-secret' };
  const fetchImpl = stagingFetchStub(requested, credentials);

  await checkStagingIsolation('https://staging.example.com', credentials, {
    fetchImpl,
    signal: AbortSignal.timeout(1000),
  });
  assertCredentialChallenges(requested, credentials);
  assertAuthenticatedCoreRoutes(requested);
});

const protectedStagingPaths = [
  '/',
  '/runtime-config.json',
  '/api/health',
  '/api/ready',
  '/api/stories/story-id/comment-threads/events',
  '/api/stories/imports/native',
];

function stagingFetchStub(requested, credentials) {
  const expected = basicAuthorization(credentials);
  return async (url, init) => {
    const authorization = new globalThis.Headers(init.headers).get('authorization');
    const path = new URL(url).pathname;
    if (path === '/healthz' && !authorization) {
      requested.push({ path, authorization, status: 200 });
      return new Response('ok\n', { status: 200 });
    }
    if (authorization !== expected) {
      requested.push({ path, authorization, status: 401 });
      return new Response('auth required', {
        status: 401,
        headers: { 'www-authenticate': 'Basic realm="Paralleax staging"' },
      });
    }
    requested.push({ path, authorization, status: 200 });
    return ['/runtime-config.json', '/api/health', '/api/ready'].includes(path)
      ? Response.json({ status: 'ok' })
      : new Response('proxied', { status: 200 });
  };
}

function basicAuthorization(credentials) {
  return `Basic ${Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64')}`;
}

function assertCredentialChallenges(requested, credentials) {
  const wrongAuthorization = basicAuthorization({
    username: credentials.username,
    password: `${credentials.password}-incorrect`,
  });
  for (const path of protectedStagingPaths) {
    assert.ok(requested.some((request) => request.path === path && !request.authorization));
    assert.ok(
      requested.some(
        (request) =>
          request.path === path &&
          request.authorization === wrongAuthorization &&
          request.status === 401,
      ),
    );
  }
}

function assertAuthenticatedCoreRoutes(requested) {
  assert.ok(
    requested.some((request) => request.path === '/runtime-config.json' && request.authorization),
  );
  assert.ok(requested.some((request) => request.path === '/api/health' && request.authorization));
}

test('staging smoke refuses missing credentials before probing', async () => {
  let called = false;
  await assert.rejects(
    () =>
      checkStagingIsolation(
        'https://staging.example.com',
        {},
        {
          fetchImpl: async () => {
            called = true;
            return new Response('unexpected');
          },
        },
      ),
    /credentials are invalid/,
  );
  assert.equal(called, false);
});
