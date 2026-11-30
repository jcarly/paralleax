import { expect, test, type Page } from '@playwright/test';
import { z } from 'zod';
import type { ReaderProgressState } from '@paralleax/shared';
import {
  cloneStory,
  mockRuntimeStory,
  openInteractionTitleEditor,
  paginated,
  prepareEditorPage,
} from './editorTestHarness';

const simulationProgressPayloadSchema = z
  .object({
    journeyInteractionIds: z.array(z.string()),
    ownedItemIds: z.array(z.string()).optional(),
    randomSeed: z.string().optional(),
    stepStartedAt: z.array(z.string()).optional(),
  })
  .strict();

test('guards browser Back while an editor save is in flight', async ({ page }) => {
  await prepareEditorPage(page);
  await page.route('**/api/stories?**', (route) =>
    route.fulfill({
      json: paginated([
        {
          id: 'story-1',
          title: 'Test story',
          interactionCount: 1,
          createdAt: '2026-07-14T08:00:00.000Z',
          updatedAt: '2026-07-14T08:00:00.000Z',
          capabilities: { canRead: true, canEdit: true, canManage: true, canComment: false },
        },
      ]),
    }),
  );
  let releaseSave = () => {};
  const saveRelease = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  const updated = cloneStory();
  updated.interactions[0].title = 'Pending title';
  await page.route('**/api/stories/story-1/interactions/interaction-1', async (route) => {
    await saveRelease;
    await route.fulfill({ json: updated });
  });

  await page.goto('/');
  await page.getByRole('link', { name: /Edit/ }).click();
  await page.getByTestId('interaction-node').filter({ hasText: 'Original title' }).click();
  const title = await openInteractionTitleEditor(page, 'Original title');
  await title.fill('Pending title');
  await title.blur();
  await expect(page.getByRole('status', { name: 'Saving…' })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Unsaved changes' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay on this page' }).click();
  await expect(page).toHaveURL('/stories/story-1/edit');
  await expect(
    page.getByRole('button', { name: 'Title: Pending title', exact: true }),
  ).toBeVisible();

  await page.goBack();
  await page.getByRole('button', { name: 'Leave page' }).click();
  await expect(page).toHaveURL('/');
  await page.goForward();
  await expect(page).toHaveURL('/stories/story-1/edit');
  releaseSave();
});

test('guards browser Forward while an editor save is in flight', async ({ page }) => {
  await prepareEditorPage(page);
  await page.route('**/api/stories?**', (route) => route.fulfill({ json: paginated([]) }));
  let releaseSave = () => {};
  const saveRelease = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  const updated = cloneStory();
  updated.interactions[0].title = 'Forward pending';
  await page.route('**/api/stories/story-1/interactions/interaction-1', async (route) => {
    await saveRelease;
    await route.fulfill({ json: updated });
  });

  await page.goto('/stories/story-1/edit');
  await page.getByRole('link', { name: 'Stories', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goBack();
  await expect(page).toHaveURL('/stories/story-1/edit');
  await page.getByTestId('interaction-node').filter({ hasText: 'Original title' }).click();
  const title = await openInteractionTitleEditor(page, 'Original title');
  await title.fill('Forward pending');
  await title.blur();
  await expect(page.getByRole('status', { name: 'Saving…' })).toBeVisible();

  await page.goForward();
  await expect(page.getByRole('dialog', { name: 'Unsaved changes' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay on this page' }).click();
  await expect(page).toHaveURL('/stories/story-1/edit');
  releaseSave();
  await expect(
    page.getByRole('status', { name: 'Changes saved and live updates connected' }),
  ).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL('/');
});

test('guards a failed editor save and allows navigation after a successful retry', async ({
  page,
}) => {
  await prepareEditorPage(page);
  await page.route('**/api/stories?**', (route) => route.fulfill({ json: paginated([]) }));
  const updated = cloneStory();
  updated.interactions[0].title = 'Saved title';
  let attempts = 0;
  await page.route('**/api/stories/story-1/interactions/interaction-1', async (route) => {
    attempts += 1;
    await route.fulfill(
      attempts === 1 ? { status: 503, json: { message: 'Unavailable' } } : { json: updated },
    );
  });

  await page.goto('/stories/story-1/edit');
  await page.getByRole('link', { name: 'Stories', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goBack();
  await expect(page).toHaveURL('/stories/story-1/edit');
  await page.getByTestId('interaction-node').filter({ hasText: 'Original title' }).click();
  const title = await openInteractionTitleEditor(page, 'Original title');
  await title.fill('Retried title');
  await title.blur();
  await expect(page.getByRole('status', { name: 'Save failed' })).toBeVisible();

  await page.getByRole('link', { name: 'Stories', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Unsaved changes' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay on this page' }).click();
  await expect(page).toHaveURL('/stories/story-1/edit');
  await page.goForward();
  await expect(page.getByRole('dialog', { name: 'Unsaved changes' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay on this page' }).click();
  await expect(page.locator('#root')).not.toHaveAttribute('inert');
  const retryTitle = await openInteractionTitleEditor(page, 'Retried title');
  await retryTitle.fill('Saved title');
  await retryTitle.blur();
  await expect.poll(() => attempts).toBe(2);
  await expect(
    page.getByRole('status', { name: 'Changes saved and live updates connected' }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('interaction-node')).toBeVisible();
  await page.getByRole('link', { name: 'Stories', exact: true }).click();
  await expect(page).toHaveURL('/');
});

test('guards Simulation edits and clears the guard after saving', async ({ page }) => {
  await prepareEditorPage(page);
  let runtimeStory = cloneStory();
  await mockRuntimeStory(page, () => runtimeStory);
  await page.route('**/api/stories?**', (route) => route.fulfill({ json: paginated([]) }));
  await mockSimulationProgress(page);
  let releaseSave = () => {};
  const saveRelease = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  const updated = cloneStory();
  updated.interactions[0].title = 'Edited in Simulation';
  updated.revision = 2;
  await page.route('**/api/stories/story-1/interactions/interaction-1', async (route) => {
    await saveRelease;
    runtimeStory = updated;
    await route.fulfill({
      json: { interaction: updated.interactions[0], revision: 2, updatedAt: updated.updatedAt },
    });
  });

  await page.goto('/stories/story-1/play?mode=simulation&startInteractionId=interaction-1');
  const title = page.getByLabel('Current interaction title');
  await expect(title).toHaveValue('Original title');
  await title.fill('Edited in Simulation');
  await title.blur();
  await expect(page.getByRole('status', { name: 'Saving…' })).toBeVisible();
  await page.getByRole('link', { name: 'Stories', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Unsaved changes' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay on this page' }).click();
  await expect(page).toHaveURL(/mode=simulation/);
  releaseSave();
  await expect(
    page.getByRole('status', { name: 'Changes saved and live updates connected' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Stories', exact: true }).click();
  await expect(page).toHaveURL('/');
});

async function mockSimulationProgress(page: Page) {
  await page.route('**/api/stories/story-1/progress/simulation', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({ json: { progress: null } });
      return;
    }
    const payload = simulationProgressPayloadSchema.parse(route.request().postDataJSON());
    const state: ReaderProgressState = {
      version: 4,
      ...payload,
      currentInteractionId: payload.journeyInteractionIds.at(-1) ?? null,
      visitedInteractionIds: payload.journeyInteractionIds,
      currentDateTime: '2000-01-03T08:00:00.000Z',
      currentLocationId: null,
      statValues: {},
      ownedItemIds: payload.ownedItemIds ?? [],
    };
    await route.fulfill({ json: { state, updatedAt: '2026-07-14T08:00:00.000Z' } });
  });
}
