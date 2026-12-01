import { expect, test, type Locator, type Page } from '@playwright/test';
import type {
  CharacterMutationResult,
  LocationMutationResult,
  StoryGraphPositionUpdates,
} from '@paralleax/shared';
import { requireValue } from '../../src/test/assertions';
import { createLargeEditorStoryFixture } from '../../src/test/largeEditorStoryFixture';
import { mockGraphPositionUpdates, prepareEditorPage } from '../e2e/editorTestHarness';
import {
  installReactCommitProbe,
  reactCommitDifference,
  readReactCommitSnapshot,
  waitForReactCommitQuiescence,
} from './reactCommitProbe';

const interactionCount = positiveInteger(process.env.WEB_PERFORMANCE_INTERACTION_COUNT, 600);

type ReactCommitSnapshot = Awaited<ReturnType<typeof waitForReactCommitQuiescence>>;
type ReactCommitMeasurement = ReturnType<typeof reactCommitDifference>;

interface PerformanceSetup {
  editorResponses: Array<{ path: string; payloadBytes: number }>;
  savedGraphPositions: { current?: StoryGraphPositionUpdates };
}

interface OperationMeasurement {
  durationMs: number;
  react: ReactCommitMeasurement;
}

interface EditorPerformanceMeasurements {
  project: string;
  interactions: number;
  editorRequestCount: number;
  editorRequestsByPath: Record<string, number>;
  editorPayloadBytes: number;
  renderedNodes: number;
  renderedEdges: number;
  firstInteractionMs: number;
  editorReadyMs: number;
  selectionMs: number;
  dragSaveMs: number;
  locationCreationMs: number;
  characterCreationMs: number;
  react: {
    load: ReactCommitSnapshot;
    selection: ReactCommitMeasurement;
    drag: ReactCommitMeasurement;
    locationCreation: ReactCommitMeasurement;
    characterCreation: ReactCommitMeasurement;
  };
}

test('measures large-Story editor loading and common interactions', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const setup = await preparePerformanceEditor(page);
  const load = await measureEditorLoad(page);
  const selection = await measureInteractionSelection(page);
  const drag = await measureInteractionDrag(page, selection.node, setup.savedGraphPositions);
  const location = await measureEntityCreation(page, selection.inspector, 'location');
  const character = await measureEntityCreation(page, selection.inspector, 'character');
  const measurements = buildPerformanceMeasurements({
    project: testInfo.project.name,
    editorResponses: setup.editorResponses,
    load,
    selection: selection.operation,
    drag,
    location,
    character,
  });
  console.info(`WEB_EDITOR_PERFORMANCE ${JSON.stringify(measurements)}`);
  await testInfo.attach('editor-performance.json', {
    body: JSON.stringify(measurements, null, 2),
    contentType: 'application/json',
  });
  expectPerformanceBudgets(measurements);
});

async function preparePerformanceEditor(page: Page): Promise<PerformanceSetup> {
  const story = createLargeEditorStoryFixture(interactionCount, { columns: 1 });
  const editorResponses: PerformanceSetup['editorResponses'] = [];
  await installReactCommitProbe(page);
  await prepareEditorPage(page, story, (metric) => editorResponses.push(metric));
  const savedGraphPositions: PerformanceSetup['savedGraphPositions'] = {};
  await mockGraphPositionUpdates(page, (updates) => {
    savedGraphPositions.current = updates;
  });
  await mockEntityCreationEndpoints(page);
  return { editorResponses, savedGraphPositions };
}

async function mockEntityCreationEndpoints(page: Page) {
  await page.route('**/api/stories/story-1/locations', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }
    const result: LocationMutationResult = {
      location: {
        id: 'created-location',
        name: 'New location',
        description: '',
        imageUrl: '',
      },
      revision: 2,
      updatedAt: '2026-09-11T08:01:00.000Z',
    };
    await route.fulfill({ json: result });
  });
  await page.route('**/api/stories/story-1/characters', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }
    const result: CharacterMutationResult = {
      character: { id: 'created-character', name: 'New character', description: '' },
      revision: 3,
      updatedAt: '2026-09-11T08:02:00.000Z',
    };
    await route.fulfill({ json: result });
  });
}

async function measureEditorLoad(page: Page) {
  const startedAt = performance.now();
  await page.goto('/stories/story-1/edit');
  await expect(page.getByTestId('interaction-node').first()).toBeVisible({ timeout: 90_000 });
  const firstInteractionMs = performance.now() - startedAt;
  await expect(page.getByRole('button', { name: 'Add root' })).toBeEnabled({ timeout: 90_000 });
  const editorReadyMs = performance.now() - startedAt;
  const react = await waitForReactCommitQuiescence(page);
  return {
    firstInteractionMs,
    editorReadyMs,
    react,
    renderedNodes: await page.locator('.react-flow__node').count(),
    renderedEdges: await page.locator('.react-flow__edge').count(),
  };
}

async function measureInteractionSelection(page: Page) {
  const selectedTitle = `Interaction ${Math.floor(interactionCount / 2)}`;
  const before = await readReactCommitSnapshot(page);
  const startedAt = performance.now();
  await page
    .getByRole('searchbox', { name: 'Search story context and interactions' })
    .fill(selectedTitle);
  await page.getByRole('button', { name: 'Next interaction result' }).click();
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  await expect(
    inspector.getByRole('button', { name: `Title: ${selectedTitle}`, exact: true }),
  ).toBeVisible();
  const after = await waitForReactCommitQuiescence(page);
  return {
    inspector,
    node: page.locator(
      `.react-flow__node[data-id="interaction-${Math.floor(interactionCount / 2)}"]`,
    ),
    operation: {
      durationMs: performance.now() - startedAt,
      react: reactCommitDifference(after, before),
    },
  };
}

async function measureInteractionDrag(
  page: Page,
  selectedNode: Locator,
  savedGraphPositions: PerformanceSetup['savedGraphPositions'],
): Promise<OperationMeasurement> {
  const selectedBox = requireValue(
    await selectedNode.boundingBox(),
    'selected interaction bounding box',
  );
  const before = await readReactCommitSnapshot(page);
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
  await expect.poll(() => savedGraphPositions.current).toBeDefined();
  const after = await waitForReactCommitQuiescence(page);
  return {
    durationMs: performance.now() - startedAt,
    react: reactCommitDifference(after, before),
  };
}

async function measureEntityCreation(
  page: Page,
  inspector: Locator,
  entity: 'location' | 'character',
): Promise<OperationMeasurement> {
  const name = entity === 'location' ? 'New location' : 'New character';
  const before = await readReactCommitSnapshot(page);
  const startedAt = performance.now();
  await page.getByRole('button', { name: `Add ${entity}` }).click();
  await expect(inspector.getByLabel('Name')).toHaveValue(name);
  const after = await waitForReactCommitQuiescence(page);
  return {
    durationMs: performance.now() - startedAt,
    react: reactCommitDifference(after, before),
  };
}

function buildPerformanceMeasurements({
  project,
  editorResponses,
  load,
  selection,
  drag,
  location,
  character,
}: {
  project: string;
  editorResponses: PerformanceSetup['editorResponses'];
  load: Awaited<ReturnType<typeof measureEditorLoad>>;
  selection: OperationMeasurement;
  drag: OperationMeasurement;
  location: OperationMeasurement;
  character: OperationMeasurement;
}): EditorPerformanceMeasurements {
  return {
    project,
    interactions: interactionCount,
    editorRequestCount: editorResponses.length,
    editorRequestsByPath: countByPath(editorResponses),
    editorPayloadBytes: editorResponses.reduce(
      (total, response) => total + response.payloadBytes,
      0,
    ),
    renderedNodes: load.renderedNodes,
    renderedEdges: load.renderedEdges,
    firstInteractionMs: round(load.firstInteractionMs),
    editorReadyMs: round(load.editorReadyMs),
    selectionMs: round(selection.durationMs),
    dragSaveMs: round(drag.durationMs),
    locationCreationMs: round(location.durationMs),
    characterCreationMs: round(character.durationMs),
    react: {
      load: load.react,
      selection: selection.react,
      drag: drag.react,
      locationCreation: location.react,
      characterCreation: character.react,
    },
  };
}

function expectPerformanceBudgets(measurements: EditorPerformanceMeasurements) {
  expectEditorSizeBudgets(measurements);
  expectOperationBudgets(measurements);
  expectReactPerformanceBudgets(measurements);
}

function expectEditorSizeBudgets(measurements: EditorPerformanceMeasurements) {
  expect(measurements.renderedNodes).toBeGreaterThan(0);
  expect(measurements.renderedNodes).toBeLessThan(interactionCount);
  expect(measurements.renderedEdges).toBeLessThan(interactionCount);
  expect(measurements.editorRequestCount).toBeLessThan(
    positiveInteger(process.env.WEB_PERFORMANCE_EDITOR_REQUEST_BUDGET, 50),
  );
  expect(measurements.editorPayloadBytes).toBeLessThan(
    positiveInteger(process.env.WEB_PERFORMANCE_EDITOR_PAYLOAD_BUDGET_BYTES, 5 * 1024 * 1024),
  );
}

function expectOperationBudgets(measurements: EditorPerformanceMeasurements) {
  const { project } = measurements;
  expect(measurements.firstInteractionMs).toBeLessThan(
    budget('FIRST_INTERACTION', project, 15_000, 8_000),
  );
  expect(measurements.editorReadyMs).toBeLessThan(budget('EDITOR_READY', project, 25_000, 12_000));
  expect(measurements.selectionMs).toBeLessThan(budget('SELECTION', project, 5_000, 3_000));
  expect(measurements.dragSaveMs).toBeLessThan(budget('DRAG', project, 5_000, 3_000));
  expect(measurements.locationCreationMs).toBeLessThan(
    budget('LOCATION_CREATION', project, 5_000, 3_000),
  );
  expect(measurements.characterCreationMs).toBeLessThan(
    budget('CHARACTER_CREATION', project, 5_000, 3_000),
  );
}

function expectReactPerformanceBudgets(measurements: EditorPerformanceMeasurements) {
  const { project, react } = measurements;
  expectReactBudget({
    measurement: react.load,
    operation: 'LOAD',
    project,
    commits: 45,
    renderedFibers: 80_000,
  });
  expectReactBudget({
    measurement: react.selection,
    operation: 'SELECTION',
    project,
    commits: 20,
    renderedFibers: 25_000,
  });
  expectReactBudget({
    measurement: react.drag,
    operation: 'DRAG',
    project,
    commits: 30,
    renderedFibers: 25_000,
  });
  expectReactBudget({
    measurement: react.locationCreation,
    operation: 'LOCATION_CREATION',
    project,
    commits: 10,
    renderedFibers: 6_000,
  });
  expectReactBudget({
    measurement: react.characterCreation,
    operation: 'CHARACTER_CREATION',
    project,
    commits: 10,
    renderedFibers: 6_000,
  });
}

function expectReactBudget({
  measurement,
  operation,
  project,
  commits,
  renderedFibers,
}: {
  measurement: ReactCommitMeasurement | ReactCommitSnapshot;
  operation: string;
  project: string;
  commits: number;
  renderedFibers: number;
}) {
  expect(measurement.commits).toBeLessThan(reactBudget(operation, 'COMMITS', project, commits));
  expect(measurement.renderedFibers).toBeLessThan(
    reactBudget(operation, 'RENDERED_FIBERS', project, renderedFibers),
  );
}

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function budget(metric: string, project: string, development: number, production: number) {
  const environmentName = `WEB_PERFORMANCE_${metric}_${
    project === 'development' ? 'DEVELOPMENT' : 'PRODUCTION'
  }_BUDGET_MS`;
  return positiveInteger(
    process.env[environmentName],
    project === 'development' ? development : production,
  );
}

function reactBudget(operation: string, signal: string, project: string, fallback: number) {
  const build = project === 'development' ? 'DEVELOPMENT' : 'PRODUCTION';
  return positiveInteger(
    process.env[`WEB_PERFORMANCE_REACT_${operation}_${signal}_${build}_BUDGET`],
    fallback,
  );
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

function countByPath(responses: ReadonlyArray<{ path: string }>) {
  return responses.reduce<Record<string, number>>((counts, { path }) => {
    counts[path] = (counts[path] ?? 0) + 1;
    return counts;
  }, {});
}
