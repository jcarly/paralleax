const productionProjectId = '824b247d-54c8-4e23-b194-a2476c2ac11e';
export const expectedApiService = '@paralleax/api';
export const expectedWebService = '@paralleax/web';
export const expectedDatabaseService = 'Postgres';
export const expectedStagingDatabaseImage = 'ghcr.io/railwayapp-templates/postgres-ssl:18';

const projectIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function requireDeploymentToken(target, environment = process.env) {
  const tokenName = target.target === 'staging' ? 'RAILWAY_TOKEN' : 'RAILWAY_API_TOKEN';
  if (!environment[tokenName]) {
    throw new Error(`${tokenName} is required for the selected deployment target.`);
  }
  return tokenName;
}

export function assertImageForService(service, image) {
  const repository = imageRepository(service);
  if (!isImmutableImageForRepository(image, repository)) {
    throw new Error(`Refusing a non-immutable or mismatched image reference for ${service}.`);
  }
  return image;
}

function imageRepository(service) {
  if (service === expectedApiService) {
    return 'ghcr.io/jcarly/paralleax-api';
  }
  if (service === expectedWebService) {
    return 'ghcr.io/jcarly/paralleax-web';
  }
  return undefined;
}

function isImmutableImageForRepository(image, repository) {
  return (
    repository !== undefined &&
    typeof image === 'string' &&
    image.startsWith(`${repository}@sha256:`) &&
    /^[0-9a-f]{64}$/.test(image.slice(`${repository}@sha256:`.length))
  );
}

export function assertStagingBasicAuthConfiguration(webVariables, apiVariables, credentials) {
  const username = requireCredential(credentials?.username, 'username', true);
  requireCredential(credentials?.password, 'password');
  assertWebBasicAuthVariables(webVariables, username);
  assertApiHasNoBasicAuthSecrets(webVariables, apiVariables);
}

function requireCredential(value, label, rejectColon = false) {
  if (
    typeof value !== 'string' ||
    value === '' ||
    (rejectColon && value.includes(':')) ||
    hasControlCharacter(value)
  ) {
    throw new Error('Staging Basic Auth GitHub credentials are missing or incomplete.');
  }
  return value;
}

function hasControlCharacter(value) {
  return [...value].some((character) => {
    const code = character.codePointAt(0);
    return code < 0x20 || code === 0x7f;
  });
}

function assertWebBasicAuthVariables(webVariables, username) {
  const hash = webVariables?.STAGING_BASIC_AUTH_PASSWORD_HASH;
  if (
    webVariables?.STAGING_BASIC_AUTH_USER !== username ||
    !Object.hasOwn(webVariables, 'STAGING_BASIC_AUTH_PASSWORD_HASH') ||
    (hash !== null && !isSupportedPasswordHash(hash))
  ) {
    throw new Error('Staging web Basic Auth variables are missing, incomplete, or do not match.');
  }
}

function isSupportedPasswordHash(hash) {
  return typeof hash === 'string' && /^\$(?:apr1|2[aby]|5|6)\$/.test(hash);
}

function assertApiHasNoBasicAuthSecrets(webVariables, apiVariables) {
  const authKeys = [
    'STAGING_BASIC_AUTH_USER',
    'STAGING_BASIC_AUTH_PASSWORD',
    'STAGING_BASIC_AUTH_PASSWORD_HASH',
  ];
  const leaked =
    Object.hasOwn(webVariables, 'STAGING_BASIC_AUTH_PASSWORD') ||
    authKeys.some((key) => Object.hasOwn(apiVariables ?? {}, key));
  if (leaked) {
    throw new Error(
      'Staging Basic Auth credentials must stay on the web proxy and out of the API.',
    );
  }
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

function validateTargetName(target) {
  if (!['staging', 'production'].includes(target)) {
    throw new Error('Deployment target is invalid.');
  }
}

function validateProjectAndServices(environment, projectId) {
  if (!projectIdPattern.test(projectId ?? '')) {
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
