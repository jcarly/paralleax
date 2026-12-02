import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { checkDeployment } from './deployment-smoke.mjs';

const apiImage = process.argv[2];
const webImage = process.argv[3];
const commit = process.env.GITHUB_SHA;
const imageVersion = process.env.EXPECTED_IMAGE_VERSION;
const postgresImage = 'postgres:18-alpine';
const suffix = randomUUID().slice(0, 8);
const network = `paralleax-release-${suffix}`;
const databaseContainer = `paralleax-release-db-${suffix}`;
const migrationContainer = `paralleax-release-migrate-${suffix}`;
const apiContainer = `paralleax-release-api-${suffix}`;
const webContainer = `paralleax-release-web-${suffix}`;
const containers = [databaseContainer, migrationContainer, apiContainer, webContainer];

if (!apiImage || !webImage || !commit || !imageVersion) {
  throw new Error(
    'Usage: test-production-images <api-image> <web-image> with release metadata in environment',
  );
}

const syntheticPassword = `ci-${randomUUID()}`;
const databaseUrl = `postgresql://paralleax:${syntheticPassword}@${databaseContainer}:5432/paralleax`;
const runtimeEnvironment = {
  ...process.env,
  DATABASE_URL: databaseUrl,
  POSTGRES_DB: 'paralleax',
  POSTGRES_USER: 'paralleax',
  POSTGRES_PASSWORD: syntheticPassword,
  POSTGRES_SSL: 'false',
  CORS_ORIGIN: 'https://candidate.example.test',
  REGISTRATION_MODE: 'closed',
  BREVO_API_KEY: '',
  EMAIL_FROM: '',
  EMAIL_REPLY_TO: '',
  SENTRY_DSN: '',
  SENTRY_RELEASE: imageVersion,
  NODE_ENV: 'production',
  PORT: '3000',
};

assertImage(apiImage, 'api');
assertImage(webImage, 'web');

let networkCreated = false;
try {
  runDocker(['network', 'create', network], {}, 'create isolated network');
  networkCreated = true;
  runDocker(
    [
      'run',
      '--detach',
      '--rm',
      '--name',
      databaseContainer,
      '--network',
      network,
      '--env',
      'POSTGRES_DB',
      '--env',
      'POSTGRES_USER',
      '--env',
      'POSTGRES_PASSWORD',
      postgresImage,
    ],
    runtimeEnvironment,
    'start synthetic PostgreSQL',
  );
  await waitForPostgres();

  runDocker(
    [
      'run',
      '--rm',
      '--name',
      migrationContainer,
      '--network',
      network,
      ...apiEnvironmentArgs(),
      '--entrypoint',
      'node',
      apiImage,
      'apps/api/dist/main.js',
      '--migrate',
    ],
    runtimeEnvironment,
    'run candidate API migrations',
  );

  runDocker(
    [
      'run',
      '--detach',
      '--rm',
      '--name',
      apiContainer,
      '--network',
      network,
      '--network-alias',
      'api',
      '--publish',
      '127.0.0.1::3000',
      ...apiEnvironmentArgs(),
      apiImage,
    ],
    runtimeEnvironment,
    'start candidate API',
  );
  const apiUrl = `http://127.0.0.1:${publishedPort(apiContainer, '3000/tcp')}`;
  await waitForApi(apiUrl);

  runDocker(
    [
      'run',
      '--detach',
      '--name',
      webContainer,
      '--network',
      network,
      '--publish',
      '127.0.0.1::8080',
      '--read-only',
      '--tmpfs',
      '/tmp',
      '--env',
      'API_HOST=api',
      '--env',
      'API_PORT=3000',
      '--env',
      'PORT=8080',
      '--env',
      'NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1',
      '--env',
      'NGINX_ENVSUBST_OUTPUT_DIR=/tmp/nginx',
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
      webImage,
    ],
    {
      ...runtimeEnvironment,
      VITE_SENTRY_DSN: '',
      VITE_SENTRY_TRACES_SAMPLE_RATE: '',
      VITE_POSTHOG_PROJECT_TOKEN: '',
      VITE_POSTHOG_API_HOST: '',
      VITE_POSTHOG_FEEDBACK_SURVEY_ID: '',
    },
    'start candidate web proxy',
  );
  const webUrl = `http://127.0.0.1:${publishedPort(webContainer, '8080/tcp')}`;
  await waitForWeb(webUrl);
  const smoke = await checkDeployment(webUrl, { allowHttp: true });
  assert.deepEqual(
    smoke.map(({ path }) => path),
    ['/healthz', '/api/health', '/api/ready'],
  );
  process.stdout.write(
    'Candidate API image migrated PostgreSQL 18 and passed API/web health and readiness smoke checks.\n',
  );
} finally {
  for (const container of containers.reverse()) {
    try {
      runDocker(['rm', '--force', container], {}, 'remove temporary validation container');
    } catch {
      // The container may have already exited or been removed.
    }
  }
  if (networkCreated) {
    try {
      runDocker(['network', 'rm', network], {}, 'remove temporary network');
    } catch {
      // Docker removes the network after all containers have exited.
    }
  }
}

function apiEnvironmentArgs() {
  return [
    '--env',
    'NODE_ENV',
    '--env',
    'PORT',
    '--env',
    'DATABASE_URL',
    '--env',
    'POSTGRES_SSL',
    '--env',
    'CORS_ORIGIN',
    '--env',
    'REGISTRATION_MODE',
    '--env',
    'BREVO_API_KEY',
    '--env',
    'EMAIL_FROM',
    '--env',
    'EMAIL_REPLY_TO',
    '--env',
    'SENTRY_DSN',
    '--env',
    'SENTRY_RELEASE',
  ];
}

function runDocker(args, env, action) {
  try {
    return execFileSync('docker', args, {
      encoding: 'utf8',
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    throw new Error(`Failed to ${action}; Docker command output was suppressed.`);
  }
}

function assertImage(image, service) {
  const inspection = JSON.parse(
    runDocker(['image', 'inspect', image], {}, `inspect ${service} image`),
  )[0];
  const labels = inspection?.Config?.Labels ?? {};
  assert.equal(
    labels['org.opencontainers.image.revision'],
    commit,
    `${service} image commit label must match the release commit`,
  );
  assert.equal(
    labels['org.opencontainers.image.version'],
    imageVersion,
    `${service} image version label must match the release tag`,
  );
}

function publishedPort(container, port) {
  const binding = runDocker(['port', container, port], {}, `read ${container} test port`);
  const match = /127\.0\.0\.1:(\d+)$/.exec(binding);
  assert.ok(match, `${container} did not publish its local validation port`);
  return match[1];
}

async function waitForPostgres() {
  await waitFor(async () => {
    try {
      runDocker(
        ['exec', databaseContainer, 'pg_isready', '-U', 'paralleax', '-d', 'paralleax'],
        {},
        'check synthetic PostgreSQL readiness',
      );
      return true;
    } catch {
      return false;
    }
  }, 'synthetic PostgreSQL');
}

async function waitForApi(baseUrl) {
  await waitFor(async () => {
    try {
      const response = await fetch(`${baseUrl}/api/ready`, { signal: AbortSignal.timeout(2_000) });
      return response.ok && (await response.json()).status === 'ok';
    } catch {
      return false;
    }
  }, 'candidate API readiness');
}

async function waitForWeb(baseUrl) {
  await waitFor(
    async () => {
      try {
        const response = await fetch(`${baseUrl}/healthz`, { signal: AbortSignal.timeout(2_000) });
        return response.ok && (await response.text()).trim() === 'ok';
      } catch {
        return false;
      }
    },
    'candidate web health',
    () => printContainerStartupDiagnostics(webContainer),
  );
}

async function waitFor(check, label, onTimeout = undefined) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (await check()) {
      return;
    }
    await delay(1_000);
  }
  onTimeout?.();
  throw new Error(`${label} did not become ready within 60 seconds`);
}

function printContainerStartupDiagnostics(container) {
  try {
    const state = runDocker(
      [
        'inspect',
        '--format',
        '{{.State.Status}} (exit {{.State.ExitCode}}): {{.State.Error}}',
        container,
      ],
      {},
      `inspect ${container} state`,
    );
    process.stderr.write(`Container ${container}: ${state}\n`);
    const logs = runDocker(['logs', '--tail', '80', container], {}, `read ${container} logs`);
    const diagnostics = logs
      .split('\n')
      .filter((line) =>
        /docker-entrypoint|\[(?:emerg|alert|crit|error)\]|Permission denied|not found|must be|are required/i.test(
          line,
        ),
      );
    if (diagnostics.length > 0) {
      process.stderr.write(`${diagnostics.join('\n')}\n`);
    }
  } catch {
    process.stderr.write(`Container ${container} startup diagnostics were unavailable.\n`);
  }
}
