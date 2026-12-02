import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeDeploymentEvidence,
  assertStableDeploymentSnapshotPair,
  assertDeploymentSnapshotUnchanged,
  createDeploymentSnapshot,
  validateDeploymentSnapshot,
} from './railway-deployment-evidence.mjs';

const deploymentA = '11111111-1111-4111-8111-111111111111';
const deploymentB = '22222222-2222-4222-8222-222222222222';
const apiImage = `ghcr.io/jcarly/paralleax-api@sha256:${'a'.repeat(64)}`;
const webImage = `ghcr.io/jcarly/paralleax-web@sha256:${'b'.repeat(64)}`;
const apiDigest = `sha256:${'a'.repeat(64)}`;
const webDigest = `sha256:${'b'.repeat(64)}`;

function cliObservation(serviceName, id, digest, image) {
  return {
    services: [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        name: serviceName,
        source: { repo: null, image },
        status: 'SUCCESS',
        deploymentStopped: false,
        deploymentId: id,
        latestDeployment: {
          id,
          status: 'SUCCESS',
          createdAt: '2026-12-02T10:00:00Z',
          deploymentStopped: false,
        },
      },
    ],
    deployments: [
      {
        id,
        status: 'SUCCESS',
        createdAt: '2026-12-02T10:00:00Z',
        meta: { imageDigest: digest },
      },
    ],
  };
}

function snapshot({
  stagingRunId,
  apiId,
  webId,
  capturedAt = new Date().toISOString(),
  phase = 'begin',
}) {
  return createDeploymentSnapshot({
    stagingRunId,
    phase,
    apiImage,
    webImage,
    apiDeployment: { id: apiId, imageDigest: apiDigest },
    webDeployment: { id: webId, imageDigest: webDigest },
    capturedAt,
  });
}

function stagingRecord(apiId, webId) {
  return {
    schemaVersion: 2,
    kind: 'automated-staging-validation',
    stagingRunId: '12345',
    images: { api: apiImage, web: webImage },
    deployments: {
      api: { id: apiId, imageDigest: apiDigest },
      web: { id: webId, imageDigest: webDigest },
    },
  };
}

test('Railway CLI 5.68.0 runtime evidence requires active/latest deployment IDs and meta.imageDigest', () => {
  const observation = cliObservation('@paralleax/api', deploymentA, apiDigest, apiImage);
  assert.deepEqual(
    activeDeploymentEvidence({
      serviceName: '@paralleax/api',
      ...observation,
      expectedImage: apiImage,
    }),
    { id: deploymentA, imageDigest: apiDigest },
  );

  const rolling = structuredClone(observation);
  rolling.services[0].latestDeployment.id = deploymentB;
  rolling.services[0].latestDeployment.status = 'DEPLOYING';
  assert.throws(
    () =>
      activeDeploymentEvidence({
        serviceName: '@paralleax/api',
        ...rolling,
        expectedImage: apiImage,
      }),
    /successful active latest deployment/,
  );

  const configuredOnly = structuredClone(observation);
  delete configuredOnly.deployments[0].meta.imageDigest;
  assert.throws(
    () =>
      activeDeploymentEvidence({
        serviceName: '@paralleax/api',
        ...configuredOnly,
        expectedImage: apiImage,
      }),
    /runtime image digest/,
  );

  const configuredButDifferentRuntime = structuredClone(observation);
  configuredButDifferentRuntime.deployments[0].meta.imageDigest = `sha256:${'c'.repeat(64)}`;
  assert.throws(
    () =>
      activeDeploymentEvidence({
        serviceName: '@paralleax/api',
        ...configuredButDifferentRuntime,
        expectedImage: apiImage,
      }),
    /runtime image digest does not match the release/,
  );
});

test('a later deployment B rejects validation evidence for earlier deployment A', () => {
  const start = snapshot({ stagingRunId: '12345', apiId: deploymentA, webId: deploymentA });
  const stage = stagingRecord(deploymentA, deploymentA);
  assert.equal(validateDeploymentSnapshot(start, stage, '12345').deployments.api.id, deploymentA);

  const currentApi = activeDeploymentEvidence({
    serviceName: '@paralleax/api',
    ...cliObservation('@paralleax/api', deploymentB, `sha256:${'c'.repeat(64)}`, apiImage),
    expectedImage: `ghcr.io/jcarly/paralleax-api@sha256:${'c'.repeat(64)}`,
  });
  assert.notEqual(currentApi.id, start.deployments.api.id);
  const current = {
    ...start,
    deployments: { ...start.deployments, api: currentApi },
  };
  assert.throws(
    () => validateDeploymentSnapshot(current, stage, '12345'),
    /api runtime image digest does not match the release/,
  );
});

test('a redeployment during manual checks is detected at the validation end boundary', () => {
  const start = snapshot({ stagingRunId: '12345', apiId: deploymentA, webId: deploymentA });
  const end = snapshot({
    stagingRunId: '12345',
    apiId: deploymentB,
    webId: deploymentA,
    phase: 'complete',
  });
  assert.equal(start.deployments.api.imageDigest, end.deployments.api.imageDigest);
  assert.throws(
    () => assertDeploymentSnapshotUnchanged(start, end),
    /Railway api deployment changed during manual validation/,
  );
});

test('a concurrent service update between the two CLI reads aborts the snapshot', () => {
  const firstObservation = snapshot({
    stagingRunId: '12345',
    apiId: deploymentA,
    webId: deploymentA,
  });
  const secondObservation = snapshot({
    stagingRunId: '12345',
    apiId: deploymentB,
    webId: deploymentA,
  });
  assert.throws(
    () => assertStableDeploymentSnapshotPair(firstObservation, secondObservation),
    /Railway api deployment changed during manual validation/,
  );
});

test('the intended active deployment passes both validation bounds', () => {
  const start = snapshot({ stagingRunId: '12345', apiId: deploymentA, webId: deploymentB });
  const end = snapshot({
    stagingRunId: '12345',
    apiId: deploymentA,
    webId: deploymentB,
    phase: 'complete',
  });
  const stage = stagingRecord(deploymentA, deploymentB);
  assert.equal(validateDeploymentSnapshot(start, stage, '12345').stagingRunId, '12345');
  assert.deepEqual(assertDeploymentSnapshotUnchanged(start, end), end);
});

test('a redeployment with the same digests is still a different validation target', () => {
  const start = snapshot({ stagingRunId: '12345', apiId: deploymentA, webId: deploymentB });
  const redeployed = snapshot({
    stagingRunId: '12345',
    apiId: deploymentB,
    webId: deploymentB,
    phase: 'complete',
  });
  assert.deepEqual(start.deployments.api.imageDigest, redeployed.deployments.api.imageDigest);
  assert.throws(
    () => assertDeploymentSnapshotUnchanged(start, redeployed),
    /Railway api deployment changed during manual validation/,
  );
});
