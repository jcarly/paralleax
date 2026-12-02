import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const apiImage = `ghcr.io/jcarly/paralleax-api@sha256:${'a'.repeat(64)}`;
const webImage = `ghcr.io/jcarly/paralleax-web@sha256:${'b'.repeat(64)}`;
const deploymentA = '11111111-1111-4111-8111-111111111111';
const deploymentB = '22222222-2222-4222-8222-222222222222';

const fakeRailwayCli = `import { readFileSync, writeFileSync } from 'node:fs';
const [command, subcommand] = process.argv.slice(2);
if (command === 'service' && subcommand === 'list') {
  const indexFile = process.env.RAILWAY_FAKE_INDEX;
  const index = Number(readFileSync(indexFile, 'utf8'));
  const fixture = JSON.parse(readFileSync(process.env.RAILWAY_FAKE_FIXTURE, 'utf8'));
  const services = fixture.serviceLists[Math.min(index, fixture.serviceLists.length - 1)];
  writeFileSync(indexFile, String(index + 1));
  process.stdout.write(JSON.stringify(services));
} else if (command === 'deployment' && subcommand === 'list') {
  const args = process.argv.slice(2);
  const service = args[args.indexOf('--service') + 1];
  const fixture = JSON.parse(readFileSync(process.env.RAILWAY_FAKE_FIXTURE, 'utf8'));
  process.stdout.write(JSON.stringify(fixture.deployments[service]));
} else {
  process.stderr.write('Unexpected Railway CLI command');
  process.exitCode = 2;
}
`;

function cliService(name, id, configuredImage) {
  return {
    id: `${id.slice(0, 8)}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`,
    name,
    source: { repo: null, image: configuredImage },
    status: 'SUCCESS',
    deploymentStopped: false,
    deploymentId: id,
    latestDeployment: { id, status: 'SUCCESS', deploymentStopped: false },
  };
}

function cliDeployment(id, digest) {
  return { id, status: 'SUCCESS', meta: { imageDigest: digest } };
}

function serviceList(apiId, configuredApiImage = apiImage) {
  return [
    cliService('@paralleax/api', apiId, configuredApiImage),
    cliService('@paralleax/web', deploymentA, webImage),
  ];
}

async function createHarness(serviceLists, apiDeploymentList) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'par21-railway-cli-'));
  const binaryDirectory = path.join(directory, 'bin');
  const cliPath = path.join(binaryDirectory, 'railway');
  const cliScriptPath = path.join(directory, 'fake-railway.mjs');
  const fixturePath = path.join(directory, 'fixture.json');
  const indexPath = path.join(directory, 'service-list-index');
  const outputPath = path.join(directory, 'snapshot.json');
  await mkdir(binaryDirectory);
  await writeFile(cliScriptPath, fakeRailwayCli);
  await writeFile(cliPath, `#!/bin/sh\nexec node "${cliScriptPath}" "$@"\n`);
  await chmod(cliPath, 0o755);
  await writeFile(
    fixturePath,
    JSON.stringify({
      serviceLists,
      deployments: {
        '@paralleax/api': apiDeploymentList,
        '@paralleax/web': [cliDeployment(deploymentA, `sha256:${'b'.repeat(64)}`)],
      },
    }),
  );
  await writeFile(indexPath, '0');
  return { directory, fixturePath, indexPath, outputPath, binaryDirectory };
}

function runCapture(harness, expectedApiImage = apiImage) {
  const script = path.resolve('scripts/railway-deploy.mjs');
  return spawnSync(
    process.execPath,
    [
      script,
      'capture-validation-snapshot',
      '--staging-run-id',
      '12345',
      '--phase',
      'complete',
      '--api-image',
      expectedApiImage,
      '--web-image',
      webImage,
      '--output',
      harness.outputPath,
    ],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${harness.binaryDirectory}${path.delimiter}${process.env.PATH}`,
        RAILWAY_FAKE_FIXTURE: harness.fixturePath,
        RAILWAY_FAKE_INDEX: harness.indexPath,
        DEPLOYMENT_TARGET: 'staging',
        DEPLOYMENT_URL: 'https://paralleax-staging.up.railway.app',
        RAILWAY_TOKEN: 'synthetic-project-token',
        RAILWAY_PROJECT_ID: '98b48abe-394c-4c79-9691-000000000001',
        RAILWAY_ENVIRONMENT: 'staging',
        RAILWAY_API_SERVICE: '@paralleax/api',
        RAILWAY_WEB_SERVICE: '@paralleax/web',
        RAILWAY_DATABASE_SERVICE: 'Postgres',
      },
    },
  );
}

async function withHarness(serviceLists, apiDeployments, run) {
  const harness = await createHarness(serviceLists, apiDeployments);
  try {
    await run(harness);
  } finally {
    await rm(harness.directory, { recursive: true, force: true });
  }
}

test('Railway CLI rejects deployment B when validation expects earlier deployment A', async () => {
  await withHarness(
    Array(4).fill(serviceList(deploymentB)),
    [cliDeployment(deploymentB, `sha256:${'c'.repeat(64)}`)],
    (harness) => {
      const result = runCapture(harness);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /runtime image digest does not match the release/);
    },
  );
});

test('Railway CLI aborts if the deployment changes during a snapshot, even with the same digest', async () => {
  const digest = `sha256:${'a'.repeat(64)}`;
  const serviceLists = [
    serviceList(deploymentA),
    serviceList(deploymentA),
    serviceList(deploymentB),
  ];
  await withHarness(
    serviceLists,
    [cliDeployment(deploymentA, digest), cliDeployment(deploymentB, digest)],
    (harness) => {
      const result = runCapture(harness);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /Railway api deployment changed during manual validation/);
    },
  );
});

test('Railway CLI records the active API and web deployment IDs and runtime digests', async () => {
  const digest = `sha256:${'a'.repeat(64)}`;
  await withHarness(
    Array(4).fill(serviceList(deploymentA)),
    [cliDeployment(deploymentA, digest)],
    async (harness) => {
      const result = runCapture(harness);
      assert.equal(result.status, 0, result.stderr);
      const snapshot = JSON.parse(await readFile(harness.outputPath, 'utf8'));
      assert.equal(snapshot.deployments.api.id, deploymentA);
      assert.equal(snapshot.deployments.api.imageDigest, digest);
      assert.equal(snapshot.deployments.web.id, deploymentA);
      assert.equal(snapshot.deployments.web.imageDigest, `sha256:${'b'.repeat(64)}`);
    },
  );
});
