import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import {
  activeDeploymentEvidence,
  assertStableDeploymentSnapshotPair,
  createDeploymentSnapshot,
} from './railway-deployment-evidence.mjs';

const productionProjectId = '824b247d-54c8-4e23-b194-a2476c2ac11e';
const expectedApiService = '@paralleax/api';
const expectedWebService = '@paralleax/web';
const expectedDatabaseService = 'Postgres';
const expectedStagingDatabaseImage = 'ghcr.io/railwayapp-templates/postgres-ssl:18';

function runRailway(args, action) {
  try {
    return execFileSync('railway', args, {
      encoding: 'utf8',
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    throw new Error(`Failed to ${action}; Railway CLI output was suppressed.`);
  }
}

function deploymentList(service) {
  const output = runRailway(
    [
      'deployment',
      'list',
      '--json',
      '--limit',
      '1000',
      '--service',
      service,
      '--environment',
      process.env.RAILWAY_ENVIRONMENT,
      '--project',
      process.env.RAILWAY_PROJECT_ID,
    ],
    `inspect ${service} in the configured Railway target`,
  );
  const parsed = JSON.parse(output);
  if (!Array.isArray(parsed)) {
    throw new Error(`Railway returned an invalid deployment list for ${service}.`);
  }
  return parsed;
}

const inProgressDeploymentStatuses = new Set([
  'BUILDING',
  'DEPLOYING',
  'INITIALIZING',
  'WAITING',
  'QUEUED',
  'NEEDS_APPROVAL',
]);

export function requireDeploymentToken(target, environment = process.env) {
  const tokenName = target.target === 'staging' ? 'RAILWAY_TOKEN' : 'RAILWAY_API_TOKEN';
  if (!environment[tokenName]) {
    throw new Error(`${tokenName} is required for the selected deployment target.`);
  }
  return tokenName;
}

export function assertImageForService(service, image) {
  const repository =
    service === expectedApiService
      ? 'ghcr.io/jcarly/paralleax-api'
      : service === expectedWebService
        ? 'ghcr.io/jcarly/paralleax-web'
        : undefined;
  if (
    !repository ||
    typeof image !== 'string' ||
    !image.startsWith(`${repository}@sha256:`) ||
    !/^[0-9a-f]{64}$/.test(image.slice(`${repository}@sha256:`.length))
  ) {
    throw new Error(`Refusing a non-immutable or mismatched image reference for ${service}.`);
  }
  return image;
}

function railwayServices() {
  const output = runRailway(
    [
      'service',
      'list',
      '--json',
      '--environment',
      process.env.RAILWAY_ENVIRONMENT,
      '--project',
      process.env.RAILWAY_PROJECT_ID,
    ],
    'inspect Railway services',
  );
  const services = JSON.parse(output);
  if (!Array.isArray(services)) {
    throw new Error('Railway returned an invalid service list.');
  }
  return services;
}

function railwayService(service, services = railwayServices()) {
  return services.find((item) => item?.name === service);
}

function serviceImage(service) {
  return railwayService(service)?.source?.image;
}

function assertIdleDeployment(service, deployment) {
  if (inProgressDeploymentStatuses.has(deployment?.status)) {
    throw new Error(`${service} already has a Railway deployment in progress.`);
  }
}

function latestDeployment(service) {
  return railwayService(service)?.latestDeployment;
}

function domainList(service) {
  const output = runRailway(
    ['domain', 'list', '--json', ...railwayServiceArgs(service)],
    `inspect ${service} domains`,
  );
  const parsed = JSON.parse(output);
  return parsed;
}

function variableList(service) {
  const output = runRailway(
    ['variable', 'list', '--json', ...railwayServiceArgs(service)],
    `inspect ${service} variable keys`,
  );
  const parsed = JSON.parse(output);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Railway returned an invalid variable list for ${service}.`);
  }
  return parsed;
}

export function assertStagingBasicAuthConfiguration(webVariables, apiVariables, credentials) {
  const username = credentials?.username;
  const password = credentials?.password;
  if (
    typeof username !== 'string' ||
    username === '' ||
    username.includes(':') ||
    /[\u0000-\u001f\u007f]/.test(username) ||
    typeof password !== 'string' ||
    password === '' ||
    /[\u0000-\u001f\u007f]/.test(password)
  ) {
    throw new Error('Staging Basic Auth GitHub credentials are missing or incomplete.');
  }
  const hash = webVariables?.STAGING_BASIC_AUTH_PASSWORD_HASH;
  if (
    webVariables?.STAGING_BASIC_AUTH_USER !== username ||
    !Object.hasOwn(webVariables, 'STAGING_BASIC_AUTH_PASSWORD_HASH') ||
    (hash !== null && (typeof hash !== 'string' || !/^\$(?:apr1|2[aby]|5|6)\$/.test(hash)))
  ) {
    throw new Error('Staging web Basic Auth variables are missing, incomplete, or do not match.');
  }
  if (
    Object.hasOwn(webVariables, 'STAGING_BASIC_AUTH_PASSWORD') ||
    [
      'STAGING_BASIC_AUTH_USER',
      'STAGING_BASIC_AUTH_PASSWORD',
      'STAGING_BASIC_AUTH_PASSWORD_HASH',
    ].some((key) => Object.hasOwn(apiVariables ?? {}, key))
  ) {
    throw new Error(
      'Staging Basic Auth credentials must stay on the web proxy and out of the API.',
    );
  }
}

function assertNoPublicDomains(service) {
  assertNoPublicDomainsOutput(domainList(service), service);
}

function assertWebDomain() {
  assertExpectedWebDomainOutput(domainList(expectedWebService), process.env.DEPLOYMENT_URL);
}

export function assertNoPublicDomainsOutput(value, service) {
  if (!value || !Array.isArray(value.domains)) {
    throw new Error(`Railway returned an invalid domain list for ${service}.`);
  }
  if (value.domains.length !== 0) {
    throw new Error(`Railway ${service} must not have a public domain.`);
  }
}

export function assertExpectedWebDomainOutput(value, deploymentUrl) {
  if (!value || !Array.isArray(value.domains)) {
    throw new Error('Railway returned an invalid web domain list.');
  }
  const expected = new URL(deploymentUrl).hostname;
  if (value.domains.length !== 1 || value.domains[0]?.domain !== expected) {
    throw new Error('The Railway web service must expose only the configured staging domain.');
  }
}

function assertStagingBasicAuth() {
  const webVariables = variableList(expectedWebService);
  const apiVariables = variableList(expectedApiService);
  assertStagingBasicAuthConfiguration(webVariables, apiVariables, {
    username: process.env.STAGING_BASIC_AUTH_USER,
    password: process.env.STAGING_BASIC_AUTH_PASSWORD,
  });
}

function validateTargetName(target) {
  if (!['staging', 'production'].includes(target)) {
    throw new Error('Deployment target is invalid.');
  }
}

function validateProjectAndServices(environment, projectId) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      projectId ?? '',
    )
  ) {
    throw new Error('Railway project id is missing or invalid.');
  }
  if (
    environment.RAILWAY_API_SERVICE !== expectedApiService ||
    environment.RAILWAY_WEB_SERVICE !== expectedWebService
  ) {
    throw new Error(
      'Railway application service names do not match the reviewed deployment target.',
    );
  }
  if (environment.RAILWAY_DATABASE_SERVICE !== expectedDatabaseService) {
    throw new Error('Railway database service name does not match the reviewed deployment target.');
  }
}

function validateStagingTarget(environment, projectId, railwayEnvironment) {
  validateStagingCredentials(environment);
  validateStagingProject(projectId, railwayEnvironment);
  validateStagingUrl(environment.DEPLOYMENT_URL);
}

function validateStagingCredentials(environment) {
  if (environment.RAILWAY_API_TOKEN !== undefined) {
    throw new Error('Production Railway credentials must not be available to staging.');
  }
}

function validateStagingProject(projectId, railwayEnvironment) {
  if (projectId === productionProjectId || railwayEnvironment !== 'staging') {
    throw new Error('Staging must use its own Railway project and staging environment.');
  }
}

function validateStagingUrl(deploymentUrl) {
  let url;
  try {
    url = new URL(deploymentUrl ?? '');
  } catch {
    throw new Error('Staging smoke checks require the dedicated HTTPS Railway domain.');
  }
  if (!isDedicatedStagingUrl(url)) {
    throw new Error('Staging smoke checks require the dedicated HTTPS Railway domain.');
  }
}

function isDedicatedStagingUrl(url) {
  return (
    url.protocol === 'https:' &&
    url.hostname.endsWith('.up.railway.app') &&
    url.hostname !== 'paralleax.app' &&
    url.pathname === '/' &&
    url.search === '' &&
    url.hash === '' &&
    url.username === '' &&
    url.password === ''
  );
}

function validateProductionTarget(environment, projectId, railwayEnvironment) {
  if (environment.RAILWAY_TOKEN !== undefined) {
    throw new Error('Staging Railway credentials must not be available to production.');
  }
  if (projectId !== productionProjectId || railwayEnvironment !== 'production') {
    throw new Error('Production deployment target does not match the reviewed Railway project.');
  }
  if (environment.DEPLOYMENT_URL !== 'https://paralleax.app') {
    throw new Error('Production smoke checks must target https://paralleax.app.');
  }
}

export function validateRailwayTarget(environment = process.env) {
  const target = environment.DEPLOYMENT_TARGET;
  validateTargetName(target);
  const projectId = environment.RAILWAY_PROJECT_ID;
  const railwayEnvironment = environment.RAILWAY_ENVIRONMENT;
  validateProjectAndServices(environment, projectId);
  if (target === 'staging') {
    validateStagingTarget(environment, projectId, railwayEnvironment);
  } else {
    validateProductionTarget(environment, projectId, railwayEnvironment);
  }

  return { target, projectId, environment: railwayEnvironment };
}

async function preflight() {
  const target = validateRailwayTarget();
  requireDeploymentToken(target);

  if (target.target === 'staging') {
    if (serviceImage(expectedDatabaseService) !== expectedStagingDatabaseImage) {
      throw new Error('Staging PostgreSQL is not connected to its reviewed image source.');
    }
    assertIdleDeployment(expectedDatabaseService, latestDeployment(expectedDatabaseService));
    assertNoPublicDomains(expectedApiService);
    assertNoPublicDomains(expectedDatabaseService);
    assertWebDomain();
    assertStagingBasicAuth();
  } else {
    const database = deploymentList(expectedDatabaseService)[0];
    if (!database?.id || database.status !== 'SUCCESS') {
      throw new Error(
        'The configured Railway target does not have a successful PostgreSQL deployment.',
      );
    }
  }

  assertIdleDeployment(expectedApiService, latestDeployment(expectedApiService));
  assertIdleDeployment(expectedWebService, latestDeployment(expectedWebService));
  console.log(`Railway ${target.target} target verified read-only.`);
}

function isDatabaseRunning(deployment) {
  const service = railwayService(expectedDatabaseService);
  return (
    deployment?.id &&
    deployment.status === 'SUCCESS' &&
    service?.deploymentId === deployment.id &&
    service?.status === 'SUCCESS' &&
    service?.deploymentStopped !== true &&
    deployment.deploymentStopped !== true
  );
}

function assertStagingDatabaseSource() {
  if (serviceImage(expectedDatabaseService) !== expectedStagingDatabaseImage) {
    throw new Error('Staging PostgreSQL is not connected to its reviewed image source.');
  }
}

function railwayServiceArgs(service) {
  return [
    '--service',
    service,
    '--environment',
    process.env.RAILWAY_ENVIRONMENT,
    '--project',
    process.env.RAILWAY_PROJECT_ID,
  ];
}

async function requestSourceRedeploy(service, action) {
  const result = JSON.parse(
    runRailway(
      ['redeploy', '--from-source', '--yes', '--json', ...railwayServiceArgs(service)],
      action,
    ),
  );
  if (result.success !== true) {
    throw new Error(`Railway did not start a deployment for ${service}.`);
  }
}

function deploymentFailureStatus(status) {
  return ['FAILED', 'CRASHED', 'REMOVED'].includes(status);
}

async function waitForNewDeployment({ service, beforeId, expectedId, image }) {
  let deploymentId = expectedId;
  const deadline = Date.now() + 15 * 60_000;
  while (Date.now() < deadline) {
    const services = railwayServices();
    const serviceState = railwayService(service, services);
    const latest = serviceState?.latestDeployment;
    deploymentId ??= latest?.id && latest.id !== beforeId ? latest.id : undefined;
    if (!deploymentId || latest?.id !== deploymentId) {
      throwIfDeploymentWasReplaced(service, latest, beforeId, deploymentId);
      await delay(10_000);
      continue;
    }

    if (deploymentFailureStatus(latest.status)) {
      throw new Error(`${service} deployment ended with ${latest.status}.`);
    }
    if (
      latest.status === 'SUCCESS' &&
      serviceState.deploymentId === deploymentId &&
      serviceState.status === 'SUCCESS' &&
      serviceState.deploymentStopped !== true &&
      latest.deploymentStopped !== true
    ) {
      const evidence = activeDeploymentEvidence({
        serviceName: service,
        services,
        deployments: deploymentList(service),
        expectedImage: image,
      });
      return evidence;
    }
    await delay(10_000);
  }
  throw new Error(`Timed out waiting for ${service} deployment.`);
}

function throwIfDeploymentWasReplaced(service, latest, beforeId, expectedId) {
  if (
    latest?.id &&
    latest.id !== beforeId &&
    expectedId !== undefined &&
    latest.id !== expectedId
  ) {
    throw new Error(`A different Railway deployment replaced ${service} during rollout.`);
  }
}

async function ensureStagingDatabase() {
  const target = validateRailwayTarget();
  if (target.target !== 'staging') {
    throw new Error('The staging PostgreSQL start command cannot target production.');
  }
  requireDeploymentToken(target);
  assertStagingDatabaseSource();
  const before = latestDeployment(expectedDatabaseService);
  if (isDatabaseRunning(before)) {
    console.log('Staging PostgreSQL deployment is already running.');
    return;
  }
  assertIdleDeployment(expectedDatabaseService, before);
  await requestSourceRedeploy(
    expectedDatabaseService,
    'restart the staging PostgreSQL deployment while retaining its volume',
  );
  await waitForNewDeployment({
    service: expectedDatabaseService,
    beforeId: before?.id ?? '',
    image: expectedStagingDatabaseImage,
  });
  console.log('Staging PostgreSQL deployment succeeded.');
}

async function connectImageSource(service, image) {
  const connected = JSON.parse(
    runRailway(
      ['service', 'source', 'connect', '--image', image, '--json', ...railwayServiceArgs(service)],
      `connect ${service} to the requested image digest`,
    ),
  );
  if (connected.image !== image || serviceImage(service) !== image) {
    throw new Error(`Railway configured image source for ${service} does not match the request.`);
  }
}

async function startImageDeployment(service, beforeId) {
  const connected = latestDeployment(service);
  if (connected?.id && connected.id !== beforeId) {
    return connected.id;
  }
  await requestSourceRedeploy(service, `start a deployment of the pinned image for ${service}`);
  return undefined;
}

async function deploy(service, image) {
  assertImageForService(service, image);
  const before = latestDeployment(service);
  assertIdleDeployment(service, before);
  const beforeId = before?.id ?? '';
  await connectImageSource(service, image);
  const expectedId = await startImageDeployment(service, beforeId);
  console.log(`Started ${service} deployment from the requested image source.`);
  const evidence = await waitForNewDeployment({ service, beforeId, expectedId, image });
  console.log(`${service} deployment succeeded.`);
  return evidence;
}

function optionValue(args, option) {
  const index = args.indexOf(option);
  const value = index >= 0 ? args[index + 1] : undefined;
  if (!value || value.startsWith('--')) {
    throw new Error(`Missing ${option} value.`);
  }
  return value;
}

async function writeDeploymentEvidence(path, evidence) {
  await writeFile(path, `${JSON.stringify(evidence, null, 2)}\n`, { mode: 0o600 });
}

function runtimeImageEvidence(service, image) {
  assertImageForService(service, image);
  return activeDeploymentEvidence({
    serviceName: service,
    services: railwayServices(),
    deployments: deploymentList(service),
    expectedImage: image,
  });
}

async function captureValidationSnapshot(args) {
  const target = validateRailwayTarget();
  if (target.target !== 'staging') {
    throw new Error('Deployment validation snapshots can only target staging.');
  }
  requireDeploymentToken(target);
  const phase = optionValue(args, '--phase');
  const stagingRunId = optionValue(args, '--staging-run-id');
  const apiImage = optionValue(args, '--api-image');
  const webImage = optionValue(args, '--web-image');
  const output = optionValue(args, '--output');
  const capture = () =>
    createDeploymentSnapshot({
      stagingRunId,
      phase,
      apiImage,
      webImage,
      apiDeployment: runtimeImageEvidence(expectedApiService, apiImage),
      webDeployment: runtimeImageEvidence(expectedWebService, webImage),
    });
  const snapshot = capture();
  assertStableDeploymentSnapshotPair(snapshot, capture());
  await writeDeploymentEvidence(output, snapshot);
  console.log(`Captured the ${phase} Railway deployment snapshot for staging run ${stagingRunId}.`);
}

async function main(argv) {
  const [command, ...args] = argv;
  if (command === 'preflight') {
    await preflight();
    return;
  }
  if (command === 'ensure-staging-database') {
    await ensureStagingDatabase();
    return;
  }
  if (command === 'deploy-api') {
    const target = validateRailwayTarget();
    requireDeploymentToken(target);
    const imageIndex = args.indexOf('--image');
    const image = args[imageIndex + 1];
    assert.equal(process.env.RAILWAY_API_SERVICE, expectedApiService);
    const evidence = await deploy(expectedApiService, image);
    await writeDeploymentEvidence(optionValue(args, '--evidence'), evidence);
    return;
  }
  if (command === 'deploy-web') {
    const target = validateRailwayTarget();
    requireDeploymentToken(target);
    const imageIndex = args.indexOf('--image');
    const image = args[imageIndex + 1];
    assert.equal(process.env.RAILWAY_WEB_SERVICE, expectedWebService);
    const evidence = await deploy(expectedWebService, image);
    await writeDeploymentEvidence(optionValue(args, '--evidence'), evidence);
    return;
  }
  if (command === 'capture-validation-snapshot') {
    await captureValidationSnapshot(args);
    return;
  }
  throw new Error(
    'Usage: railway-deploy.mjs <preflight|deploy-api|deploy-web|ensure-staging-database|capture-validation-snapshot> [--image <digest-reference>] [--evidence <path>]',
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : 'Railway deployment failed.');
    process.exitCode = 1;
  });
}
