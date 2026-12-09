import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import {
  artifactRequirements,
  createFunctionalValidationRecord,
  createStagingValidationRecord,
  validateCandidateImageMetadata,
  validateFunctionalValidationRecord,
  validatePublicationRun,
  validateStagingRun,
  validateStagingValidationRecord,
  validateWorkflowRun,
} from './release-artifacts.mjs';
import {
  assertDeploymentSnapshotUnchanged,
  validateDeploymentSnapshot,
} from './railway-deployment-evidence.mjs';

function parseOptions(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index];
    const value = args[index + 1];
    if (!key?.startsWith('--') || value === undefined || value.startsWith('--')) {
      throw new Error(`Invalid argument: ${key ?? ''}`);
    }
    options[key.slice(2)] = value;
  }
  return options;
}

function createFileAccess(options) {
  return {
    async read(name) {
      const path = options[name];
      if (!path) {
        throw new Error(`Missing --${name}`);
      }
      return JSON.parse(await readFile(path, 'utf8'));
    },
    async write(name, value) {
      const path = options[name];
      if (!path) {
        throw new Error(`Missing --${name}`);
      }
      await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
    },
  };
}

async function validatePublication(options, files) {
  const run = await files.read('run');
  if (options['run-id'] !== undefined && String(run.id) !== options['run-id']) {
    throw new Error('publication run ID does not match the requested run');
  }
  validatePublicationRun(run, await files.read('jobs'), await files.read('manifest'));
}

async function validateStaging(options, files) {
  const runId = options['staging-run-id'];
  validateStagingRun(await files.read('run'), runId);
  validateStagingValidationRecord(await files.read('record'), await files.read('manifest'), runId);
}

async function validateFunctional(options, files) {
  const manifest = await files.read('manifest');
  validatePublicationRun(
    await files.read('publication-run'),
    await files.read('publication-jobs'),
    manifest,
  );
  const stagingRunId = options['staging-run-id'];
  const stagingRecord = await files.read('staging-record');
  validateStagingRun(await files.read('staging-run'), stagingRunId);
  validateStagingValidationRecord(stagingRecord, manifest, stagingRunId);
  const functionalRun = await files.read('functional-run');
  validateWorkflowRun(functionalRun, {
    expectedRunId: options['validation-run-id'],
    path: artifactRequirements.workflowPaths.functionalValidation,
  });
  const functionalRecord = await files.read('functional-record');
  const startSnapshot = await files.read('start-snapshot');
  const endSnapshot = await files.read('end-snapshot');
  const startRunId = functionalRecord.deploymentValidation?.startRunId;
  const startRun = await files.read('start-run');
  validateWorkflowRun(startRun, {
    expectedRunId: startRunId,
    path: artifactRequirements.workflowPaths.functionalValidation,
  });
  if (
    functionalRecord.deploymentValidation?.startedAt !== startSnapshot.capturedAt ||
    functionalRecord.deploymentValidation?.completedAt !== endSnapshot.capturedAt
  ) {
    throw new Error('functional validation window does not match its deployment snapshots');
  }
  validateDeploymentSnapshot(startSnapshot, stagingRecord, stagingRunId, 'begin');
  validateDeploymentSnapshot(endSnapshot, stagingRecord, stagingRunId, 'complete');
  assertDeploymentSnapshotUnchanged(startSnapshot, endSnapshot);
  validateFunctionalValidationRecord(
    functionalRecord,
    stagingRecord,
    manifest,
    options['validation-run-id'],
  );
}

async function validateCandidate(options, files) {
  validateCandidateImageMetadata(await files.read('metadata'), {
    commit: options.commit,
    tag: options.tag,
  });
}

async function writeStagingRecord(_options, files) {
  const snapshot = await files.read('snapshot');
  if (
    snapshot.phase !== 'complete' ||
    snapshot.stagingRunId !== String(process.env.STAGING_RUN_ID) ||
    snapshot.images?.api !== process.env.API_IMAGE ||
    snapshot.images?.web !== process.env.WEB_IMAGE
  ) {
    throw new Error('The staging record requires a completed deployment snapshot.');
  }
  await files.write(
    'output',
    createStagingValidationRecord({
      stagingRunId: process.env.STAGING_RUN_ID,
      publicationRunId: process.env.PUBLICATION_RUN_ID,
      commit: process.env.RELEASE_COMMIT,
      tag: process.env.RELEASE_TAG,
      apiImage: process.env.API_IMAGE,
      webImage: process.env.WEB_IMAGE,
      apiDeployment: snapshot.deployments?.api,
      webDeployment: snapshot.deployments?.web,
    }),
  );
}

function functionalChecksFromEnvironment() {
  return Object.fromEntries(
    artifactRequirements.functionalChecks.map((check) => [
      check,
      process.env[`CHECK_${check.replaceAll('-', '_').toUpperCase()}`] === 'true',
    ]),
  );
}

async function writeFunctionalRecord(_options, files) {
  const stagingRecord = await files.read('staging-record');
  const startSnapshot = await files.read('start-snapshot');
  const endSnapshot = await files.read('end-snapshot');
  await files.write(
    'output',
    createFunctionalValidationRecord({
      validationRunId: process.env.VALIDATION_RUN_ID,
      stagingRunId: process.env.STAGING_RUN_ID,
      publicationRunId: process.env.PUBLICATION_RUN_ID,
      commit: process.env.RELEASE_COMMIT,
      tag: process.env.RELEASE_TAG,
      apiImage: process.env.API_IMAGE,
      webImage: process.env.WEB_IMAGE,
      deployments: stagingRecord.deployments,
      deploymentValidation: {
        startRunId: process.env.VALIDATION_START_RUN_ID,
        startedAt: startSnapshot.capturedAt,
        completedAt: endSnapshot.capturedAt,
      },
      operator: process.env.GITHUB_ACTOR,
      notes: process.env.VALIDATION_NOTES,
      checks: functionalChecksFromEnvironment(),
    }),
  );
}

async function validateDeploymentStart(_options, files) {
  validateDeploymentSnapshot(
    await files.read('snapshot'),
    await files.read('staging-record'),
    process.env.STAGING_RUN_ID,
    'begin',
  );
}

async function validateDeploymentBounds(_options, files) {
  const stagingRecord = await files.read('staging-record');
  const start = await files.read('start-snapshot');
  const end = await files.read('end-snapshot');
  validateWorkflowRun(await files.read('start-run'), {
    expectedRunId: process.env.VALIDATION_START_RUN_ID,
    path: artifactRequirements.workflowPaths.functionalValidation,
  });
  validateDeploymentSnapshot(start, stagingRecord, process.env.STAGING_RUN_ID, 'begin');
  validateDeploymentSnapshot(end, stagingRecord, process.env.STAGING_RUN_ID, 'complete');
  assertDeploymentSnapshotUnchanged(start, end);
}

const commands = new Map([
  ['validate-publication', validatePublication],
  ['validate-staging', validateStaging],
  ['validate-functional', validateFunctional],
  ['validate-candidate', validateCandidate],
  ['write-staging-record', writeStagingRecord],
  ['write-functional-record', writeFunctionalRecord],
  ['validate-deployment-start', validateDeploymentStart],
  ['validate-deployment-bounds', validateDeploymentBounds],
]);

export async function runReleaseArtifactCommand(argv) {
  const [command, ...args] = argv;
  const handler = commands.get(command);
  if (!handler) {
    throw new Error(
      'Usage: release-artifact-cli.mjs <validate-publication|validate-staging|validate-functional|validate-candidate|write-staging-record|write-functional-record|validate-deployment-start|validate-deployment-bounds>',
    );
  }
  const options = parseOptions(args);
  await handler(options, createFileAccess(options));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runReleaseArtifactCommand(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : 'Release artifact validation failed.');
    process.exitCode = 1;
  });
}
