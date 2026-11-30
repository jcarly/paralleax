import {
  it,
  createStory,
  getApi,
  postApi,
  patchApi,
  deleteApi,
} from './stories.e2e.harness';
import {
  parseResponse,
  required,
  requiredString,
  responseObjectArrayAt,
  responseObjectAt,
  responseStringAt,
  type ApiJsonObject,
} from './test/api-json';

type ReusableItemFixture = { storyId: string; characterId: string; definitionId: string };

async function createReusableItemFixture(storyId: string): Promise<ReusableItemFixture> {
  const character = await postApi(`/api/stories/${storyId}/characters`, { name: 'Mira' });
  const characterId = responseStringAt(parseResponse(character), 'character', 'id');
  const statDefinition = await postApi(`/api/stories/${storyId}/stat-definitions`, {
    name: 'Durability',
  });
  const statDefinitionId = responseStringAt(parseResponse(statDefinition), 'statDefinition', 'id');
  const definitionResponse = await postApi(`/api/stories/${storyId}/item-definitions`, {
    name: 'Key',
    description: 'A brass key.',
    stats: [{ statDefinitionId, initialValue: 10 }],
  });
  const definition = responseObjectAt(parseResponse(definitionResponse), 'itemDefinition');
  expect(definition).toMatchObject({
    name: 'Key',
    description: 'A brass key.',
    stats: [{ statDefinitionId, initialValue: 10 }],
  });
  const updatedDefinition = await patchApi(
    `/api/stories/${storyId}/item-definitions/${requiredString(definition.id, 'The item definition id is missing.')}`,
    { name: 'Archive key' },
  );
  expect(responseStringAt(parseResponse(updatedDefinition), 'itemDefinition', 'name')).toBe(
    'Archive key',
  );
  return {
    storyId,
    characterId,
    definitionId: requiredString(definition.id, 'The item definition id is missing.'),
  };
}

async function createOwnedItemInstances(fixture: ReusableItemFixture): Promise<ApiJsonObject[]> {
  const path = `/api/stories/${fixture.storyId}/characters/${fixture.characterId}/items`;
  const first = await postApi(path, { itemDefinitionId: fixture.definitionId });
  const second = await postApi(path, { itemDefinitionId: fixture.definitionId });
  return [
    responseObjectAt(parseResponse(first), 'item'),
    responseObjectAt(parseResponse(second), 'item'),
  ];
}

async function expectForeignItemDefinitionRejected(fixture: ReusableItemFixture): Promise<void> {
  const otherStory = await createStory('Other story');
  const foreignDefinition = await postApi(`/api/stories/${otherStory.id}/item-definitions`, {
    name: 'Foreign key',
  });
  await postApi(
    `/api/stories/${fixture.storyId}/characters/${fixture.characterId}/items`,
    {
      itemDefinitionId: responseStringAt(parseResponse(foreignDefinition), 'itemDefinition', 'id'),
    },
    404,
  );
}

it('creates reusable item definitions and several owned instances of the same item', async () => {
  const story = await createStory();
  const fixture = await createReusableItemFixture(story.id);
  const [firstItem, secondItem] = await createOwnedItemInstances(fixture);
  expect(firstItem.itemDefinitionId).toBe(fixture.definitionId);
  expect(secondItem.itemDefinitionId).toBe(fixture.definitionId);
  expect(secondItem.id).not.toBe(firstItem.id);
  const loaded = await getApi(`/api/stories/${story.id}`);
  expect(
    responseObjectArrayAt(parseResponse(loaded), 'characters').find(
      ({ id }) => id === fixture.characterId,
    )?.items,
  ).toEqual([firstItem, secondItem]);
  await expectForeignItemDefinitionRejected(fixture);
});
type ItemSubtreeFixture = {
  storyId: string;
  miraId: string;
  lucId: string;
  backpackId: string;
  keyId: string;
};

async function createItemSubtreeFixture(): Promise<ItemSubtreeFixture> {
  const story = await createStory();
  const mira = await postApi(`/api/stories/${story.id}/characters`, { name: 'Mira' });
  const luc = await postApi(`/api/stories/${story.id}/characters`, { name: 'Luc' });
  const backpackDefinition = await postApi(`/api/stories/${story.id}/item-definitions`, {
    name: 'Backpack',
  });
  const keyDefinition = await postApi(`/api/stories/${story.id}/item-definitions`, { name: 'Key' });
  const miraId = responseStringAt(parseResponse(mira), 'character', 'id');
  const backpack = await postApi(`/api/stories/${story.id}/characters/${miraId}/items`, {
    itemDefinitionId: responseStringAt(parseResponse(backpackDefinition), 'itemDefinition', 'id'),
  });
  const key = await postApi(`/api/stories/${story.id}/characters/${miraId}/items`, {
    itemDefinitionId: responseStringAt(parseResponse(keyDefinition), 'itemDefinition', 'id'),
  });
  return {
    storyId: story.id,
    miraId,
    lucId: responseStringAt(parseResponse(luc), 'character', 'id'),
    backpackId: responseStringAt(parseResponse(backpack), 'item', 'id'),
    keyId: responseStringAt(parseResponse(key), 'item', 'id'),
  };
}

function itemsForCharacter(response: ApiJsonObject, characterId: string): ApiJsonObject[] {
  const character = required(
    responseObjectArrayAt(response, 'characters').find(({ id }) => id === characterId),
    'The character was missing from the item response.',
  );
  return responseObjectArrayAt(character, 'items');
}

async function nestKeyAndRejectInvalidItemTrees(fixture: ItemSubtreeFixture): Promise<void> {
  const nested = await patchApi(
    `/api/stories/${fixture.storyId}/items/${fixture.keyId}/placement`,
    {
      parentItemId: fixture.backpackId,
      relationshipType: 'contained',
      slotKey: 'main-compartment',
    },
  );
  const nestedKey = required(
    itemsForCharacter(parseResponse(nested), fixture.miraId).find(({ id }) => id === fixture.keyId),
    'The nested key was missing from the response.',
  );
  expect(nestedKey).toMatchObject({
    parentItemId: fixture.backpackId,
    relationshipType: 'contained',
    slotKey: 'main-compartment',
  });
  await patchApi(
    `/api/stories/${fixture.storyId}/items/${fixture.backpackId}/placement`,
    { parentItemId: fixture.keyId, relationshipType: 'contained' },
    400,
  );
  await deleteApi(
    `/api/stories/${fixture.storyId}/characters/${fixture.miraId}/items/${fixture.backpackId}`,
    400,
  );
}

async function transferItemSubtreeToCharacter(fixture: ItemSubtreeFixture): Promise<void> {
  const transferred = await patchApi(
    `/api/stories/${fixture.storyId}/items/${fixture.backpackId}/placement`,
    { characterId: fixture.lucId },
  );
  const response = parseResponse(transferred);
  expect(itemsForCharacter(response, fixture.miraId)).toEqual([]);
  expect(itemsForCharacter(response, fixture.lucId)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: fixture.backpackId }),
      expect.objectContaining({
        id: fixture.keyId,
        parentItemId: fixture.backpackId,
        relationshipType: 'contained',
      }),
    ]),
  );
}

async function transferItemSubtreeToLocation(fixture: ItemSubtreeFixture): Promise<void> {
  const park = await postApi(`/api/stories/${fixture.storyId}/locations`, { name: 'Park' });
  const parkId = responseStringAt(parseResponse(park), 'location', 'id');
  const placed = await patchApi(
    `/api/stories/${fixture.storyId}/items/${fixture.backpackId}/placement`,
    { locationId: parkId },
  );
  const response = parseResponse(placed);
  expect(itemsForCharacter(response, fixture.lucId)).toEqual([]);
  const parkItems = required(
    responseObjectArrayAt(response, 'locations').find(({ id }) => id === parkId),
    'The location was missing from the placement response.',
  );
  expect(responseObjectArrayAt(parkItems, 'items')).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: fixture.backpackId }),
      expect.objectContaining({
        id: fixture.keyId,
        parentItemId: fixture.backpackId,
      }),
    ]),
  );
}

it('moves item subtrees between characters and locations and rejects invalid trees', async () => {
  const fixture = await createItemSubtreeFixture();
  await nestKeyAndRejectInvalidItemTrees(fixture);
  await transferItemSubtreeToCharacter(fixture);
  await transferItemSubtreeToLocation(fixture);
});
