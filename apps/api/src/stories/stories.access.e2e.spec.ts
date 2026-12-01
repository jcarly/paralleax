import * as request from 'supertest';
import {
  it,
  createStory,
  createInteraction,
  app,
  httpServer,
  getApi,
  postApi,
  patchApi,
  deleteApi,
} from './stories.e2e.harness';
import {
  parseResponse,
  required,
  responseObjectArrayAt,
  responseObjectAt,
  responseStringAt,
} from './test/api-json';
import { StoryEventsService } from './story.events';

it('DELETE /api/stories/:storyId/interactions/:interactionId/triggers/:triggerId deletes a trigger', async () => {
  const story = await createStory();
  const withInteraction = await createInteraction(story.id);
  const interaction = withInteraction.interactions[0];
  const withSecondTrigger = await request(httpServer)
    .post(`/api/stories/${story.id}/interactions/${interaction.id}/triggers`)
    .expect(201);
  const createdTrigger = responseObjectAt(parseResponse(withSecondTrigger), 'trigger');
  const trigger = interaction.triggers[0];
  const response = await deleteApi(
    `/api/stories/${story.id}/interactions/${interaction.id}/triggers/${trigger.id}`,
    200,
  );
  expect(parseResponse(response)).toMatchObject({
    interactionId: interaction.id,
    triggerId: trigger.id,
    triggerRemoved: true,
  });
  expect(parseResponse(response)).not.toHaveProperty('interactions');
  const afterDelete = await getApi(`/api/stories/${story.id}`, 200);
  expect(
    responseObjectArrayAt(parseResponse(afterDelete), 'interactions', 0, 'triggers'),
  ).toHaveLength(1);
  expect(responseStringAt(parseResponse(afterDelete), 'interactions', 0, 'triggers', 0, 'id')).toBe(
    required(createdTrigger, 'Expected this response value to be present.').id,
  );
});
it('DELETE /api/stories/:storyId/interactions/:interactionId/triggers/:triggerId turns the last trigger into a root trigger', async () => {
  const story = await createStory();
  const withParent = await createInteraction(story.id);
  const parent = withParent.interactions[0];
  const withInteraction = await createInteraction(story.id, { parentId: parent.id });
  const interaction = required(
    withInteraction.interactions.find((item) => item.id !== parent.id),
    'The child interaction was not returned.',
  );
  const trigger = interaction.triggers[0];
  const response = await deleteApi(
    `/api/stories/${story.id}/interactions/${interaction.id}/triggers/${trigger.id}`,
    200,
  );
  expect(parseResponse(response)).toMatchObject({
    interactionId: interaction.id,
    triggerId: trigger.id,
    triggerRemoved: false,
  });
  const afterDelete = await getApi(`/api/stories/${story.id}`, 200);
  const updatedInteraction = required(
    responseObjectArrayAt(parseResponse(afterDelete), 'interactions').find(
      (item) => item.id === interaction.id,
    ),
    'The interaction was not found after trigger deletion.',
  );
  expect(updatedInteraction.triggers).toEqual([{ ...trigger, inputInteractionIds: [] }]);
});
it('isolates stories between authenticated owners', async () => {
  const created = await request(httpServer)
    .post('/api/stories')
    .set('Cookie', 'paralleax_session=user-one')
    .send({ title: 'Private story' })
    .expect(201);
  const otherList = await request(httpServer)
    .get('/api/stories')
    .set('Cookie', 'paralleax_session=user-two')
    .expect(200);
  expect(responseObjectArrayAt(parseResponse(otherList), 'items')).toEqual([]);
  await request(httpServer)
    .get(`/api/stories/${responseStringAt(parseResponse(created), 'id')}`)
    .set('Cookie', 'paralleax_session=user-two')
    .expect(404);
});
type PermissionFixture = {
  storyId: string;
  rootInteractionId: string;
  ownerCookie: string;
  collaboratorCookie: string;
};

async function inviteReaderAndValidateInvitation(fixture: PermissionFixture): Promise<void> {
  const { storyId, ownerCookie } = fixture;
  await request(httpServer)
    .patch(`/api/stories/${storyId}/access`)
    .set('Cookie', ownerCookie)
    .send({ visibility: 'invitation', editPolicy: 'collaborators', commentPolicy: 'readers' })
    .expect(200);
  await request(httpServer)
    .post(`/api/stories/${storyId}/access/collaborators`)
    .set('Cookie', ownerCookie)
    .send({ email: 'not-an-email', role: 'viewer' })
    .expect(400);
  const invalidInvitation = await request(httpServer)
    .post(`/api/stories/${storyId}/access/collaborators`)
    .set('Cookie', ownerCookie)
    .send({ email: 'missing@example.com', role: 'viewer' })
    .expect(400);
  expect(responseStringAt(parseResponse(invalidInvitation), 'code')).toBe(
    'COLLABORATOR_ACCOUNT_INVALID',
  );
  const invitation = await request(httpServer)
    .post(`/api/stories/${storyId}/access/collaborators`)
    .set('Cookie', ownerCookie)
    .send({ email: 'user-two@paralleax.invalid', role: 'viewer' })
    .expect(201);
  expect(responseObjectArrayAt(parseResponse(invitation), 'collaborators')).toEqual([
    expect.objectContaining({ userId: 'user-2', role: 'viewer' }),
  ]);
}

async function expectReaderAndAnonymousRestrictions(fixture: PermissionFixture): Promise<void> {
  const { storyId, collaboratorCookie, rootInteractionId } = fixture;
  const readable = await request(httpServer)
    .get(`/api/stories/${storyId}`)
    .set('Cookie', collaboratorCookie)
    .expect(200);
  expect(responseObjectAt(parseResponse(readable), 'capabilities')).toMatchObject({
    canRead: true,
    canEdit: false,
  });
  await request(httpServer)
    .get(`/api/stories/${storyId}`)
    .set('Cookie', 'paralleax_session=anonymous')
    .expect(404);
  await request(httpServer)
    .patch(`/api/stories/${storyId}`)
    .set('Cookie', 'paralleax_session=anonymous')
    .send({ title: 'Sign-in required' })
    .expect(401);
  await request(httpServer)
    .patch(`/api/stories/${storyId}`)
    .set('Cookie', collaboratorCookie)
    .send({ title: 'Forbidden rename' })
    .expect(403);
  await request(httpServer)
    .post(`/api/stories/${storyId}/interactions`)
    .set('Cookie', collaboratorCookie)
    .send({ position: { x: 40, y: 80 } })
    .expect(403);
  await request(httpServer)
    .patch(`/api/stories/${storyId}/interactions/${rootInteractionId}`)
    .set('Cookie', collaboratorCookie)
    .send({ title: 'Forbidden scene' })
    .expect(403);
  await request(httpServer)
    .patch(`/api/stories/${storyId}/access`)
    .set('Cookie', collaboratorCookie)
    .send({ visibility: 'public', editPolicy: 'owner', commentPolicy: 'editors' })
    .expect(403);
  await request(httpServer)
    .get(`/api/stories/${storyId}/access`)
    .set('Cookie', collaboratorCookie)
    .expect(403);
  await request(httpServer)
    .delete(`/api/stories/${storyId}`)
    .set('Cookie', collaboratorCookie)
    .expect(403);
}

async function promoteAndRevokeEditor(fixture: PermissionFixture): Promise<void> {
  const { storyId, ownerCookie, collaboratorCookie } = fixture;
  await request(httpServer)
    .post(`/api/stories/${storyId}/access/collaborators`)
    .set('Cookie', ownerCookie)
    .send({ email: 'user-two@paralleax.invalid', role: 'editor' })
    .expect(201);
  await request(httpServer)
    .patch(`/api/stories/${storyId}`)
    .set('Cookie', collaboratorCookie)
    .send({ title: 'Collaborative rename' })
    .expect(200);
  await request(httpServer)
    .delete(`/api/stories/${storyId}/access/collaborators/user-2`)
    .set('Cookie', ownerCookie)
    .expect(204);
  await request(httpServer)
    .get(`/api/stories/${storyId}/editor`)
    .set('Cookie', collaboratorCookie)
    .expect(404);
  await request(httpServer)
    .patch(`/api/stories/${storyId}`)
    .set('Cookie', collaboratorCookie)
    .send({ title: 'Rename after revocation' })
    .expect(404);
  const canonical = await request(httpServer)
    .get(`/api/stories/${storyId}`)
    .set('Cookie', ownerCookie)
    .expect(200);
  expect(responseStringAt(parseResponse(canonical), 'title')).toBe('Collaborative rename');
}

it('enforces invited reader, editor, and revoked permissions on existing story endpoints', async () => {
  const story = await createStory('Shared story');
  const interaction = (await createInteraction(story.id)).interactions[0];
  const fixture: PermissionFixture = {
    storyId: story.id,
    rootInteractionId: interaction.id,
    ownerCookie: 'paralleax_session=test-user',
    collaboratorCookie: 'paralleax_session=user-two',
  };
  await inviteReaderAndValidateInvitation(fixture);
  await expectReaderAndAnonymousRestrictions(fixture);
  await promoteAndRevokeEditor(fixture);
});

it('atomically opens editing when a collaborator is promoted to editor', async () => {
  const story = await createStory('Atomic editor grant');
  const ownerCookie = 'paralleax_session=test-user';
  const editorCookie = 'paralleax_session=user-two';
  await request(httpServer)
    .patch(`/api/stories/${story.id}/access`)
    .set('Cookie', ownerCookie)
    .send({ visibility: 'invitation', editPolicy: 'owner', commentPolicy: 'editors' })
    .expect(200);

  // An invalid grant must not modify the access policy.
  await request(httpServer)
    .post(`/api/stories/${story.id}/access/collaborators`)
    .set('Cookie', ownerCookie)
    .send({ email: 'missing@example.com', role: 'editor' })
    .expect(400);
  const viewer = await request(httpServer)
    .post(`/api/stories/${story.id}/access/collaborators`)
    .set('Cookie', ownerCookie)
    .send({ email: 'user-two@paralleax.invalid', role: 'viewer' })
    .expect(201);
  expect(responseStringAt(parseResponse(viewer), 'editPolicy')).toBe('owner');

  // One request commits both the Editor grant and the policy change.
  const editor = await request(httpServer)
    .post(`/api/stories/${story.id}/access/collaborators`)
    .set('Cookie', ownerCookie)
    .send({ email: 'user-two@paralleax.invalid', role: 'editor' })
    .expect(201);
  expect(responseStringAt(parseResponse(editor), 'editPolicy')).toBe('collaborators');
  expect(responseObjectArrayAt(parseResponse(editor), 'collaborators')).toEqual([
    expect.objectContaining({ userId: 'user-2', role: 'editor' }),
  ]);
  await request(httpServer)
    .patch(`/api/stories/${story.id}`)
    .set('Cookie', editorCookie)
    .send({ title: 'Editor can now edit' })
    .expect(200);
});

it('publishes story invalidations for authored, access, and deletion mutations', async () => {
  const events = app.get(StoryEventsService);
  const publish = jest.spyOn(events, 'publish');
  const created = await createStory('Live collaboration');
  await postApi(`/api/stories/${created.id}/interactions`, { position: { x: 40, y: 80 } }, 201);
  await postApi(
    `/api/stories/${created.id}/graph-decorations`,
    { kind: 'text', position: { x: 20, y: 30 } },
    201,
  );
  await patchApi(
    `/api/stories/${created.id}/access`,
    { visibility: 'public', editPolicy: 'owner', commentPolicy: 'editors' },
    200,
  );
  await deleteApi(`/api/stories/${created.id}`, 204);
  expect(publish.mock.calls.map(([event]) => event)).toEqual([
    expect.objectContaining({ storyId: created.id, change: 'updated', revision: 2 }),
    expect.objectContaining({ storyId: created.id, change: 'updated', revision: 3 }),
    expect.objectContaining({ storyId: created.id, change: 'access-updated' }),
    expect.objectContaining({ storyId: created.id, change: 'deleted' }),
  ]);
});
it('does not expose the authoring event stream to readers', async () => {
  const created = await request(httpServer)
    .post('/api/stories')
    .set('Cookie', 'paralleax_session=user-one')
    .send({ title: 'Readable but not editable' })
    .expect(201);
  await request(httpServer)
    .patch(`/api/stories/${responseStringAt(parseResponse(created), 'id')}/access`)
    .set('Cookie', 'paralleax_session=user-one')
    .send({ visibility: 'public', editPolicy: 'owner', commentPolicy: 'editors' })
    .expect(200);
  await request(httpServer)
    .get(`/api/stories/${responseStringAt(parseResponse(created), 'id')}/events`)
    .set('Cookie', 'paralleax_session=user-two')
    .expect(403);
});
it('exposes public stories to other users without granting modification', async () => {
  const created = await request(httpServer)
    .post('/api/stories')
    .set('Cookie', 'paralleax_session=user-one')
    .send({ title: 'Public story' })
    .expect(201);
  await request(httpServer)
    .patch(`/api/stories/${responseStringAt(parseResponse(created), 'id')}/access`)
    .set('Cookie', 'paralleax_session=user-one')
    .send({ visibility: 'public', editPolicy: 'owner', commentPolicy: 'editors' })
    .expect(200);
  const response = await request(httpServer)
    .get(`/api/stories/${responseStringAt(parseResponse(created), 'id')}`)
    .set('Cookie', 'paralleax_session=anonymous')
    .expect(200);
  expect(responseObjectAt(parseResponse(response), 'capabilities')).toMatchObject({
    canRead: true,
    canEdit: false,
  });
});
it('lists only public stories without authentication', async () => {
  const privateStory = await request(httpServer)
    .post('/api/stories')
    .set('Cookie', 'paralleax_session=user-one')
    .send({ title: 'Private story' })
    .expect(201);
  const publicStory = await request(httpServer)
    .post('/api/stories')
    .set('Cookie', 'paralleax_session=user-one')
    .send({ title: 'Public catalogue story' })
    .expect(201);
  await request(httpServer)
    .patch(`/api/stories/${responseStringAt(parseResponse(publicStory), 'id')}/access`)
    .set('Cookie', 'paralleax_session=user-one')
    .send({ visibility: 'public', editPolicy: 'owner', commentPolicy: 'editors' })
    .expect(200);
  const response = await getApi('/api/stories/public', 200);
  const publicItems = responseObjectArrayAt(parseResponse(response), 'items');
  expect(publicItems).toEqual([
    expect.objectContaining({
      id: responseStringAt(parseResponse(publicStory), 'id'),
      title: 'Public catalogue story',
    }),
  ]);
  expect(
    responseObjectAt(
      required(publicItems[0], 'Expected a public story to be present.'),
      'capabilities',
    ),
  ).toMatchObject({ canRead: true, canEdit: false, canManage: false });
  expect(responseObjectAt(parseResponse(response), 'items', 0)).toHaveProperty('owner', {
    id: 'user-1',
    displayName: 'User One',
  });
  expect(responseObjectAt(parseResponse(response), 'items', 0, 'owner')).not.toHaveProperty(
    'email',
  );
  expect(responseObjectArrayAt(parseResponse(response), 'items')).not.toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: responseStringAt(parseResponse(privateStory), 'id') }),
    ]),
  );
});
it('reads unlisted stories by URL and keeps them out of catalogs without a direct grant', async () => {
  const created = await request(httpServer)
    .post('/api/stories')
    .set('Cookie', 'paralleax_session=user-one')
    .send({ title: 'Link-only story' })
    .expect(201);
  await request(httpServer)
    .patch(`/api/stories/${responseStringAt(parseResponse(created), 'id')}/access`)
    .set('Cookie', 'paralleax_session=user-one')
    .send({ visibility: 'unlisted', editPolicy: 'authenticated', commentPolicy: 'readers' })
    .expect(200);
  const anonymousRead = await request(httpServer)
    .get(`/api/stories/${responseStringAt(parseResponse(created), 'id')}`)
    .set('Cookie', 'paralleax_session=anonymous')
    .expect(200);
  expect(responseObjectAt(parseResponse(anonymousRead), 'capabilities')).toMatchObject({
    canRead: true,
    canEdit: false,
  });
  const publicCatalog = await getApi('/api/stories/public', 200);
  expect(responseObjectArrayAt(parseResponse(publicCatalog), 'items')).not.toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: responseStringAt(parseResponse(created), 'id') }),
    ]),
  );
  const ungrantedLibrary = await request(httpServer)
    .get('/api/stories')
    .set('Cookie', 'paralleax_session=user-two')
    .expect(200);
  expect(responseObjectArrayAt(parseResponse(ungrantedLibrary), 'items')).not.toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: responseStringAt(parseResponse(created), 'id') }),
    ]),
  );
  await request(httpServer)
    .post(`/api/stories/${responseStringAt(parseResponse(created), 'id')}/access/collaborators`)
    .set('Cookie', 'paralleax_session=user-one')
    .send({ email: 'user-two@paralleax.invalid', role: 'viewer' })
    .expect(201);
  const grantedLibrary = await request(httpServer)
    .get('/api/stories')
    .set('Cookie', 'paralleax_session=user-two')
    .expect(200);
  expect(responseObjectArrayAt(parseResponse(grantedLibrary), 'items')).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: responseStringAt(parseResponse(created), 'id') }),
    ]),
  );
});
