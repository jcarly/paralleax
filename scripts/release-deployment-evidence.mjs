const deploymentIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digestPattern = /^sha256:[0-9a-f]{64}$/;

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

export function requireTimestamp(value, label) {
  requireString(value, label);
  if (!Number.isFinite(Date.parse(value)) || !/^\d{4}-\d\d-\d\dT/.test(value)) {
    throw new Error(`${label} is invalid`);
  }
  return value;
}

export function requireChecks(value, requiredChecks, label) {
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

export function requireDeploymentEvidence(deployments, images, label) {
  requireRecord(deployments, `${label}.deployments`);
  requireRecord(images, `${label}.images`);
  for (const service of ['api', 'web']) {
    validateServiceDeployment(deployments[service], images[service], service, label);
  }
  return deployments;
}

function validateServiceDeployment(value, imageValue, service, label) {
  const deployment = requireRecord(value, `${label}.deployments.${service}`);
  const image = requireString(imageValue, `${label}.images.${service}`);
  requireString(deployment.id, `${label}.deployments.${service}.id`, deploymentIdPattern);
  requireString(
    deployment.imageDigest,
    `${label}.deployments.${service}.imageDigest`,
    digestPattern,
  );
  if (deployment.imageDigest !== image.slice(image.lastIndexOf('@') + 1)) {
    throw new Error(`${label} ${service} runtime image digest does not match its image reference`);
  }
}

export function requireSameDeploymentEvidence(actual, expected, label) {
  for (const service of ['api', 'web']) {
    assertSameServiceDeployment(actual?.[service], expected?.[service], service, label);
  }
}

function assertSameServiceDeployment(actual, expected, service, label) {
  if (actual?.id !== expected?.id || actual?.imageDigest !== expected?.imageDigest) {
    throw new Error(`${label} ${service} deployment does not match the staging record`);
  }
}
