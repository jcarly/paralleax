const deploymentIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digestPattern = /^sha256:[0-9a-f]{64}$/;

function requireRecord(value, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object`);
  }
  return value;
}

export function imageDigest(image) {
  if (typeof image !== 'string') {
    throw new Error('Expected image reference is invalid');
  }
  const digest = image.slice(image.lastIndexOf('@') + 1);
  if (!digestPattern.test(digest)) {
    throw new Error('Expected image reference must use a sha256 digest');
  }
  return digest;
}

export function activeDeploymentEvidence({ serviceName, services, deployments, expectedImage }) {
  if (!Array.isArray(services) || !Array.isArray(deployments)) {
    throw new Error('Railway returned an invalid service or deployment list');
  }
  const service = services.find((item) => item?.name === serviceName);
  if (!service) {
    throw new Error(`Railway service ${serviceName} was not found`);
  }
  const activeId = requireActiveLatestDeploymentId(service, serviceName);
  const deployment = requireDeploymentById(deployments, activeId);
  const digest = runtimeImageDigest(deployment, activeId);
  assertExpectedImageDigest(digest, expectedImage, activeId);
  return { id: activeId, imageDigest: digest };
}

function requireActiveLatestDeploymentId(service, serviceName) {
  // Railway CLI 5.68.0 distinguishes the active serving deployment from the
  // latest deployment. During a rollout those IDs can differ; wait or fail.
  const activeId = service.deploymentId;
  const latest = service.latestDeployment;
  if (
    !deploymentIdPattern.test(activeId ?? '') ||
    !latest ||
    latest.id !== activeId ||
    latest.status !== 'SUCCESS' ||
    service.status !== 'SUCCESS' ||
    service.deploymentStopped === true ||
    latest.deploymentStopped === true
  ) {
    throw new Error(
      `Railway service ${serviceName} does not have a successful active latest deployment`,
    );
  }
  return activeId;
}

function requireDeploymentById(deployments, activeId) {
  const matches = deployments.filter((deployment) => deployment?.id === activeId);
  if (matches.length !== 1) {
    throw new Error(`Railway deployment ${activeId} is missing or ambiguous`);
  }
  return matches[0];
}

function runtimeImageDigest(deployment, activeId) {
  const digest = deployment.meta?.imageDigest;
  if (deployment.status !== 'SUCCESS' || !digestPattern.test(digest ?? '')) {
    throw new Error(`Railway deployment ${activeId} has no successful runtime image digest`);
  }
  return digest;
}

function assertExpectedImageDigest(digest, expectedImage, activeId) {
  if (digest !== imageDigest(expectedImage)) {
    throw new Error(
      `Railway deployment ${activeId} runtime image digest does not match the release`,
    );
  }
}

export function createDeploymentSnapshot({
  stagingRunId,
  phase = 'begin',
  apiImage,
  webImage,
  apiDeployment,
  webDeployment,
  capturedAt = new Date().toISOString(),
}) {
  if (!/^[1-9][0-9]*$/.test(String(stagingRunId))) {
    throw new Error('stagingRunId is invalid');
  }
  if (!['begin', 'complete'].includes(phase)) {
    throw new Error('deployment snapshot phase is invalid');
  }
  const apiDigest = imageDigest(apiImage);
  const webDigest = imageDigest(webImage);
  validateDeploymentIdentity(apiDeployment, apiDigest, 'API');
  validateDeploymentIdentity(webDeployment, webDigest, 'web');
  if (!Number.isFinite(Date.parse(capturedAt))) {
    throw new Error('capturedAt is invalid');
  }
  return {
    schemaVersion: 1,
    kind: 'staging-deployment-snapshot',
    phase,
    stagingRunId: String(stagingRunId),
    capturedAt,
    images: { api: apiImage, web: webImage },
    deployments: { api: apiDeployment, web: webDeployment },
  };
}

function validateDeploymentIdentity(value, expectedDigest, label) {
  const deployment = requireRecord(value, `${label} deployment`);
  if (!deploymentIdPattern.test(deployment.id ?? '')) {
    throw new Error(`${label} deployment id is invalid`);
  }
  if (deployment.imageDigest !== expectedDigest) {
    throw new Error(`${label} runtime image digest does not match the release`);
  }
}

export function validateDeploymentSnapshot(
  snapshotValue,
  stagingRecord,
  expectedRunId,
  expectedPhase = 'begin',
) {
  const snapshot = requireRecord(snapshotValue, 'deployment snapshot');
  assertSnapshotHeader(snapshot, stagingRecord, expectedRunId, expectedPhase);
  for (const service of ['api', 'web']) {
    validateSnapshotService(snapshot, stagingRecord, service);
  }
  return snapshot;
}

function assertSnapshotHeader(snapshot, stagingRecord, expectedRunId, expectedPhase) {
  if (snapshot.schemaVersion !== 1 || snapshot.kind !== 'staging-deployment-snapshot') {
    throw new Error('deployment snapshot type is invalid');
  }
  if (snapshot.phase !== expectedPhase) {
    throw new Error(`deployment snapshot phase must be ${expectedPhase}`);
  }
  if (snapshot.stagingRunId !== String(expectedRunId ?? stagingRecord.stagingRunId)) {
    throw new Error('deployment snapshot belongs to a different staging run');
  }
  if (!Number.isFinite(Date.parse(snapshot.capturedAt))) {
    throw new Error('deployment snapshot capturedAt is invalid');
  }
}

function validateSnapshotService(snapshot, stagingRecord, service) {
  if (snapshot.images?.[service] !== stagingRecord.images?.[service]) {
    throw new Error(`deployment snapshot ${service} image does not match the staging record`);
  }
  validateDeploymentIdentity(
    snapshot.deployments?.[service],
    imageDigest(stagingRecord.images[service]),
    service,
  );
  const recorded = stagingRecord.deployments?.[service];
  if (
    !recorded ||
    snapshot.deployments[service].id !== recorded.id ||
    snapshot.deployments[service].imageDigest !== recorded.imageDigest
  ) {
    throw new Error(`deployment snapshot ${service} deployment does not match the staging record`);
  }
}

export function assertDeploymentSnapshotUnchanged(startValue, endValue) {
  const start = requireRecord(startValue, 'start deployment snapshot');
  const end = requireRecord(endValue, 'end deployment snapshot');
  if (
    start.schemaVersion !== 1 ||
    start.kind !== 'staging-deployment-snapshot' ||
    start.phase !== 'begin' ||
    end.schemaVersion !== 1 ||
    end.kind !== 'staging-deployment-snapshot' ||
    end.phase !== 'complete' ||
    start.stagingRunId !== end.stagingRunId
  ) {
    throw new Error('deployment snapshots do not describe the same staging validation');
  }
  assertValidationWindowWithin(start, end);
  return assertStableDeploymentSnapshotPair(start, end);
}

function assertValidationWindowWithin(start, end) {
  const startTime = Date.parse(start.capturedAt);
  const endTime = Date.parse(end.capturedAt);
  const elapsed = endTime - startTime;
  if (
    !Number.isFinite(startTime) ||
    !Number.isFinite(endTime) ||
    elapsed < 0 ||
    elapsed > 4 * 60 * 60 * 1000
  ) {
    throw new Error(
      'manual staging validation must finish within four hours of its start snapshot',
    );
  }
}

export function assertStableDeploymentSnapshotPair(startValue, endValue) {
  const start = requireRecord(startValue, 'first deployment snapshot');
  const end = requireRecord(endValue, 'second deployment snapshot');
  assertSameSnapshotRelease(start, end);
  for (const service of ['api', 'web']) {
    assertServiceDeploymentUnchanged(start, end, service);
  }
  return end;
}

function assertSameSnapshotRelease(start, end) {
  const sameRun = start.stagingRunId === end.stagingRunId;
  const sameImages = ['api', 'web'].every(
    (service) => start.images?.[service] === end.images?.[service],
  );
  if (!isStagingSnapshot(start) || !isStagingSnapshot(end) || !sameRun || !sameImages) {
    throw new Error('deployment snapshots do not describe the same staging release');
  }
}

function isStagingSnapshot(snapshot) {
  return snapshot.schemaVersion === 1 && snapshot.kind === 'staging-deployment-snapshot';
}

function assertServiceDeploymentUnchanged(start, end, service) {
  const before = start.deployments?.[service];
  const after = end.deployments?.[service];
  if (before?.id !== after?.id || before?.imageDigest !== after?.imageDigest) {
    throw new Error(`Railway ${service} deployment changed during manual validation`);
  }
}
