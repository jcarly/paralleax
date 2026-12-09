import { expect, test, type Page } from '@playwright/test';
import { requireValue } from '../../src/test/assertions';
import {
  expectSuccessful,
  parseCharacterMutationResponse,
  parseInteractionMutationResponse,
  parseItemDefinitionMutationResponse,
  parseReaderProgress,
  parseReaderProgressResponse,
  parseStatDefinitionMutationResponse,
  parseStoryResponse,
  parseTriggerMutationResponse,
  registerAndCreateStory,
  requestApiJson,
  waitForApiResponse,
} from './realStackTestHarness';

interface RuntimeAssets {
  characterId: string;
  courageId: string;
  durabilityId: string;
  itemDefinitionId: string;
}

interface RuntimePaths {
  openingId: string;
  timedPathId: string;
  randomPathId: string;
  timedTriggerId: string;
  randomTriggerId: string;
}

interface ReaderTimerSnapshot {
  timerBeforeReload: number;
  randomOptionCount: number;
}

interface ReloadedRuntimeContext {
  storyId: string;
  assets: RuntimeAssets;
  saved: SavedProgress;
  snapshot: ReaderTimerSnapshot;
}

type SavedProgress = ReturnType<typeof parseReaderProgress>;

async function createRuntimeAssets(page: Page, storyId: string): Promise<RuntimeAssets> {
  await requestApiJson(page, 'PATCH', `/api/stories/${storyId}`, {
    parse: parseStoryResponse,
    data: { startDateTime: '2026-07-27T09:00' },
  });
  const { character } = await requestApiJson(page, 'POST', `/api/stories/${storyId}/characters`, {
    parse: parseCharacterMutationResponse,
    data: { name: 'Mira', isPlayable: true },
  });
  const { statDefinition: courageDefinition } = await requestApiJson(
    page,
    'POST',
    `/api/stories/${storyId}/stat-definitions`,
    {
      parse: parseStatDefinitionMutationResponse,
      data: { name: 'Courage', valueType: 'number', changePerHour: 1 },
    },
  );
  const storyWithCourage = await requestApiJson(page, 'POST', `/api/stories/${storyId}/stats`, {
    parse: parseStoryResponse,
    data: { statDefinitionId: courageDefinition.id, ownerType: 'story', initialValue: 2 },
  });
  const courage = requireValue(
    storyWithCourage.stats?.find(
      ({ statDefinitionId }) => statDefinitionId === courageDefinition.id,
    ),
    'courage stat',
  );
  const item = await createRuntimeItem(page, storyId);

  return {
    characterId: character.id,
    courageId: courage.id,
    ...item,
  };
}

async function createRuntimeItem(page: Page, storyId: string) {
  const { statDefinition: durabilityDefinition } = await requestApiJson(
    page,
    'POST',
    `/api/stories/${storyId}/stat-definitions`,
    {
      parse: parseStatDefinitionMutationResponse,
      data: { name: 'Durability', valueType: 'number' },
    },
  );
  const { itemDefinition } = await requestApiJson(
    page,
    'POST',
    `/api/stories/${storyId}/item-definitions`,
    {
      parse: parseItemDefinitionMutationResponse,
      data: {
        name: 'Key',
        stats: [{ statDefinitionId: durabilityDefinition.id, initialValue: 10 }],
      },
    },
  );
  const durability = requireValue(itemDefinition.stats?.[0], 'durability stat');

  return {
    durabilityId: durability.id,
    itemDefinitionId: itemDefinition.id,
  };
}

async function createRuntimePaths(page: Page, storyId: string): Promise<RuntimePaths> {
  const initialStory = await requestApiJson(page, 'GET', `/api/stories/${storyId}`, {
    parse: parseStoryResponse,
  });
  const opening = requireValue(
    initialStory.interactions.find(({ triggers }) =>
      triggers.some(({ inputInteractionIds }) => inputInteractionIds.length === 0),
    ),
    'opening Interaction',
  );
  const timedPath = requireValue(
    initialStory.interactions.find(({ triggers }) =>
      triggers.some(({ inputInteractionIds }) => inputInteractionIds.includes(opening.id)),
    ),
    'seeded child Interaction',
  );
  const { interaction: randomPath } = await requestApiJson(
    page,
    'POST',
    `/api/stories/${storyId}/interactions`,
    { parse: parseInteractionMutationResponse, data: { parentId: opening.id } },
  );

  return {
    openingId: opening.id,
    timedPathId: timedPath.id,
    randomPathId: randomPath.id,
    timedTriggerId: requireValue(timedPath.triggers[0]?.id, 'timed Trigger id'),
    randomTriggerId: requireValue(randomPath.triggers[0]?.id, 'random Trigger id'),
  };
}

async function configureInteractionPaths(
  page: Page,
  storyId: string,
  assets: RuntimeAssets,
  paths: RuntimePaths,
) {
  await requestApiJson(page, 'PATCH', `/api/stories/${storyId}/interactions/${paths.openingId}`, {
    parse: parseInteractionMutationResponse,
    data: {
      title: 'Opening',
      body: '<p>Courage: {{story.Courage}}</p>',
      characterIds: [assets.characterId],
      durationMinutes: 60,
      statEffects: [{ statId: assets.courageId, operation: 'add', value: 3 }],
      itemEffects: [
        {
          itemDefinitionId: assets.itemDefinitionId,
          characterId: assets.characterId,
          operation: 'obtain',
        },
      ],
    },
  });
  await requestApiJson(page, 'PATCH', `/api/stories/${storyId}/interactions/${paths.timedPathId}`, {
    parse: parseInteractionMutationResponse,
    data: { title: 'Timed passage', body: 'The timer is still running.' },
  });
  await requestApiJson(
    page,
    'PATCH',
    `/api/stories/${storyId}/interactions/${paths.randomPathId}`,
    {
      parse: parseInteractionMutationResponse,
      data: { title: 'Random passage', body: 'The seeded roll succeeded.' },
    },
  );
}

async function configureRuntimeTriggers(page: Page, storyId: string, paths: RuntimePaths) {
  await requestApiJson(
    page,
    'PATCH',
    `/api/stories/${storyId}/interactions/${paths.timedPathId}/triggers/${paths.timedTriggerId}`,
    {
      parse: parseTriggerMutationResponse,
      data: { appearanceProbability: 100, timerSeconds: 600 },
    },
  );
  await requestApiJson(
    page,
    'PATCH',
    `/api/stories/${storyId}/interactions/${paths.randomPathId}/triggers/${paths.randomTriggerId}`,
    { parse: parseTriggerMutationResponse, data: { appearanceProbability: 50 } },
  );
}

async function saveReaderProgress(page: Page, storyId: string): Promise<SavedProgress> {
  await page.goto(`/stories/${storyId}/play`);
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeVisible();
  const progressSave = waitForApiResponse(
    page,
    'PATCH',
    new RegExp(`/api/stories/${storyId}/progress$`),
  );
  await page.getByRole('button', { name: 'Mira' }).click();
  const response = await expectSuccessful(progressSave);
  const payload: unknown = await response.json();
  return parseReaderProgress(payload);
}

function expectSavedRuntimeState(saved: SavedProgress, assets: RuntimeAssets) {
  expect(saved.state.statValues[assets.courageId]).toBe(6);
  expect(saved.state.currentDateTime).toBe('2026-07-27T10:00');
  expect(saved.state.ownedItemIds).toHaveLength(1);
  expect(saved.state.randomSeed).toEqual(expect.any(String));
  expect(saved.state.stepStartedAt).toHaveLength(2);
  expect(
    Object.values(saved.state.itemStatValues ?? {}).some(
      (values) => values[assets.durabilityId] === 10,
    ),
  ).toBe(true);
}

async function expectReaderPresentation(page: Page): Promise<ReaderTimerSnapshot> {
  await expect(page.getByRole('heading', { name: 'Opening' })).toBeVisible();
  await expect(page.locator('[data-stat-value]').filter({ hasText: /^6$/ })).toBeVisible();
  await expect(page.getByText('2026-07-27 10:00')).toBeVisible();
  const inventory = page.getByRole('complementary', { name: 'Played character' });
  await expect(inventory).toContainText('Key');
  await expect(inventory).toContainText('Durability: 10');

  await expect(page.getByRole('button', { name: 'Timed passage' })).toBeVisible();
  const timer = page.getByRole('progressbar', { name: 'Time remaining for this option' });
  await expect(timer).toHaveAttribute('aria-valuemax', '600');
  return {
    timerBeforeReload: Number(await timer.getAttribute('aria-valuenow')),
    randomOptionCount: await page.getByRole('button', { name: 'Random passage' }).count(),
  };
}

async function expectReloadedRuntime(page: Page, context: ReloadedRuntimeContext) {
  const { storyId, assets, saved, snapshot } = context;
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Opening' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Played character' })).toContainText('Key');
  await expect(page.locator('[data-stat-value]').filter({ hasText: /^6$/ })).toBeVisible();
  await expect(page.getByText('2026-07-27 10:00')).toBeVisible();
  const timer = page.getByRole('progressbar', { name: 'Time remaining for this option' });
  await expect(timer).toBeVisible();
  const timerAfterReload = Number(await timer.getAttribute('aria-valuenow'));
  expect(timerAfterReload).toBeGreaterThan(0);
  expect(timerAfterReload).toBeLessThanOrEqual(snapshot.timerBeforeReload);
  await expect(page.getByRole('button', { name: 'Random passage' })).toHaveCount(
    snapshot.randomOptionCount,
  );

  const reloaded = await requestApiJson(page, 'GET', `/api/stories/${storyId}/progress`, {
    parse: parseReaderProgressResponse,
  });
  expect(reloaded.progress.state.randomSeed).toBe(saved.state.randomSeed);
  expect(reloaded.progress.state.stepStartedAt).toEqual(saved.state.stepStartedAt);
  expect(reloaded.progress.state.statValues[assets.courageId]).toBe(6);
  expect(reloaded.progress.state.ownedItemIds).toEqual(saved.state.ownedItemIds);
}

test('a reader save reconstructs variables, inventory, time, probability, and timers', async ({
  page,
}) => {
  test.setTimeout(420_000);
  const { storyId } = await registerAndCreateStory(page, 'Runtime state');
  await page.goto('about:blank');
  const assets = await createRuntimeAssets(page, storyId);
  const paths = await createRuntimePaths(page, storyId);
  await configureInteractionPaths(page, storyId, assets, paths);
  await configureRuntimeTriggers(page, storyId, paths);
  const saved = await saveReaderProgress(page, storyId);
  expectSavedRuntimeState(saved, assets);
  const snapshot = await expectReaderPresentation(page);
  await expectReloadedRuntime(page, { storyId, assets, saved, snapshot });
});
