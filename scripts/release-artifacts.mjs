const repositoryName = 'jcarly/paralleax';
const workflowPaths = {
  publication: '.github/workflows/ci.yml',
  staging: '.github/workflows/staging-deploy.yml',
  functionalValidation: '.github/workflows/record-staging-validation.yml',
};

const requiredPublicationJobs = [
  'Detect affected areas',
  'Release target',
  'Quality',
  'Workflow syntax',
  'PostgreSQL validation',
  'MCP end-to-end validation',
  'Browser validation',
  'Production images',
  'Release readiness',
  'Publish release',
];

const requiredStagingChecks = [
  'api-deployment',
  'web-deployment',
  'https-chain',
  'web-health',
  'api-health',
  'database-readiness',
];

const requiredFunctionalChecks = [
  'registration-email-verification',
  'authoring-reload',
  'simulation',
  'secure-cookie-and-origin-guard',
];

const runIdPattern = /^[1-9][0-9]*$/;
const commitPattern = /^[0-9a-f]{40}$/i;
const digestPattern = /^sha256:[0-9a-f]{64}$/;
const versionTagPattern = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
const imageIdPattern = /^sha256:[0-9a-f]{64}$/;
const deploymentIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requireRecord(value, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be a JSON object`);
  }
  return value;
}

function requireString(value, label, pattern) {
  if (typeof value !== 'string' || value.length === 0 || (pattern && !pattern.test(value))) {
    throw new Error(`${label} is invalid`);
  }
  return value;
}

function requireTimestamp(value, label) {
  requireString(value, label);
  if (!Number.isFinite(Date.parse(value)) || !/^\d{4}-\d\d-\d\dT/.test(value)) {
    throw new Error(`${label} is invalid`);
  }
  return value;
}

function requireChecks(value, requiredChecks, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  for (const check of requiredChecks) {
    if (value[check] !== 'passed') {
      throw new Error(`${label}.${check} must be passed`);
    }
  }
  return value;
}

function requireImageReferences(images) {
  requireRecord(images, 'images');
  for (const [service, repository] of Object.entries({
    api: 'ghcr.io/jcarly/paralleax-api',
    web: 'ghcr.io/jcarly/paralleax-web',
  })) {
    const image = requireString(images[service], `images.${service}`);
    const prefix = `${repository}@`;
    if (!image.startsWith(prefix) || !digestPattern.test(image.slice(prefix.length))) {
      throw new Error(`images.${service} must be the expected GHCR image by sha256 digest`);
    }
  }
  return images;
}

function requireReleaseIdentity(record, manifest, label) {
  if (record.publicationRunId !== manifest.publicationRunId) {
    throw new Error(`${label}.publicationRunId does not match the release manifest`);
  }
  if (record.repository !== manifest.repository) {
    throw new Error(`${label}.repository does not match the release manifest`);
  }
  if (record.commit !== manifest.commit || record.tag !== manifest.tag) {
    throw new Error(`${label} commit or tag does not match the release manifest`);
  }
  for (const service of ['api', 'web']) {
    if (record.images?.[service] !== manifest.images[service]) {
      throw new Error(`${label} ${service} image does not match the release manifest`);
    }
  }
}

function requireDeploymentEvidence(deployments, images, label) {
  requireRecord(deployments, `${label}.deployments`);
  requireRecord(images, `${label}.images`);
  for (const service of ['api', 'web']) {
    const deployment = requireRecord(deployments[service], `${label}.deployments.${service}`);
    const image = requireString(images[service], `${label}.images.${service}`);
    requireString(deployment.id, `${label}.deployments.${service}.id`, deploymentIdPattern);
    requireString(
      deployment.imageDigest,
      `${label}.deployments.${service}.imageDigest`,
      digestPattern,
    );
    const expectedDigest = image.slice(image.lastIndexOf('@') + 1);
    if (deployment.imageDigest !== expectedDigest) {
      throw new Error(
        `${label} ${service} runtime image digest does not match its image reference`,
      );
    }
  }
  return deployments;
}

function requireSameDeploymentEvidence(actual, expected, label) {
  for (const service of ['api', 'web']) {
    if (
      actual?.[service]?.id !== expected?.[service]?.id ||
      actual?.[service]?.imageDigest !== expected?.[service]?.imageDigest
    ) {
      throw new Error(`${label} ${service} deployment does not match the staging record`);
    }
  }
}

export function validateReleaseManifest(value, expected = {}) {
  const manifest = requireRecord(value, 'release manifest');
  validateManifestMetadata(manifest, expected);
  validateExpectedPublicationIdentity(manifest, expected);
  requireTimestamp(manifest.publishedAt, 'release manifest publishedAt');
  requireImageReferences(manifest.images);
  return manifest;
}

function validateManifestMetadata(manifest, expected) {
  if (manifest.schemaVersion !== 1) {
    throw new Error('release manifest schemaVersion must be 1');
  }
  if (manifest.repository !== (expected.repository ?? repositoryName)) {
    throw new Error('release manifest repository is not authorized');
  }
  requireString(manifest.commit, 'release manifest commit', commitPattern);
  requireString(manifest.tag, 'release manifest tag', versionTagPattern);
  requireString(manifest.publicationRunId, 'release manifest publicationRunId', runIdPattern);
  if (!Number.isSafeInteger(manifest.publicationAttempt) || manifest.publicationAttempt < 1) {
    throw new Error('release manifest publicationAttempt is invalid');
  }
}

function validateExpectedPublicationIdentity(manifest, expected) {
  if (
    expected.publicationRunId !== undefined &&
    manifest.publicationRunId !== String(expected.publicationRunId)
  ) {
    throw new Error('release manifest belongs to a different publication run');
  }
  if (expected.commit !== undefined && manifest.commit !== expected.commit) {
    throw new Error('release manifest commit does not match the publication run');
  }
  if (expected.tag !== undefined && manifest.tag !== expected.tag) {
    throw new Error('release manifest tag does not match the publication run');
  }
}

export function validatePublicationRun(runValue, jobsValue, manifestValue) {
  const manifest = validateReleaseManifest(manifestValue);
  const run = requireRecord(runValue, 'publication run');
  validatePublicationRunIdentity(run, manifest);
  validatePublicationJobs(jobsValue);
  return manifest;
}

function validatePublicationRunIdentity(run, manifest) {
  validatePublicationRunState(run, manifest);
  validatePublicationSource(run, manifest);
  validatePublicationRepository(run, manifest);
  validatePublicationAttempt(run, manifest);
}

function validatePublicationRunState(run, manifest) {
  if (String(run.id) !== manifest.publicationRunId) {
    throw new Error('publication run ID does not match the manifest');
  }
  if (run.status !== 'completed' || run.conclusion !== 'success') {
    throw new Error('publication run did not complete successfully');
  }
}

function validatePublicationSource(run, manifest) {
  if (
    run.event !== 'push' ||
    run.head_branch !== manifest.tag ||
    run.head_sha !== manifest.commit
  ) {
    throw new Error('publication run source does not match the manifest tag and commit');
  }
  if (run.path !== workflowPaths.publication) {
    throw new Error('publication run did not use the CI workflow');
  }
}

function validatePublicationRepository(run, manifest) {
  if (run.repository?.full_name !== manifest.repository) {
    throw new Error('publication run belongs to a different repository');
  }
}

function validatePublicationAttempt(run, manifest) {
  if (Number(run.run_attempt) !== manifest.publicationAttempt) {
    throw new Error('publication run attempt does not match the manifest');
  }
}

function validatePublicationJobs(jobsValue) {
  if (!Array.isArray(jobsValue)) {
    throw new Error('publication jobs are missing');
  }
  const jobs = new Map(jobsValue.map((job) => [job?.name, job]));
  for (const name of requiredPublicationJobs) {
    if (jobs.get(name)?.conclusion !== 'success') {
      throw new Error(`publication job ${name} did not succeed`);
    }
  }
}

export function validateCandidateImageMetadata(value, expected = {}) {
  const metadata = requireRecord(value, 'candidate image metadata');
  if (metadata.schemaVersion !== 1 || metadata.repository !== repositoryName) {
    throw new Error('candidate image metadata repository or schema is invalid');
  }
  requireString(metadata.commit, 'candidate image commit', commitPattern);
  requireString(metadata.tag, 'candidate image tag', versionTagPattern);
  if (expected.commit !== undefined && metadata.commit !== expected.commit) {
    throw new Error('candidate image commit does not match the workflow run');
  }
  if (expected.tag !== undefined && metadata.tag !== expected.tag) {
    throw new Error('candidate image tag does not match the workflow run');
  }
  requireRecord(metadata.images, 'candidate images');
  for (const [service, reference] of Object.entries({
    api: 'paralleax-api:release-candidate',
    web: 'paralleax-web:release-candidate',
  })) {
    const image = requireRecord(metadata.images[service], `candidate images.${service}`);
    if (image.reference !== reference) {
      throw new Error(`candidate images.${service} reference is invalid`);
    }
    requireString(image.id, `candidate images.${service} id`, imageIdPattern);
  }
  return metadata;
}

export function assertCandidateImageIds(metadataValue, actualImageIds) {
  const metadata = validateCandidateImageMetadata(metadataValue);
  requireRecord(actualImageIds, 'loaded candidate image IDs');
  for (const service of ['api', 'web']) {
    if (actualImageIds[service] !== metadata.images[service].id) {
      throw new Error(`loaded ${service} image does not match the image that passed validation`);
    }
  }
  return metadata;
}

export function validateStagingRun(runValue, expectedRunId) {
  const run = requireRecord(runValue, 'staging run');
  if (String(run.id) !== String(expectedRunId)) {
    throw new Error('staging run ID does not match the requested run');
  }
  if (run.status !== 'completed' || run.conclusion !== 'success') {
    throw new Error('staging run did not complete successfully');
  }
  if (
    run.event !== 'workflow_dispatch' ||
    run.head_branch !== 'main' ||
    run.path !== workflowPaths.staging
  ) {
    throw new Error('staging validation did not run manually from main');
  }
  if (run.repository?.full_name !== repositoryName) {
    throw new Error('staging run belongs to a different repository');
  }
  return run;
}

export function validateStagingValidationRecord(value, manifestValue, expectedRunId) {
  const manifest = validateReleaseManifest(manifestValue);
  const record = requireRecord(value, 'staging validation record');
  if (record.schemaVersion !== 2 || record.kind !== 'automated-staging-validation') {
    throw new Error('staging validation record type is invalid');
  }
  requireString(record.stagingRunId, 'stagingRunId', runIdPattern);
  if (expectedRunId !== undefined && record.stagingRunId !== String(expectedRunId)) {
    throw new Error('staging validation record belongs to a different staging run');
  }
  if (record.result !== 'passed') {
    throw new Error('automated staging validation did not pass');
  }
  requireTimestamp(record.completedAt, 'staging validation completedAt');
  requireChecks(record.checks, requiredStagingChecks, 'staging validation checks');
  if (record.functionalValidation !== 'pending') {
    throw new Error('automated staging validation must keep functional validation pending');
  }
  requireReleaseIdentity(record, manifest, 'staging validation record');
  requireDeploymentEvidence(record.deployments, record.images, 'staging validation record');
  return record;
}

export function validateFunctionalValidationRecord(
  value,
  stagingRecordValue,
  manifestValue,
  expectedRunId,
) {
  const manifest = validateReleaseManifest(manifestValue);
  const stagingRecord = validateStagingValidationRecord(stagingRecordValue, manifest);
  const record = requireRecord(value, 'functional validation record');
  if (record.schemaVersion !== 2 || record.kind !== 'manual-author-journey') {
    throw new Error('functional validation record type is invalid');
  }
  requireString(record.validationRunId, 'validationRunId', runIdPattern);
  if (expectedRunId !== undefined && record.validationRunId !== String(expectedRunId)) {
    throw new Error('functional validation record belongs to a different workflow run');
  }
  requireString(record.operator, 'functional validation operator', /^[A-Za-z0-9-]+$/);
  requireTimestamp(record.completedAt, 'functional validation completedAt');
  if (record.result !== 'passed') {
    throw new Error('manual author journey did not pass');
  }
  requireChecks(record.checks, requiredFunctionalChecks, 'functional validation checks');
  requireString(record.notes, 'functional validation notes');
  validateFunctionalDeploymentWindow(record.deploymentValidation);
  if (record.stagingRunId !== stagingRecord.stagingRunId) {
    throw new Error('functional validation refers to a different staging run');
  }
  requireReleaseIdentity(record, manifest, 'functional validation record');
  requireReleaseIdentity(stagingRecord, manifest, 'staging validation record');
  requireDeploymentEvidence(record.deployments, record.images, 'functional validation record');
  requireSameDeploymentEvidence(
    record.deployments,
    stagingRecord.deployments,
    'functional validation record',
  );
  return record;
}

function validateFunctionalDeploymentWindow(value) {
  const validation = requireRecord(value, 'functional validation deploymentValidation');
  requireString(validation.startRunId, 'deploymentValidation.startRunId', runIdPattern);
  const startedAt = requireTimestamp(validation.startedAt, 'deploymentValidation.startedAt');
  const completedAt = requireTimestamp(validation.completedAt, 'deploymentValidation.completedAt');
  const elapsed = Date.parse(completedAt) - Date.parse(startedAt);
  if (elapsed < 0 || elapsed > 4 * 60 * 60 * 1000) {
    throw new Error(
      'manual staging validation must finish within four hours of its start snapshot',
    );
  }
  return validation;
}

export function validateWorkflowRun(runValue, { expectedRunId, path, branch = 'main' }) {
  const run = requireRecord(runValue, 'workflow run');
  if (String(run.id) !== String(expectedRunId)) {
    throw new Error('workflow run ID does not match the requested run');
  }
  if (run.status !== 'completed' || run.conclusion !== 'success') {
    throw new Error('workflow run did not complete successfully');
  }
  if (run.event !== 'workflow_dispatch' || run.head_branch !== branch || run.path !== path) {
    throw new Error('workflow run source is not authorized');
  }
  if (run.repository?.full_name !== repositoryName) {
    throw new Error('workflow run belongs to a different repository');
  }
  return run;
}

export const artifactRequirements = Object.freeze({
  publicationJobs: [...requiredPublicationJobs],
  stagingChecks: [...requiredStagingChecks],
  functionalChecks: [...requiredFunctionalChecks],
  workflowPaths: { ...workflowPaths },
});

export function createStagingValidationRecord(input) {
  const record = {
    schemaVersion: 2,
    kind: 'automated-staging-validation',
    stagingRunId: String(input.stagingRunId),
    publicationRunId: String(input.publicationRunId),
    repository: repositoryName,
    commit: input.commit,
    tag: input.tag,
    images: { api: input.apiImage, web: input.webImage },
    deployments: { api: input.apiDeployment, web: input.webDeployment },
    completedAt: new Date().toISOString(),
    result: 'passed',
    functionalValidation: 'pending',
    checks: Object.fromEntries(requiredStagingChecks.map((check) => [check, 'passed'])),
  };
  requireReleaseIdentity(
    record,
    {
      repository: repositoryName,
      commit: input.commit,
      tag: input.tag,
      publicationRunId: String(input.publicationRunId),
      images: { api: input.apiImage, web: input.webImage },
    },
    'staging validation record',
  );
  requireDeploymentEvidence(record.deployments, record.images, 'staging validation record');
  requireTimestamp(record.completedAt, 'staging validation completedAt');
  requireChecks(record.checks, requiredStagingChecks, 'staging validation checks');
  return record;
}

export function createFunctionalValidationRecord(input) {
  requireString(input.validationRunId, 'validationRunId', runIdPattern);
  requireString(input.stagingRunId, 'stagingRunId', runIdPattern);
  requireString(input.publicationRunId, 'publicationRunId', runIdPattern);
  requireString(input.operator, 'functional validation operator', /^[A-Za-z0-9-]+$/);
  requireString(input.notes, 'functional validation notes');
  const deploymentValidation = validateFunctionalDeploymentWindow(input.deploymentValidation);
  const checks = Object.fromEntries(
    requiredFunctionalChecks.map((check) => [
      check,
      input.checks?.[check] === true ? 'passed' : 'failed',
    ]),
  );
  const passed = Object.values(checks).every((result) => result === 'passed');
  const record = {
    schemaVersion: 2,
    kind: 'manual-author-journey',
    validationRunId: String(input.validationRunId),
    stagingRunId: String(input.stagingRunId),
    publicationRunId: String(input.publicationRunId),
    repository: repositoryName,
    commit: input.commit,
    tag: input.tag,
    images: { api: input.apiImage, web: input.webImage },
    deployments: input.deployments,
    deploymentValidation,
    completedAt: new Date().toISOString(),
    operator: input.operator,
    result: passed ? 'passed' : 'failed',
    checks,
    notes: input.notes,
  };
  requireDeploymentEvidence(record.deployments, record.images, 'functional validation record');
  return record;
}
