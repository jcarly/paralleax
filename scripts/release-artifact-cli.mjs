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
  validateWorkflowRun(await files.read('functional-run'), {
    expectedRunId: options['validation-run-id'],
    path: artifactRequirements.workflowPaths.functionalValidation,
  });
  validateFunctionalValidationRecord(
    await files.read('functional-record'),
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
  await files.write(
    'output',
    createStagingValidationRecord({
      stagingRunId: process.env.STAGING_RUN_ID,
      publicationRunId: process.env.PUBLICATION_RUN_ID,
      commit: process.env.RELEASE_COMMIT,
      tag: process.env.RELEASE_TAG,
      apiImage: process.env.API_IMAGE,
      webImage: process.env.WEB_IMAGE,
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
      operator: process.env.GITHUB_ACTOR,
      notes: process.env.VALIDATION_NOTES,
      checks: functionalChecksFromEnvironment(),
    }),
  );
}

const commands = new Map([
  ['validate-publication', validatePublication],
  ['validate-staging', validateStaging],
  ['validate-functional', validateFunctional],
  ['validate-candidate', validateCandidate],
  ['write-staging-record', writeStagingRecord],
  ['write-functional-record', writeFunctionalRecord],
]);

export async function runReleaseArtifactCommand(argv) {
  const [command, ...args] = argv;
  const handler = commands.get(command);
  if (!handler) {
    throw new Error(
      'Usage: release-artifact-cli.mjs <validate-publication|validate-staging|validate-functional|validate-candidate|write-staging-record|write-functional-record>',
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
