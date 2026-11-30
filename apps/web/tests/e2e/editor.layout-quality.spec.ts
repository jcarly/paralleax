import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { updateStoryGraphPositions, type StoryGraphPositionUpdates } from '@paralleax/shared';
import { requireValue } from '../../src/test/assertions';
import { buildTriggerEdges, getTriggerNodeId } from '../../src/storyGraph';
import {
  complexLayoutStoryMotifs,
  createComplexLayoutStoryFixture,
} from '../../src/test/complexLayoutStoryFixture';
import { analyzeLayoutGeometry } from '../../src/test/layoutGeometry';
import { mockGraphPositionUpdates, prepareEditorPage } from './editorTestHarness';
import {
  pathApproximationTolerance,
  readRenderedLayout,
  renderLayoutSvg,
  summarizeLayout,
} from './layoutQualityArtifacts';

test('audits real routes after organizing a tangled 100-interaction story', async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const setup = await prepareComplexLayoutAudit(page);
  const organized = await organizeComplexLayout(page, setup);
  const afterReport = analyzeLayoutGeometry(organized.after.nodes, organized.after.edges);
  await expectSavedGraphGeometry(setup, organized.after, organized.saved);
  const cycles = buildTwoInteractionCycleAudits(setup.story, setup.connections, afterReport);
  const summary = {
    interactions: setup.story.interactions.length,
    triggers: setup.storyTriggers.length,
    edges: setup.expectedEdgeCount,
    durationMs: organized.durationMs,
    pathApproximationTolerance,
    before: summarizeLayout(setup.beforeReport),
    after: summarizeLayout(afterReport),
  };
  console.info(`STORY_LAYOUT_QUALITY ${JSON.stringify(summary)}`);
  await attachComplexLayoutArtifacts(testInfo, {
    story: setup.story,
    saved: organized.saved,
    before: setup.before,
    beforeReport: setup.beforeReport,
    after: organized.after,
    afterReport,
    summary,
    cycles,
  });
  expectCycleRoutesAreClear(cycles);

  // The focused cycle check is blocking regardless of the global crossing target.
  test.fail(
    process.env.PARALLEAX_LAYOUT_STRICT !== '1',
    'Known routing defects; inspect the geometry report before adopting a new layout engine.',
  );
  expect(summary.after).toEqual({
    nodeOverlaps: 0,
    edgeNodeIntersections: 0,
    edgeCrossings: 0,
    edgeOverlaps: 0,
  });
});

test('audits top-input routes in a two-interaction cycle after organization and reload', async ({
  page,
}, testInfo) => {
  const setup = createTwoInteractionCycleAudit();
  const layouts = await organizeAndReloadCycle(page, setup);
  assertCycleLayoutPersistence(setup, layouts.organized, layouts.reloaded);
  const reports = await analyzeAndAttachCycleLayouts(testInfo, setup, layouts);
  console.info(`TWO_INTERACTION_CYCLE_QUALITY ${JSON.stringify(reports)}`);
  for (const report of reports) {
    if (report.phase === 'reloaded') {
      test.fail(
        process.env.PARALLEAX_LAYOUT_STRICT !== '1',
        'Known fallback routing defect after reload; cycle routes cross interaction cards.',
      );
    }
    expect(
      report.interactionIntersections,
      `${report.phase}: cycle routes must not cross either interaction, including their source and target`,
    ).toEqual([]);
  }
});

type LayoutSnapshot = Awaited<ReturnType<typeof readRenderedLayout>>;
type LayoutReport = ReturnType<typeof analyzeLayoutGeometry>;
type ComplexLayoutSetup = Awaited<ReturnType<typeof prepareComplexLayoutAudit>>;
type CycleSetup = ReturnType<typeof createTwoInteractionCycleAudit>;
type CycleLayouts = Awaited<ReturnType<typeof organizeAndReloadCycle>>;

async function prepareComplexLayoutAudit(page: Page) {
  // A tall viewport lets React Flow mount every node even at its minimum zoom.
  await page.setViewportSize({ width: 2400, height: 4000 });
  const story = createComplexLayoutStoryFixture();
  const storyTriggers = story.interactions.flatMap(({ triggers }) =>
    triggers.filter(({ inputInteractionIds }) => inputInteractionIds.length > 0),
  );
  const expectedNodeCount = story.interactions.length + storyTriggers.length;
  const expectedEdgeCount = storyTriggers.reduce(
    (count, trigger) => count + trigger.inputInteractionIds.length + 1,
    0,
  );
  const connections = buildTriggerEdges(story).map(({ id, source, target }) => ({
    id,
    source,
    target,
  }));
  expect(connections).toHaveLength(expectedEdgeCount);
  await prepareEditorPage(page, story);
  const savedPositions: { current?: StoryGraphPositionUpdates } = {};
  await mockGraphPositionUpdates(page, (updates) => {
    savedPositions.current = updates;
  });
  await page.goto('/stories/story-1/edit');
  await expect(page.getByRole('button', { name: 'Organize graph', exact: true })).toBeEnabled();
  await expect(page.locator('.react-flow__node')).toHaveCount(expectedNodeCount);
  await expect(page.locator('.react-flow__edge-path')).toHaveCount(expectedEdgeCount);
  const before = await readRenderedLayout(page, connections);
  const beforeReport = analyzeLayoutGeometry(before.nodes, before.edges);
  expect(beforeReport.nodeOverlaps.length).toBeGreaterThan(0);
  return {
    story,
    storyTriggers,
    expectedNodeCount,
    expectedEdgeCount,
    connections,
    savedPositions,
    before,
    beforeReport,
  };
}

async function organizeComplexLayout(page: Page, setup: ComplexLayoutSetup) {
  const startedAt = performance.now();
  await page.getByRole('button', { name: 'Organize graph', exact: true }).click();
  await expect.poll(() => setup.savedPositions.current).toBeDefined();
  // Fit the saved result so visibility culling cannot hide defects.
  await page.locator('.react-flow__controls-fitview').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(setup.expectedNodeCount);
  await expect(page.locator('.react-flow__edge-path')).toHaveCount(setup.expectedEdgeCount);
  const after = await readSettledLayout(page, setup.connections);
  return {
    after,
    durationMs: Math.round(performance.now() - startedAt),
    saved: requireValue(setup.savedPositions.current, 'saved graph position updates'),
  };
}

async function expectSavedGraphGeometry(
  setup: ComplexLayoutSetup,
  after: LayoutSnapshot,
  saved: StoryGraphPositionUpdates,
) {
  expect(after.nodes.map(({ id }) => id).sort()).toEqual(
    setup.before.nodes.map(({ id }) => id).sort(),
  );
  expect(after.edges.map(({ id }) => id).sort()).toEqual(
    setup.connections.map(({ id }) => id).sort(),
  );
  const originalNodes = new Map(setup.before.nodes.map((node) => [node.id, node]));
  for (const node of after.nodes) {
    expect([node.x, node.y, node.width, node.height].every(Number.isFinite)).toBe(true);
    expect(node.width).toBeGreaterThan(0);
    expect(node.height).toBeGreaterThan(0);
    const original = requireValue(originalNodes.get(node.id), `original layout node ${node.id}`);
    expect(Math.abs(node.width - original.width), `${node.id}: width is preserved`).toBeLessThan(
      0.25,
    );
    expect(Math.abs(node.height - original.height), `${node.id}: height is preserved`).toBeLessThan(
      0.25,
    );
  }
  expect(
    after.edges.every(
      (edge) =>
        edge.points.length > 1 &&
        edge.points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)),
    ),
  ).toBe(true);
  expect(saved.interactionUpdates.length).toBeGreaterThan(0);
  const appliedNodes = new Map(after.nodes.map((node) => [node.id, node]));
  const updates = getSavedNodeUpdates(saved);
  for (const { id, position } of updates) {
    const applied = requireValue(appliedNodes.get(id), `saved layout node ${id}`);
    expect(Math.abs(applied.x - position.x), `${id}: saved x is applied`).toBeLessThan(0.25);
    expect(Math.abs(applied.y - position.y), `${id}: saved y is applied`).toBeLessThan(0.25);
  }
  expect(
    updates.some(({ id, position }) => {
      const original = requireValue(originalNodes.get(id), `original layout node ${id}`);
      return Math.hypot(original.x - position.x, original.y - position.y) > 1;
    }),
  ).toBe(true);
}

function getSavedNodeUpdates(saved: StoryGraphPositionUpdates) {
  return [
    ...saved.interactionUpdates.map(({ interactionId, position }) => ({
      id: interactionId,
      position,
    })),
    ...saved.triggerUpdates.flatMap(({ interactionId, triggerIds, position }) =>
      triggerIds.map((triggerId) => ({ id: getTriggerNodeId(interactionId, triggerId), position })),
    ),
  ];
}

function buildTwoInteractionCycleAudits(
  story: ReturnType<typeof createComplexLayoutStoryFixture>,
  connections: Parameters<typeof readRenderedLayout>[1],
  report: LayoutReport,
) {
  return complexLayoutStoryMotifs.twoInteractionCycles.map(([first, second]) => {
    const interactionIds = [first, second];
    const nodeIds = new Set(interactionIds);
    for (const interaction of story.interactions.filter(({ id }) => nodeIds.has(id))) {
      for (const trigger of interaction.triggers) {
        if (trigger.inputInteractionIds.some((id) => interactionIds.includes(id))) {
          nodeIds.add(getTriggerNodeId(interaction.id, trigger.id));
        }
      }
    }
    const edgeIds = connections
      .filter(({ source, target }) => nodeIds.has(source) && nodeIds.has(target))
      .map(({ id }) => id);
    expect(edgeIds, `${first} ↔ ${second}: both Trigger routes are present`).toHaveLength(4);
    return {
      interactionIds,
      edgeIds,
      edgeNodeIntersections: report.edgeNodeIntersections.filter(
        ({ edgeId, nodeId }) => edgeIds.includes(edgeId) && interactionIds.includes(nodeId),
      ),
    };
  });
}

function expectCycleRoutesAreClear(cycles: ReturnType<typeof buildTwoInteractionCycleAudits>) {
  for (const cycle of cycles) {
    expect(
      cycle.edgeNodeIntersections,
      `Cycle ${cycle.interactionIds.join(' ↔ ')} must not cross either interaction`,
    ).toEqual([]);
  }
}

async function attachComplexLayoutArtifacts(
  testInfo: TestInfo,
  artifacts: {
    story: ComplexLayoutSetup['story'];
    saved: StoryGraphPositionUpdates;
    before: LayoutSnapshot;
    beforeReport: LayoutReport;
    after: LayoutSnapshot;
    afterReport: LayoutReport;
    summary: {
      interactions: number;
      triggers: number;
      edges: number;
      durationMs: number;
      pathApproximationTolerance: number;
      before: ReturnType<typeof summarizeLayout>;
      after: ReturnType<typeof summarizeLayout>;
    };
    cycles: ReturnType<typeof buildTwoInteractionCycleAudits>;
  },
) {
  const { story, saved, before, beforeReport, after, afterReport, summary, cycles } = artifacts;
  await attachArtifact(
    testInfo,
    'layout-quality.json',
    JSON.stringify({ summary, before: beforeReport, after: afterReport }, null, 2),
    'application/json',
  );
  await attachArtifact(
    testInfo,
    'layout-story.json',
    JSON.stringify({ story, savedPositions: saved }, null, 2),
    'application/json',
  );
  await attachArtifact(
    testInfo,
    'layout-two-interaction-cycles.json',
    JSON.stringify(cycles, null, 2),
    'application/json',
  );
  await attachLayoutPhaseArtifacts(testInfo, 'before', before, beforeReport);
  await attachLayoutPhaseArtifacts(testInfo, 'after', after, afterReport);
}

async function attachLayoutPhaseArtifacts(
  testInfo: TestInfo,
  name: 'before' | 'after',
  layout: LayoutSnapshot,
  report: LayoutReport,
) {
  await attachArtifact(
    testInfo,
    `layout-${name}.svg`,
    renderLayoutSvg(layout, report, `Layout ${name}`),
    'image/svg+xml',
  );
  await attachArtifact(
    testInfo,
    `layout-${name}-geometry.json`,
    JSON.stringify(layout),
    'application/json',
  );
}

function createTwoInteractionCycleAudit() {
  const story = createComplexLayoutStoryFixture();
  const interactionIds = complexLayoutStoryMotifs.twoInteractionCycles[0].slice(0, 2);
  story.interactions = story.interactions.filter(({ id }) => interactionIds.includes(id));
  story.interactions.forEach((interaction, index) => {
    interaction.position = { x: 100, y: 80 + index * 500 };
    for (const trigger of interaction.triggers) {
      delete trigger.position;
    }
  });
  const connections = buildTriggerEdges(story).map(({ id, source, target }) => ({
    id,
    source,
    target,
  }));
  expect(connections).toHaveLength(4);
  return { story, interactionIds, connections };
}

async function organizeAndReloadCycle(page: Page, setup: CycleSetup) {
  const storyState = { current: setup.story };
  const savedPositions: { current?: StoryGraphPositionUpdates } = {};
  await prepareEditorPage(page, () => storyState.current);
  await mockGraphPositionUpdates(page, (updates) => {
    // Reload projections return the positions that were actually saved.
    savedPositions.current = updates;
    storyState.current = { ...updateStoryGraphPositions(storyState.current, updates), revision: 2 };
  });
  await page.goto('/stories/story-1/edit');
  const organize = page.getByRole('button', { name: 'Organize graph', exact: true });
  await expect(organize).toBeEnabled();
  await expect(page.locator('.react-flow__node')).toHaveCount(4);
  await expect(page.locator('.react-flow__edge-path')).toHaveCount(4);
  await organize.click();
  await expect.poll(() => savedPositions.current).toBeDefined();
  await page.locator('.react-flow__controls-fitview').click();
  const organized = await readSettledLayout(page, setup.connections);
  await page.reload();
  await expect(organize).toBeEnabled();
  await page.locator('.react-flow__controls-fitview').click();
  await expect(page.locator('.react-flow__node')).toHaveCount(4);
  await expect(page.locator('.react-flow__edge-path')).toHaveCount(4);
  const reloaded = await readSettledLayout(page, setup.connections);
  return { organized, reloaded, story: storyState.current };
}

function assertCycleLayoutPersistence(setup: CycleSetup, layouts: CycleLayouts) {
  const expectedNodeIds = [
    ...new Set(setup.connections.flatMap(({ source, target }) => [source, target])),
  ].sort();
  for (const layout of [layouts.organized, layouts.reloaded]) {
    expect(layout.nodes.map(({ id }) => id).sort()).toEqual(expectedNodeIds);
    expect(layout.edges.map(({ id }) => id).sort()).toEqual(
      setup.connections.map(({ id }) => id).sort(),
    );
    for (const interaction of layouts.story.interactions) {
      const node = requireValue(
        layout.nodes.find(({ id }) => id === interaction.id),
        `layout node ${interaction.id}`,
      );
      expect(Math.abs(node.x - interaction.position.x)).toBeLessThan(0.25);
      expect(Math.abs(node.y - interaction.position.y)).toBeLessThan(0.25);
    }
  }
  for (const node of layouts.reloaded.nodes) {
    const original = requireValue(
      layouts.organized.nodes.find(({ id }) => id === node.id),
      `organized layout node ${node.id}`,
    );
    for (const coordinate of ['x', 'y', 'width', 'height'] as const) {
      expect(
        Math.abs(node[coordinate] - original[coordinate]),
        `${node.id}: reload preserves ${coordinate}`,
      ).toBeLessThan(0.25);
    }
  }
}

async function analyzeAndAttachCycleLayouts(
  testInfo: TestInfo,
  setup: CycleSetup,
  layouts: CycleLayouts,
) {
  const reports = [];
  for (const [phase, layout] of [
    ['organized', layouts.organized],
    ['reloaded', layouts.reloaded],
  ] as const) {
    const report = analyzeLayoutGeometry(layout.nodes, layout.edges);
    const interactionIntersections = report.edgeNodeIntersections.filter(({ nodeId }) =>
      setup.interactionIds.includes(nodeId),
    );
    reports.push({ phase, ...summarizeLayout(report), interactionIntersections });
    await attachCycleLayoutArtifacts(testInfo, {
      story: layouts.story,
      phase,
      layout,
      report,
    });
  }
  return reports;
}

async function attachCycleLayoutArtifacts(
  testInfo: TestInfo,
  {
    story,
    phase,
    layout,
    report,
  }: {
    story: CycleSetup['story'];
    phase: 'organized' | 'reloaded';
    layout: LayoutSnapshot;
    report: LayoutReport;
  },
) {
  const artifacts = [
    [`cycle-${phase}.json`, JSON.stringify({ story, layout, report }, null, 2), 'application/json'],
    [
      `cycle-${phase}.svg`,
      renderLayoutSvg(layout, report, `Two-interaction cycle: ${phase}`),
      'image/svg+xml',
    ],
  ] as const;
  for (const [name, body, contentType] of artifacts) {
    await attachArtifact(testInfo, name, body, contentType);
  }
}

async function attachArtifact(testInfo: TestInfo, name: string, body: string, contentType: string) {
  const path = testInfo.outputPath(name);
  await writeFile(path, body);
  await testInfo.attach(name, { path, contentType });
}

async function readSettledLayout(
  page: Page,
  connections: Parameters<typeof readRenderedLayout>[1],
) {
  // Wait for measured bounds/routes and fitView to settle, without an arbitrary delay.
  let previousGeometry = '';
  await expect
    .poll(async () => {
      const current = JSON.stringify(await readRenderedLayout(page, connections));
      const unchanged = current === previousGeometry;
      previousGeometry = current;
      return unchanged;
    })
    .toBe(true);
  return readRenderedLayout(page, connections);
}
