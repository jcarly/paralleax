import type { Position, Story } from '@paralleax/shared';
import {
  getLinkedTriggerGroups,
  getTriggerNodeId,
  interactionNodeHeight,
  interactionNodeWidth,
} from './storyGraph';
import {
  computeLegacyStoryGraphLayout,
  projectStoryGraphLayoutScope,
  type StoryGraphLayoutOptions,
  type StoryGraphLayoutResult,
  type StoryGraphLayoutScope,
} from './storyGraphLayout';
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api';

const triggerNodeSize = 20;
const maximumSafeElkVertexCount = 3_000;

export interface StoryGraphElkLayoutOptions extends StoryGraphLayoutOptions {
  scope?: StoryGraphLayoutScope;
}

interface ElkLayoutVertex {
  key: string;
  nodeId: string;
  kind: 'interaction' | 'trigger';

  interactionId: string;
  triggerIds?: string[];

  width: number;
  height: number;

  // Dimensions transmises à ELK.
  layoutWidth: number;
  layoutHeight: number;
}

async function createElk() {
  // Import dynamique volontaire : voir remarque bundle plus bas.
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js');
  return new ELK();
}

let elkPromise: ReturnType<typeof createElk> | undefined;

function getElk() {
  elkPromise ??= createElk();
  return elkPromise;
}

export async function preloadStoryGraphElk(): Promise<void> {
  await getElk();
}

export async function computeStoryGraphElkLayout(
  story: Story,
  options: StoryGraphElkLayoutOptions = {},
): Promise<StoryGraphLayoutResult> {
  if (story.interactions.length === 0) {
    return {
      interactionUpdates: [],
      triggerUpdates: [],
      affectedNodeIds: [],
    };
  }

  const scope: StoryGraphLayoutScope = options.scope ?? { kind: 'all' };
  if (isEmptyLayoutScope(scope)) {
    return {
      interactionUpdates: [],
      triggerUpdates: [],
      affectedNodeIds: [],
    };
  }

  const { vertices, edges } = createElkLayoutInput(story, options);

  // elkjs' bundled synchronous engine recursively traverses layered graphs. At
  // this size a simple 2,000-interaction chain can both exceed the editor budget
  // and overflow Node's call stack, depending on the platform.
  if (vertices.length > maximumSafeElkVertexCount) {
    return computeLegacyStoryGraphLayout(story, scope, options);
  }

  let result: ElkNode;
  try {
    const elk = await getElk();
    result = await layoutWithElk(elk, vertices, edges);
  } catch (error) {
    if (!isElkStackOverflow(error)) {
      throw error;
    }

    return computeLegacyStoryGraphLayout(story, scope, options);
  }

  const elkPositions = readElkPositions(vertices, result);
  const offset = getStoryLayoutOffset(story, vertices, elkPositions);
  if (offset === null) {
    return {
      interactionUpdates: [],
      triggerUpdates: [],
      affectedNodeIds: [],
    };
  }

  const edgeRoutes = getElkEdgeRoutes(result, offset);
  const positions = translatePositions(elkPositions, offset);

  return {
    ...projectStoryGraphLayoutScope(story, scope, positions, options),
    ...(scope.kind === 'all' ? { edgeRoutes } : {}),
  };
}

function isEmptyLayoutScope(scope: StoryGraphLayoutScope) {
  return scope.kind === 'selection' && scope.targets.length === 0;
}

function createElkLayoutInput(story: Story, options: StoryGraphElkLayoutOptions) {
  const knownInteractionIds = new Set(story.interactions.map(({ id }) => id));
  const vertices = story.interactions.map((interaction) => {
    const measured = options.interactionSizes?.get(interaction.id);
    const width =
      measured?.width !== undefined && measured.width > 0
        ? Math.ceil(measured.width)
        : interactionNodeWidth;
    const height =
      measured?.height !== undefined && measured.height > 0
        ? Math.ceil(measured.height)
        : interactionNodeHeight;
    return {
      key: interactionKey(interaction.id),
      nodeId: interaction.id,
      kind: 'interaction' as const,
      interactionId: interaction.id,
      width,
      height,
      layoutWidth: width,
      layoutHeight: height,
    };
  });
  const triggerInput = createTriggerLayoutInput(story, knownInteractionIds);
  return { vertices: [...vertices, ...triggerInput.vertices], edges: triggerInput.edges };
}

function createTriggerLayoutInput(story: Story, knownInteractionIds: ReadonlySet<string>) {
  const vertices: ElkLayoutVertex[] = [];
  const edges: ElkExtendedEdge[] = [];
  for (const target of story.interactions) {
    for (const group of getLinkedTriggerGroups(target)) {
      const triggerKey = getTriggerKey(target.id, group.primaryTrigger.id);
      const triggerNodeId = getTriggerNodeId(target.id, group.primaryTrigger.id);
      vertices.push(
        createTriggerVertex(
          target.id,
          group.triggers.map(({ id }) => id),
          triggerKey,
          triggerNodeId,
        ),
      );
      edges.push(
        ...createTriggerInputEdges(
          triggerNodeId,
          triggerKey,
          group.inputInteractionIds,
          knownInteractionIds,
        ),
      );
      edges.push({
        id: `${triggerNodeId}-output`,
        sources: [triggerKey],
        targets: [`${interactionKey(target.id)}:input`],
      });
    }
  }
  return { vertices, edges };
}

function createTriggerVertex(
  interactionId: string,
  triggerIds: string[],
  key: string,
  nodeId: string,
): ElkLayoutVertex {
  return {
    key,
    nodeId,
    kind: 'trigger',
    interactionId,
    triggerIds,
    width: triggerNodeSize,
    height: triggerNodeSize,
    layoutWidth: triggerNodeSize,
    layoutHeight: triggerNodeSize,
  };
}

function createTriggerInputEdges(
  triggerNodeId: string,
  triggerKey: string,
  inputInteractionIds: readonly string[],
  knownInteractionIds: ReadonlySet<string>,
): ElkExtendedEdge[] {
  return inputInteractionIds.flatMap((inputId) => {
    if (!knownInteractionIds.has(inputId)) {
      return [];
    }
    return [
      {
        id: `${triggerNodeId}-${inputId}`,
        sources: [`${interactionKey(inputId)}:output`],
        targets: [triggerKey],
      },
    ];
  });
}

function layoutWithElk(
  elk: Awaited<ReturnType<typeof getElk>>,
  vertices: ElkLayoutVertex[],
  edges: ElkExtendedEdge[],
) {
  return elk.layout({
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'DOWN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.spacing.nodeNode': '140',
      'elk.layered.spacing.nodeNodeBetweenLayers': '120',
      'elk.separateConnectedComponents': 'true',
      'elk.spacing.componentComponent': '260',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      'elk.layered.nodePlacement.favorStraightEdges': 'true',
    },
    children: vertices.map(createElkNode),
    edges,
  });
}

function createElkNode(vertex: ElkLayoutVertex): ElkNode {
  const node: ElkNode = {
    id: vertex.key,
    width: vertex.layoutWidth,
    height: vertex.layoutHeight,
  };
  if (vertex.kind === 'interaction') {
    node.layoutOptions = { 'elk.portConstraints': 'FIXED_POS' };
    node.ports = createInteractionPorts(vertex);
  }
  return node;
}

function createInteractionPorts(vertex: ElkLayoutVertex) {
  return [
    createInteractionPort(`${vertex.key}:input`, vertex.layoutWidth / 2, 0, 'NORTH'),
    createInteractionPort(
      `${vertex.key}:output`,
      vertex.layoutWidth / 2,
      vertex.layoutHeight,
      'SOUTH',
    ),
  ];
}

function createInteractionPort(id: string, x: number, y: number, side: 'NORTH' | 'SOUTH') {
  return {
    id,
    x,
    y,
    width: 0,
    height: 0,
    layoutOptions: { 'elk.port.side': side },
  };
}

function readElkPositions(vertices: ElkLayoutVertex[], result: ElkNode) {
  const verticesByKey = new Map(vertices.map((vertex) => [vertex.key, vertex]));
  const positions = new Map<string, Position>();
  for (const child of result.children ?? []) {
    if (typeof child.x !== 'number' || typeof child.y !== 'number') {
      continue;
    }
    const vertex = verticesByKey.get(child.id);
    if (vertex) {
      positions.set(vertex.key, { x: child.x, y: child.y });
    }
  }
  return positions;
}

function getStoryLayoutOffset(
  story: Story,
  vertices: ElkLayoutVertex[],
  positions: ReadonlyMap<string, Position>,
): Position | null {
  const interactionPositions = vertices
    .filter((vertex) => vertex.kind === 'interaction')
    .flatMap((vertex) => {
      const position = positions.get(vertex.key);
      return position ? [position] : [];
    });
  if (interactionPositions.length === 0) {
    return null;
  }
  const currentOrigin = {
    x: Math.min(...story.interactions.map(({ position }) => position.x)),
    y: Math.min(...story.interactions.map(({ position }) => position.y)),
  };
  const elkOrigin = {
    x: Math.min(...interactionPositions.map(({ x }) => x)),
    y: Math.min(...interactionPositions.map(({ y }) => y)),
  };
  return { x: currentOrigin.x - elkOrigin.x, y: currentOrigin.y - elkOrigin.y };
}

function getElkEdgeRoutes(result: ElkNode, offset: Position) {
  const routes = new Map<string, readonly { x: number; y: number }[]>();
  for (const edge of result.edges ?? []) {
    const section = edge.sections?.at(0);
    if (section === undefined) {
      continue;
    }
    const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(
      (point) => ({ x: Math.round(point.x + offset.x), y: Math.round(point.y + offset.y) }),
    );
    if (points.length >= 2) {
      routes.set(edge.id, points);
    }
  }
  return routes;
}

function translatePositions(positions: ReadonlyMap<string, Position>, offset: Position) {
  return new Map(
    [...positions].map(([key, position]) => [
      key,
      { x: Math.round(position.x + offset.x), y: Math.round(position.y + offset.y) },
    ]),
  );
}

function isElkStackOverflow(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return (
    (error instanceof RangeError || error.name === 'RangeError') &&
    /maximum call stack size exceeded/i.test(error.message)
  );
}

function interactionKey(interactionId: string) {
  return `interaction:${interactionId}`;
}

function getTriggerKey(interactionId: string, triggerId: string) {
  return `trigger:${interactionId}:${triggerId}`;
}
