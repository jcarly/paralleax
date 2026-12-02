import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRailwayContext, github } from 'railway/iac';

const readRepositoryFile = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

function assertNativeImportProxyConfiguration(configuration) {
  const locations = [
    ...configuration.matchAll(
      /^\s*location = (?<path>\/api\/stories\/imports\/native(?:\/preview)?) \{(?<body>[\s\S]*?)^\s{4}\}$/gm,
    ),
  ];
  assert.deepEqual(locations.map(({ groups }) => groups?.path).sort(), [
    '/api/stories/imports/native',
    '/api/stories/imports/native/preview',
  ]);
  assert.equal((configuration.match(/client_max_body_size 33m;/g) ?? []).length, 2);
  for (const { groups } of locations) {
    assert.match(groups?.body ?? '', /^\s*client_max_body_size 33m;$/m);
    assert.match(groups?.body ?? '', /^\s*proxy_request_buffering off;$/m);
    assert.match(groups?.body ?? '', /^\s*proxy_read_timeout 1h;$/m);
  }
}

const readSupportedNodeMajor = async () => {
  const { engines } = JSON.parse(await readRepositoryFile('package.json'));
  const match = /^(\d+)\.x$/.exec(engines.node);
  assert.ok(match, `engines.node must use the "<major>.x" form, got ${engines.node}`);
  return match[1];
};

test('Dockerfile targets share the common build while compiling only their own app', async () => {
  const dockerfile = await readRepositoryFile('Dockerfile');

  assert.match(dockerfile, /^ARG RUNTIME_TARGET=web$/m);
  assert.match(dockerfile, /^FROM \$\{RUNTIME_TARGET\} AS runtime$/m);
  assert.match(dockerfile, /^FROM node:\d+-alpine AS build$/m);
  assert.match(dockerfile, /^FROM build AS shared-build$/m);
  assert.match(dockerfile, /^RUN npm run build --workspace=@paralleax\/shared$/m);
  assert.match(dockerfile, /^FROM shared-build AS api-build$/m);
  assert.match(dockerfile, /^RUN npm run build --workspace=@paralleax\/api$/m);
  assert.match(dockerfile, /^FROM shared-build AS web-build$/m);
  assert.match(dockerfile, /^RUN --mount=type=secret,id=sentry_auth_token,required=false \\/m);
  assert.match(
    dockerfile,
    /SENTRY_AUTH_TOKEN="\$\(cat \/run\/secrets\/sentry_auth_token\)" npm run build --workspace=@paralleax\/web/,
  );
  assert.match(dockerfile, /^COPY --from=api-build \/workspace\/apps\/api\/dist apps\/api\/dist$/m);
  assert.match(
    dockerfile,
    /^COPY --from=web-build \/workspace\/apps\/web\/dist \/usr\/share\/nginx\/html$/m,
  );
  assert.match(
    dockerfile,
    /^COPY --chmod=755 deploy\/sentry-csp\.envsh \/docker-entrypoint\.d\/15-sentry-csp\.envsh$/m,
  );
  assert.match(
    dockerfile,
    /^COPY --chmod=755 deploy\/staging-basic-auth\.envsh \/docker-entrypoint\.d\/20-staging-basic-auth\.envsh$/m,
  );
  assert.match(dockerfile, /^FROM node:\d+-alpine AS api$/m);
  assert.match(dockerfile, /^FROM nginx:alpine AS web$/m);
  assert.doesNotMatch(dockerfile, /^ARG SENTRY_AUTH_TOKEN=/m);
});

test('Docker images and CI use the Node major declared in package.json engines', async () => {
  const nodeMajor = await readSupportedNodeMajor();
  const dockerfile = await readRepositoryFile('Dockerfile');
  const developmentDockerfile = await readRepositoryFile('Dockerfile.dev');
  const workflow = await readRepositoryFile('.github/workflows/ci.yml');

  const imageMajors = [...dockerfile.matchAll(/^FROM node:([^\s-]+)-alpine AS \S+$/gm)].map(
    ([, major]) => major,
  );
  assert.deepEqual(imageMajors, [nodeMajor, nodeMajor]);
  assert.match(developmentDockerfile, new RegExp(`^FROM node:${nodeMajor}-alpine$`, 'm'));

  const workflowMajors = [...workflow.matchAll(/^\s+node-version:\s*(\S+)$/gm)].map(
    ([, major]) => major,
  );
  assert.ok(workflowMajors.length > 0, 'CI must pin a Node version');
  assert.deepEqual(new Set(workflowMajors), new Set([nodeMajor]));
});

test('CI distinguishes integration branches from protected main promotions', async () => {
  const workflow = await readRepositoryFile('.github/workflows/ci.yml');
  const dependabot = await readRepositoryFile('.github/dependabot.yml');

  assert.equal(
    (workflow.match(/^ {4}branches: \[dev, main, 'release\/\*\*'\]$/gm) ?? []).length,
    2,
  );
  assert.match(workflow, /Only dev or release\/\* branches in this repository/);
  assert.ok(
    workflow.includes('HEAD_REPOSITORY: ${{ github.event.pull_request.head.repo.full_name }}'),
  );
  assert.ok(workflow.includes("github.base_ref == 'main'"));
  assert.ok(workflow.includes("startsWith(github.base_ref, 'release/')"));
  assert.match(workflow, /^ {4}name: Integration readiness$/m);
  assert.match(workflow, /^ {4}name: Main readiness$/m);
  assert.equal((dependabot.match(/^ {4}target-branch: 'dev'$/gm) ?? []).length, 4);
});

test('Railway IaC partial explicitly retains GitHub sources for the initial migration', async () => {
  const { default: defineProject, partial } = await import('../.railway/railway.ts');
  const configuration = await defineProject(createRailwayContext({ environment: 'production' }));
  const services = configuration.resources;
  const api = services.find(({ name }) => name === '@paralleax/api');
  const web = services.find(({ name }) => name === '@paralleax/web');

  assert.equal(partial, 'paralleax-apps');
  assert.deepEqual(
    services.map(({ name }) => name),
    ['@paralleax/api', '@paralleax/web'],
  );
  assert.ok(api);
  assert.ok(web);
  const migrationSource = github('jcarly/paralleax', { branch: 'main' });
  assert.deepEqual(api.source, migrationSource);
  assert.deepEqual(web.source, migrationSource);
  assert.equal(api.configFile, undefined);
  assert.equal(web.configFile, undefined);
  assert.deepEqual(Object.keys(api.variables).sort(), [
    'API_HOST',
    'API_PORT',
    'BREVO_API_KEY',
    'CORS_ORIGIN',
    'DATABASE_URL',
    'EMAIL_FROM',
    'EMAIL_REPLY_TO',
    'NODE_ENV',
    'NO_PROXY',
    'POSTGRES_DB',
    'POSTGRES_PASSWORD',
    'POSTGRES_SSL',
    'POSTGRES_USER',
    'REGISTRATION_MODE',
    'RUNTIME_TARGET',
    'SENTRY_DSN',
    'WEB_PORT',
  ]);
  assert.deepEqual(Object.keys(web.variables).sort(), [
    'API_HOST',
    'API_PORT',
    'RUNTIME_TARGET',
    'VITE_SENTRY_DSN',
  ]);
  assert.ok(Object.values(api.variables).every(({ type }) => type === 'preserve'));
  assert.ok(Object.values(web.variables).every(({ type }) => type === 'preserve'));
});

test('Railway API IaC uses Docker, watches its build inputs, and migrates before healthcheck', async () => {
  const { default: defineProject } = await import('../.railway/railway.ts');
  const { resources } = await defineProject(createRailwayContext({ environment: 'production' }));
  const configuration = resources.find(({ name }) => name === '@paralleax/api');
  const apiEntrypoint = await readRepositoryFile('apps/api/src/main.ts');

  assert.ok(configuration);
  assert.equal(configuration.build.builder, 'DOCKERFILE');
  assert.equal(configuration.build.dockerfilePath, 'Dockerfile');
  assert.equal(configuration.build.buildEnvironment, 'V3');
  assert.deepEqual(configuration.build.watchPatterns, [
    '/Dockerfile',
    '/.dockerignore',
    '/package.json',
    '/package-lock.json',
    '/apps/api/**',
    '/apps/*/package.json',
    '/packages/shared/**',
    '/packages/*/package.json',
    '/scripts/smoke-qsp-worker.mjs',
    '/scripts/smoke-choicescript-worker.mjs',
  ]);
  assert.deepEqual(configuration.deploy.preDeployCommand, ['node apps/api/dist/main.js --migrate']);
  assert.equal(configuration.networking.privateNetworkEndpoint, 'paralleaxapi');
  assert.equal(configuration.deploy.healthcheckPath, '/api/health');
  assert.equal(configuration.deploy.healthcheckTimeout, 300);
  assert.deepEqual(configuration.deploy.multiRegionConfig, { sfo: { numReplicas: 1 } });
  assert.equal(configuration.deploy.runtime, 'V2');
  assert.equal(configuration.deploy.useLegacyStacker, false);
  assert.equal(configuration.deploy.ipv6EgressEnabled, false);
  assert.equal(configuration.deploy.restartPolicyType, 'ON_FAILURE');
  assert.equal(configuration.deploy.restartPolicyMaxRetries, 10);
  assert.match(apiEntrypoint, /await app\.listen\(config\.port\);/);
  assert.doesNotMatch(apiEntrypoint, /await app\.listen\(config\.port,\s*['"]::['"]\);/);
});

test('Railway web IaC uses Docker and preserves its release, region, and networking settings', async () => {
  const { default: defineProject } = await import('../.railway/railway.ts');
  const { resources } = await defineProject(createRailwayContext({ environment: 'production' }));
  const configuration = resources.find(({ name }) => name === '@paralleax/web');

  assert.ok(configuration);
  assert.equal(configuration.build.builder, 'DOCKERFILE');
  assert.equal(configuration.build.dockerfilePath, 'Dockerfile');
  assert.equal(configuration.build.buildEnvironment, 'V3');
  assert.deepEqual(configuration.build.watchPatterns, [
    '/Dockerfile',
    '/.dockerignore',
    '/package.json',
    '/package-lock.json',
    '/apps/web/**',
    '/apps/*/package.json',
    '/packages/shared/**',
    '/packages/*/package.json',
    '/scripts/check-web-bundle.mjs',
    '/deploy/nginx.conf.template',
    '/deploy/sentry-csp.envsh',
    '/deploy/staging-basic-auth.envsh',
    '/deploy/runtime-config.jq',
  ]);
  assert.equal(configuration.deploy.healthcheckPath, '/healthz');
  assert.equal(configuration.deploy.healthcheckTimeout, 300);
  assert.equal(configuration.networking.privateNetworkEndpoint, 'paralleaxweb');
  assert.deepEqual(configuration.networking.customDomains, { 'paralleax.app': { port: 8080 } });
  assert.deepEqual(configuration.deploy.multiRegionConfig, { sfo: { numReplicas: 1 } });
  assert.equal(configuration.deploy.runtime, 'V2');
  assert.equal(configuration.deploy.useLegacyStacker, false);
  assert.equal(configuration.deploy.ipv6EgressEnabled, false);
  assert.equal(configuration.deploy.restartPolicyType, 'ON_FAILURE');
  assert.equal(configuration.deploy.restartPolicyMaxRetries, 10);
});

test('the public web reverse proxy and healthcheck share the Railway runtime port', async () => {
  const nginxConfiguration = await readRepositoryFile('deploy/nginx.conf.template');
  const dockerfile = await readRepositoryFile('Dockerfile');

  assert.match(dockerfile, /^ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1$/m);
  assert.match(nginxConfiguration, /^\s*listen \$\{PORT\};$/m);
  assert.match(nginxConfiguration, /^\s*resolver \$\{NGINX_LOCAL_RESOLVERS\} valid=10s;$/m);
  // HTML must revalidate while hashed chunks may be cached long-term.
  assert.match(nginxConfiguration, /location \/assets\/ \{\s*try_files \$uri =404;\s*expires 1y;/);
  assert.match(
    nginxConfiguration,
    /location \/ \{\s*try_files \$uri \$uri\/ \/index\.html;\s*expires -1;/,
  );

  assert.match(nginxConfiguration, /^ {4}client_max_body_size 128k;$/m);
  assertNativeImportProxyConfiguration(nginxConfiguration);
  assert.match(nginxConfiguration, /^\s*set \$api_upstream "\$\{API_HOST\}:\$\{API_PORT\}";$/m);
  assert.match(nginxConfiguration, /^\s*proxy_pass http:\/\/\$api_upstream\$request_uri;$/m);
  assert.match(
    nginxConfiguration,
    /^\s*location ~ \^\/api\/stories\/\[\^\/\]\+\/comment-threads\/events\$ \{$/m,
  );
  assert.match(nginxConfiguration, /^\s*proxy_buffering off;$/m);
  assert.match(nginxConfiguration, /^\s*proxy_read_timeout 1h;$/m);
  const administratorImportLocation = nginxConfiguration.match(
    /^\s*location = \/api\/stories\/imports\/qsp\/admin \{(?<body>[\s\S]*?)^\s{4}\}$/m,
  )?.groups?.body;
  assert.ok(administratorImportLocation);
  assert.match(administratorImportLocation, /^\s*client_max_body_size 0;$/m);
  assert.match(administratorImportLocation, /^\s*client_body_timeout 1h;$/m);
  assert.match(administratorImportLocation, /^\s*proxy_request_buffering off;$/m);
  assert.match(administratorImportLocation, /^\s*proxy_read_timeout 1h;$/m);
  assert.match(administratorImportLocation, /^\s*proxy_send_timeout 1h;$/m);
  assert.doesNotMatch(nginxConfiguration, /proxy_pass http:\/\/\$\{API_HOST\}/);
});

test('runtime observability uses validated CSP origins', async () => {
  const dockerfile = await readRepositoryFile('Dockerfile');
  const productionCompose = await readRepositoryFile('compose.production.yaml');
  const nginxConfiguration = await readRepositoryFile('deploy/nginx.conf.template');
  assert.doesNotMatch(dockerfile, /^ARG VITE_POSTHOG_/m);
  assert.match(
    productionCompose,
    /^\s+VITE_POSTHOG_PROJECT_TOKEN: \$\{VITE_POSTHOG_PROJECT_TOKEN:-\}$/m,
  );
  assert.match(
    nginxConfiguration,
    /connect-src 'self' \$\{SENTRY_CSP_ORIGIN\} \$\{POSTHOG_CSP_ORIGIN\};/,
  );
  assert.match(nginxConfiguration, /script-src 'self';/);
  assert.doesNotMatch(nginxConfiguration, /FORMBRICKS|posthog\.com/i);
});

test('local development exposes services only through IPv4 loopback', async () => {
  const localCompose = await readRepositoryFile('compose.yaml');

  assert.match(localCompose, /^\s+- '127\.0\.0\.1:5432:5432'$/m);
  assert.match(localCompose, /^\s+- '127\.0\.0\.1:\$\{API_PORT:-3300\}:3000'$/m);
  assert.match(localCompose, /^\s+- '127\.0\.0\.1:5173:5173'$/m);
  assert.match(localCompose, /^\s+CORS_ORIGIN: \$\{CORS_ORIGIN:-http:\/\/127\.0\.0\.1:5173\}$/m);
  assert.doesNotMatch(localCompose, /^\s+- '5432:5432'$/m);
  assert.doesNotMatch(localCompose, /^\s+- '\$\{API_PORT:-3300\}:3000'$/m);
  assert.doesNotMatch(localCompose, /^\s+- '5173:5173'$/m);
});

test(
  'runtime configuration rejects private keys and CSP injection',
  { skip: process.platform === 'win32' },
  () => {
    const filter = fileURLToPath(new URL('../deploy/runtime-config.jq', import.meta.url));
    const generate = (env) =>
      JSON.parse(
        execFileSync(
          'jq',
          ['-n', '--arg', 'image_release', env.IMAGE_SENTRY_RELEASE ?? '', '-f', filter],
          {
            encoding: 'utf8',
            env: { PATH: process.env.PATH, ...env },
          },
        ),
      );
    const safe = generate({
      VITE_SENTRY_DSN: 'https://public-key@o123.ingest.sentry.io/42',
      VITE_POSTHOG_PROJECT_TOKEN: 'phc_test',
      VITE_POSTHOG_API_HOST: 'https://test.example',
      VITE_POSTHOG_FEEDBACK_SURVEY_ID: 'survey-1',
      SENTRY_AUTH_TOKEN: 'secret-test',
    });
    assert.equal(safe.sentryDsn, 'https://public-key@o123.ingest.sentry.io/42');
    assert.equal(safe.posthogApiHost, 'https://test.example');
    assert.equal(
      generate({ IMAGE_SENTRY_RELEASE: 'image-v42+build', VITE_SENTRY_RELEASE: 'stale-v1' })
        .sentryRelease,
      'image-v42+build',
    );
    assert.equal(generate({ VITE_SENTRY_RELEASE: 'stale-v1' }).sentryRelease, null);
    assert.doesNotMatch(JSON.stringify(safe), /secret-test/);
    for (const host of [
      'https://test.example;unsafe',
      'https://x.example\nscript-src *',
      'https://x..example',
      'https://x.example:99999',
    ]) {
      assert.equal(generate({ VITE_POSTHOG_API_HOST: host }).posthogApiHost, null);
    }
    assert.equal(generate({ VITE_POSTHOG_PROJECT_TOKEN: 'phx_private' }).posthogProjectToken, null);
    assert.equal(generate({ IMAGE_SENTRY_RELEASE: 'phx_private' }).sentryRelease, null);
    assert.equal(
      generate({ VITE_SENTRY_DSN: 'https://sntrys_private@example.com/42' }).sentryDsn,
      null,
    );
    assert.equal(
      generate({ VITE_SENTRY_DSN: 'https://key:secret@example.com/42' }).sentryDsn,
      null,
    );
  },
);
