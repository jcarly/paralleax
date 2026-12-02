import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const readRepositoryFile = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('tag publication validates the main commit and publishes the exact tested images without deploying', async () => {
  const workflow = await readRepositoryFile('.github/workflows/ci.yml');
  const publisher = await readRepositoryFile('scripts/publish-release-images.mjs');
  const productionImagesStart = workflow.indexOf('  production-images:');
  const releaseStart = workflow.indexOf('  release:\n');
  const release = workflow.slice(releaseStart);
  const apiBuild = workflow.indexOf('      - name: Build API candidate image once');
  const webBuild = workflow.indexOf('      - name: Build web candidate image once');
  const imageTests = workflow.indexOf('      - name: Validate API migrations');
  const archive = workflow.indexOf('      - name: Archive the exact tested images');

  assert.ok(productionImagesStart >= 0 && apiBuild > productionImagesStart);
  assert.ok(apiBuild < webBuild && webBuild < imageTests && imageTests < archive);
  assert.match(workflow, /git merge-base --is-ancestor "\$GITHUB_SHA" origin\/main/);
  assert.match(workflow, /name: Main readiness/);
  assert.match(workflow, /name: Release readiness/);
  assert.match(workflow, /gzip -dc "\$archive" \| docker load/);
  assert.match(release, /scripts\/publish-release-images\.mjs/);
  assert.match(release, /release-manifest-\$\{\{ github\.run_attempt \}\}/);
  assert.match(publisher, /assertCandidateImageIds\(candidate, actualImageIds\)/);
  assert.match(publisher, /org\.opencontainers\.image\.revision/);
  assert.match(publisher, /pulled\.id !== candidateImage\.id/);
  assert.doesNotMatch(
    release,
    /railway (?:deployment|service)|RAILWAY_(?:API_)?TOKEN|paralleax\.app/,
  );
});

test('staging and production workflows verify a complete evidence chain before scoped credentials', async () => {
  const staging = await readRepositoryFile('.github/workflows/staging-deploy.yml');
  const functional = await readRepositoryFile('.github/workflows/record-staging-validation.yml');
  const promotion = await readRepositoryFile('.github/workflows/promote-production.yml');

  assert.match(staging, /^ {2}workflow_dispatch:/m);
  assert.match(staging, /RAILWAY_TOKEN: \$\{\{ secrets\.RAILWAY_TOKEN \}\}/);
  assert.match(staging, /STAGING_BASIC_AUTH_USER: \$\{\{ secrets\.STAGING_BASIC_AUTH_USER \}\}/);
  assert.match(
    staging,
    /STAGING_BASIC_AUTH_PASSWORD: \$\{\{ secrets\.STAGING_BASIC_AUTH_PASSWORD \}\}/,
  );
  assert.doesNotMatch(staging, /RAILWAY_API_TOKEN|packages: read/);
  assert.match(staging, /group: paralleax-staging-lifecycle/);
  assert.match(staging, /Capture the active Railway deployments and runtime image digests/);
  const startDatabase = staging.indexOf('ensure-staging-database');
  const deployApi = staging.indexOf('deploy-api --image');
  const deployWeb = staging.indexOf('deploy-web --image');
  assert.ok(startDatabase >= 0 && startDatabase < deployApi && deployApi < deployWeb);
  assert.match(staging, /Deploy web after the API readiness gate succeeds/);
  assert.match(staging, /smoke:deployment/);
  assert.match(staging, /staging-validation-\$\{\{ github\.run_attempt \}\}/);

  assert.match(functional, /functional-validation-\$\{\{ github\.run_attempt \}\}/);
  assert.match(functional, /CHECK_SECURE_COOKIE_AND_ORIGIN_GUARD/);
  assert.match(functional, /group: paralleax-staging-lifecycle/);
  assert.match(functional, /options:[\s\S]*?- begin[\s\S]*?- complete/);
  assert.match(functional, /Capture the deployment state before manual checks/);
  assert.match(functional, /Capture the deployment state after manual checks/);
  assert.match(functional, /validate-deployment-bounds/);
  assert.match(functional, /RAILWAY_TOKEN: \$\{\{ secrets\.RAILWAY_TOKEN \}\}/);
  assert.doesNotMatch(functional, /RAILWAY_API_TOKEN/);

  assert.match(promotion, /validate-functional/);
  assert.match(promotion, /RAILWAY_API_TOKEN: \$\{\{ secrets\.RAILWAY_API_TOKEN \}\}/);
  assert.doesNotMatch(promotion, /secrets\.RAILWAY_TOKEN/);
  assert.match(promotion, /concurrency:[\s\S]*?cancel-in-progress: false/);
  assert.match(promotion, /Deploy web after the API process healthcheck succeeds/);

  const ci = await readRepositoryFile('.github/workflows/ci.yml');
  for (const requiredValidation of [
    'Verify backup restoration (PostgreSQL 17)',
    'Verify backup restoration (PostgreSQL 18, production major)',
    'Install PostgreSQL 17 and 18 clients for recovery verification',
  ]) {
    assert.ok(ci.includes(requiredValidation), `CI must retain ${requiredValidation}`);
  }
  assert.match(ci, /Dockerfile\.postgres-backup/);
  assert.match(ci, /scripts\/postgres-backup-\*\.mjs/);
  assert.match(ci, /test:postgres-backup-integration/);
});

test('the web release build receives Sentry upload credentials only as a BuildKit secret', async () => {
  const workflow = await readRepositoryFile('.github/workflows/ci.yml');
  const apiBuildStart = workflow.indexOf('      - name: Build API candidate image once');
  const webBuildStart = workflow.indexOf('      - name: Build web candidate image once');
  const publishStart = workflow.indexOf('      - name: Publish only the validated image IDs');
  assert.ok(apiBuildStart >= 0 && webBuildStart > apiBuildStart && publishStart > webBuildStart);

  const apiBuild = workflow.slice(apiBuildStart, webBuildStart);
  const webBuild = workflow.slice(webBuildStart, publishStart);
  assert.doesNotMatch(apiBuild, /SENTRY_AUTH_TOKEN|sentry_auth_token/);
  assert.match(webBuild, /--secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN/);
  assert.doesNotMatch(webBuild, /--build-arg SENTRY_AUTH_TOKEN/);
});
