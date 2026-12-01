export interface ImportedGraphNode {
  key: string;
}

export interface ImportedGraphEdge {
  from: string;
  to: string;
}

const MAX_IMPORTED_NODES_PER_ROW = 8;

export function layoutImportedGraph(
  nodes: readonly ImportedGraphNode[],
  edges: readonly ImportedGraphEdge[],
) {
  const depth = getNodeDepths(nodes, edges);
  const layers = new Map<number, string[]>();
  for (const node of nodes) {
    const layer = depth.get(node.key) ?? 0;
    const keys = layers.get(layer);
    if (keys) {
      keys.push(node.key);
    } else {
      layers.set(layer, [node.key]);
    }
  }
  const result = new Map<string, { x: number; y: number }>();
  let visualRow = 0;
  for (const [, keys] of [...layers].sort(([left], [right]) => left - right)) {
    keys.forEach((key, index) =>
      result.set(key, {
        x: 80 + (index % MAX_IMPORTED_NODES_PER_ROW) * 320,
        y: 120 + (visualRow + Math.floor(index / MAX_IMPORTED_NODES_PER_ROW)) * 220,
      }),
    );
    visualRow += Math.ceil(keys.length / MAX_IMPORTED_NODES_PER_ROW);
  }
  return result;
}

function getNodeDepths(nodes: readonly ImportedGraphNode[], edges: readonly ImportedGraphEdge[]) {
  const graph = createDepthGraph(nodes, edges);
  const queue = nodes.filter(({ key }) => graph.indegree.get(key) === 0).map(({ key }) => key);
  const processed = processAcyclicDepths(queue, graph);
  assignCycleFallbackDepths(nodes, processed, graph.depth);
  return graph.depth;
}

type DepthGraph = {
  indegree: Map<string, number>;
  outgoing: Map<string, string[]>;
  depth: Map<string, number>;
};

function createDepthGraph(
  nodes: readonly ImportedGraphNode[],
  edges: readonly ImportedGraphEdge[],
): DepthGraph {
  const indegree = new Map(nodes.map(({ key }) => [key, 0]));
  const outgoing = new Map(nodes.map(({ key }) => [key, [] as string[]]));
  for (const edge of edges) {
    indegree.set(edge.to, (indegree.get(edge.to) ?? 0) + 1);
    outgoing.get(edge.from)?.push(edge.to);
  }
  const depth = new Map(nodes.map(({ key }) => [key, 0]));
  return { indegree, outgoing, depth };
}

function processAcyclicDepths(queue: string[], graph: DepthGraph) {
  const processed = new Set<string>();
  let queueIndex = 0;
  while (queueIndex < queue.length) {
    const key = queue[queueIndex++];
    processed.add(key);
    updateOutgoingDepths(key, graph, queue);
  }
  return processed;
}

function updateOutgoingDepths(key: string, graph: DepthGraph, queue: string[]) {
  for (const target of graph.outgoing.get(key) ?? []) {
    graph.depth.set(
      target,
      Math.max(graph.depth.get(target) ?? 0, (graph.depth.get(key) ?? 0) + 1),
    );
    graph.indegree.set(target, (graph.indegree.get(target) ?? 1) - 1);
    if (graph.indegree.get(target) === 0) {
      queue.push(target);
    }
  }
}

function assignCycleFallbackDepths(
  nodes: readonly ImportedGraphNode[],
  processed: ReadonlySet<string>,
  depth: Map<string, number>,
) {
  let fallbackDepth = 0;
  for (const value of depth.values()) {
    fallbackDepth = Math.max(fallbackDepth, value);
  }
  for (const node of nodes) {
    if (!processed.has(node.key)) {
      depth.set(node.key, fallbackDepth + 1);
    }
  }
}
