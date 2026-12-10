import { expect, test } from '@playwright/test';
import {
  openInteractionTitleEditor,
  paginated,
  prepareEditorPage,
  storyWithOpeningPath,
} from './editorTestHarness';

test('creates a linked opening graph and focuses its root in the editor', async ({ page }) => {
  const createdStory = storyWithOpeningPath();
  createdStory.interactions[0].title = '';
  createdStory.interactions[1].title = '';

  await page.route(/\/api\/stories(?:\?.*)?$/, async (route) => {
    if (route.request().method() === 'POST') {
      await route.fulfill({ status: 201, json: createdStory });
      return;
    }
    await route.fulfill({ json: paginated([]) });
  });
  await prepareEditorPage(page, createdStory);

  await page.goto('/');
  await page.getByRole('button', { name: 'New story' }).click();
  await page.getByLabel('Story title').fill('New story');
  await page.getByRole('button', { name: 'Create story' }).click();

  await expect(page).toHaveURL(/\/stories\/story-1\/edit$/);
  const rootInteraction = createdStory.interactions.find(({ id }) => id === 'interaction-root');
  const childInteraction = createdStory.interactions.find(({ id }) => id === 'interaction-child');
  if (!rootInteraction || !childInteraction) {
    throw new Error('The opening-path fixture must include its root and child Interactions.');
  }
  const linkedTrigger = childInteraction.triggers.find(({ inputInteractionIds }) =>
    inputInteractionIds.includes(rootInteraction.id),
  );
  if (!linkedTrigger) {
    throw new Error('The opening-path fixture must link its root Interaction to the child.');
  }
  const rootNode = page.locator(
    `.react-flow__node[data-id="${rootInteraction.id}"] .interaction-node`,
  );
  await expect(rootNode).toHaveClass(/selected/);
  await expect(
    page.locator(
      `.react-flow__edge[data-id*="${linkedTrigger.id}-${rootInteraction.id}"] .react-flow__edge-path`,
    ),
  ).toBeAttached();
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toBeVisible();
  const title = await openInteractionTitleEditor(page, 'Title (optional)');
  await expect(title).toHaveAttribute('placeholder', 'Title (optional)');
});
