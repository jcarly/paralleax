import assert from 'node:assert/strict';
import test from 'node:test';
import {
  artifactRequirements,
  assertCandidateImageIds,
  validateCandidateImageMetadata,
  validateFunctionalValidationRecord,
  validatePublicationRun,
  validateReleaseManifest,
  validateStagingRun,
  validateStagingValidationRecord,
  validateWorkflowRun,
} from './release-artifacts.mjs';

const manifest = () => ({
  schemaVersion: 1,
  repository: 'jcarly/paralleax',
  commit: 'a'.repeat(40),
  tag: '1.2.3',
  publicationRunId: '12345',
  publicationAttempt: 1,
  publishedAt: '2026-12-01T10:00:00.000Z',
  images: {
    api: `ghcr.io/jcarly/paralleax-api@sha256:${'b'.repeat(64)}`,
    web: `ghcr.io/jcarly/paralleax-web@sha256:${'c'.repeat(64)}`,
  },
});

const deployments = () => ({
  api: { id: '11111111-1111-4111-8111-111111111111', imageDigest: `sha256:${'b'.repeat(64)}` },
  web: { id: '22222222-2222-4222-8222-222222222222', imageDigest: `sha256:${'c'.repeat(64)}` },
});

const stagingRecord = () => ({
  schemaVersion: 2,
  kind: 'automated-staging-validation',
  stagingRunId: '23456',
  publicationRunId: '12345',
  repository: 'jcarly/paralleax',
  commit: 'a'.repeat(40),
  tag: '1.2.3',
  images: {
    api: `ghcr.io/jcarly/paralleax-api@sha256:${'b'.repeat(64)}`,
    web: `ghcr.io/jcarly/paralleax-web@sha256:${'c'.repeat(64)}`,
  },
  deployments: deployments(),
  completedAt: '2026-12-01T10:05:00.000Z',
  result: 'passed',
  functionalValidation: 'pending',
  checks: Object.fromEntries(artifactRequirements.stagingChecks.map((check) => [check, 'passed'])),
});

const functionalRecord = () => ({
  schemaVersion: 2,
  kind: 'manual-author-journey',
  validationRunId: '34567',
  stagingRunId: '23456',
  publicationRunId: '12345',
  repository: 'jcarly/paralleax',
  commit: 'a'.repeat(40),
  tag: '1.2.3',
  images: {
    api: `ghcr.io/jcarly/paralleax-api@sha256:${'b'.repeat(64)}`,
    web: `ghcr.io/jcarly/paralleax-web@sha256:${'c'.repeat(64)}`,
  },
  deployments: deployments(),
  deploymentValidation: {
    startRunId: '45678',
    startedAt: '2026-12-01T10:06:00.000Z',
    completedAt: '2026-12-01T10:10:00.000Z',
  },
  completedAt: '2026-12-01T10:10:00.000Z',
  operator: 'test-operator',
  result: 'passed',
  checks: Object.fromEntries(
    artifactRequirements.functionalChecks.map((check) => [check, 'passed']),
  ),
  notes: 'Controlled inbox; authoring, reload and simulation completed.',
});

const publicationRun = () => ({
  id: 12345,
  run_attempt: 1,
  path: '.github/workflows/ci.yml',
  event: 'push',
  head_branch: '1.2.3',
  head_sha: 'a'.repeat(40),
  status: 'completed',
  conclusion: 'success',
  repository: { full_name: 'jcarly/paralleax' },
});

const publicationJobs = () =>
  artifactRequirements.publicationJobs.map((name) => ({ name, conclusion: 'success' }));

test('release manifests require a version tag and immutable API/web digest references', () => {
  assert.equal(validateReleaseManifest(manifest()).publicationRunId, '12345');

  const mutable = manifest();
  mutable.images.api = 'ghcr.io/jcarly/paralleax-api:1.2.3';
  assert.throws(() => validateReleaseManifest(mutable), /sha256 digest/);

  const wrongImage = manifest();
  wrongImage.images.web = `ghcr.io/jcarly/other-web@sha256:${'c'.repeat(64)}`;
  assert.throws(() => validateReleaseManifest(wrongImage), /expected GHCR image/);

  const incomplete = manifest();
  delete incomplete.images.web;
  assert.throws(() => validateReleaseManifest(incomplete), /images.web/);
});

test('release manifests reject a different repository, run, commit, tag or malformed digest', () => {
  assert.throws(
    () => validateReleaseManifest(manifest(), { publicationRunId: '99999' }),
    /different publication run/,
  );
  assert.throws(
    () => validateReleaseManifest(manifest(), { commit: 'f'.repeat(40) }),
    /commit does not match/,
  );
  assert.throws(() => validateReleaseManifest(manifest(), { tag: '1.2.4' }), /tag does not match/);

  const malformed = manifest();
  malformed.images.api = `ghcr.io/jcarly/paralleax-api@sha256:${'z'.repeat(64)}`;
  assert.throws(() => validateReleaseManifest(malformed), /sha256 digest/);
});

test('publication evidence must be a successful tag run with every release gate successful', () => {
  assert.equal(
    validatePublicationRun(publicationRun(), publicationJobs(), manifest()).tag,
    '1.2.3',
  );

  const failedRun = publicationRun();
  failedRun.conclusion = 'failure';
  assert.throws(
    () => validatePublicationRun(failedRun, publicationJobs(), manifest()),
    /did not complete successfully/,
  );

  const wrongSource = publicationRun();
  wrongSource.head_sha = 'f'.repeat(40);
  assert.throws(
    () => validatePublicationRun(wrongSource, publicationJobs(), manifest()),
    /source does not match/,
  );

  const skippedImages = publicationJobs();
  skippedImages.find((job) => job.name === 'Production images').conclusion = 'skipped';
  assert.throws(
    () => validatePublicationRun(publicationRun(), skippedImages, manifest()),
    /Production images did not succeed/,
  );

  const missingReadiness = publicationJobs().filter((job) => job.name !== 'Release readiness');
  assert.throws(
    () => validatePublicationRun(publicationRun(), missingReadiness, manifest()),
    /Release readiness did not succeed/,
  );
});

test('candidate image metadata binds publication to the Docker image IDs that passed checks', () => {
  const metadata = {
    schemaVersion: 1,
    repository: 'jcarly/paralleax',
    commit: 'a'.repeat(40),
    tag: '1.2.3',
    images: {
      api: { reference: 'paralleax-api:release-candidate', id: `sha256:${'d'.repeat(64)}` },
      web: { reference: 'paralleax-web:release-candidate', id: `sha256:${'e'.repeat(64)}` },
    },
  };
  assert.equal(
    validateCandidateImageMetadata(metadata, { commit: 'a'.repeat(40), tag: '1.2.3' }).tag,
    '1.2.3',
  );
  assert.throws(
    () => validateCandidateImageMetadata(metadata, { commit: 'f'.repeat(40), tag: '1.2.3' }),
    /commit does not match/,
  );
  const rebuilt = structuredClone(metadata);
  rebuilt.images.web.id = `sha256:${'f'.repeat(64)}`;
  assert.notEqual(validateCandidateImageMetadata(rebuilt).images.web.id, metadata.images.web.id);
  assert.throws(
    () =>
      assertCandidateImageIds(metadata, {
        api: metadata.images.api.id,
        web: rebuilt.images.web.id,
      }),
    /does not match the image that passed validation/,
  );
});

test('staging artifacts and run evidence must reference the published digest pair', () => {
  const record = stagingRecord();
  assert.equal(validateStagingValidationRecord(record, manifest(), '23456').result, 'passed');

  const wrongDigest = stagingRecord();
  wrongDigest.images.web = `ghcr.io/jcarly/paralleax-web@sha256:${'d'.repeat(64)}`;
  assert.throws(
    () => validateStagingValidationRecord(wrongDigest, manifest()),
    /web image does not match/,
  );

  const missingDeploymentId = stagingRecord();
  missingDeploymentId.deployments.api.id = '';
  assert.throws(
    () => validateStagingValidationRecord(missingDeploymentId, manifest()),
    /deployments.api.id is invalid/,
  );

  const missingReadiness = stagingRecord();
  missingReadiness.checks['database-readiness'] = 'skipped';
  assert.throws(
    () => validateStagingValidationRecord(missingReadiness, manifest()),
    /database-readiness must be passed/,
  );

  const run = {
    id: '23456',
    path: '.github/workflows/staging-deploy.yml',
    event: 'workflow_dispatch',
    head_branch: 'main',
    status: 'completed',
    conclusion: 'success',
    repository: { full_name: 'jcarly/paralleax' },
  };
  assert.equal(validateStagingRun(run, '23456').id, '23456');
  assert.throws(
    () => validateStagingRun({ ...run, head_branch: 'dev' }, '23456'),
    /not run manually from main/,
  );
});

test('manual author validation is separate, successful, and bound to the staging run', () => {
  const record = functionalRecord();
  assert.equal(
    validateFunctionalValidationRecord(record, stagingRecord(), manifest(), '34567').kind,
    'manual-author-journey',
  );

  const incomplete = functionalRecord();
  incomplete.checks.simulation = 'not-run';
  assert.throws(
    () => validateFunctionalValidationRecord(incomplete, stagingRecord(), manifest()),
    /simulation must be passed/,
  );

  const wrongDeployment = functionalRecord();
  wrongDeployment.deployments.web.id = '33333333-3333-4333-8333-333333333333';
  assert.throws(
    () => validateFunctionalValidationRecord(wrongDeployment, stagingRecord(), manifest()),
    /web deployment does not match the staging record/,
  );

  const mismatched = functionalRecord();
  mismatched.stagingRunId = '99999';
  assert.throws(
    () => validateFunctionalValidationRecord(mismatched, stagingRecord(), manifest()),
    /different staging run/,
  );

  const failed = functionalRecord();
  failed.result = 'failed';
  assert.throws(
    () => validateFunctionalValidationRecord(failed, stagingRecord(), manifest()),
    /did not pass/,
  );
});

test('functional validation workflow evidence must come from its authorized workflow on main', () => {
  const run = {
    id: 34567,
    path: '.github/workflows/record-staging-validation.yml',
    event: 'workflow_dispatch',
    head_branch: 'main',
    status: 'completed',
    conclusion: 'success',
    repository: { full_name: 'jcarly/paralleax' },
  };
  assert.equal(
    validateWorkflowRun(run, {
      expectedRunId: '34567',
      path: '.github/workflows/record-staging-validation.yml',
    }).id,
    34567,
  );
  assert.throws(
    () =>
      validateWorkflowRun(
        { ...run, path: '.github/workflows/ci.yml' },
        {
          expectedRunId: '34567',
          path: '.github/workflows/record-staging-validation.yml',
        },
      ),
    /source is not authorized/,
  );
  assert.throws(
    () =>
      validateWorkflowRun(
        { ...run, repository: { full_name: 'other/repository' } },
        {
          expectedRunId: '34567',
          path: '.github/workflows/record-staging-validation.yml',
        },
      ),
    /different repository/,
  );
});
