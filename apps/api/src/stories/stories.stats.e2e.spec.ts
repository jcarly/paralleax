import {
  it,
  createStory,
  createInteraction,
  postApi,
  patchApi,
  deleteApi,
} from './stories.e2e.harness';
import {
  parseResponse,
  required,
  requiredString,
  responseNumberAt,
  responseObjectArrayAt,
  responseObjectAt,
  responseStringAt,
  responseValueAt,
} from './test/api-json';

type TypedStatFixture = {
  storyId: string;
  rootId: string;
  childId: string;
  childTriggerId: string;
  definitionId: string;
  assignmentId: string;
};

async function createTypedStatFixture(): Promise<TypedStatFixture> {
  const story = await createStory();
  const root = (await createInteraction(story.id)).interactions[0];
  const withChild = await createInteraction(story.id, { parentId: root.id });
  const child = required(
    withChild.interactions.find(({ id }) => id !== root.id),
    'The child interaction was not returned.',
  );
  const withDefinition = await postApi(
    `/api/stories/${story.id}/stat-definitions`,
    { name: 'Score', valueType: 'number' },
    201,
  );
  const definition = responseObjectAt(parseResponse(withDefinition), 'statDefinition');
  expect(definition).not.toHaveProperty('key');
  const definitionId = requiredString(definition.id, 'The stat definition id is missing.');
  const withAssignment = await postApi(
    `/api/stories/${story.id}/stats`,
    {
      statDefinitionId: definitionId,
      ownerType: 'story',
      initialValue: 2,
    },
    201,
  );
  const assignment = responseObjectAt(parseResponse(withAssignment), 'stats', 0);
  return {
    storyId: story.id,
    rootId: root.id,
    childId: child.id,
    childTriggerId: child.triggers[0].id,
    definitionId,
    assignmentId: requiredString(assignment.id, 'The stat assignment id is missing.'),
  };
}

async function attachTypedStatEffectAndCondition(fixture: TypedStatFixture): Promise<void> {
  await patchApi(`/api/stories/${fixture.storyId}/interactions/${fixture.rootId}`, {
    statEffects: [{ statId: fixture.assignmentId, operation: 'add', value: 3 }],
  });
  await patchApi(
    `/api/stories/${fixture.storyId}/interactions/${fixture.childId}/triggers/${fixture.childTriggerId}`,
    { conditions: [{ statId: fixture.assignmentId, operator: 'gte', value: 5 }] },
  );
}

async function rejectAndDeleteTypedStat(fixture: TypedStatFixture): Promise<void> {
  await postApi(
    `/api/stories/${fixture.storyId}/stats`,
    { statDefinitionId: fixture.definitionId, ownerType: 'story', initialValue: 9 },
    400,
  );
  await patchApi(
    `/api/stories/${fixture.storyId}/interactions/${fixture.rootId}`,
    { statEffects: [{ statId: fixture.assignmentId, operation: 'set', value: false }] },
    400,
  );
  const deleted = await deleteApi(`/api/stories/${fixture.storyId}/stats/${fixture.assignmentId}`);
  expect(responseObjectArrayAt(parseResponse(deleted), 'interactions')).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: fixture.rootId, statEffects: [] }),
      expect.objectContaining({
        id: fixture.childId,
        triggers: [
          expect.objectContaining({
            conditionGroups: [expect.objectContaining({ conditions: [] })],
          }),
        ],
      }),
    ]),
  );
}

it('creates typed stats, attaches them, and replays effects and conditions', async () => {
  const fixture = await createTypedStatFixture();
  await attachTypedStatEffectAndCondition(fixture);
  const progress = await patchApi(`/api/stories/${fixture.storyId}/progress`, {
    journeyInteractionIds: [fixture.rootId],
  });
  const progressState = responseObjectAt(parseResponse(progress), 'state');
  expect(
    typeof required(progressState, 'Expected this response value to be present.').randomSeed,
  ).toBe('string');
  expect(
    required(progressState, 'Expected this response value to be present.').stepStartedAt,
  ).toEqual(expect.arrayContaining([expect.any(String)]));
  expect(progressState).toMatchObject({
    version: 4,
    statValues: {
      [fixture.assignmentId]: 5,
    },
  });
  await rejectAndDeleteTypedStat(fixture);
});
type CharacterStatFixture = {
  storyId: string;
  characterId: string;
  definitionId: string;
  interactionId: string;
  triggerId: string;
};

async function createCharacterStatFixture(): Promise<CharacterStatFixture> {
  const story = await createStory();
  const interaction = (await createInteraction(story.id)).interactions[0];
  const character = await postApi(`/api/stories/${story.id}/characters`, { name: 'Mira' });
  const definition = await postApi(`/api/stories/${story.id}/stat-definitions`, { name: 'Trust' });
  return {
    storyId: story.id,
    characterId: responseStringAt(parseResponse(character), 'character', 'id'),
    definitionId: responseStringAt(parseResponse(definition), 'statDefinition', 'id'),
    interactionId: interaction.id,
    triggerId: interaction.triggers[0].id,
  };
}

async function expectCharacterStatChangeRateValidation(
  fixture: CharacterStatFixture,
): Promise<void> {
  const changedDefinition = await patchApi(
    `/api/stories/${fixture.storyId}/stat-definitions/${fixture.definitionId}`,
    { changePerHour: -1.5 },
  );
  expect(
    responseNumberAt(parseResponse(changedDefinition), 'statDefinition', 'changePerHour'),
  ).toBe(-1.5);
  await patchApi(
    `/api/stories/${fixture.storyId}/stat-definitions/${fixture.definitionId}`,
    { changePerHour: 'fast' },
    400,
  );
}

async function createAndUpdateCharacterStat(fixture: CharacterStatFixture): Promise<string> {
  const created = await postApi(
    `/api/stories/${fixture.storyId}/characters/${fixture.characterId}/stats`,
    { statDefinitionId: fixture.definitionId, initialValue: 2 },
  );
  const stat = responseObjectAt(parseResponse(created), 'stat');
  expect(stat).toMatchObject({ statDefinitionId: fixture.definitionId, initialValue: 2 });
  const statId = responseStringAt(parseResponse(created), 'stat', 'id');
  const updated = await patchApi(
    `/api/stories/${fixture.storyId}/characters/${fixture.characterId}/stats/${statId}`,
    { initialValue: 3 },
  );
  expect(responseValueAt(parseResponse(updated), 'stat', 'initialValue')).toBe(3);
  return statId;
}

async function attachCharacterStatEffects(
  fixture: CharacterStatFixture,
  statId: string,
): Promise<void> {
  const withEffect = await patchApi(
    `/api/stories/${fixture.storyId}/interactions/${fixture.interactionId}`,
    { statEffects: [{ statId, operation: 'add', value: 1 }] },
  );
  expect(responseObjectArrayAt(parseResponse(withEffect), 'interaction', 'statEffects')).toEqual([
    { statId, operation: 'add', value: 1 },
  ]);
  const conditioned = await patchApi(
    `/api/stories/${fixture.storyId}/interactions/${fixture.interactionId}/triggers/${fixture.triggerId}`,
    { inputInteractionIds: [], conditions: [{ statId, operator: 'gte', value: 4 }] },
  );
  expect(
    responseObjectArrayAt(
      parseResponse(conditioned),
      'trigger',
      'conditionGroups',
      0,
      'conditions',
    ),
  ).toEqual([{ statId, operator: 'gte', value: 4 }]);
}

it('creates and updates character stats, then uses them in effects and conditions', async () => {
  const fixture = await createCharacterStatFixture();
  await expectCharacterStatChangeRateValidation(fixture);
  const statId = await createAndUpdateCharacterStat(fixture);
  await attachCharacterStatEffects(fixture, statId);
});
