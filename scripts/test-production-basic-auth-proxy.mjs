import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';

function basicAuthorization(user, password) {
  return `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
}

const protectedRoutes = [
  ['/', 'GET'],
  ['/assets/missing.js', 'GET'],
  ['/runtime-config.json', 'GET'],
  ['/api/health', 'GET'],
  ['/api/ready', 'GET'],
  ['/api/stories/story-id/comment-threads/events', 'GET'],
  ['/api/stories/imports/native', 'POST'],
];

function basicAuthDockerArgs({ name, gateway, apiPort, image, proxyPort }) {
  return [
    'run',
    '--detach',
    '--rm',
    '--name',
    name,
    '--publish',
    `127.0.0.1:${proxyPort}:8080`,
    '--read-only',
    '--tmpfs',
    '/tmp',
    '--env',
    `API_HOST=${gateway}`,
    '--env',
    `API_PORT=${apiPort}`,
    '--env',
    'PORT=8080',
    '--env',
    'NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1',
    '--env',
    'NGINX_ENVSUBST_OUTPUT_DIR=/tmp/nginx',
    '--env',
    'STAGING_BASIC_AUTH_USER',
    '--env',
    'STAGING_BASIC_AUTH_PASSWORD_HASH',
    '--env',
    'VITE_SENTRY_DSN',
    '--env',
    'VITE_SENTRY_TRACES_SAMPLE_RATE',
    '--env',
    'VITE_POSTHOG_PROJECT_TOKEN',
    '--env',
    'VITE_POSTHOG_API_HOST',
    '--env',
    'VITE_POSTHOG_FEEDBACK_SURVEY_ID',
    image,
  ];
}

export function startBasicAuthContainer({ name, gateway, apiPort, image, proxyPort }) {
  const credentials = { user: 'staging-test', password: 'synthetic-staging-password' };
  const hash = execFileSync('openssl', ['passwd', '-6', '-salt', 'stagingtest', '-stdin'], {
    encoding: 'utf8',
    input: credentials.password,
  }).trim();
  execFileSync('docker', basicAuthDockerArgs({ name, gateway, apiPort, image, proxyPort }), {
    env: {
      ...process.env,
      STAGING_BASIC_AUTH_USER: credentials.user,
      STAGING_BASIC_AUTH_PASSWORD_HASH: hash,
      VITE_SENTRY_DSN: '',
      VITE_SENTRY_TRACES_SAMPLE_RATE: '',
      VITE_POSTHOG_PROJECT_TOKEN: '',
      VITE_POSTHOG_API_HOST: '',
      VITE_POSTHOG_FEEDBACK_SURVEY_ID: '',
    },
    stdio: 'pipe',
  });
  return credentials;
}

async function verifyProtectedRoutes(proxyUrl) {
  const wrongAuthorization = basicAuthorization('staging-test', 'wrong-staging-password');
  for (const [path, method] of protectedRoutes) {
    await assertProtectedRoute(proxyUrl, path, method);
    await assertProtectedRoute(proxyUrl, path, method, wrongAuthorization);
  }
}

async function assertProtectedRoute(proxyUrl, path, method, authorization) {
  const response = await fetch(`${proxyUrl}${path}`, protectedRouteOptions(method, authorization));
  assert.equal(response.status, 401, `${path} must reject missing and incorrect Basic Auth`);
  assert.match(response.headers.get('www-authenticate') ?? '', /Basic realm="Paralleax staging"/);
}

function protectedRouteOptions(method, authorization) {
  return {
    method,
    body: method === 'POST' ? Buffer.from('{}') : undefined,
    headers: {
      ...(method === 'POST' ? { 'Content-Type': 'application/octet-stream' } : {}),
      ...(authorization === undefined ? {} : { Authorization: authorization }),
    },
  };
}

async function verifyHealthRoutes(proxyUrl) {
  const openHealth = await fetch(`${proxyUrl}/healthz`);
  assert.equal(openHealth.status, 200, 'only the exact healthcheck route is exempt');
  const protectedHealthPath = await fetch(`${proxyUrl}/healthz/`);
  assert.equal(protectedHealthPath.status, 401, 'healthcheck subpaths must remain protected');
  const wrongHealthPath = await fetch(`${proxyUrl}/healthz/`, {
    headers: { Authorization: basicAuthorization('staging-test', 'wrong-staging-password') },
  });
  assert.equal(wrongHealthPath.status, 401, 'wrong credentials must not open healthcheck subpaths');
}

function verifyProtectedFileMode(name) {
  const mode = execFileSync('docker', ['exec', name, 'stat', '-c', '%a', '/tmp/nginx/htpasswd'], {
    encoding: 'utf8',
  }).trim();
  assert.equal(mode, '600', 'the runtime htpasswd file must have mode 0600');
}

async function verifyApiProxy(proxyUrl, requests, authorization) {
  const before = requests.length;
  const response = await fetch(`${proxyUrl}/api/health`, {
    headers: {
      Authorization: authorization,
      Cookie: 'paralleax_session=synthetic-session',
    },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
  const request = requests.at(-1);
  assert.equal(requests.length, before + 1);
  assert.equal(request.path, '/api/health');
  assert.equal(request.authorization, undefined, 'Basic Auth must not reach the API');
  assert.equal(request.cookie, 'paralleax_session=synthetic-session');
}

async function verifyEventProxy(proxyUrl, requests, authorization) {
  const response = await fetch(`${proxyUrl}/api/stories/story-id/comment-threads/events`, {
    headers: {
      Authorization: authorization,
      Cookie: 'paralleax_session=synthetic-session',
    },
  });
  assert.equal(response.status, 200, 'SSE requests must pass after Basic Auth');
  assert.match(await response.text(), /event: connected/);
  const request = requests.at(-1);
  assert.equal(request.authorization, undefined);
  assert.equal(request.cookie, 'paralleax_session=synthetic-session');
}

async function verifyImportProxy(proxyUrl, requests, authorization, story) {
  const response = await fetch(`${proxyUrl}/api/stories/imports/native`, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      Cookie: 'paralleax_session=synthetic-session',
      'Content-Type': 'application/octet-stream',
    },
    body: Buffer.from(JSON.stringify(story)),
  });
  assert.equal(response.status, 201, 'native imports must pass after Basic Auth');
  const request = requests.at(-1);
  assert.equal(request.authorization, undefined);
  assert.equal(request.cookie, 'paralleax_session=synthetic-session');
}

export async function verifyBasicAuthProxy({ proxyUrl, name, requests, credentials, story }) {
  const authorization = basicAuthorization(credentials.user, credentials.password);
  await verifyProtectedRoutes(proxyUrl);
  await verifyHealthRoutes(proxyUrl);
  verifyProtectedFileMode(name);
  await verifyApiProxy(proxyUrl, requests, authorization);
  await verifyEventProxy(proxyUrl, requests, authorization);
  await verifyImportProxy(proxyUrl, requests, authorization, story);
}
