import * as request from 'supertest';
import {
  it,
  httpServer,
  getApi,
  postApi,
} from './stories.e2e.harness';
import {
  parseResponse,
  required,
  responseNumberAt,
  responseObjectArrayAt,
  responseObjectAt,
  responseStringAt,
  type ApiJsonObject,
} from './test/api-json';
import {
  serializeQspLocationBundle,
} from '@paralleax/shared';

const choicescriptStartup = `*title Imported mystery
An envelope waits on the table.
*choice
  #Open it
    A key falls out.
    *goto ending
  #Leave it
    You walk away.
    *goto ending
*label ending
Night falls.
*ending`;

function choicescriptImportBody() {
  return { files: [{ name: 'startup.txt', content: choicescriptStartup }] };
}

it('POST /api/stories/imports/choicescript creates a complete story atomically', async () => {
  const response = await postApi('/api/stories/imports/choicescript', choicescriptImportBody());
  expect(typeof responseStringAt(parseResponse(response), 'story', 'id')).toBe('string');
  expect(responseObjectAt(parseResponse(response), 'story')).toMatchObject({
    title: 'Imported mystery',
    interactionCount: 4,
    access: { visibility: 'private', editPolicy: 'owner', commentPolicy: 'editors' },
  });
  expect(responseStringAt(parseResponse(response), 'status')).toBe('imported');
  expect(responseObjectAt(parseResponse(response), 'story')).not.toHaveProperty('interactions');
  const importedStory = await getApi(
    `/api/stories/${responseStringAt(parseResponse(response), 'story', 'id')}`,
    200,
  );
  expect(responseObjectArrayAt(parseResponse(importedStory), 'interactions')).toHaveLength(4);
  expect(responseObjectAt(parseResponse(response), 'report')).toMatchObject({
    format: 'choicescript',
    sourceFileCount: 1,
    sceneCount: 1,
    interactionCount: 4,
  });
  expect(responseStringAt(parseResponse(response), 'importId')).toEqual(expect.any(String));
  const listResponse = await getApi('/api/stories', 200);
  expect(responseObjectArrayAt(parseResponse(listResponse), 'items')).toHaveLength(1);
  expect(responseObjectAt(parseResponse(listResponse), 'items', 0)).toMatchObject({
    id: responseStringAt(parseResponse(response), 'story', 'id'),
    interactionCount: 4,
  });
});
it('writes ChoiceScript warnings to the downloadable JSONL report', async () => {
  const response = await postApi(
    '/api/stories/imports/choicescript',
    { files: [{ name: 'chapter.txt', content: 'A chapter begins.' }] },
    201,
  );
  expect(parseResponse(response)).toMatchObject({
    status: 'confirmation_required',
    report: {
      format: 'choicescript',
      warningCount: 1,
      errorCount: 0,
      issues: [expect.objectContaining({ code: 'missing_startup_scene' })],
    },
  });
  expect(responseObjectArrayAt(parseResponse(await getApi('/api/stories', 200)), 'items')).toEqual(
    [],
  );
});
it('validates ChoiceScript import files and rejects unresolved flow', async () => {
  await postApi(
    '/api/stories/imports/choicescript',
    { files: [{ name: 'startup.cs', content: 'Invalid extension.' }] },
    400,
  );
  await postApi(
    '/api/stories/imports/choicescript',
    { files: [{ name: 'startup.txt', content: 'Start.\n*goto absent' }] },
    400,
  );
  await postApi(
    '/api/stories/imports/choicescript',
    {
      files: [
        { name: 'startup.txt', content: 'a'.repeat(50000) },
        { name: 'ending.txt', content: 'b'.repeat(50000) },
      ],
    },
    400,
  );
  const listResponse = await getApi('/api/stories', 200);
  expect(responseObjectArrayAt(parseResponse(listResponse), 'items')).toEqual([]);
});
const qspCompatibilitySource = `# Start
*pl 'A corridor stretches ahead.'
score[2] = 2
if score[2] >= 3:
  act 'Wait': goto 'Ending'
elseif score[2] >= 2:
  act 'Continue': goto 'Ending'
else:
  act 'Stop': goto 'Ending'
end
unknown_command
--- Start ---
# Ending
*pl 'The end.'
--- Ending ---`;
function qspCompatibilityRequest() {
  return {
    file: {
      name: 'corridor.qsps',
      format: 'text',
      contentBase64: Buffer.from(qspCompatibilitySource, 'utf8').toString('base64'),
    },
  };
}

it('previews QSP compatibility warnings and serves the downloadable report', async () => {
  const preview = await postApi('/api/stories/imports/qsp', qspCompatibilityRequest());
  const previewBody = parseResponse(preview);
  const reportBody = responseObjectAt(previewBody, 'report');
  const importId = responseStringAt(previewBody, 'importId');
  expect(previewBody.status).toBe('confirmation_required');
  expect(previewBody.story).toBeUndefined();
  expect(typeof reportBody.warningCount).toBe('number');
  expect(responseNumberAt(previewBody, 'report', 'warningCount')).toBeGreaterThan(0);
  const issues = responseObjectArrayAt(previewBody, 'report', 'issues');
  expect(issues).toHaveLength(responseNumberAt(previewBody, 'report', 'warningCount'));
  await getApi(`/api/imports/${importId}/report`, 404);
  expect(responseObjectArrayAt(parseResponse(await getApi('/api/stories')), 'items')).toEqual([]);
});

function expectImportedQspStory(story: ApiJsonObject, storyId: string): void {
  const interactions = responseObjectArrayAt(story, 'interactions');
  expect(interactions.map((interaction) => responseStringAt(interaction, 'title'))).toEqual([
    'Start',
    'Wait',
    'Continue',
    'Stop',
    'Ending',
  ]);
  expect(responseObjectArrayAt(story, 'statDefinitions')).toEqual([
    expect.objectContaining({ name: 'Score [2]', valueType: 'number', category: 'QSP' }),
  ]);
  expect(responseObjectArrayAt(story, 'interactions', 0, 'statEffects')).toEqual([
    expect.objectContaining({ operation: 'set', value: 2 }),
  ]);
  for (const [interactionIndex, conditions] of [
    [
      2,
      [
        { operator: 'lt', value: 3 },
        { operator: 'gte', value: 2 },
      ],
    ],
    [
      3,
      [
        { operator: 'lt', value: 3 },
        { operator: 'lt', value: 2 },
      ],
    ],
  ] as const) {
    const actual = responseObjectArrayAt(
      story,
      'interactions',
      interactionIndex,
      'triggers',
      0,
      'conditionGroups',
      0,
      'conditions',
    );
    expect(actual).toHaveLength(conditions.length);
    conditions.forEach(({ operator, value }, index) => {
      expect(actual[index]).toMatchObject({ operator, value });
    });
  }
  expect(story.id).toBe(storyId);
}

it('imports QSP content after warning confirmation with its conditions', async () => {
  const response = await postApi('/api/stories/imports/qsp', {
    ...qspCompatibilityRequest(),
    confirmWarnings: true,
  });
  const imported = parseResponse(response);
  const storyId = responseStringAt(imported, 'story', 'id');
  expect(imported.status).toBe('imported');
  expect(responseObjectAt(imported, 'story')).toMatchObject({
    title: 'corridor',
    interactionCount: 5,
    access: { visibility: 'private', editPolicy: 'owner', commentPolicy: 'editors' },
  });
  expect(responseObjectAt(imported, 'story')).not.toHaveProperty('interactions');
  const story = parseResponse(await getApi(`/api/stories/${storyId}`));
  expectImportedQspStory(story, storyId);
});

it('reports QSP compatibility coverage and lists the imported story', async () => {
  const response = await postApi('/api/stories/imports/qsp', {
    ...qspCompatibilityRequest(),
    confirmWarnings: true,
  });
  const imported = parseResponse(response);
  expect(responseObjectAt(imported, 'report')).toMatchObject({
    format: 'qsp',
    sourceFileCount: 1,
    locationCount: 2,
    actionCount: 3,
    interactionCount: 5,
  });
  expect(responseObjectArrayAt(imported, 'report', 'coverage')).toEqual(
    expect.arrayContaining([expect.objectContaining({ feature: 'variables', support: 'partial' })]),
  );
  const listResponse = await getApi('/api/stories');
  expect(responseObjectArrayAt(parseResponse(listResponse), 'items')).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: responseStringAt(imported, 'story', 'id'),
        interactionCount: 5,
      }),
    ]),
  );
});
it('bounds a large QSP preview while retaining the blocking error and complete counts', async () => {
  const source = `# Start\n${'unknown_command\n'.repeat(100)}goto 'Missing'\n--- Start ---`;
  const response = await postApi(
    '/api/stories/imports/qsp',
    {
      file: {
        name: 'large.qsps',
        format: 'text',
        contentBase64: Buffer.from(source).toString('base64'),
      },
    },
    400,
  );
  const body = parseResponse(response);
  const issues = responseObjectArrayAt(body, 'details', 'report', 'issues');
  expect(responseNumberAt(body, 'details', 'report', 'warningCount')).toBeGreaterThanOrEqual(100);
  expect(responseNumberAt(body, 'details', 'report', 'errorCount')).toBeGreaterThan(0);
  expect(issues).toHaveLength(50);
  expect(issues.map((issue) => issue.code)).toContain('missing_location_target');
  await getApi(`/api/imports/${responseStringAt(body, 'details', 'importId')}/report`, 404);
  expect(responseObjectArrayAt(parseResponse(await getApi('/api/stories')), 'items')).toEqual([]);
});
it('requires QSP warning confirmation when the issue preview is empty', async () => {
  const source = '# Start\nunknown_command\n--- Start ---';
  const response = await postApi(
    '/api/stories/imports/qsp',
    {
      file: {
        name: 'warning-preview.qsps',
        format: 'text',
        contentBase64: Buffer.from(source, 'utf8').toString('base64'),
      },
    },
    201,
  );
  expect(parseResponse(response)).toMatchObject({
    status: 'confirmation_required',
    report: {
      warningCount: 1,
      errorCount: 0,
      issues: [expect.objectContaining({ severity: 'warning' })],
    },
  });
  expect(responseObjectArrayAt(parseResponse(await getApi('/api/stories', 200)), 'items')).toEqual(
    [],
  );
});
it('allows administrators to stream QSP files beyond the standard import limit', async () => {
  const source = `# Start\n*pl 'Large import.'\nunknown_command\n--- Start ---\n${' '.repeat(81 * 1024)}`;
  const path = '/api/stories/imports/qsp/admin?name=large.qsps&format=text';
  await request(httpServer)
    .post(path)
    .set('Cookie', 'paralleax_session=user-one')
    .set('Content-Type', 'application/octet-stream')
    .send(Buffer.from(source, 'utf8'))
    .expect(403);
  const preview = await request(httpServer)
    .post(path)
    .set('Cookie', 'paralleax_session=admin')
    .set('Content-Type', 'application/octet-stream')
    .send(Buffer.from(source, 'utf8'))
    .expect(201);
  expect(responseStringAt(parseResponse(preview), 'status')).toBe('confirmation_required');
  expect(parseResponse(preview).story).toBeUndefined();
  const response = await request(httpServer)
    .post(`${path}&confirmWarnings=true`)
    .set('Cookie', 'paralleax_session=admin')
    .set('Content-Type', 'application/octet-stream')
    .send(Buffer.from(source, 'utf8'))
    .expect(201);
  expect(responseStringAt(parseResponse(response), 'status')).toBe('imported');
  expect(typeof responseStringAt(parseResponse(response), 'story', 'id')).toBe('string');
  expect(responseObjectAt(parseResponse(response), 'story')).toMatchObject({
    title: 'large',
    interactionCount: 1,
  });
  expect(responseObjectAt(parseResponse(response), 'story')).not.toHaveProperty('interactions');
  expect(responseObjectAt(parseResponse(response), 'report')).toMatchObject({
    format: 'qsp',
    sourceFileCount: 1,
    locationCount: 1,
  });
});
it('imports a collection of qsrc location files through the existing QSP endpoint', async () => {
  const bundle = serializeQspLocationBundle([
    { name: 'locations/ending.qsrc', content: "# Ending\n'Done.'\n--- Ending ---" },
    {
      name: 'locations/start.qsrc',
      content:
        "# start\nif $ARGS[0] = '':\n  gt 'start', 'menu'\nend\nif $ARGS[0] = 'menu':\n  act 'Finish': gt 'Ending'\nend\n--- start ---",
    },
  ]);
  const response = await postApi(
    '/api/stories/imports/qsp',
    {
      file: {
        name: 'locations.qsrc',
        format: 'locations',
        contentBase64: Buffer.from(bundle, 'utf8').toString('base64'),
      },
      confirmWarnings: true,
    },
    201,
  );
  expect(responseObjectAt(parseResponse(response), 'story')).toMatchObject({ interactionCount: 4 });
  expect(responseObjectAt(parseResponse(response), 'story')).not.toHaveProperty('interactions');
  const importedStory = await getApi(
    `/api/stories/${responseStringAt(parseResponse(response), 'story', 'id')}`,
    200,
  );
  expect(
    responseObjectArrayAt(parseResponse(importedStory), 'interactions').map((interaction) =>
      required(interaction.title, 'The interaction title is missing.'),
    ),
  ).toEqual(['start', 'start · menu', 'Finish', 'Ending']);
  expect(responseObjectAt(parseResponse(response), 'report')).toMatchObject({
    sourceFileCount: 2,
    locationCount: 2,
  });
});
it('keeps the QSP size limit on the standard import route', async () => {
  const response = await postApi(
    '/api/stories/imports/qsp',
    {
      file: {
        name: 'large.qsps',
        format: 'text',
        contentBase64: Buffer.alloc(80 * 1024 + 1, 32).toString('base64'),
      },
    },
    400,
  );
  expect(responseStringAt(parseResponse(response), 'code')).toBe('QSP_IMPORT_TOO_LARGE');
});
it('validates QSP format metadata and rejects unresolved locations atomically', async () => {
  await postApi(
    '/api/stories/imports/qsp',
    {
      file: {
        name: 'invalid.qsp',
        format: 'text',
        contentBase64: Buffer.from('# Start\n---', 'utf8').toString('base64'),
      },
    },
    400,
  );
  const unresolved = await postApi(
    '/api/stories/imports/qsp',
    {
      file: {
        name: 'unresolved.qsps',
        format: 'text',
        contentBase64: Buffer.from("# Start\ngoto 'Missing'\n---", 'utf8').toString('base64'),
      },
    },
    400,
  );
  expect(responseStringAt(parseResponse(unresolved), 'code')).toBe('STORY_IMPORT_FAILED');
  expect(responseObjectAt(parseResponse(unresolved), 'details', 'report')).toMatchObject({
    format: 'qsp',
  });
  expect(responseObjectAt(parseResponse(unresolved), 'details', 'report')).toMatchObject({
    errorCount: 1,
  });
  expect(
    responseObjectArrayAt(parseResponse(unresolved), 'details', 'report', 'issues').map(
      (issue) => issue.code,
    ),
  ).toContain('missing_location_target');
  const listResponse = await getApi('/api/stories', 200);
  expect(responseObjectArrayAt(parseResponse(listResponse), 'items')).toEqual([]);
});
