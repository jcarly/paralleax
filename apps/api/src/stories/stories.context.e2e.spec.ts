import {
  it,
  createStory,
  createInteraction,
  getApi,
  postApi,
  patchApi,
} from './stories.e2e.harness';
import {
  parseResponse,
  required,
  requiredJsonObject,
  requiredString,
  responseObjectArrayAt,
  responseObjectAt,
  responseStringArrayAt,
  responseStringAt,
  responseValueAt,
  triggerConditions,
  type ApiJsonObject,
} from './test/api-json';

it('creates and updates locations, then assigns one to an interaction', async () => {
  const story = await createStory();
  const withInteraction = await createInteraction(story.id);
  const interaction = withInteraction.interactions[0];
  const created = await postApi(
    `/api/stories/${story.id}/locations`,
    { name: 'Harbor', description: 'A quiet harbor.' },
    201,
  );
  const location = responseObjectAt(parseResponse(created), 'location');
  const updated = await patchApi(
    `/api/stories/${story.id}/locations/${required(location, 'Expected this response value to be present.').id}`,
    { name: 'Old harbor' },
    200,
  );
  expect(responseObjectAt(parseResponse(updated), 'location')).toMatchObject({
    id: required(location, 'Expected this response value to be present.').id,
    name: 'Old harbor',
    description: 'A quiet harbor.',
  });
  const assigned = await patchApi(
    `/api/stories/${story.id}/interactions/${interaction.id}`,
    { locationId: required(location, 'Expected this response value to be present.').id },
    200,
  );
  expect(responseStringAt(parseResponse(assigned), 'interaction', 'locationId')).toBe(
    required(location, 'Expected this response value to be present.').id,
  );
});
const optionalResourceFixtures = [
  {
    path: 'locations',
    create: { name: 'Harbor', category: 'Places', imageUrl: 'https://images.example/harbor.png' },
    resultKey: 'location',
  },
  {
    path: 'characters',
    create: { name: 'Mira', category: 'Allies', imageUrl: 'https://images.example/mira.png' },
    resultKey: 'character',
  },
  {
    path: 'stat-definitions',
    create: {
      name: 'Trust',
      category: 'Relationships',
      imageUrl: 'https://images.example/trust.svg',
    },
    resultKey: 'statDefinition',
  },
  {
    path: 'item-definitions',
    create: { name: 'Key', category: 'Quest items', imageUrl: 'https://images.example/key.png' },
    resultKey: 'itemDefinition',
  },
] as const;

async function updateOptionalResourceMetadata(storyId: string): Promise<void> {
  for (const resource of optionalResourceFixtures) {
    const created = await postApi(`/api/stories/${storyId}/${resource.path}`, resource.create);
    const entity = requiredJsonObject(
      parseResponse(created)[resource.resultKey],
      `The ${resource.path} response did not contain an entity.`,
    );
    expect(entity.imageUrl).toBe(resource.create.imageUrl);
    expect(entity.category).toBe(resource.create.category);
    const imageUrl = `${resource.create.imageUrl}?version=2`;
    const category = `${resource.create.category} updated`;
    const updated = await patchApi(
      `/api/stories/${storyId}/${resource.path}/${requiredString(entity.id, 'The entity id is missing.')}`,
      { category, imageUrl },
    );
    const updatedEntity = requiredJsonObject(
      parseResponse(updated)[resource.resultKey],
      `The updated ${resource.path} response did not contain an entity.`,
    );
    expect(updatedEntity.imageUrl).toBe(imageUrl);
    expect(updatedEntity.category).toBe(category);
  }
  await postApi(
    `/api/stories/${storyId}/locations`,
    {
      name: 'Invalid category',
      category: 'x'.repeat(101),
    },
    400,
  );
}

it('stores optional images and categories for locations, characters, stats, and items', async () => {
  const story = await createStory();
  await updateOptionalResourceMetadata(story.id);
});
it('validates location references in interactions and trigger conditions', async () => {
  const first = await createStory('First story');
  const firstGraph = await createInteraction(first.id);
  const target = firstGraph.interactions[0];
  const second = await createStory('Second story');
  const foreignLocationResponse = await postApi(
    `/api/stories/${second.id}/locations`,
    { name: 'Foreign place' },
    201,
  );
  const foreignLocation = responseObjectAt(parseResponse(foreignLocationResponse), 'location');
  await patchApi(
    `/api/stories/${first.id}/interactions/${target.id}`,
    {
      locationId: required(foreignLocation, 'Expected this response value to be present.').id,
    },
    400,
  );
  await patchApi(
    `/api/stories/${first.id}/interactions/${target.id}/triggers/${target.triggers[0].id}`,
    {
      conditions: [
        {
          locationId: required(foreignLocation, 'Expected this response value to be present.').id,
          isCurrentLocation: true,
        },
      ],
    },
    400,
  );
  await patchApi(
    `/api/stories/${first.id}/interactions/${target.id}/triggers/${target.triggers[0].id}`,
    {
      conditions: [
        {
          interactionId: target.id,
          hasBeenVisited: true,
          locationId: required(foreignLocation, 'Expected this response value to be present.').id,
          isCurrentLocation: true,
        },
      ],
    },
    400,
  );
});
async function expectPlayableCharacterSelection(
  storyId: string,
  characterId: string,
): Promise<void> {
  const second = await postApi(`/api/stories/${storyId}/characters`, {
    name: 'Luc',
    isPlayable: true,
  });
  expect(responseValueAt(parseResponse(second), 'character', 'isPlayable')).toBe(true);
  const selected = await patchApi(`/api/stories/${storyId}/characters/${characterId}`, {
    isPlayable: true,
  });
  expect(responseValueAt(parseResponse(selected), 'character', 'isPlayable')).toBe(true);
  const reloaded = await getApi(`/api/stories/${storyId}`);
  expect(
    responseObjectArrayAt(parseResponse(reloaded), 'characters').filter(
      ({ isPlayable }: { isPlayable?: boolean }) => isPlayable === true,
    ),
  ).toEqual([expect.objectContaining({ id: characterId })]);
}

async function assignCharacterToInteraction(
  storyId: string,
  interactionId: string,
  characterId: string,
): Promise<void> {
  const assigned = await patchApi(`/api/stories/${storyId}/interactions/${interactionId}`, {
    characterIds: [characterId, characterId],
  });
  expect(responseStringArrayAt(parseResponse(assigned), 'interaction', 'characterIds')).toEqual([
    characterId,
  ]);
}

it('creates and updates characters, then assigns several to an interaction', async () => {
  const story = await createStory();
  const interaction = (await createInteraction(story.id)).interactions[0];
  const created = await postApi(`/api/stories/${story.id}/characters`, {
    name: 'Mira',
    description: 'An investigator.',
  });
  const character = responseObjectAt(parseResponse(created), 'character');
  const characterId = requiredString(character.id, 'The character id is missing.');
  const updated = await patchApi(`/api/stories/${story.id}/characters/${characterId}`, {
    name: 'Mira Vale',
  });
  expect(responseObjectAt(parseResponse(updated), 'character')).toMatchObject({
    id: characterId,
    name: 'Mira Vale',
    description: 'An investigator.',
  });
  await expectPlayableCharacterSelection(story.id, characterId);
  await assignCharacterToInteraction(story.id, interaction.id, characterId);
});
async function expectStoredTriggerCondition(
  storyId: string,
  interactionIndex: number,
  condition: ApiJsonObject,
): Promise<void> {
  const reloaded = await getApi(`/api/stories/${storyId}`);
  expect(
    triggerConditions(
      responseObjectAt(parseResponse(reloaded), 'interactions', interactionIndex, 'triggers', 0),
    ),
  ).toEqual([condition]);
}

it('validates expressions over HTTP and reconstructs their results from the journey', async () => {
  const story = await createStory();
  const root = (await createInteraction(story.id)).interactions[0];
  const definition = await postApi(
    `/api/stories/${story.id}/stat-definitions`,
    { name: 'Score', valueType: 'number' },
    201,
  );
  const assigned = await postApi(
    `/api/stories/${story.id}/stats`,
    {
      statDefinitionId: responseStringAt(parseResponse(definition), 'statDefinition', 'id'),
      ownerType: 'story',
      initialValue: 2,
    },
    201,
  );
  const stat = responseObjectAt(parseResponse(assigned), 'stats', 0);
  const statId = requiredString(stat.id, 'The stat assignment id is missing.');
  const effect = { statId, operation: 'set', expression: `(@{${statId}} + 3) * 2` };
  const interactionUrl = `/api/stories/${story.id}/interactions/${root.id}`;
  await patchApi(interactionUrl, { statEffects: [effect] }, 200);
  for (const invalid of [
    { ...effect, expression: true },
    { ...effect, expression: '@{other-story}' },
    { ...effect, expression: 'true' },
    { ...effect, expression: '' },
    { ...effect, value: 2 },
  ]) {
    await patchApi(interactionUrl, { statEffects: [invalid] }, 400);
  }
  const loaded = await getApi(`/api/stories/${story.id}`, 200);
  expect(responseObjectArrayAt(parseResponse(loaded), 'interactions', 0, 'statEffects')).toEqual([
    effect,
  ]);
  const progress = await patchApi(
    `/api/stories/${story.id}/progress`,
    { journeyInteractionIds: [root.id] },
    200,
  );
  expect(responseValueAt(parseResponse(progress), 'state', 'statValues')).toEqual({ [statId]: 10 });
  const condition = { statId, operator: 'gte', expression: `@{${statId}} - 1` };
  await patchApi(
    `${interactionUrl}/triggers/${root.triggers[0].id}`,
    { conditions: [condition] },
    200,
  );
  await expectStoredTriggerCondition(story.id, 0, condition);
});
