import { Buffer } from 'node:buffer';
import { pathToFileURL } from 'node:url';

const checks = [
  { path: '/healthz', kind: 'text' },
  { path: '/api/health', kind: 'json' },
  { path: '/api/ready', kind: 'json' },
];
const protectedStagingChecks = [
  { path: '/', method: 'GET' },
  { path: '/runtime-config.json', method: 'GET' },
  { path: '/api/health', method: 'GET' },
  { path: '/api/ready', method: 'GET' },
  { path: '/api/stories/story-id/comment-threads/events', method: 'GET' },
  { path: '/api/stories/imports/native', method: 'POST' },
];

export async function checkDeployment(baseUrl, options = {}) {
  const origin = deploymentOrigin(baseUrl, options.allowHttp ?? false);
  const fetchImpl = options.fetchImpl ?? fetch;
  const authorization = basicAuthorization(options.basicAuth);
  const results = [];

  for (const check of checks) {
    const url = new URL(check.path, origin);
    const response = await fetchImpl(url, {
      redirect: 'error',
      signal: options.signal ?? AbortSignal.timeout(10_000),
      ...(authorization === undefined ? {} : { headers: { Authorization: authorization } }),
    });
    assertSuccessfulStatus(check, response);
    await assertSuccessfulBody(check, response);
    results.push({ path: check.path, status: response.status });
  }

  return results;
}

export async function checkStagingIsolation(baseUrl, credentials, options = {}) {
  const origin = deploymentOrigin(baseUrl, options.allowHttp ?? false);
  const fetchImpl = options.fetchImpl ?? fetch;
  const authorization = basicAuthorization(credentials);
  const signal = options.signal ?? AbortSignal.timeout(10_000);
  const results = [];

  await checkUnauthenticatedHealthz(origin, fetchImpl, signal, results);
  for (const check of protectedStagingChecks) {
    const url = new URL(check.path, origin);
    const body = check.method === 'POST' ? Buffer.from('{}') : undefined;
    const headers =
      check.method === 'POST' ? { 'Content-Type': 'application/octet-stream' } : undefined;
    const anonymous = await fetchImpl(url, {
      method: check.method,
      body,
      headers,
      redirect: 'error',
      signal,
    });
    assertBasicChallenge(check.path, anonymous);

    const wrongAuthorization = basicAuthorization({
      username: credentials.username,
      password: `${credentials.password}-incorrect`,
    });
    const wrong = await fetchImpl(url, {
      method: check.method,
      body,
      headers: { ...headers, Authorization: wrongAuthorization },
      redirect: 'error',
      signal,
    });
    assertBasicChallenge(check.path, wrong);
    results.push({ path: check.path, anonymous: 401, wrongCredentials: 401 });
  }

  for (const path of ['/runtime-config.json', '/api/health', '/api/ready']) {
    const response = await fetchImpl(new URL(path, origin), {
      headers: { Authorization: authorization },
      redirect: 'error',
      signal,
    });
    if (!response.ok) {
      throw new Error(`${path} returned HTTP ${response.status} with valid staging credentials`);
    }
    if (path === '/runtime-config.json') {
      const body = await response.json();
      if (JSON.stringify(body).includes(credentials.password)) {
        throw new Error('Runtime configuration unexpectedly contains the Basic Auth password');
      }
    }
    results.push({ path, validCredentials: response.status });
  }

  for (const check of protectedStagingChecks.slice(-2)) {
    const url = new URL(check.path, origin);
    const response = await fetchImpl(url, {
      method: check.method,
      body: check.method === 'POST' ? Buffer.from('{}') : undefined,
      headers: {
        Authorization: authorization,
        ...(check.method === 'POST' ? { 'Content-Type': 'application/octet-stream' } : {}),
      },
      redirect: 'error',
      signal,
    });
    if (
      response.status === 401 &&
      /Basic realm="Paralleax staging"/i.test(response.headers.get('www-authenticate') ?? '')
    ) {
      throw new Error(`${check.path} rejected valid staging Basic Auth credentials`);
    }
    results.push({ path: check.path, validCredentials: response.status });
  }
  return results;
}

async function checkUnauthenticatedHealthz(origin, fetchImpl, signal, results) {
  const open = await fetchImpl(new URL('/healthz', origin), { redirect: 'error', signal });
  if (!open.ok || (await open.text()).trim() !== 'ok') {
    throw new Error('/healthz must remain anonymously accessible');
  }
  const trailingSlash = await fetchImpl(new URL('/healthz/', origin), {
    redirect: 'error',
    signal,
  });
  assertBasicChallenge('/healthz/', trailingSlash);
  results.push({ path: '/healthz', anonymous: open.status });
}

function assertBasicChallenge(path, response) {
  if (
    response.status !== 401 ||
    !/Basic realm="Paralleax staging"/i.test(response.headers.get('www-authenticate') ?? '')
  ) {
    throw new Error(`${path} did not require valid staging Basic Auth credentials`);
  }
}

function basicAuthorization(credentials) {
  if (credentials === undefined) {
    return undefined;
  }
  const { username, password } = credentials;
  if (
    typeof username !== 'string' ||
    username === '' ||
    username.includes(':') ||
    typeof password !== 'string' ||
    password === ''
  ) {
    throw new Error('Deployment smoke Basic Auth credentials are invalid');
  }
  return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
}

function assertSuccessfulStatus(check, response) {
  if (!response.ok) {
    throw new Error(`${check.path} returned HTTP ${response.status}`);
  }
}

async function assertSuccessfulBody(check, response) {
  if (check.kind === 'json') {
    const body = await response.json();
    if (body?.status !== 'ok') {
      throw new Error(`${check.path} did not report status ok`);
    }
    return;
  }
  if ((await response.text()).trim() !== 'ok') {
    throw new Error(`${check.path} did not return the web health marker`);
  }
}

function deploymentOrigin(value, allowHttp) {
  const url = new URL(value);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && (allowHttp || local))) {
    throw new Error('Deployment smoke checks require HTTPS outside localhost');
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Deployment URL must contain only an origin');
  }
  return url.origin;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const baseUrl = process.argv[2] ?? process.env.DEPLOYMENT_URL;
  if (!baseUrl) {
    console.error('Usage: npm run smoke:deployment -- https://alpha.example.com');
    process.exitCode = 1;
  } else {
    const allowHttp = process.env.ALLOW_HTTP_SMOKE === 'true';
    const authUser = process.env.STAGING_BASIC_AUTH_USER;
    const authPassword = process.env.STAGING_BASIC_AUTH_PASSWORD;
    const hasStagingCredential = process.env.DEPLOYMENT_TARGET === 'staging';
    const basicAuth =
      authUser && authPassword ? { username: authUser, password: authPassword } : undefined;
    const validation = hasStagingCredential
      ? basicAuth === undefined
        ? Promise.reject(new Error('Staging smoke checks require both Basic Auth credentials'))
        : checkStagingIsolation(baseUrl, basicAuth, { allowHttp }).then(() =>
            checkDeployment(baseUrl, { allowHttp, basicAuth }),
          )
      : checkDeployment(baseUrl, { allowHttp, basicAuth });
    validation
      .then((results) => {
        for (const result of results) {
          console.log(`ok ${result.status} ${result.path}`);
        }
      })
      .catch((error) => {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
      });
  }
}
