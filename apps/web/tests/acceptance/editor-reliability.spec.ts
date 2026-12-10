import { expect, test, type Page, type Response } from '@playwright/test';
import { requireValue } from '../../src/test/assertions';
import {
  createdInteraction,
  editorSyncIndicator,
  editInteraction,
  expectSuccessful,
  interactionBodyContent,
  interactionNode,
  openInteractionBodyEditor,
  openInteractionTitleEditor,
  parseInteractionMutationResponse,
  parseStoryResponse,
  registerAndCreateStory,
  selectInteraction,
  requestApiJson,
  waitForApiResponse,
  waitForInteractionPatch,
} from './realStackTestHarness';

interface DeferredStorySave {
  releaseResponse: () => void;
  response: Promise<Response>;
}

interface StructuralChild {
  id: string;
  triggerId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function createStableRoot(page: Page) {
  const { storyId } = await registerAndCreateStory(page, 'Structural reliability');
  const rootCreation = waitForApiResponse(page, 'POST', /\/api\/stories\/[^/]+\/interactions$/);
  await page.getByRole('button', { name: 'Add root' }).click();
  const root = await createdInteraction(rootCreation);
  await editInteraction(page, 'Start', 'Stable root', 'Structural test root.');
  return { storyId, rootId: root.id };
}

async function startDeferredStorySave(page: Page, storyId: string): Promise<DeferredStorySave> {
  let releaseSlowResponse = () => {};
  const slowResponseRelease = new Promise<void>((resolve) => {
    releaseSlowResponse = resolve;
  });
  let markSlowMutationCommitted = () => {};
  const slowMutationCommitted = new Promise<void>((resolve) => {
    markSlowMutationCommitted = resolve;
  });
  const storyMutationPath = new RegExp(`/api/stories/${storyId}$`);

  await page.route(storyMutationPath, async (route) => {
    const request = route.request();
    const payload: unknown = request.postDataJSON();
    if (
      request.method() !== 'PATCH' ||
      !isRecord(payload) ||
      payload.title !== 'Slow structural save'
    ) {
      await route.fallback();
      return;
    }

    const response = await route.fetch();
    markSlowMutationCommitted();
    await slowResponseRelease;
    await route.fulfill({ response });
  });

  const response = waitForApiResponse(page, 'PATCH', storyMutationPath);
  await page.locator('.story-title-input').fill('Slow structural save');
  await page.locator('.story-title-input').blur();
  await slowMutationCommitted;
  await expect(editorSyncIndicator(page)).toHaveAttribute('aria-label', /^Saving/);

  return { releaseResponse: releaseSlowResponse, response };
}

async function createChildDuringSave(
  page: Page,
  save: DeferredStorySave,
): Promise<StructuralChild> {
  const childCreation = waitForApiResponse(page, 'POST', /\/api\/stories\/[^/]+\/interactions$/);
  await interactionNode(page, 'Stable root')
    .getByRole('button', { name: 'Create child interaction' })
    .click();
  const child = await createdInteraction(childCreation);
  const triggerId = child.triggers[0]?.id;
  expect(triggerId).toBeTruthy();
  await expect(interactionNode(page, 'New interaction').last()).toBeVisible();
  await expect(editorSyncIndicator(page)).toHaveAttribute('aria-label', /^Saving/);

  save.releaseResponse();
  await expectSuccessful(save.response);
  await expect(editorSyncIndicator(page)).toHaveClass(/editor-sync-indicator saved/);
  await expect(interactionNode(page, 'New interaction').last()).toBeVisible();
  await editInteraction(page, 'New interaction', 'Movable child', 'Created during the slow save.');
  await page.getByRole('button', { name: 'Close inspector' }).click();
  return { id: child.id, triggerId: requireValue(triggerId, 'child trigger id') };
}

async function moveChildAndReload(page: Page, storyId: string, childId: string) {
  const childNode = page.locator(`.react-flow__node[data-id="${childId}"]`);
  await page.getByRole('button', { name: 'Fit View' }).click();
  await expect(childNode).toBeInViewport();
  const initialTransform = await childNode.evaluate((element) => element.style.transform);
  const childBox = requireValue(await childNode.boundingBox(), 'child interaction bounding box');

  const positionSave = waitForApiResponse(
    page,
    'PATCH',
    new RegExp(`/api/stories/${storyId}/graph/positions$`),
  );
  await page.mouse.move(childBox.x + childBox.width / 2, childBox.y + childBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    childBox.x + childBox.width / 2 + 140,
    childBox.y + childBox.height / 2 + 90,
    { steps: 8 },
  );
  await page.mouse.up();
  await expectSuccessful(positionSave);
  const persistedTransform = await childNode.evaluate((element) => element.style.transform);
  expect(persistedTransform).not.toBe(initialTransform);

  await page.reload();
  await expect(page.locator('.story-title-input')).toHaveValue('Slow structural save');
  await expect(interactionNode(page, 'Stable root')).toBeVisible();
  await expect(interactionNode(page, 'Movable child')).toBeVisible();
  await expect
    .poll(() => childNode.evaluate((element) => element.style.transform))
    .toBe(persistedTransform);
}

async function deleteChildAndReload(
  page: Page,
  storyId: string,
  rootId: string,
  child: StructuralChild,
) {
  await interactionNode(page, 'Movable child').click();
  page.once('dialog', (dialog) => dialog.accept());
  const deletion = waitForApiResponse(
    page,
    'DELETE',
    new RegExp(`/api/stories/${storyId}/interactions/${child.id}$`),
  );
  await page.getByRole('button', { name: 'Delete interaction' }).click();
  await expectSuccessful(deletion);
  await expect(interactionNode(page, 'Movable child')).toHaveCount(0);
  await expect(page.getByTestId(`flow-trigger-${child.id}-${child.triggerId}`)).toHaveCount(0);

  await page.reload();
  await expect(interactionNode(page, 'Stable root')).toBeVisible();
  await expect(interactionNode(page, 'Movable child')).toHaveCount(0);
  await expect(page.locator(`.react-flow__node[data-id="${rootId}"]`)).toBeVisible();
}

test('undo and redo remain durable after full editor reloads', async ({ page }) => {
  const { storyId } = await registerAndCreateStory(page, 'Durable history');
  const inspector = page.getByRole('complementary', { name: 'Inspector' });

  const rootCreation = waitForApiResponse(page, 'POST', /\/api\/stories\/[^/]+\/interactions$/);
  await page.getByRole('button', { name: 'Add root' }).click();
  await createdInteraction(rootCreation);
  await editInteraction(page, 'Start', 'Opening', 'First durable version.');

  await interactionNode(page, 'Opening').click();
  const contentField = await openInteractionBodyEditor(inspector);
  const secondVersion = waitForInteractionPatch(page);
  await contentField.fill('Second durable version.');
  await contentField.blur();
  await expectSuccessful(secondVersion);
  await expect(editorSyncIndicator(page)).toHaveClass(/editor-sync-indicator saved/);

  const undo = waitForApiResponse(
    page,
    'POST',
    new RegExp(`/api/stories/${storyId}/history/undo$`),
  );
  await page.getByRole('button', { name: 'Undo last Story change' }).click();
  await expectSuccessful(undo);
  await expect(interactionBodyContent(inspector)).toHaveText('First durable version.');

  await page.reload();
  await expect(interactionNode(page, 'Opening')).toBeVisible();
  await interactionNode(page, 'Opening').click();
  await expect(interactionBodyContent(inspector)).toHaveText('First durable version.');

  const redoButton = page.getByRole('button', { name: 'Redo Story change' });
  await expect(redoButton).toBeEnabled();
  const redo = waitForApiResponse(
    page,
    'POST',
    new RegExp(`/api/stories/${storyId}/history/redo$`),
  );
  await redoButton.click();
  await expectSuccessful(redo);
  await expect(interactionBodyContent(inspector)).toHaveText('Second durable version.');

  await page.reload();
  await expect(interactionNode(page, 'Opening')).toBeVisible();
  await interactionNode(page, 'Opening').click();
  await expect(interactionBodyContent(inspector)).toHaveText('Second durable version.');
});

test('a network failure is visible, blocks navigation, and can be recovered safely', async ({
  context,
  page,
}) => {
  await registerAndCreateStory(page, 'Failed save');
  const inspector = page.getByRole('complementary', { name: 'Inspector' });

  const rootCreation = waitForApiResponse(page, 'POST', /\/api\/stories\/[^/]+\/interactions$/);
  await page.getByRole('button', { name: 'Add root' }).click();
  await createdInteraction(rootCreation);
  await editInteraction(page, 'Start', 'Persisted interaction', 'Persisted content.');
  await expect(editorSyncIndicator(page)).toHaveClass(/editor-sync-indicator saved/);

  await interactionNode(page, 'Persisted interaction').click();
  await context.setOffline(true);
  const titleField = await openInteractionTitleEditor(inspector, 'Persisted interaction');
  await expect(titleField).toBeVisible();
  await titleField.fill('Unsaved interaction');
  await titleField.blur();

  await expect(editorSyncIndicator(page)).toHaveAttribute('aria-label', 'Save failed');
  await expect(page.getByRole('button', { name: 'Reload story' })).toBeVisible();

  await page.getByRole('link', { name: 'Stories', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Unsaved changes' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(
    'This story still has unsaved changes. Leave and discard them?',
  );
  await dialog.getByRole('button', { name: 'Stay on this page' }).click();
  await expect(page).toHaveURL(/\/stories\/[^/]+\/edit$/);

  await context.setOffline(false);
  await page.getByRole('button', { name: 'Reload story' }).click();
  await expect(interactionNode(page, 'Persisted interaction')).toBeVisible();
  await expect(interactionNode(page, 'Unsaved interaction')).toHaveCount(0);

  await interactionNode(page, 'Persisted interaction').click();
  const recoveredTitleField = await openInteractionTitleEditor(inspector, 'Persisted interaction');
  await expect(recoveredTitleField).toBeVisible();
  const recoveredSave = waitForInteractionPatch(page);
  await recoveredTitleField.fill('Recovered interaction');
  await recoveredTitleField.blur();
  await expectSuccessful(recoveredSave);
  await expect(editorSyncIndicator(page)).toHaveClass(/editor-sync-indicator saved/);

  await page.reload();
  await expect(interactionNode(page, 'Recovered interaction')).toBeVisible();
  await interactionNode(page, 'Recovered interaction').click();
  await expect(interactionBodyContent(inspector)).toHaveText('Persisted content.');
});

test('slow reordered saves preserve graph creation, movement, and deletion across reloads', async ({
  page,
}) => {
  const { storyId, rootId } = await createStableRoot(page);
  const save = await startDeferredStorySave(page, storyId);
  const child = await createChildDuringSave(page, save);
  await moveChildAndReload(page, storyId, child.id);
  await deleteChildAndReload(page, storyId, rootId, child);
});

test('a response lost after creation commit recovers canonically without duplicating the interaction', async ({
  page,
}) => {
  const { storyId } = await registerAndCreateStory(page, 'Uncertain committed creation');
  await selectInteraction(page, 'New interaction');
  const existingTitle = await openInteractionTitleEditor(
    page.getByRole('complementary', { name: 'Inspector' }),
    'New interaction',
  );
  const rename = waitForInteractionPatch(page);
  await existingTitle.fill('Existing interaction');
  await existingTitle.blur();
  await expectSuccessful(rename);
  const creationPath = new RegExp(`/api/stories/${storyId}/interactions$`);
  let intercepted = false;
  let markCommitted = () => {};
  const committed = new Promise<void>((resolve) => {
    markCommitted = resolve;
  });

  await page.route(creationPath, async (route) => {
    if (route.request().method() !== 'POST' || intercepted) {
      await route.fallback();
      return;
    }
    intercepted = true;
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    markCommitted();
    await route.abort('failed');
  });

  await page.getByRole('button', { name: 'Add root' }).click();
  await committed;
  await expect(editorSyncIndicator(page)).toHaveAttribute('aria-label', 'Save failed');
  await expect(page.getByRole('button', { name: 'Reload story' })).toBeVisible();

  await page.getByRole('button', { name: 'Reload story' }).click();
  await expect(page.getByTestId('interaction-node')).toHaveCount(3);
  await expect(interactionNode(page, 'Existing interaction')).toHaveCount(1);
  await expect(interactionNode(page, 'Start')).toHaveCount(2);

  await page.reload();
  await expect(page.getByTestId('interaction-node')).toHaveCount(3);
  await expect(interactionNode(page, 'Existing interaction')).toHaveCount(1);
  await expect(interactionNode(page, 'Start')).toHaveCount(2);
});

test('concurrent structural deletion and Trigger editing cannot leave dangling graph references', async ({
  page,
}) => {
  const { storyId } = await registerAndCreateStory(page, 'Concurrent graph integrity');
  const rootResult = await requestApiJson(page, 'POST', `/api/stories/${storyId}/interactions`, {
    parse: parseInteractionMutationResponse,
    data: {},
  });
  const childResult = await requestApiJson(page, 'POST', `/api/stories/${storyId}/interactions`, {
    parse: parseInteractionMutationResponse,
    data: { parentId: rootResult.interaction.id },
  });
  const childTrigger = childResult.interaction.triggers[0];
  expect(childTrigger).toBeDefined();

  const [deletion, triggerUpdate] = await Promise.all([
    page.request.delete(`/api/stories/${storyId}/interactions/${rootResult.interaction.id}`),
    page.request.patch(
      `/api/stories/${storyId}/interactions/${childResult.interaction.id}/triggers/${childTrigger.id}`,
      { data: { inputInteractionIds: [rootResult.interaction.id] } },
    ),
  ]);

  expect(deletion.ok()).toBe(true);
  expect([200, 400, 404]).toContain(triggerUpdate.status());

  const canonical = await requestApiJson(page, 'GET', `/api/stories/${storyId}`, {
    parse: parseStoryResponse,
  });
  expect(canonical.interactions.some(({ id }) => id === rootResult.interaction.id)).toBe(false);
  const persistedChild = canonical.interactions.find(({ id }) => id === childResult.interaction.id);
  expect(persistedChild?.triggers).toHaveLength(1);
  expect(persistedChild?.triggers[0].inputInteractionIds).not.toContain(rootResult.interaction.id);
});
