import { buildReaderProgressState } from '@paralleax/shared';
import { createPostgresTestHarness } from './stories.postgres.test-harness';
import { persistedStory } from './stories.postgres.test-fixtures';
import { StoriesRepository } from './stories.repository';
const harness = createPostgresTestHarness();
const { ownerId, collaboratorId, adminId, database, repository, storyIds } = harness;
harness.registerSuite('StoriesRepository PostgreSQL projection, history and access', () => {
  it('reads paginated editor projections and a targeted runtime slice', runPaginatedProjections);
  it('merges concurrent field-level mutations without losing fields', runConcurrentMutations);
  it('keeps reversible authored history across repository instances', runAuthoredHistory);
  it('round-trips versioned reader progress JSON per user and story', runReaderProgressRoundTrip);
  it(
    'enforces private, invitation, editor, public, and administrator access in SQL',
    runAccessPolicies,
  );
  it('allows unlisted URL reads without adding ungranted stories to libraries', runUnlistedReads);
});

async function runPaginatedProjections() {
  const story = persistedStory(storyIds);
  story.groups = [
    {
      id: 'group-1',
      title: 'Opening',
      interactionIds: ['interaction-1', 'interaction-2'],
    },
  ];
  await repository.save(story, ownerId);
  const projections = await loadPaginatedProjections(story.id);
  expectEditorProjectionPages(projections);
  expectRuntimeProjectionPages(projections);
}

async function loadPaginatedProjections(storyId: string) {
  const bootstrap = await repository.findEditorBootstrap(storyId, ownerId);
  const context = await repository.findEditorContextPage(storyId, ownerId, 1, 1);
  const interactionPage = await repository.findEditorInteractionPage(storyId, ownerId, 1, 1);
  const finalInteractionPage = await repository.findEditorInteractionPage(storyId, ownerId, 2, 1);
  const runtime = await repository.findRuntimeSlice(storyId, ownerId, {
    currentInteractionId: 'interaction-1',
    interactionIds: ['interaction-1'],
    page: 1,
    pageSize: 100,
  });
  const journeyOnly = await repository.findRuntimeSlice(storyId, ownerId, {
    currentInteractionId: 'interaction-1',
    interactionIds: ['interaction-1'],
    includeOptions: false,
    page: 1,
    pageSize: 100,
  });
  return { bootstrap, context, interactionPage, finalInteractionPage, runtime, journeyOnly };
}

function expectEditorProjectionPages(
  projections: Awaited<ReturnType<typeof loadPaginatedProjections>>,
) {
  expect(projections.bootstrap).toMatchObject({ interactionCount: 2, triggerCount: 2 });
  expect(projections.bootstrap?.contextCounts.groups).toBe(1);
  expect(projections.context).toMatchObject({ page: 1, pageSize: 1, hasMore: true });
  expect(projections.context?.groups).toEqual([
    { id: 'group-1', title: 'Opening', interactionIds: ['interaction-1', 'interaction-2'] },
  ]);
  expect(projections.interactionPage).toMatchObject({
    hasMore: true,
    interactions: [expect.objectContaining({ id: 'interaction-1', title: 'Original title' })],
  });
  expect(projections.finalInteractionPage).toMatchObject({
    hasMore: false,
    interactions: [expect.objectContaining({ id: 'interaction-2' })],
  });
}

function expectRuntimeProjectionPages(
  projections: Awaited<ReturnType<typeof loadPaginatedProjections>>,
) {
  expect(projections.runtime).toMatchObject({
    totalOptionCount: 1,
    hasMore: false,
    optionInteractionIds: ['interaction-2'],
    interactionReferences: [{ id: 'interaction-1', title: 'Original title' }],
  });
  expect(projections.runtime?.interactions).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: 'interaction-1', triggers: [] }),
      expect.objectContaining({
        id: 'interaction-2',
        triggers: [
          expect.objectContaining({
            id: 'trigger-2',
            inputInteractionIds: ['interaction-1'],
            timerSeconds: 12,
          }),
        ],
      }),
    ]),
  );
  expect(projections.journeyOnly).toMatchObject({
    totalOptionCount: 0,
    optionInteractionIds: [],
    interactions: [expect.objectContaining({ id: 'interaction-1', triggers: [] })],
  });
}

async function runConcurrentMutations() {
  const story = persistedStory(storyIds);
  await repository.save(story, ownerId);

  await Promise.all([
    repository.mutate(
      story.id,
      async (current) => {
        current.interactions[0].title = 'Concurrent title';
        await new Promise((resolve) => setTimeout(resolve, 75));
        return current;
      },
      ownerId,
    ),
    repository.mutate(
      story.id,
      (current) => {
        current.interactions[0].body = 'Concurrent content';
        return current;
      },
      ownerId,
    ),
  ]);

  const reloaded = await repository.find(story.id, ownerId);
  expect(reloaded?.interactions[0]).toMatchObject({
    title: 'Concurrent title',
    body: 'Concurrent content',
  });
}

async function runAuthoredHistory() {
  const story = persistedStory(storyIds);
  story.revision = 1;
  await repository.save(story, ownerId);
  await repository.mutate(
    story.id,
    (current) => ({
      ...current,
      revision: 2,
      title: 'Changed through history',
      updatedAt: new Date().toISOString(),
    }),
    ownerId,
  );

  const reloadedRepository = new StoriesRepository(database);
  await expect(reloadedRepository.getHistory(story.id, ownerId)).resolves.toMatchObject({
    canUndo: true,
    canRedo: false,
    entries: [{ revision: 2, kind: 'change', reverted: false }],
  });
  const undone = await reloadedRepository.revertHistory(story.id, ownerId, 'undo');
  expect(undone).toMatchObject({
    kind: 'applied',
    result: {
      story: { title: 'PostgreSQL round trip', revision: 3 },
      history: { canUndo: false, canRedo: true },
    },
  });

  const finalRepository = new StoriesRepository(database);
  const redone = await finalRepository.revertHistory(story.id, ownerId, 'redo');
  expect(redone).toMatchObject({
    kind: 'applied',
    result: {
      story: { title: 'Changed through history', revision: 4 },
      history: { canUndo: true, canRedo: false },
    },
  });
}

async function runReaderProgressRoundTrip() {
  const story = persistedStory(storyIds);
  await repository.save(story, ownerId);
  const state = buildReaderProgressState(
    story,
    ['interaction-1', 'interaction-2', 'interaction-1'],
    ['item-1', 'item-2'],
  );
  const updatedAt = '2026-07-27T10:00:00.000Z';

  await expect(repository.saveProgress(story.id, ownerId, state, updatedAt)).resolves.toBe(true);
  await expect(repository.findProgress(story.id, ownerId)).resolves.toEqual({
    id: 'reader-autosave',
    kind: 'reader-autosave',
    state,
    createdAt: updatedAt,
    updatedAt,
  });
  await repository.saveProgress(
    story.id,
    ownerId,
    state,
    '2026-07-27T10:01:00.000Z',
    'simulation-autosave',
  );
  await repository.saveProgress(
    story.id,
    ownerId,
    state,
    '2026-07-27T10:02:00.000Z',
    'manual-save-1',
    'Before the gate',
  );
  await expect(repository.findProgressSaves(story.id, ownerId)).resolves.toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: 'reader-autosave', kind: 'reader-autosave' }),
      expect.objectContaining({ id: 'simulation-autosave', kind: 'simulation-autosave' }),
      expect.objectContaining({
        id: 'manual-save-1',
        kind: 'manual',
        name: 'Before the gate',
        currentInteractionTitle: 'Original title',
      }),
    ]),
  );

  await repository.deleteProgress(story.id, ownerId);
  await expect(repository.findProgress(story.id, ownerId)).resolves.toBeUndefined();
}

async function runAccessPolicies() {
  const story = persistedStory(storyIds);
  await repository.save(story, ownerId);
  await expectPrivateAndAdministratorAccess(story.id);
  await inviteViewer(story.id);
  await promoteCollaboratorToEditor(story.id);
  await restrictAccessToPrivate(story.id);
  await makeStoryPublic(story.id);
}

async function expectPrivateAndAdministratorAccess(storyId: string) {
  await expect(repository.find(storyId)).resolves.toBeUndefined();
  await expect(repository.find(storyId, collaboratorId)).resolves.toBeUndefined();
  await expect(repository.find(storyId, adminId)).resolves.toMatchObject({
    capabilities: { canRead: true, canEdit: true, canManage: true },
  });
}

async function inviteViewer(storyId: string) {
  await expect(
    repository.updateAccess(storyId, ownerId, {
      visibility: 'invitation',
      editPolicy: 'collaborators',
      commentPolicy: 'readers',
    }),
  ).resolves.toBe(true);
  await expect(
    repository.setCollaborator(storyId, ownerId, `${collaboratorId}@example.test`, 'viewer'),
  ).resolves.toBe(true);
  await expect(repository.find(storyId, collaboratorId)).resolves.toMatchObject({
    capabilities: { canRead: true, canEdit: false, canManage: false, canComment: true },
  });
  await expect(
    repository.mutate(storyId, (current) => current, collaboratorId),
  ).resolves.toBeUndefined();
}

async function promoteCollaboratorToEditor(storyId: string) {
  await repository.setCollaborator(storyId, ownerId, `${collaboratorId}@example.test`, 'editor');
  await expect(
    repository.mutate(
      storyId,
      (current) => ({ ...current, title: 'Edited by collaborator' }),
      collaboratorId,
    ),
  ).resolves.toMatchObject({ title: 'Edited by collaborator' });
}

async function restrictAccessToPrivate(storyId: string) {
  await repository.updateAccess(storyId, ownerId, {
    visibility: 'private',
    editPolicy: 'collaborators',
    commentPolicy: 'editors',
  });
  await expect(repository.find(storyId, collaboratorId)).resolves.toBeUndefined();
}

async function makeStoryPublic(storyId: string) {
  await repository.updateAccess(storyId, ownerId, {
    visibility: 'public',
    editPolicy: 'owner',
    commentPolicy: 'editors',
  });
  await expect(repository.find(storyId)).resolves.toMatchObject({
    capabilities: { canRead: true, canEdit: false, canManage: false },
  });
  await expect(repository.listPublic()).resolves.toMatchObject({
    items: [
      expect.objectContaining({
        id: storyId,
        capabilities: { canRead: true, canEdit: false, canManage: false, canComment: false },
      }),
    ],
    totalCount: 1,
  });
}

async function runUnlistedReads() {
  const story = persistedStory(storyIds);
  await repository.save(story, ownerId);
  await repository.updateAccess(story.id, ownerId, {
    visibility: 'unlisted',
    editPolicy: 'authenticated',
    commentPolicy: 'readers',
  });

  await expect(repository.find(story.id)).resolves.toMatchObject({
    access: { visibility: 'unlisted' },
    capabilities: { canRead: true, canEdit: false, canManage: false },
  });
  await expect(repository.find(story.id, collaboratorId)).resolves.toMatchObject({
    capabilities: { canRead: true, canEdit: true, canManage: false },
  });
  await expect(repository.list(collaboratorId)).resolves.toMatchObject({
    items: [],
    totalCount: 0,
  });
  await expect(repository.listPublic()).resolves.toMatchObject({ items: [], totalCount: 0 });

  await repository.setCollaborator(story.id, ownerId, `${collaboratorId}@example.test`, 'viewer');
  await expect(repository.list(collaboratorId)).resolves.toMatchObject({
    items: [expect.objectContaining({ id: story.id })],
    totalCount: 1,
  });
}
