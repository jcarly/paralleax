import { expect, test, type Page } from '@playwright/test';
import {
  createdInteraction,
  editInspectorField,
  editInteraction,
  editorSyncIndicator,
  expectSuccessful,
  interactionBodyContent,
  interactionNode,
  parseStoryResponse,
  registerAndCreateStory,
  requestApiJson,
  UNLABELLED_OPTION,
  waitForApiResponse,
  waitForInteractionPatch,
  waitForTriggerPatch,
} from './realStackTestHarness';

interface AuthorStorySession {
  email: string;
  password: string;
  storyId: string;
  storyTitle: string;
}

interface InitialPath {
  rootId: string;
  middleId: string;
}

interface ConditionalEnding {
  alternativeId: string;
  finalId: string;
  finalTriggerId: string;
}

async function createAuthorStorySession(page: Page): Promise<AuthorStorySession> {
  return registerAndCreateStory(page, 'Alpha acceptance');
}

async function createStoryResources(page: Page) {
  const locationCreation = waitForApiResponse(page, 'POST', /\/api\/stories\/[^/]+\/locations$/);
  await page.getByRole('button', { name: 'Add location' }).click();
  await expectSuccessful(locationCreation);
  await editInspectorField(page, 'Name', 'Atrium', /\/locations\/[^/]+$/);

  const characterCreation = waitForApiResponse(page, 'POST', /\/api\/stories\/[^/]+\/characters$/);
  await page.getByRole('button', { name: 'Add character' }).click();
  await expectSuccessful(characterCreation);
  await editInspectorField(page, 'Name', 'Alice', /\/characters\/[^/]+$/);

  await page.getByRole('button', { name: 'Add variable' }).click();
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  const variableCreation = waitForApiResponse(
    page,
    'POST',
    /\/api\/stories\/[^/]+\/stat-definitions$/,
  );
  await inspector.getByLabel('Name').fill('Courage');
  await inspector.getByRole('button', { name: 'Create', exact: true }).click();
  await expectSuccessful(variableCreation);
  await expect(inspector.getByRole('heading', { name: 'Variable', exact: true })).toBeVisible();

  await inspector.getByLabel('Attach to').selectOption({ label: 'Story' });
  await inspector.getByLabel('Initial value', { exact: true }).fill('0');
  const assignmentCreation = waitForApiResponse(page, 'POST', /\/api\/stories\/[^/]+\/stats$/);
  await inspector.getByRole('button', { name: 'Assign', exact: true }).click();
  await expectSuccessful(assignmentCreation);
}

async function loadInitialPath(page: Page, storyId: string): Promise<InitialPath> {
  const story = await requestApiJson(page, 'GET', `/api/stories/${storyId}`, {
    parse: parseStoryResponse,
  });
  const root = story.interactions.find(({ triggers }) =>
    triggers.some(({ inputInteractionIds }) => inputInteractionIds.length === 0),
  );
  if (!root) {
    throw new Error('The new Story is missing its opening Interaction');
  }
  const middle = story.interactions.find(({ triggers }) =>
    triggers.some(({ inputInteractionIds }) => inputInteractionIds.includes(root.id)),
  );
  if (!middle) {
    throw new Error('The new Story is missing its seeded child Interaction');
  }
  return { rootId: root.id, middleId: middle.id };
}

async function writeInitialScenes(page: Page, path: InitialPath) {
  await editInteraction(page, 'Start', 'Opening', 'Alice enters the atrium.');
  await editInteraction(page, 'New interaction', 'Gain courage', 'Alice chooses to continue.');

  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await interactionNode(page, 'Opening').click();
  const locationAssignment = waitForInteractionPatch(page);
  await inspector.getByRole('button', { name: /^Location:/ }).click();
  await inspector.getByRole('combobox', { name: /^Location/ }).selectOption({ label: 'Atrium' });
  await expectSuccessful(locationAssignment);
  const characterAssignment = waitForInteractionPatch(page);
  await inspector.getByRole('button', { name: /^Characters present:/ }).click();
  await inspector.getByRole('checkbox', { name: 'Alice' }).check();
  await expectSuccessful(characterAssignment);
  expect(path.rootId).not.toBe(path.middleId);
}

async function createAlternativeBranch(page: Page): Promise<string> {
  const openingNode = interactionNode(page, 'Opening');
  const alternativeCreation = waitForApiResponse(
    page,
    'POST',
    /\/api\/stories\/[^/]+\/interactions$/,
  );
  const createBranch = openingNode.getByRole('button', { name: 'Create child interaction' });
  await expect(createBranch).toBeInViewport();
  await createBranch.click();
  const alternative = await createdInteraction(alternativeCreation);
  await editInteraction(page, UNLABELLED_OPTION, 'Leave the atrium', 'Alice takes another path.');
  return alternative.id;
}

async function addCourageEffect(page: Page) {
  await page.getByRole('button', { name: 'Fit View' }).click();
  await page.getByRole('button', { name: 'Collapse story context' }).click();
  await interactionNode(page, 'Gain courage').click();
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  const effectCreation = waitForInteractionPatch(page);
  await inspector.getByRole('button', { name: 'Add effect' }).click();
  await inspector
    .getByRole('group', { name: 'Effect type' })
    .getByRole('button', { name: 'Variable' })
    .click();
  await expectSuccessful(effectCreation);
  await inspector.locator('.interaction-effect-editor').first().locator('summary').click();
  const target = inspector
    .getByLabel('Variable effect target')
    .getByRole('combobox')
    .last()
    .locator('option:checked');
  await expect(target).toHaveText(/Courage/);
  await expect(inspector.getByLabel('Variable effect value')).toHaveValue('1');
  await expect(editorSyncIndicator(page)).toHaveClass(/editor-sync-indicator saved/);
}

async function createConditionalEnding(
  page: Page,
): Promise<Omit<ConditionalEnding, 'alternativeId'>> {
  const finalCreation = waitForApiResponse(page, 'POST', /\/api\/stories\/[^/]+\/interactions$/);
  await interactionNode(page, 'Gain courage')
    .getByRole('button', { name: 'Create child interaction' })
    .click();
  const final = await createdInteraction(finalCreation);
  await editInteraction(page, 'New interaction', 'Resolve', 'The path is now open.');

  const finalTriggerId = final.triggers[0]?.id;
  if (!finalTriggerId) {
    throw new Error('The ending Interaction is missing its Trigger');
  }
  await page.getByTestId(`flow-trigger-${final.id}-${finalTriggerId}`).click();
  const conditionCreation = waitForTriggerPatch(page);
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await inspector.getByRole('button', { name: 'Add condition' }).click();
  await inspector
    .getByRole('group', { name: 'Condition type' })
    .getByRole('button', { name: 'Variable' })
    .click();
  await expectSuccessful(conditionCreation);
  const conditionValue = inspector.getByLabel('Variable condition value');
  const conditionUpdate = waitForTriggerPatch(page);
  await conditionValue.fill('1');
  await expectSuccessful(conditionUpdate);
  await expect(inspector.getByLabel('Variable condition operator')).toHaveValue('gte');
  return { finalId: final.id, finalTriggerId };
}

async function createConditionalStory(page: Page) {
  const alternativeId = await createAlternativeBranch(page);
  await addCourageEffect(page);
  const ending = await createConditionalEnding(page);
  return { alternativeId, ...ending };
}

async function verifyReloadedStoryEditor(
  page: Page,
  storyTitle: string,
  ending: ConditionalEnding,
) {
  await page.reload();
  await expect(page.locator('.story-title-input')).toHaveValue(storyTitle);
  await expect(interactionNode(page, 'Opening')).toBeVisible();
  await expect(interactionNode(page, 'Gain courage')).toBeVisible();
  await expect(interactionNode(page, 'Resolve')).toBeVisible();

  const expandStoryContext = page.getByRole('button', { name: 'Expand story context' });
  if (await expandStoryContext.count()) {
    await expandStoryContext.click();
  }
  const storyContext = page.getByRole('navigation', { name: 'Story context' });
  for (const section of ['Locations', 'Characters', 'Variables']) {
    const toggle = storyContext.getByRole('button', { name: new RegExp(section) });
    if ((await toggle.getAttribute('aria-expanded')) === 'false') {
      await toggle.click();
    }
  }
  await expect(page.getByRole('button', { name: 'Atrium', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Alice', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Courage', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Collapse story context' }).click();
  await page.getByRole('button', { name: 'Fit View' }).click();

  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await interactionNode(page, 'Opening').click();
  await expect(interactionBodyContent(inspector)).toHaveText('Alice enters the atrium.');
  await expect(inspector.getByRole('button', { name: /^Location: Atrium$/ })).toBeVisible();
  await expect(
    inspector.getByRole('button', { name: /^Characters present: Alice$/ }),
  ).toBeVisible();
  await interactionNode(page, 'Gain courage').click();
  await inspector.locator('.interaction-effect-editor').first().locator('summary').click();
  await expect(
    inspector
      .getByLabel('Variable effect target')
      .getByRole('combobox')
      .last()
      .locator('option:checked'),
  ).toHaveText(/Courage/);
  await expect(inspector.getByLabel('Variable effect value')).toHaveValue('1');
  await page.getByTestId(`flow-trigger-${ending.finalId}-${ending.finalTriggerId}`).click();
  await expect(
    inspector.getByRole('button', { name: /Edit condition:.*Courage.*≥ 1/ }),
  ).toBeVisible();
}

async function signInAndSimulate(page: Page, session: AuthorStorySession) {
  await page.getByRole('link', { name: 'Stories', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Loading stories' })).toBeHidden();
  let storyCard = page.locator('.library-card').filter({ hasText: session.storyTitle });
  await expect(storyCard).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await page.getByLabel('Email address').fill(session.email);
  await page.getByLabel('Password', { exact: true }).fill(session.password);
  const login = waitForApiResponse(page, 'POST', /\/api\/auth\/login$/);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expectSuccessful(login);

  await expect(page.getByRole('region', { name: 'Loading stories' })).toBeHidden();
  storyCard = page.locator('.library-card').filter({ hasText: session.storyTitle });
  await expect(storyCard).toBeVisible();
  await storyCard.getByRole('link', { name: 'Edit' }).click();
  await expect(page.locator('.story-title-input')).toHaveValue(session.storyTitle);
  await page.getByRole('button', { name: 'Fit View' }).click();
  await interactionNode(page, 'Opening').click();
  await page.getByRole('link', { name: 'Test from start' }).click();

  await expect(page.getByText('Simulation', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Opening' }).click();
  await expect(page.getByLabel('Current interaction title')).toHaveValue('Opening');
  await page.getByRole('button', { name: 'Gain courage' }).click();
  await expect(page.getByLabel('Current interaction title')).toHaveValue('Gain courage');
  await expect(page.locator('.onboarding-card')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Resolve' })).toBeEnabled();
  await page.getByRole('button', { name: 'Resolve' }).click();
  await expect(page.getByLabel('Current interaction title')).toHaveValue('Resolve');
}

test('an author creates, persists, resumes, and simulates a conditional story', async ({
  page,
}) => {
  const session = await createAuthorStorySession(page);
  await createStoryResources(page);
  const path = await loadInitialPath(page, session.storyId);
  await writeInitialScenes(page, path);
  const ending = await createConditionalStory(page);
  await verifyReloadedStoryEditor(page, session.storyTitle, ending);
  await signInAndSimulate(page, session);
  expect(path.rootId).not.toBe(path.middleId);
  expect(ending.alternativeId).not.toBe(path.middleId);
});
