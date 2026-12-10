import { expect, test, type Locator, type Page } from '@playwright/test';
import { requireValue } from '../../src/test/assertions';
import {
  cloneStory,
  mockAuthenticatedUser,
  mockStory,
  paginated,
  prepareEditorPage,
} from './editorTestHarness';

test('keeps a tall import dialog scrollable within the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 360 });
  await mockAuthenticatedUser(page);
  await page.route('**/api/stories**', (route) => route.fulfill({ json: paginated([]) }));

  await page.goto('/stories');
  await page.getByRole('button', { name: 'Import a story' }).click();

  const dialog = page.locator('.choicescript-import-dialog');
  await expect(dialog).toBeVisible();
  const dimensions = await dialog.evaluate((element) => {
    const styles = getComputedStyle(element);
    element.scrollTop = element.scrollHeight;
    return {
      clientHeight: element.clientHeight,
      overflowY: styles.overflowY,
      scrollHeight: element.scrollHeight,
      scrollTop: element.scrollTop,
    };
  });

  expect(dimensions.overflowY).toBe('auto');
  expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.clientHeight);
  expect(dimensions.scrollTop).toBeGreaterThan(0);
});

test('scrolls long context lists independently from the graph', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 420 });
  await prepareEditorPage(page);
  const current = cloneStory();
  current.locations = Array.from({ length: 40 }, (_, index) => ({
    id: `location-${index + 1}`,
    name: `Location ${index + 1}`,
  }));
  await mockStory(page, current);

  await page.goto('/stories/story-1/edit');
  await page
    .getByRole('navigation', { name: 'Story context' })
    .getByRole('button', { name: /Locations/ })
    .click();

  const panel = page.locator('.location-panel-content');
  await expect(panel).toBeVisible();
  const dimensions = await panel.evaluate((element) => {
    const styles = getComputedStyle(element);
    element.scrollTop = element.scrollHeight;
    return {
      clientHeight: element.clientHeight,
      overflowY: styles.overflowY,
      scrollHeight: element.scrollHeight,
      scrollTop: element.scrollTop,
    };
  });

  expect(dimensions.overflowY).toBe('auto');
  expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.clientHeight);
  expect(dimensions.scrollTop).toBeGreaterThan(0);
});

for (const width of [1280, 760]) {
  test(`scrolls inspector content while keeping its border comment toggle usable at ${width}px`, async ({
    page,
  }) => {
    const state = await openScrollableInspector(page, width);
    expectCommentToggleGeometry(state);
    await toggleCommentRail(state.toggle, state.rail, state.graphSide);
    await scrollInspectorBody(page, state.content);
    await expectEditorViewportUnchanged(page, state);
    await toggleCommentRail(state.toggle, state.rail, state.graphSide);
  });
}

async function openScrollableInspector(page: Page, width: number) {
  await page.setViewportSize({ width, height: 540 });
  const current = cloneStory();
  requireValue(current.capabilities, 'story capabilities').canComment = true;
  current.interactions[0].body = Array.from(
    { length: 30 },
    (_, index) => `<p>Inspector paragraph ${index + 1}.</p>`,
  ).join('');
  await prepareEditorPage(page, current);
  await page.goto('/stories/story-1/edit');
  await page.locator('.react-flow__node[data-id="interaction-1"]').click();

  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  const content = inspector.locator('.inspector-content');
  const toggle = inspector.locator('.inspector-comment-toggle');
  const rail = page.getByRole('complementary', { name: 'Comments for the selected element' });
  await expect(content).toBeVisible();
  await expect(inspector.locator('.interaction-inspector')).toBeVisible();
  await expect(inspector.locator('.interaction-content-preview')).toContainText(
    'Inspector paragraph 30.',
  );
  const inspectorBox = requireValue(await inspector.boundingBox(), 'inspector bounding box');
  const toggleBefore = requireValue(await toggle.boundingBox(), 'comment toggle bounding box');
  const canvas = page.locator('.canvas');
  const viewport = page.locator('.react-flow__viewport');
  const canvasBefore = await canvas.boundingBox();
  const transformBefore = await viewport.evaluate((element) => getComputedStyle(element).transform);
  const pageScrollBefore = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
  expect(inspectorBox.y + inspectorBox.height).toBeLessThanOrEqual(540);
  expect(await content.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(
    true,
  );

  return {
    content,
    toggle,
    rail,
    canvas,
    viewport,
    inspectorBox,
    toggleBefore,
    canvasBefore,
    transformBefore,
    pageScrollBefore,
    graphSide: { x: 4, y: toggleBefore.height / 2 },
  };
}

function expectCommentToggleGeometry(state: Awaited<ReturnType<typeof openScrollableInspector>>) {
  expect(state.toggleBefore.x).toBeLessThan(state.inspectorBox.x);
  expect(state.toggleBefore.x + state.toggleBefore.width).toBeGreaterThan(state.inspectorBox.x);
  expect(
    Math.abs(state.toggleBefore.x + state.toggleBefore.width / 2 - state.inspectorBox.x),
  ).toBeLessThanOrEqual(1);
}

async function toggleCommentRail(
  toggle: Locator,
  rail: Locator,
  graphSide: { x: number; y: number },
) {
  // Clicking from the graph side checks that overflow clipping leaves the toggle usable.
  await toggle.click({ position: graphSide });
  await expect(rail).toBeVisible();
  await toggle.click({ position: graphSide });
  await expect(rail).toBeHidden();
}

async function scrollInspectorBody(page: Page, content: Locator) {
  const contentBox = requireValue(await content.boundingBox(), 'inspector content bounding box');
  await content.hover({ position: { x: contentBox.width - 10, y: contentBox.height / 2 } });
  await page.mouse.wheel(0, 600);
  await expect.poll(() => content.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await content.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await page.mouse.wheel(0, 600);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

async function expectEditorViewportUnchanged(
  page: Page,
  state: Awaited<ReturnType<typeof openScrollableInspector>>,
) {
  expect(await state.canvas.boundingBox()).toEqual(state.canvasBefore);
  expect(await state.viewport.evaluate((element) => getComputedStyle(element).transform)).toBe(
    state.transformBefore,
  );
  expect(await page.evaluate(() => ({ x: scrollX, y: scrollY }))).toEqual(state.pageScrollBefore);
  expect(await state.toggle.boundingBox()).toEqual(state.toggleBefore);
}

test('keeps the story context toggle usable beside an open inspector on a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const current = cloneStory();
  if (current.capabilities) {
    current.capabilities.canComment = true;
  }
  await prepareEditorPage(page, current);
  // The context panel opens over the graph, so select through the focus link.
  await page.goto('/stories/story-1/edit?focusInteractionId=interaction-1');

  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  const contextToggle = page.getByRole('button', { name: 'Collapse story context' });
  await expect(inspector.locator('.inspector-comment-toggle')).toBeVisible();
  // The Inspector's border comment toggle must not sit over the rail toggle.
  expect(
    await contextToggle.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return element.contains(top);
    }),
  ).toBe(true);

  await contextToggle.click();
  await expect(page.getByRole('button', { name: 'Expand story context' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
});

test('keeps Story settings sections separated in a short viewport', async ({ page }) => {
  await page.setViewportSize({ width: 520, height: 320 });
  await prepareEditorPage(page);

  await page.goto('/stories/story-1/edit');
  const settingsButton = page.getByRole('button', { name: 'Story settings' });
  await settingsButton.evaluate((button: HTMLButtonElement) => {
    button.click();
  });

  const dialog = page.getByRole('dialog', { name: 'Story settings' });
  await expect(dialog).toBeVisible();
  const layout = await dialog.evaluate((element) => {
    const dialogBox = element.getBoundingClientRect();
    const header = element.querySelector('header');
    const tabs = element.querySelector('[role="tablist"]');
    const content = element.querySelector<HTMLElement>('.story-settings-content');
    const input = element.querySelector('input');
    if (!header || !tabs || !content || !input) {
      throw new Error('Expected Story settings DOM elements to exist.');
    }
    const headerBox = header.getBoundingClientRect();
    const tabsBox = tabs.getBoundingClientRect();
    const contentBox = content.getBoundingClientRect();
    const inputBox = input.getBoundingClientRect();
    content.scrollTop = content.scrollHeight;
    return {
      dialog: { top: dialogBox.top, bottom: dialogBox.bottom },
      headerBottom: headerBox.bottom,
      tabsTop: tabsBox.top,
      tabsBottom: tabsBox.bottom,
      contentTop: contentBox.top,
      contentLeft: contentBox.left,
      contentRight: contentBox.right,
      inputLeft: inputBox.left,
      inputRight: inputBox.right,
      overflowY: getComputedStyle(content).overflowY,
      scrollHeight: content.scrollHeight,
      clientHeight: content.clientHeight,
      scrollTop: content.scrollTop,
    };
  });

  expect(layout.dialog.top).toBeGreaterThanOrEqual(0);
  expect(layout.dialog.bottom).toBeLessThanOrEqual(320);
  expect(layout.headerBottom).toBeLessThanOrEqual(layout.tabsTop + 1);
  expect(layout.tabsBottom).toBeLessThanOrEqual(layout.contentTop + 1);
  expect(layout.inputLeft).toBeGreaterThanOrEqual(layout.contentLeft);
  expect(layout.inputRight).toBeLessThanOrEqual(layout.contentRight);
  expect(layout.overflowY).toBe('auto');
  expect(layout.scrollHeight).toBeGreaterThan(layout.clientHeight);
  expect(layout.scrollTop).toBeGreaterThan(0);
});

test('stacks access cards and leaves room for collaborator controls', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 520 });
  await prepareEditorPage(page);
  await page.route('**/api/stories/story-1/access', (route) =>
    route.fulfill({
      json: {
        visibility: 'private',
        editPolicy: 'owner',
        commentPolicy: 'editors',
        owner: { id: 'user-1', email: 'author@example.com', displayName: 'Author' },
        collaborators: [],
      },
    }),
  );

  await page.goto('/stories/story-1/edit');
  await page
    .getByRole('button', { name: 'Story settings' })
    .evaluate((button: HTMLButtonElement) => {
      button.click();
    });
  await page.getByRole('tab', { name: 'Access' }).click();
  await expect(page.getByLabel('Reading', { exact: true })).toBeVisible();

  const layout = await page.locator('.story-access-settings').evaluate((element) => {
    const cards = Array.from(element.querySelectorAll<HTMLElement>('.settings-card'));
    const controls = Array.from(
      element.querySelectorAll<HTMLElement>('.collaborator-form > *'),
    ).map((control) => control.getBoundingClientRect());
    const firstCard = cards[0].getBoundingClientRect();
    const secondCard = cards[1].getBoundingClientRect();
    return {
      firstCardBottom: firstCard.bottom,
      secondCardTop: secondCard.top,
      controls: controls.map(({ left, right }) => ({ left, right })),
    };
  });

  expect(layout.firstCardBottom).toBeLessThan(layout.secondCardTop);
  expect(layout.controls[0].right).toBeLessThanOrEqual(layout.controls[1].left);
  expect(layout.controls[1].right).toBeLessThanOrEqual(layout.controls[2].left);
});
