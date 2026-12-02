const inProgressDeploymentStatuses = new Set([
  'BUILDING',
  'DEPLOYING',
  'INITIALIZING',
  'WAITING',
  'QUEUED',
  'NEEDS_APPROVAL',
]);

const failedDeploymentStatuses = new Set(['FAILED', 'CRASHED', 'REMOVED']);

export function deploymentIsInProgress(deployment) {
  return inProgressDeploymentStatuses.has(deployment?.status);
}

export function resolveExpectedDeploymentId({ service, latest, beforeId, expectedId }) {
  const deploymentId = expectedId ?? (latest?.id && latest.id !== beforeId ? latest.id : undefined);
  if (!deploymentId || latest?.id !== deploymentId) {
    throwIfDeploymentWasReplaced(service, latest, beforeId, deploymentId);
    return undefined;
  }
  return deploymentId;
}

export function assertDeploymentDidNotFail(service, latest) {
  if (failedDeploymentStatuses.has(latest.status)) {
    throw new Error(`${service} deployment ended with ${latest.status}.`);
  }
}

export function isActiveSuccessfulDeployment(serviceState, latest, deploymentId) {
  return (
    latest.status === 'SUCCESS' &&
    serviceState.deploymentId === deploymentId &&
    serviceState.status === 'SUCCESS' &&
    serviceState.deploymentStopped !== true &&
    latest.deploymentStopped !== true
  );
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
