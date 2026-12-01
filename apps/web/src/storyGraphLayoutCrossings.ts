import type { Projection } from './storyGraphLayoutTypes';
import { requireDefined } from './storyGraphLayoutUtils';

export function reduceCrossings(layers: Map<number, string[]>, projection: Projection) {
  const ranks = [...layers.keys()].sort((left, right) => left - right);
  let bestLayers = copyLayerOrder(layers);
  let bestCrossingCount = countLayerCrossings(layers, projection);
  let bestEdgeSpan = getLayerEdgeSpan(layers, projection);
  const keepBestOrder = () => {
    const crossingCount = countLayerCrossings(layers, projection);
    const edgeSpan = getLayerEdgeSpan(layers, projection);
    if (
      crossingCount > bestCrossingCount ||
      (crossingCount === bestCrossingCount && edgeSpan >= bestEdgeSpan)
    ) {
      return;
    }
    bestCrossingCount = crossingCount;
    bestEdgeSpan = edgeSpan;
    bestLayers = copyLayerOrder(layers);
  };
  for (let pass = 0; pass < 4; pass += 1) {
    for (const rank of ranks) {
      sortLayer(layers, rank, projection.incoming);
    }
    keepBestOrder();
    for (const rank of [...ranks].reverse()) {
      sortLayer(layers, rank, projection.outgoing);
    }
    keepBestOrder();
  }
  for (const [rank, layer] of bestLayers) {
    layers.set(rank, layer);
  }
  optimizeAdjacentLayerSwaps(layers, projection);
}

function optimizeAdjacentLayerSwaps(layers: Map<number, string[]>, projection: Projection) {
  const state: LayerSwapState = {
    layers,
    projection,
    crossingCount: countLayerCrossings(layers, projection),
    edgeSpan: getLayerEdgeSpan(layers, projection),
  };
  const ranks = [...layers.keys()].sort((left, right) => left - right);
  for (let pass = 0; pass < 4; pass += 1) {
    let improved = false;
    for (const rank of ranks) {
      const layer = layers.get(rank);
      if (layer && layer.length >= 2) {
        improved = optimizeLayerSwaps(layer, state) || improved;
      }
    }
    if (!improved) {
      return;
    }
  }
}

interface LayerSwapState {
  layers: Map<number, string[]>;
  projection: Projection;
  crossingCount: number;
  edgeSpan: number;
}

function optimizeLayerSwaps(layer: string[], state: LayerSwapState): boolean {
  let improved = false;
  for (let index = 0; index < layer.length - 1; index += 1) {
    improved = considerAdjacentLayerSwap(layer, index, state) || improved;
  }
  return improved;
}

function considerAdjacentLayerSwap(layer: string[], index: number, state: LayerSwapState): boolean {
  swapAdjacentKeys(layer, index);
  const candidateCrossingCount = countLayerCrossings(state.layers, state.projection);
  const candidateEdgeSpan = getLayerEdgeSpan(state.layers, state.projection);
  if (isBetterLayerOrder(candidateCrossingCount, candidateEdgeSpan, state)) {
    state.crossingCount = candidateCrossingCount;
    state.edgeSpan = candidateEdgeSpan;
    return true;
  }
  swapAdjacentKeys(layer, index);
  return false;
}

function swapAdjacentKeys(layer: string[], index: number): void {
  [layer[index], layer[index + 1]] = [layer[index + 1], layer[index]];
}

function isBetterLayerOrder(
  crossingCount: number,
  edgeSpan: number,
  state: LayerSwapState,
): boolean {
  return (
    crossingCount < state.crossingCount ||
    (crossingCount === state.crossingCount && edgeSpan < state.edgeSpan)
  );
}

function copyLayerOrder(layers: Map<number, string[]>) {
  return new Map([...layers].map(([rank, layer]) => [rank, [...layer]]));
}

function getLayerEdgeSpan(layers: Map<number, string[]>, projection: Projection) {
  const normalizedOrder = new Map<string, number>();
  for (const layer of layers.values()) {
    layer.forEach((key, index) => normalizedOrder.set(key, (index + 0.5) / layer.length));
  }
  let span = 0;
  for (const [source, targets] of projection.outgoing) {
    const sourceOrder = normalizedOrder.get(source);
    if (sourceOrder === undefined) {
      continue;
    }
    for (const target of targets) {
      const targetOrder = normalizedOrder.get(target);
      if (targetOrder !== undefined) {
        span += Math.abs(sourceOrder - targetOrder);
      }
    }
  }
  return span;
}

function countLayerCrossings(layers: Map<number, string[]>, projection: Projection) {
  const orderIndexes = getLayerOrderIndexes(layers);
  const edgeGroups = groupCrossingEdges(projection, orderIndexes);
  return [...edgeGroups.values()].reduce(
    (crossings, edges) => crossings + countEdgeGroupCrossings(edges),
    0,
  );
}

interface LayerOrderIndexes {
  rankByKey: Map<string, number>;
  orderByKey: Map<string, number>;
}

interface CrossingEdge {
  left: number;
  right: number;
}

interface EdgeCrossingState {
  edges: CrossingEdge[];
  counts: FenwickTree;
  inserted: number;
  crossings: number;
}

function getLayerOrderIndexes(layers: Map<number, string[]>): LayerOrderIndexes {
  const rankByKey = new Map<string, number>();
  const orderByKey = new Map<string, number>();
  for (const [rank, layer] of layers) {
    layer.forEach((key, index) => {
      rankByKey.set(key, rank);
      orderByKey.set(key, index);
    });
  }
  return { rankByKey, orderByKey };
}

function groupCrossingEdges(
  projection: Projection,
  orderIndexes: LayerOrderIndexes,
): Map<string, CrossingEdge[]> {
  const edgeGroups = new Map<string, CrossingEdge[]>();
  for (const [source, targets] of projection.outgoing) {
    for (const target of targets) {
      const group = getCrossingEdgeGroup(source, target, orderIndexes);
      if (!group) {
        continue;
      }
      const { groupKey, edge } = group;
      edgeGroups.set(groupKey, [...(edgeGroups.get(groupKey) ?? []), edge]);
    }
  }
  return edgeGroups;
}

function getCrossingEdgeGroup(
  source: string,
  target: string,
  orderIndexes: LayerOrderIndexes,
): { groupKey: string; edge: CrossingEdge } | undefined {
  const sourceRank = orderIndexes.rankByKey.get(source);
  const targetRank = orderIndexes.rankByKey.get(target);
  const sourceOrder = orderIndexes.orderByKey.get(source);
  const targetOrder = orderIndexes.orderByKey.get(target);
  if (
    sourceRank === undefined ||
    targetRank === undefined ||
    sourceOrder === undefined ||
    targetOrder === undefined ||
    sourceRank === targetRank
  ) {
    return undefined;
  }
  const ascending = sourceRank < targetRank;
  return {
    groupKey: ascending ? `${sourceRank}:${targetRank}` : `${targetRank}:${sourceRank}`,
    edge: ascending
      ? { left: sourceOrder, right: targetOrder }
      : { left: targetOrder, right: sourceOrder },
  };
}

function countEdgeGroupCrossings(edges: CrossingEdge[]): number {
  if (edges.length < 2) {
    return 0;
  }
  edges.sort((left, right) => left.left - right.left || left.right - right.right);
  const maximumRight = Math.max(...edges.map(({ right }) => right));
  const state: EdgeCrossingState = {
    edges,
    counts: new FenwickTree(maximumRight + 1),
    inserted: 0,
    crossings: 0,
  };
  let index = 0;
  while (index < edges.length) {
    const groupEnd = getSameLeftOrderEnd(edges, index);
    countCrossingsBeforeGroup(state, index, groupEnd);
    insertEdgeGroup(state, index, groupEnd);
    index = groupEnd;
  }
  return state.crossings;
}

function getSameLeftOrderEnd(edges: CrossingEdge[], start: number): number {
  let end = start + 1;
  while (end < edges.length && edges[end].left === edges[start].left) {
    end += 1;
  }
  return end;
}

function countCrossingsBeforeGroup(state: EdgeCrossingState, start: number, end: number): void {
  for (let index = start; index < end; index += 1) {
    state.crossings += state.inserted - state.counts.getPrefixCount(state.edges[index].right);
  }
}

function insertEdgeGroup(state: EdgeCrossingState, start: number, end: number): void {
  for (let index = start; index < end; index += 1) {
    state.counts.add(state.edges[index].right);
    state.inserted += 1;
  }
}

class FenwickTree {
  private readonly values: number[];

  constructor(size: number) {
    this.values = Array.from({ length: size + 1 }, () => 0);
  }

  add(index: number) {
    for (let current = index + 1; current < this.values.length; current += current & -current) {
      this.values[current] += 1;
    }
  }

  getPrefixCount(index: number) {
    let total = 0;
    for (let current = index + 1; current > 0; current -= current & -current) {
      total += this.values[current];
    }
    return total;
  }
}

function sortLayer(
  layers: Map<number, string[]>,
  rank: number,
  neighbors: Map<string, Set<string>>,
) {
  const layer = layers.get(rank);
  if (!layer || layer.length < 2) {
    return;
  }
  const order = new Map<string, number>();
  for (const current of layers.values()) {
    current.forEach((key, index) => order.set(key, index));
  }
  const previousOrder = new Map(layer.map((key, index) => [key, index]));
  layer.sort((left, right) => {
    const leftScore = getBarycenter(neighbors.get(left), order);
    const rightScore = getBarycenter(neighbors.get(right), order);
    if (leftScore !== undefined && rightScore !== undefined && leftScore !== rightScore) {
      return leftScore - rightScore;
    }
    if (leftScore !== undefined && rightScore === undefined) {
      return -1;
    }
    if (leftScore === undefined && rightScore !== undefined) {
      return 1;
    }
    return requireDefined(previousOrder.get(left)) - requireDefined(previousOrder.get(right));
  });
}

function getBarycenter(neighbors: Set<string> | undefined, order: Map<string, number>) {
  const positions = [...(neighbors ?? [])].flatMap((key) => {
    const value = order.get(key);
    return value === undefined ? [] : [value];
  });
  if (positions.length === 0) {
    return undefined;
  }
  return positions.reduce((total, value) => total + value, 0) / positions.length;
}
