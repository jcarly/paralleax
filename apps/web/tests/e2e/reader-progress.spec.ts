import { expect, test, type Page } from '@playwright/test';

import type { ReaderProgressState, Story } from '@paralleax/shared';
import { mockAuthenticatedUser, mockRuntimeStory } from './editorTestHarness';
import { parseSaveReaderProgressInput } from './readerProgressTestSupport';

test('resumes and updates authenticated reader progress', async ({ page }) => {
  const story = readerStoryFixture();
  const savedState = readerProgressFixture();
  const savedInputs: Array<ReturnType<typeof parseSaveReaderProgressInput>> = [];

  await mockSignedInReader(page);
  await page.route('**/api/stories/story-1/progress', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        json: { progress: { state: savedState, updatedAt: '2026-07-27T09:15:00.000Z' } },
      });
      return;
    }
    expect(route.request().method()).toBe('PATCH');
    const input = parseSaveReaderProgressInput(route.request().postDataJSON());
    savedInputs.push(input);
    await route.fulfill({
      json: {
        state: {
          ...savedState,
          version: 4,
          journeyInteractionIds: input.journeyInteractionIds,
          currentInteractionId: input.journeyInteractionIds.at(-1) ?? null,
          visitedInteractionIds: input.journeyInteractionIds,
          randomSeed: input.randomSeed,
          stepStartedAt: input.stepStartedAt,
        },
        updatedAt: '2026-07-27T09:45:00.000Z',
      },
    });
  });
  await mockRuntimeStory(page, story);

  await page.goto('/stories/story-1/play');

  await expect(page.getByRole('heading', { name: 'Start' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('2026-07-27 09:15')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Continue' })).toBeVisible();
  await expect.poll(() => savedInputs.at(-1)?.journeyInteractionIds).toEqual(['start', 'next']);
  assertSavedProgress(savedInputs.at(-1), ['start', 'next'], 3);
  await expect(page.getByText('Progress saved')).toBeVisible();
});

test('keeps hidden conditional content out of Reader condition and save labels', async ({
  page,
}) => {
  const story = readerStoryWithHiddenContent();
  await mockSignedInReader(page);
  await mockReaderProgressAndSaveList(page);
  await mockRuntimeStory(page, story);

  await page.goto('/stories/story-1/play');
  await assertReaderHidesConditionalContent(page);
});

function readerStoryWithHiddenContent() {
  const story = readerStoryFixture();
  story.interactions[0].title = '';
  story.interactions[0].body =
    '<p>Visible setup.</p><p><span data-conditional-text-block="start-secret">Hidden save clue.</span></p>';
  story.interactions[0].conditionalTextBlocks = [
    { id: 'start-secret', conditions: [{ interactionId: 'secret', hasBeenVisited: true }] },
  ];
  story.interactions[1].triggers[0].conditions = [
    { interactionId: 'secret', hasBeenVisited: false },
  ];
  story.interactions.push({
    id: 'secret',
    title: '',
    body: '<p><span data-conditional-text-block="secret-clue">Vault phrase.</span></p>',
    conditionalTextBlocks: [
      { id: 'secret-clue', conditions: [{ interactionId: 'next', hasBeenVisited: true }] },
    ],
    position: { x: 0, y: 280 },
    triggers: [{ id: 'trigger-secret', inputInteractionIds: ['next'], conditions: [] }],
  });
  return story;
}

async function mockReaderProgressAndSaveList(page: Page) {
  await page.route('**/api/stories/story-1/progress', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { progress: null } });
      return;
    }
    const input = parseSaveReaderProgressInput(route.request().postDataJSON());
    await route.fulfill({
      json: {
        state: {
          ...readerProgressFixture(),
          version: 4,
          journeyInteractionIds: input.journeyInteractionIds,
          currentInteractionId: input.journeyInteractionIds.at(-1) ?? null,
          visitedInteractionIds: input.journeyInteractionIds,
          randomSeed: input.randomSeed,
          stepStartedAt: input.stepStartedAt,
        },
        updatedAt: '2026-07-27T09:45:00.000Z',
      },
    });
  });
  await page.route('**/api/stories/story-1/progress/saves', (route) =>
    route.fulfill({
      json: [
        {
          id: 'save-1',
          kind: 'manual',
          name: 'Checkpoint',
          currentInteractionId: 'start',
          journeyLength: 1,
          createdAt: '2026-07-27T09:15:00.000Z',
          updatedAt: '2026-07-27T09:15:00.000Z',
        },
      ],
    }),
  );
}

async function assertReaderHidesConditionalContent(page: Page) {
  await expect(page.locator('.story-body')).toBeVisible();
  await expect(page.locator('.story-body')).toContainText('Visible setup.');
  await expect(page.locator('.story-body')).not.toContainText('Hidden save clue.');
  await expect(page.locator('.story-body')).not.toContainText('Vault phrase.');
  const continueChoice = page.getByRole('button', { name: 'Continue' });
  await expect(continueChoice).toBeVisible();
  const conditionHint = await continueChoice.getAttribute('title');
  expect(conditionHint).toContain('Untitled');
  expect(conditionHint).not.toContain('Vault phrase.');

  await page.locator('.player-top .player-toolbar-button').first().click();
  const saveDialog = page.getByRole('dialog');
  await expect(saveDialog).toBeVisible();
  const saveRow = page.locator('.reader-save-list article').filter({ hasText: 'Checkpoint' });
  await expect(saveRow).toContainText('Untitled');
  await expect(saveRow).not.toContainText('Hidden save clue.');
}

test('passes through an empty unique-output Interaction in Reader mode', async ({ page }) => {
  const story = readerStoryFixture();
  story.interactions[1].body = '<p><br></p>';
  story.interactions[1].durationMinutes = 30;
  story.interactions[1].locationId = 'harbor';
  story.locations = [{ id: 'harbor', name: 'Harbor', description: '' }];
  story.interactions.push({
    id: 'finish',
    title: 'Finish',
    body: 'The story is complete.',
    position: { x: 0, y: 280 },
    triggers: [{ id: 'trigger-finish', inputInteractionIds: ['next'], conditions: [] }],
  });
  const savedInputs: Array<{ journeyInteractionIds: string[] }> = [];

  await mockSignedInReader(page);
  await page.route('**/api/stories/story-1/progress', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { progress: null } });
      return;
    }
    const input = parseSaveReaderProgressInput(route.request().postDataJSON());
    savedInputs.push(input);
    await route.fulfill({
      json: {
        state: {
          ...readerProgressFixture(),
          version: 4,
          journeyInteractionIds: input.journeyInteractionIds,
          currentInteractionId: input.journeyInteractionIds.at(-1) ?? null,
          visitedInteractionIds: input.journeyInteractionIds,
          ownedItemIds: input.ownedItemIds,
          randomSeed: input.randomSeed,
          stepStartedAt: input.stepStartedAt,
        },
        updatedAt: '2026-07-27T09:45:00.000Z',
      },
    });
  });
  await mockRuntimeStory(page, story);

  await page.goto('/stories/story-1/play');
  await expect(page.getByRole('heading', { name: 'Start' })).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Finish' })).toBeVisible();
  await expect(page.getByText('Harbor')).toBeVisible();
  await expect(page.getByText('2026-07-27 09:45')).toBeVisible();
  await expect
    .poll(() => savedInputs.at(-1)?.journeyInteractionIds)
    .toEqual(['start', 'next', 'finish']);
});

test('retries a temporary reader bootstrap failure without reloading the browser', async ({
  page,
}) => {
  const story = readerStoryFixture();
  await mockSignedInReader(page);
  await page.route('**/api/stories/story-1/progress', (route) =>
    route.fulfill({ json: { progress: null } }),
  );
  let bootstrapRequests = 0;
  let bootstrapUnavailable = true;
  await mockRuntimeStory(page, story, {
    bootstrapFailure: () => {
      bootstrapRequests += 1;
      return bootstrapUnavailable
        ? { status: 503, message: 'Temporary runtime failure' }
        : undefined;
    },
  });

  await page.goto('/stories/story-1/play');

  await expect(page.getByRole('alert')).toHaveText('The story could not be loaded.');
  const failedBootstrapRequests = bootstrapRequests;
  bootstrapUnavailable = false;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('heading', { name: 'Start' })).toBeVisible();
  expect(bootstrapRequests).toBeGreaterThan(failedBootstrapRequests);
});

test('automatically enters one available interaction and keeps the reader open during autosave', async ({
  page,
}) => {
  const story = readerStoryFixture();
  const savedState = readerProgressFixture();
  let markSaveStarted = () => {};
  const saveStarted = new Promise<void>((resolve) => {
    markSaveStarted = resolve;
  });
  let releaseSave = () => {};
  const saveRelease = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  let savedJourneyInteractionIds: string[] = [];
  await mockSignedInReader(page);
  await mockPausedReaderProgressSave(page, savedState, saveRelease, (journeyInteractionIds) => {
    savedJourneyInteractionIds = journeyInteractionIds;
    markSaveStarted();
  });
  await mockRuntimeStory(page, story);

  await page.goto('/stories/story-1/play');
  await saveStarted;
  expect(savedJourneyInteractionIds).toEqual(['start']);
  await expect(page.getByRole('heading', { name: 'Start' })).toBeVisible();

  await page.getByRole('link', { name: 'Stories', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Unsaved changes' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay on this page' }).click();

  await expect(page).toHaveURL('/stories/story-1/play');
  await expect(page.getByRole('heading', { name: 'Start' })).toBeVisible();

  releaseSave();
  await expect(page.getByText('Progress saved')).toBeVisible();
});

async function mockPausedReaderProgressSave(
  page: Page,
  savedState: ReaderProgressState,
  saveRelease: Promise<void>,
  onSaveStarted: (journeyInteractionIds: string[]) => void,
) {
  await page.route('**/api/stories/story-1/progress', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { progress: null } });
      return;
    }
    const input = parseSaveReaderProgressInput(route.request().postDataJSON());
    onSaveStarted(input.journeyInteractionIds);
    await saveRelease;
    await route.fulfill({
      json: {
        state: {
          ...savedState,
          version: 4,
          journeyInteractionIds: input.journeyInteractionIds,
          currentInteractionId: input.journeyInteractionIds.at(-1) ?? null,
          visitedInteractionIds: input.journeyInteractionIds,
          ownedItemIds: input.ownedItemIds,
          randomSeed: input.randomSeed,
          stepStartedAt: input.stepStartedAt,
        },
        updatedAt: '2026-07-27T09:16:00.000Z',
      },
    });
  });
}

function assertSavedProgress(
  input: ReturnType<typeof parseSaveReaderProgressInput> | undefined,
  journeyInteractionIds: string[],
  stepCount: number,
) {
  expect(input).toMatchObject({ journeyInteractionIds, ownedItemIds: [] });
  expect(typeof input?.randomSeed).toBe('string');
  expect(input?.stepStartedAt).toHaveLength(stepCount);
  expect(input?.stepStartedAt.every((value) => Number.isFinite(Date.parse(value)))).toBe(true);
}

async function mockSignedInReader(page: Page) {
  await mockAuthenticatedUser(page, {
    id: 'user-1',
    email: 'reader@example.com',
    displayName: 'Reader',
    role: 'user',
    createdAt: '2026-07-27T08:00:00.000Z',
  });
}

function readerStoryFixture(): Story {
  return {
    id: 'story-1',
    title: 'Saved journey',
    startDateTime: '2026-07-27T09:00',
    createdAt: '2026-07-27T08:00:00.000Z',
    updatedAt: '2026-07-27T08:00:00.000Z',
    interactions: [
      {
        id: 'start',
        title: 'Start',
        body: 'The beginning.',
        position: { x: 0, y: 0 },
        durationMinutes: 15,
        triggers: [{ id: 'trigger-start', inputInteractionIds: [], conditions: [] }],
      },
      {
        id: 'next',
        title: 'Continue',
        body: 'The next scene.',
        position: { x: 0, y: 140 },
        durationMinutes: 30,
        triggers: [{ id: 'trigger-next', inputInteractionIds: ['start'], conditions: [] }],
      },
    ],
  };
}

function readerProgressFixture(): ReaderProgressState {
  return {
    version: 1,
    journeyInteractionIds: ['start'],
    currentInteractionId: 'start',
    visitedInteractionIds: ['start'],
    currentDateTime: '2026-07-27T09:15',
    currentLocationId: null,
    statValues: {},
    ownedItemIds: [],
  };
}
