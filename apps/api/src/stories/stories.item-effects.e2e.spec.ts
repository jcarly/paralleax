import {
  it,
  createStory,
  createInteraction,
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
  triggerConditions,
} from './test/api-json';

type ItemStatEffectFixture = {
  storyId: string;
  interactionId: string;
  characterId: string;
  itemDefinitionId: string;
  baseStatDefinitionId: string;
  baseStatAssignmentId: string;
  lockedStatDefinitionId: string;
};

async function createItemStatEffectFixture(): Promise<ItemStatEffectFixture> {
  const story = await createStory();
  const interaction = (await createInteraction(story.id)).interactions[0];
  const character = await postApi(`/api/stories/${story.id}/characters`, { name: 'Mira' });
  const statDefinition = await postApi(`/api/stories/${story.id}/stat-definitions`, {
    name: 'Durability',
  });
  const itemDefinition = await postApi(`/api/stories/${story.id}/item-definitions`, {
    name: 'Key',
    stats: [
      {
        statDefinitionId: responseStringAt(parseResponse(statDefinition), 'statDefinition', 'id'),
        initialValue: 10,
      },
    ],
  });
  const lockedDefinition = await postApi(`/api/stories/${story.id}/stat-definitions`, {
    name: 'Locked',
    valueType: 'boolean',
  });
  return {
    storyId: story.id,
    interactionId: interaction.id,
    characterId: responseStringAt(parseResponse(character), 'character', 'id'),
    itemDefinitionId: responseStringAt(parseResponse(itemDefinition), 'itemDefinition', 'id'),
    baseStatDefinitionId: responseStringAt(parseResponse(statDefinition), 'statDefinition', 'id'),
    baseStatAssignmentId: responseStringAt(
      parseResponse(itemDefinition),
      'itemDefinition',
      'stats',
      0,
      'id',
    ),
    lockedStatDefinitionId: responseStringAt(
      parseResponse(lockedDefinition),
      'statDefinition',
      'id',
    ),
  };
}

async function addLockedItemStatAndInstance(fixture: ItemStatEffectFixture): Promise<string> {
  const extendedDefinition = await patchApi(
    `/api/stories/${fixture.storyId}/item-definitions/${fixture.itemDefinitionId}`,
    {
      stats: [
        {
          id: fixture.baseStatAssignmentId,
          statDefinitionId: fixture.baseStatDefinitionId,
          initialValue: 10,
        },
        {
          id: 'client-temporary-assignment-id',
          statDefinitionId: fixture.lockedStatDefinitionId,
          initialValue: true,
        },
      ],
    },
  );
  const assignments = responseObjectArrayAt(
    parseResponse(extendedDefinition),
    'itemDefinition',
    'stats',
  );
  expect(assignments).toHaveLength(2);
  expect(assignments[0]).toMatchObject({
    id: fixture.baseStatAssignmentId,
    statDefinitionId: fixture.baseStatDefinitionId,
    initialValue: 10,
  });
  expect(assignments[1]).toMatchObject({
    statDefinitionId: fixture.lockedStatDefinitionId,
    initialValue: true,
  });
  const lockedStatAssignmentId = responseStringAt(
    parseResponse(extendedDefinition),
    'itemDefinition',
    'stats',
    1,
    'id',
  );
  expect(lockedStatAssignmentId).not.toBe('client-temporary-assignment-id');
  const item = await postApi(
    `/api/stories/${fixture.storyId}/characters/${fixture.characterId}/items`,
    { itemDefinitionId: fixture.itemDefinitionId },
  );
  return responseStringAt(parseResponse(item), 'item', 'id');
}

async function expectItemStatEffectLifecycle(
  fixture: ItemStatEffectFixture,
  itemId: string,
): Promise<void> {
  const effect = {
    itemId,
    statId: fixture.baseStatAssignmentId,
    operation: 'add',
    value: -2,
  };
  const path = `/api/stories/${fixture.storyId}/interactions/${fixture.interactionId}`;
  const updated = await patchApi(path, { statEffects: [effect] });
  expect(responseObjectArrayAt(parseResponse(updated), 'interaction', 'statEffects')).toEqual([
    effect,
  ]);
  await patchApi(path, { statEffects: [effect, { ...effect, value: 1 }] }, 400);
  await patchApi(path, { statEffects: [{ ...effect, statId: 'unassigned-stat-assignment' }] }, 400);
  await patchApi(`/api/stories/${fixture.storyId}/item-definitions/${fixture.itemDefinitionId}`, {
    stats: [],
  });
  const loaded = await getApi(`/api/stories/${fixture.storyId}`);
  expect(
    responseObjectArrayAt(parseResponse(loaded), 'interactions').find(
      ({ id }) => id === fixture.interactionId,
    )?.statEffects,
  ).toEqual([]);
}

it('validates and stores interaction item stat effects', async () => {
  const fixture = await createItemStatEffectFixture();
  const itemId = await addLockedItemStatAndInstance(fixture);
  await expectItemStatEffectLifecycle(fixture, itemId);
});
type ItemEffectFixture = {
  storyId: string;
  interactionId: string;
  triggerId: string;
  characterId: string;
  itemDefinitionId: string;
  itemId: string;
};

async function createItemEffectFixture(): Promise<ItemEffectFixture> {
  const story = await createStory();
  const interaction = (await createInteraction(story.id)).interactions[0];
  const character = await postApi(`/api/stories/${story.id}/characters`, { name: 'Mira' });
  const definition = await postApi(`/api/stories/${story.id}/item-definitions`, { name: 'Key' });
  const characterId = responseStringAt(parseResponse(character), 'character', 'id');
  const itemDefinitionId = responseStringAt(parseResponse(definition), 'itemDefinition', 'id');
  const item = await postApi(`/api/stories/${story.id}/characters/${characterId}/items`, {
    itemDefinitionId,
  });
  return {
    storyId: story.id,
    interactionId: interaction.id,
    triggerId: interaction.triggers[0].id,
    characterId,
    itemDefinitionId,
    itemId: responseStringAt(parseResponse(item), 'item', 'id'),
  };
}

async function attachExactItemEffect(fixture: ItemEffectFixture): Promise<void> {
  const updated = await patchApi(
    `/api/stories/${fixture.storyId}/interactions/${fixture.interactionId}`,
    { itemEffects: [{ itemId: fixture.itemId, operation: 'obtain' }] },
  );
  expect(responseObjectArrayAt(parseResponse(updated), 'interaction', 'itemEffects')).toEqual([
    { itemId: fixture.itemId, operation: 'obtain' },
  ]);
}

async function attachReusableItemEffectAndCondition(fixture: ItemEffectFixture): Promise<void> {
  const reusableUpdated = await patchApi(
    `/api/stories/${fixture.storyId}/interactions/${fixture.interactionId}`,
    {
      itemEffects: [
        {
          itemDefinitionId: fixture.itemDefinitionId,
          characterId: fixture.characterId,
          operation: 'obtain',
        },
      ],
    },
  );
  expect(
    responseObjectArrayAt(parseResponse(reusableUpdated), 'interaction', 'itemEffects'),
  ).toEqual([
    {
      itemDefinitionId: fixture.itemDefinitionId,
      characterId: fixture.characterId,
      operation: 'obtain',
    },
  ]);
  const conditioned = await patchApi(
    `/api/stories/${fixture.storyId}/interactions/${fixture.interactionId}/triggers/${fixture.triggerId}`,
    {
      inputInteractionIds: [],
      conditions: [{ itemDefinitionId: fixture.itemDefinitionId, isOwned: true }],
    },
  );
  expect(
    responseObjectArrayAt(
      parseResponse(conditioned),
      'trigger',
      'conditionGroups',
      0,
      'conditions',
    ),
  ).toEqual([{ itemDefinitionId: fixture.itemDefinitionId, isOwned: true }]);
}

async function rejectInvalidItemEffects(fixture: ItemEffectFixture): Promise<void> {
  const path = `/api/stories/${fixture.storyId}/interactions/${fixture.interactionId}`;
  await patchApi(
    path,
    {
      itemEffects: [
        { itemId: fixture.itemId, operation: 'obtain' },
        { itemId: fixture.itemId, operation: 'lose' },
      ],
    },
    400,
  );
  await patchApi(path, { itemEffects: [{ itemId: 'foreign-item', operation: 'obtain' }] }, 400);
  await patchApi(
    path,
    {
      itemEffects: [
        { itemId: fixture.itemId, itemDefinitionId: fixture.itemDefinitionId, operation: 'obtain' },
      ],
    },
    400,
  );
}

it('validates and stores interaction item effects', async () => {
  const fixture = await createItemEffectFixture();
  await attachExactItemEffect(fixture);
  await attachReusableItemEffectAndCondition(fixture);
  await rejectInvalidItemEffects(fixture);
});
type ItemReferenceCleanupFixture = {
  storyId: string;
  interactionId: string;
  triggerId: string;
  characterId: string;
  statId: string;
  itemDefinitionId: string;
  itemId: string;
  itemStatAssignmentId: string;
};

async function createItemReferenceCleanupFixture(): Promise<ItemReferenceCleanupFixture> {
  const story = await createStory();
  const interaction = (await createInteraction(story.id)).interactions[0];
  const character = await postApi(`/api/stories/${story.id}/characters`, { name: 'Mira' });
  const statDefinition = await postApi(`/api/stories/${story.id}/stat-definitions`, {
    name: 'Trust',
  });
  const characterId = responseStringAt(parseResponse(character), 'character', 'id');
  const statDefinitionId = responseStringAt(parseResponse(statDefinition), 'statDefinition', 'id');
  const stat = await postApi(`/api/stories/${story.id}/characters/${characterId}/stats`, {
    statDefinitionId,
    initialValue: 2,
  });
  const itemDefinition = await postApi(`/api/stories/${story.id}/item-definitions`, {
    name: 'Key',
    stats: [{ statDefinitionId, initialValue: 10 }],
  });
  const itemDefinitionId = responseStringAt(parseResponse(itemDefinition), 'itemDefinition', 'id');
  const item = await postApi(`/api/stories/${story.id}/characters/${characterId}/items`, {
    itemDefinitionId,
  });
  return {
    storyId: story.id,
    interactionId: interaction.id,
    triggerId: interaction.triggers[0].id,
    characterId,
    statId: responseStringAt(parseResponse(stat), 'stat', 'id'),
    itemDefinitionId,
    itemId: responseStringAt(parseResponse(item), 'item', 'id'),
    itemStatAssignmentId: responseStringAt(
      parseResponse(itemDefinition),
      'itemDefinition',
      'stats',
      0,
      'id',
    ),
  };
}

async function attachCleanupReferences(fixture: ItemReferenceCleanupFixture): Promise<void> {
  await patchApi(`/api/stories/${fixture.storyId}/interactions/${fixture.interactionId}`, {
    statEffects: [
      { statId: fixture.statId, operation: 'add', value: 1 },
      { itemId: fixture.itemId, statId: fixture.itemStatAssignmentId, operation: 'add', value: -1 },
    ],
    itemEffects: [{ itemId: fixture.itemId, operation: 'obtain' }],
  });
  await patchApi(
    `/api/stories/${fixture.storyId}/interactions/${fixture.interactionId}/triggers/${fixture.triggerId}`,
    {
      inputInteractionIds: [],
      conditions: [{ statId: fixture.statId, operator: 'gte', value: 2 }],
    },
  );
}

async function deleteCharacterStatAndVerifyCleanup(
  fixture: ItemReferenceCleanupFixture,
): Promise<void> {
  const withoutStat = await deleteApi(
    `/api/stories/${fixture.storyId}/characters/${fixture.characterId}/stats/${fixture.statId}`,
  );
  expect(parseResponse(withoutStat)).toMatchObject({
    characterId: fixture.characterId,
    statId: fixture.statId,
  });
  expect(parseResponse(withoutStat)).not.toHaveProperty('interactions');
  const afterStatDelete = await getApi(`/api/stories/${fixture.storyId}`);
  expect(responseObjectArrayAt(parseResponse(afterStatDelete), 'characters', 0, 'stats')).toEqual(
    [],
  );
  expect(
    responseObjectArrayAt(parseResponse(afterStatDelete), 'interactions', 0, 'statEffects'),
  ).toEqual([
    expect.objectContaining({
      itemId: fixture.itemId,
    }),
  ]);
  expect(
    triggerConditions(
      responseObjectAt(parseResponse(afterStatDelete), 'interactions', 0, 'triggers', 0),
    ),
  ).toEqual([]);
}

async function deleteItemAndVerifyEffectCleanup(
  fixture: ItemReferenceCleanupFixture,
): Promise<void> {
  const withoutItem = await deleteApi(
    `/api/stories/${fixture.storyId}/characters/${fixture.characterId}/items/${fixture.itemId}`,
  );
  expect(parseResponse(withoutItem)).toMatchObject({
    characterId: fixture.characterId,
    itemId: fixture.itemId,
  });
  expect(parseResponse(withoutItem)).not.toHaveProperty('interactions');
  const afterItemDelete = await getApi(`/api/stories/${fixture.storyId}`);
  expect(responseObjectArrayAt(parseResponse(afterItemDelete), 'characters', 0, 'items')).toEqual(
    [],
  );
  expect(
    responseObjectArrayAt(parseResponse(afterItemDelete), 'interactions', 0, 'itemEffects'),
  ).toEqual([]);
  expect(
    responseObjectArrayAt(parseResponse(afterItemDelete), 'interactions', 0, 'statEffects'),
  ).toEqual([]);
}

it('removes character stats and items with their exact-instance references', async () => {
  const fixture = await createItemReferenceCleanupFixture();
  await attachCleanupReferences(fixture);
  await deleteCharacterStatAndVerifyCleanup(fixture);
  await deleteItemAndVerifyEffectCleanup(fixture);
});
async function createCharacterStatAssignment(storyId: string): Promise<string> {
  const character = await postApi(`/api/stories/${storyId}/characters`, { name: 'Mira' });
  const definition = await postApi(`/api/stories/${storyId}/stat-definitions`, { name: 'Trust' });
  const stat = await postApi(
    `/api/stories/${storyId}/characters/${responseStringAt(parseResponse(character), 'character', 'id')}/stats`,
    {
      statDefinitionId: responseStringAt(parseResponse(definition), 'statDefinition', 'id'),
      initialValue: 0,
    },
  );
  return responseStringAt(parseResponse(stat), 'stat', 'id');
}

it('rejects foreign stat references and duplicate effects', async () => {
  const first = await createStory('First story');
  const target = (await createInteraction(first.id)).interactions[0];
  const localStatId = await createCharacterStatAssignment(first.id);
  const second = await createStory('Second story');
  const foreignStatId = await createCharacterStatAssignment(second.id);
  await patchApi(
    `/api/stories/${first.id}/interactions/${target.id}`,
    { statEffects: [{ statId: foreignStatId, operation: 'add', value: 1 }] },
    400,
  );
  await patchApi(
    `/api/stories/${first.id}/interactions/${target.id}`,
    {
      statEffects: [
        { statId: localStatId, operation: 'add', value: 1 },
        { statId: localStatId, operation: 'set', value: 2 },
      ],
    },
    400,
  );
});
it('rejects character references from another story', async () => {
  const first = await createStory('First story');
  const firstGraph = await createInteraction(first.id);
  const target = firstGraph.interactions[0];
  const second = await createStory('Second story');
  const foreignResponse = await postApi(
    `/api/stories/${second.id}/characters`,
    { name: 'Foreign character' },
    201,
  );
  const foreign = responseObjectAt(parseResponse(foreignResponse), 'character');
  await patchApi(
    `/api/stories/${first.id}/interactions/${target.id}`,
    { characterIds: [required(foreign, 'Expected this response value to be present.').id] },
    400,
  );
  await patchApi(
    `/api/stories/${first.id}/interactions/${target.id}/triggers/${target.triggers[0].id}`,
    {
      inputInteractionIds: [],
      conditions: [
        {
          characterId: required(foreign, 'Expected this response value to be present.').id,
          isPresent: true,
        },
      ],
    },
    400,
  );
});
