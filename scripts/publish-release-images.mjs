import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { assertCandidateImageIds, validateCandidateImageMetadata } from './release-artifacts.mjs';

const repository = 'jcarly/paralleax';
const imageNames = {
  api: 'ghcr.io/jcarly/paralleax-api',
  web: 'ghcr.io/jcarly/paralleax-web',
};

function runDocker(args, action) {
  try {
    return execFileSync('docker', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    throw new Error(`Failed to ${action}; Docker command output was suppressed.`);
  }
}

function imageMetadata(reference) {
  const [id, labels, environment] = [
    runDocker(['image', 'inspect', '--format', '{{.Id}}', reference], `inspect ${reference}`),
    runDocker(
      ['image', 'inspect', '--format', '{{json .Config.Labels}}', reference],
      `inspect ${reference}`,
    ),
    runDocker(
      ['image', 'inspect', '--format', '{{json .Config.Env}}', reference],
      `inspect ${reference}`,
    ),
  ];
  return { id, labels: JSON.parse(labels) ?? {}, environment: JSON.parse(environment) ?? [] };
}

function assertReleaseLabels(metadata, commit, tag, service) {
  assert.equal(
    metadata.labels['org.opencontainers.image.source'],
    `https://github.com/${repository}`,
  );
  assert.equal(metadata.labels['org.opencontainers.image.revision'], commit);
  assert.equal(metadata.labels['org.opencontainers.image.version'], tag);
  if (service === 'api') {
    assert.ok(metadata.environment.includes(`SENTRY_RELEASE=${tag}`));
  }
}

function publishDigest(image, tagReference) {
  const output = runDocker(['push', '--quiet', tagReference], `publish ${tagReference}`);
  const digests = [...output.matchAll(/sha256:[0-9a-f]{64}/g)].map(([digest]) => digest);
  const unique = [...new Set(digests)];
  if (unique.length !== 1) {
    throw new Error(`Registry did not return one immutable digest for ${image}.`);
  }
  return unique[0];
}

function releaseContext(environment) {
  const commit = environment.GITHUB_SHA;
  const tag = environment.RELEASE_TAG;
  const runId = environment.GITHUB_RUN_ID;
  const attempt = Number(environment.GITHUB_RUN_ATTEMPT);
  if (environment.GITHUB_REPOSITORY !== repository) {
    throw new Error('Release repository is not authorized.');
  }
  if (!/^[0-9a-f]{40}$/i.test(commit ?? '')) {
    throw new Error('Release commit is invalid.');
  }
  if (!/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(tag ?? '')) {
    throw new Error('Release tag is invalid.');
  }
  if (!/^[1-9][0-9]*$/.test(runId ?? '') || !Number.isSafeInteger(attempt) || attempt < 1) {
    throw new Error('Release workflow run identity is invalid.');
  }
  return { commit, tag, runId, attempt };
}

async function loadCandidate(metadataPath, release) {
  const candidate = validateCandidateImageMetadata(
    JSON.parse(await readFile(metadataPath, 'utf8')),
    { commit: release.commit, tag: release.tag },
  );
  const actualImageIds = Object.fromEntries(
    Object.entries(candidate.images).map(([service, image]) => [
      service,
      imageMetadata(image.reference).id,
    ]),
  );
  assertCandidateImageIds(candidate, actualImageIds);
  return candidate;
}

function publishCandidateImages(candidate, release) {
  const images = {};
  for (const service of ['api', 'web']) {
    const candidateImage = candidate.images[service];
    const name = imageNames[service];
    const metadata = imageMetadata(candidateImage.reference);
    assertReleaseLabels(metadata, release.commit, release.tag, service);
    const reference = `${name}:${release.tag}`;
    runDocker(
      ['tag', candidateImage.reference, reference],
      `tag ${service} candidate for publication`,
    );
    const digest = publishDigest(name, reference);
    images[service] = `${name}@${digest}`;
  }
  return images;
}

function verifyPublicImageDigests(candidate, images) {
  // The image packages are public so Railway can pull them without a registry secret.
  runDocker(['logout', 'ghcr.io'], 'remove registry credentials before anonymous pull');
  for (const service of ['api', 'web']) {
    const candidateImage = candidate.images[service];
    const immutableReference = images[service];
    runDocker(['pull', '--quiet', immutableReference], `verify anonymous pull of ${service} image`);
    const pulled = imageMetadata(immutableReference);
    if (pulled.id !== candidateImage.id) {
      throw new Error(
        `Published ${service} digest does not contain the image that passed validation.`,
      );
    }
  }
}

function createManifest(release, images) {
  return {
    schemaVersion: 1,
    repository,
    commit: release.commit,
    tag: release.tag,
    publicationRunId: String(release.runId),
    publicationAttempt: release.attempt,
    publishedAt: new Date().toISOString(),
    images,
  };
}

export async function publishValidatedRelease({
  metadataPath,
  manifestPath,
  environment = process.env,
}) {
  const release = releaseContext(environment);
  const candidate = await loadCandidate(metadataPath, release);
  const images = publishCandidateImages(candidate, release);
  verifyPublicImageDigests(candidate, images);
  const manifest = createManifest(release, images);
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  return manifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [metadataPath, manifestPath] = process.argv.slice(2);
  if (!metadataPath || !manifestPath) {
    console.error(
      'Usage: publish-release-images.mjs <candidate-metadata.json> <release-manifest.json>',
    );
    process.exitCode = 2;
  } else {
    publishValidatedRelease({ metadataPath, manifestPath })
      .then(({ tag, images }) => {
        console.log(`Published ${tag} without deployment.`);
        console.log(`API: ${images.api}`);
        console.log(`Web: ${images.web}`);
      })
      .catch((error) => {
        console.error(error instanceof Error ? error.message : 'Release image publication failed.');
        process.exitCode = 1;
      });
  }
}
