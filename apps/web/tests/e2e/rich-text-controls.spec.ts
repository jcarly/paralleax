import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  openInteractionBodyEditor,
  mockRuntimeStory,
  prepareEditorPage,
  storyWithConditionCandidate,
} from './editorTestHarness';

test('keeps rich-text removal controls styled without graph CSS in Simulation and the editor', async ({
  page,
}) => {
  const story = storyWithRichTextRemovals();
  await prepareEditorPage(page, story);
  await mockRuntimeStory(page, story);
  const simulationStates = await expectSimulationRemovalStyles(page);
  await expectEditorRemovalStyles(page, simulationStates);
});

function storyWithRichTextRemovals() {
  const story = storyWithConditionCandidate();
  story.interactions[0].body =
    '<p><span contenteditable="false" data-interaction-link-target="interaction-2">Continue</span></p>' +
    '<div data-conditional-text-block="block-1"><p>Secret clue</p></div>';
  story.interactions[0].conditionalTextBlocks = [
    {
      id: 'block-1',
      conditions: [{ interactionId: 'interaction-1', hasBeenVisited: true }],
    },
  ];
  return story;
}

async function expectSimulationRemovalStyles(page: Page) {
  await page.route('**/api/stories/story-1/progress/simulation', (route) =>
    route.fulfill({ json: { progress: null } }),
  );
  await page.goto('/stories/story-1/play?mode=simulation&startInteractionId=interaction-1');
  await expect(page.locator('.simulation-body-preview .story-body')).toContainText('Continue');
  await expect(page.locator('.simulation-body-preview .story-body')).toContainText('Secret clue');
  await page.locator('.simulation-body-preview').focus();
  await page.keyboard.press('Enter');
  const content = page.getByRole('textbox', { name: 'Current interaction content' });
  await expect(content).toContainText('Continue');
  await expect(content).toContainText('Secret clue');

  const linkRemove = content.locator('.rich-text-token-remove');
  const conditionRemove = content.locator('.rich-text-condition-remove');
  await expect(linkRemove).toHaveCount(1);
  await expect(conditionRemove).toHaveCount(1);
  await expect(linkRemove).not.toHaveClass(/trigger-link-delete/);
  await expect(conditionRemove).not.toHaveClass(/trigger-link-delete/);
  await expectGraphRemovalStylesAbsent(page);

  const linkStates = await captureRemovalStates(page, linkRemove);
  const conditionStates = await captureRemovalStates(page, conditionRemove);
  expect(linkStates.rest).toMatchObject({
    position: 'absolute',
    width: '18px',
    height: '18px',
    opacity: '1',
    transform: 'none',
  });
  expect(linkStates.rest.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
  expect(linkStates.focus.focusVisible).toBe(true);
  return { linkStates, conditionStates };
}

async function expectGraphRemovalStylesAbsent(page: Page) {
  const loaded = await page.evaluate(() =>
    Array.from(document.styleSheets).some((sheet) => {
      try {
        return Array.from(sheet.cssRules).some((rule) =>
          rule.cssText.includes('.trigger-link-delete'),
        );
      } catch {
        return false;
      }
    }),
  );
  expect(loaded).toBe(false);
}

async function expectEditorRemovalStyles(
  page: Page,
  simulationStates: Awaited<ReturnType<typeof expectSimulationRemovalStyles>>,
) {
  await page.goto('/stories/story-1/edit');
  await page.getByTestId('interaction-node').filter({ hasText: 'Original title' }).click();
  const content = await openInteractionBodyEditor(page);
  await content.focus();
  const linkRemove = content.locator('.rich-text-token-remove');
  const conditionRemove = content.locator('.rich-text-condition-remove');
  await expect(linkRemove).toHaveCount(1);
  await expect(conditionRemove).toHaveCount(1);
  expect(await captureRemovalStates(page, linkRemove)).toEqual(simulationStates.linkStates);
  expect(await captureRemovalStates(page, conditionRemove)).toEqual(
    simulationStates.conditionStates,
  );
}

test('shows a distinct active state for formatting toolbar buttons', async ({ page }) => {
  const story = storyWithConditionCandidate();
  story.interactions[0].body = '<p>Text to format</p>';

  await prepareEditorPage(page, story);
  await page.goto('/stories/story-1/edit');
  await page.getByTestId('interaction-node').filter({ hasText: 'Original title' }).click();

  const content = await openInteractionBodyEditor(page);
  await content.evaluate((element) => {
    const text = element.querySelector('p')?.firstChild;
    if (!text) {
      throw new Error('Expected interaction body text');
    }
    const range = document.createRange();
    range.selectNodeContents(text);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    element.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  });

  const bold = page.getByRole('button', { name: 'Bold' });
  const inactiveBackground = await bold.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await bold.click();
  await expect(bold).toHaveAttribute('aria-pressed', 'true');

  // The active background is animated, so wait for the transition before reading it.
  await expect
    .poll(() => bold.evaluate((element) => getComputedStyle(element).backgroundColor))
    .not.toBe(inactiveBackground);
  await expect(content.locator('strong')).toHaveText('Text to format');
});

async function captureRemovalStates(page: Page, button: Locator) {
  await page.mouse.move(0, 0);
  const rest = await readRemovalStyle(button);

  await button.hover();
  const hover = await readRemovalStyle(button);

  await page.keyboard.press('Tab');
  await button.focus();
  await expect(button).toBeFocused();
  const focus = await readRemovalStyle(button);

  return { rest, hover, focus };
}

async function readRemovalStyle(button: Locator) {
  return button.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      position: style.position,
      top: style.top,
      right: style.right,
      width: style.width,
      height: style.height,
      backgroundColor: style.backgroundColor,
      borderRadius: style.borderRadius,
      borderTopColor: style.borderTopColor,
      boxShadow: style.boxShadow,
      opacity: style.opacity,
      transform: style.transform,
      focusVisible: element.matches(':focus-visible'),
    };
  });
}

test('keeps the body text in place with the same typography when editing starts', async ({
  page,
}) => {
  const story = storyWithConditionCandidate();
  story.interactions[0].body =
    '<p>The ship docks at dawn. A longer sentence that wraps across the inspector width.</p>';

  await prepareEditorPage(page, story);
  await page.goto('/stories/story-1/edit');
  await page.getByTestId('interaction-node').filter({ hasText: 'Original title' }).click();

  const paragraphMetrics = (root: Locator) =>
    root
      .locator('p')
      .first()
      .evaluate((paragraph) => {
        const style = getComputedStyle(paragraph);
        const box = paragraph.getBoundingClientRect();
        return {
          fontFamily: style.fontFamily,
          fontSize: style.fontSize,
          lineHeight: style.lineHeight,
          left: Math.round(box.left),
          top: Math.round(box.top),
          width: Math.round(box.width),
          height: Math.round(box.height),
        };
      });
  const reading = await paragraphMetrics(page.locator('.interaction-content-preview'));
  const content = await openInteractionBodyEditor(page);
  await expect(content).toBeFocused();
  const editing = await paragraphMetrics(content);
  expect(editing).toEqual(reading);

  // One frame around the text and its toolbar.
  const editor = page.locator('.rich-text-editor');
  await expect(editor).toHaveCSS('outline-style', 'solid');
  await expect(editor).toHaveCSS('box-shadow', /rgb\(47, 98, 80\)/);
  await expect(page.locator('.rich-text-surface')).toHaveCSS('border-top-width', '0px');
  const [frame, toolbar] = await Promise.all([
    editor.boundingBox(),
    page.getByRole('toolbar', { name: 'Content formatting' }).boundingBox(),
  ]);
  expect(toolbar && frame && toolbar.y + toolbar.height <= frame.y + frame.height + 1).toBe(true);
});
