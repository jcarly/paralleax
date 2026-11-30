import { expect, test, type Locator, type Page, type Response } from '@playwright/test';
import { requireValue } from '../../src/test/assertions';
import {
  expectSuccessful,
  interactionTitleValue,
  openInteractionTitleEditor,
  registerUser,
  waitForApiResponse,
  waitForInteractionPatch,
} from './realStackTestHarness';

const locationCount = positiveInteger(process.env.LARGE_STORY_LOCATION_COUNT, 300);
const expectedInteractionCount = locationCount * 2 - 1;

test.skip(
  process.env.RUN_LARGE_STORY_ACCEPTANCE !== 'true',
  'Run only in the scheduled or explicitly requested stress lane.',
);

test('opens, navigates, edits, reloads, and simulates a realistically sized Story', async ({
  page,
}) => {
  test.setTimeout(12 * 60_000);
  await registerUser(page, 'Large Story acceptance');
  const source = largeQspSource(locationCount);
  expect(Buffer.byteLength(source)).toBeLessThan(80 * 1024);

  const importStartedAt = await uploadAndReviewLargeStory(page, source);
  const importMs = await confirmLargeStoryImport(page, importStartedAt);
  const editorMetrics = await openImportedLargeStory(page);
  const finalTitle = 'Location ' + (locationCount - 1);
  const selectionMetrics = await selectAndRenameLargeStory(page, finalTitle);
  const dragMetrics = await saveLargeStoryGraphPosition(page, selectionMetrics.persistedTitle);
  const locationMetrics = await createLargeStoryLocation(page);
  const characterMetrics = await createLargeStoryCharacter(page);
  await reloadAndSimulateLargeStory(page, selectionMetrics.persistedTitle);

  const metrics = {
    importMs,
    editorMetrics,
    selectionMetrics,
    dragMetrics,
    locationMetrics,
    characterMetrics,
  };
  logLargeStoryMetrics(source, metrics);
  expectLargeStoryBudgets(metrics);
});

async function uploadAndReviewLargeStory(page: Page, source: string) {
  await page.getByRole('button', { name: 'Import a story' }).click();
  await page.getByLabel('Source format').selectOption('qsp');
  await page.getByLabel('QSP game or location files').setInputFiles({
    name: 'scheduled-large.qsps',
    mimeType: 'text/plain',
    buffer: Buffer.from(source),
  });
  const importStartedAt = performance.now();
  const importRequest = waitForApiResponse(
    page,
    'POST',
    /\/api\/stories\/imports\/qsp(?:\/admin)?$/,
    4 * 60_000,
  );
  await page.getByRole('button', { name: 'Import story' }).click();
  const importResponse = await expectSuccessful(importRequest);
  const resultBody: unknown = await importResponse.json();
  if (!isQspReviewResult(resultBody)) {
    throw new Error('Expected the QSP import review response to include report counts');
  }
  expect(resultBody.status).toBe('confirmation_required');
  expect(resultBody.report.interactionCount).toBe(expectedInteractionCount);
  expect(resultBody.report.warningCount).toBeGreaterThan(0);
  expect(resultBody.report.errorCount).toBe(0);
  const reviewDialog = page.getByRole('dialog', { name: 'Review the import report' });
  await expect(reviewDialog.getByText('QSP compatibility coverage')).toBeVisible();
  await expect(reviewDialog.getByText('Locations and entry point')).toBeVisible();
  await expectBoundedReportPreview(reviewDialog);
  return importStartedAt;
}

async function confirmLargeStoryImport(page: Page, importStartedAt: number) {
  const reviewDialog = page.getByRole('dialog', { name: 'Review the import report' });
  const confirmedImport = waitForApiResponse(
    page,
    'POST',
    /\/api\/stories\/imports\/qsp(?:\/admin)?$/,
    4 * 60_000,
  );
  await reviewDialog.getByRole('button', { name: 'Confirm import' }).click();
  const confirmedResponse = await expectSuccessful(confirmedImport);
  const importMs = performance.now() - importStartedAt;
  const resultBody: unknown = await confirmedResponse.json();
  if (!isQspImportedResult(resultBody)) {
    throw new Error('Expected the confirmed QSP import response to include a Story');
  }
  expect(resultBody.status).toBe('imported');
  expect(resultBody.story.id).toBeTruthy();
  const dialog = page.getByRole('dialog', { name: 'QSP story imported' });
  await expect(dialog.getByText('QSP compatibility coverage')).toBeVisible();
  await expectBoundedReportPreview(dialog);
  return importMs;
}

async function expectBoundedReportPreview(dialog: Locator) {
  await expect(dialog.getByRole('button', { name: 'Download preview' })).toBeVisible();
  await expect(dialog.getByRole('status')).toContainText(
    'The complete report cannot be downloaded yet.',
  );
}

async function openImportedLargeStory(page: Page) {
  const dialog = page.getByRole('dialog', { name: 'QSP story imported' });
  const stopTracking = trackEditorResponses(page);
  const editorStartedAt = performance.now();
  await dialog.getByRole('link', { name: 'Open in editor' }).click();
  await expect(page.locator('.story-title-input')).toHaveValue('scheduled-large');
  await expect(page.getByRole('button', { name: 'Add root' })).toBeEnabled({
    timeout: 2 * 60_000,
  });
  return {
    editorLoadMs: performance.now() - editorStartedAt,
    editorResponses: await stopTracking(),
  };
}

async function selectAndRenameLargeStory(page: Page, finalTitle: string) {
  const storySearch = page.getByRole('searchbox', {
    name: 'Search story context and interactions',
  });
  const selectionStartedAt = performance.now();
  await storySearch.fill(finalTitle);
  await page.getByRole('button', { name: 'Next interaction result' }).click();
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(interactionTitleValue(inspector, finalTitle)).toBeVisible();
  const selectionMs = performance.now() - selectionStartedAt;
  const persistedTitle = finalTitle + ' verified';
  const titleField = await openInteractionTitleEditor(inspector, finalTitle);
  const titleUpdate = waitForInteractionPatch(page);
  await titleField.fill(persistedTitle);
  await titleField.blur();
  await expectSuccessful(titleUpdate);
  return { selectionMs, persistedTitle };
}

async function saveLargeStoryGraphPosition(page: Page, persistedTitle: string) {
  const selectedNode = page.getByTestId('interaction-node').filter({ hasText: persistedTitle });
  const selectedBox = requireValue(
    await selectedNode.boundingBox(),
    'selected interaction bounding box',
  );
  const update = waitForApiResponse(page, 'PATCH', /\/api\/stories\/[^/]+\/graph\/positions$/);
  const startedAt = performance.now();
  await page.mouse.move(
    selectedBox.x + selectedBox.width / 2,
    selectedBox.y + selectedBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    selectedBox.x + selectedBox.width / 2 + 80,
    selectedBox.y + selectedBox.height / 2 + 50,
    { steps: 8 },
  );
  await page.mouse.up();
  const response = await expectSuccessful(update);
  return {
    dragSaveMs: performance.now() - startedAt,
    graphPositionMetric: await apiResponseMetric(response),
  };
}

async function createLargeStoryLocation(page: Page) {
  const startedAt = performance.now();
  const creation = waitForApiResponse(page, 'POST', /\/api\/stories\/[^/]+\/locations$/);
  await page.getByRole('button', { name: 'Add location' }).click();
  const response = await expectSuccessful(creation);
  await expect(
    page.getByRole('complementary', { name: 'Inspector' }).getByLabel('Name'),
  ).toHaveValue('New location');
  return {
    creationMs: performance.now() - startedAt,
    metric: await apiResponseMetric(response),
  };
}

async function createLargeStoryCharacter(page: Page) {
  const startedAt = performance.now();
  const creation = waitForApiResponse(page, 'POST', /\/api\/stories\/[^/]+\/characters$/);
  await page.getByRole('button', { name: 'Add character' }).click();
  const response = await expectSuccessful(creation);
  await expect(
    page.getByRole('complementary', { name: 'Inspector' }).getByLabel('Name'),
  ).toHaveValue('New character');
  return {
    creationMs: performance.now() - startedAt,
    metric: await apiResponseMetric(response),
  };
}

async function reloadAndSimulateLargeStory(page: Page, persistedTitle: string) {
  await page.reload();
  await expect(page.getByRole('button', { name: 'Add root' })).toBeEnabled({
    timeout: 2 * 60_000,
  });
  const search = page.getByRole('searchbox', { name: 'Search story context and interactions' });
  await search.fill(persistedTitle);
  await page.getByRole('button', { name: 'Next interaction result' }).click();
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(interactionTitleValue(inspector, persistedTitle)).toBeVisible();
  await search.fill('Narrative content for Location 1.');
  await page.getByRole('button', { name: 'Next interaction result' }).click();
  await expect(interactionTitleValue(inspector, 'Location 1')).toBeVisible();
  await page.getByRole('link', { name: 'Test from current interaction' }).click();
  await expect(page.getByLabel('Current interaction title')).toHaveValue('Location 1');
  await page.getByRole('button', { name: 'Continue to 2' }).click();
  await expect(page.getByLabel('Current interaction title')).toHaveValue('Continue to 2');
  await page.getByRole('button', { name: 'Location 2' }).click();
  await expect(page.getByLabel('Current interaction title')).toHaveValue('Location 2');
}

function logLargeStoryMetrics(source: string, metrics: LargeStoryAcceptanceMetrics) {
  const {
    importMs,
    editorMetrics,
    selectionMetrics,
    dragMetrics,
    locationMetrics,
    characterMetrics,
  } = metrics;
  console.info(
    'LARGE_STORY_ACCEPTANCE ' +
      JSON.stringify({
        locations: locationCount,
        interactions: expectedInteractionCount,
        sourceBytes: Buffer.byteLength(source),
        importMs: Math.round(importMs),
        editorLoadMs: Math.round(editorMetrics.editorLoadMs),
        editorRequestCount: editorMetrics.editorResponses.length,
        editorResponseBytes: editorMetrics.editorResponses.reduce(
          (total, measurement) => total + measurement.responseBytes,
          0,
        ),
        editorApiTotalMs: Math.round(
          editorMetrics.editorResponses.reduce(
            (total, measurement) => total + measurement.apiMs,
            0,
          ),
        ),
        editorApiMaxMs: Math.round(
          Math.max(...editorMetrics.editorResponses.map((measurement) => measurement.apiMs), 0),
        ),
        selectionMs: Math.round(selectionMetrics.selectionMs),
        dragSaveMs: Math.round(dragMetrics.dragSaveMs),
        graphPositionMetric: dragMetrics.graphPositionMetric,
        locationCreationMs: Math.round(locationMetrics.creationMs),
        locationMetric: locationMetrics.metric,
        characterCreationMs: Math.round(characterMetrics.creationMs),
        characterMetric: characterMetrics.metric,
      }),
  );
}

function expectLargeStoryBudgets(metrics: LargeStoryAcceptanceMetrics) {
  expect(metrics.editorMetrics.editorLoadMs).toBeLessThan(
    performanceBudget('LARGE_STORY_EDITOR_BUDGET_MS', 30_000),
  );
  expect(metrics.selectionMetrics.selectionMs).toBeLessThan(
    performanceBudget('LARGE_STORY_SELECTION_BUDGET_MS', 10_000),
  );
  expect(metrics.dragMetrics.dragSaveMs).toBeLessThan(
    performanceBudget('LARGE_STORY_DRAG_BUDGET_MS', 10_000),
  );
  expect(metrics.locationMetrics.creationMs).toBeLessThan(
    performanceBudget('LARGE_STORY_CONTEXT_BUDGET_MS', 10_000),
  );
  expect(metrics.characterMetrics.creationMs).toBeLessThan(
    performanceBudget('LARGE_STORY_CONTEXT_BUDGET_MS', 10_000),
  );
}

interface LargeStoryAcceptanceMetrics {
  importMs: number;
  editorMetrics: Awaited<ReturnType<typeof openImportedLargeStory>>;
  selectionMetrics: Awaited<ReturnType<typeof selectAndRenameLargeStory>>;
  dragMetrics: Awaited<ReturnType<typeof saveLargeStoryGraphPosition>>;
  locationMetrics: Awaited<ReturnType<typeof createLargeStoryLocation>>;
  characterMetrics: Awaited<ReturnType<typeof createLargeStoryCharacter>>;
}

interface ApiResponseMetric {
  path: string;
  apiMs: number;
  requestBytes: number;
  responseBytes: number;
}

function trackEditorResponses(page: Page) {
  const pendingMeasurements: Array<Promise<ApiResponseMetric>> = [];
  const listener = (response: Response) => {
    if (!new URL(response.url()).pathname.includes('/editor')) {
      return;
    }
    pendingMeasurements.push(apiResponseMetric(response));
  };
  page.on('response', listener);

  return async () => {
    page.off('response', listener);
    return Promise.all(pendingMeasurements);
  };
}

async function apiResponseMetric(response: Response): Promise<ApiResponseMetric> {
  await response.finished();
  const request = response.request();
  const timing = request.timing();
  return {
    path: new URL(response.url()).pathname,
    apiMs: Math.round(timing.responseEnd * 100) / 100,
    requestBytes: Buffer.byteLength(request.postData() ?? ''),
    responseBytes: (await response.body()).byteLength,
  };
}

function largeQspSource(count: number) {
  return Array.from({ length: count }, (_, index) => {
    const name = `Location ${index}`;
    const next = index + 1;
    const action =
      next < count ? `\nact 'Continue to ${next}':\n  goto 'Location ${next}'\nend` : '';
    return `# ${name}\n'Narrative content for ${name}.'${action}\n--- ${name} ---`;
  }).join('\n\n');
}

interface QspReviewResult {
  status: 'confirmation_required';
  report: { interactionCount: number; warningCount: number; errorCount: number };
}

interface QspImportedResult {
  status: 'imported';
  story: { id: string };
}

function isQspReviewResult(value: unknown): value is QspReviewResult {
  if (!isRecord(value) || !isRecord(value.report)) {
    return false;
  }
  return (
    value.status === 'confirmation_required' &&
    typeof value.report.interactionCount === 'number' &&
    typeof value.report.warningCount === 'number' &&
    typeof value.report.errorCount === 'number'
  );
}

function isQspImportedResult(value: unknown): value is QspImportedResult {
  if (!isRecord(value) || !isRecord(value.story)) {
    return false;
  }
  return value.status === 'imported' && typeof value.story.id === 'string';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 1 ? parsed : fallback;
}

function performanceBudget(name: string, fallback: number) {
  return positiveInteger(process.env[name], fallback);
}
