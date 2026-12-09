import type { Position } from '@paralleax/shared';
import { interactionNodeWidth } from './storyGraph';
import {
  componentGap,
  defaultOrigin,
  horizontalGap,
  triggerNodeSize,
  verticalGap,
  type LayoutVertex,
  type Projection,
} from './storyGraphLayoutTypes';
import { reduceCrossings } from './storyGraphLayoutCrossings';
import { getRanks } from './storyGraphLayoutRanks';
import { compareVertexOrder, getMinimumOrder, requireDefined } from './storyGraphLayoutUtils';

export function layoutProjection(projection: Projection): Map<string, Position> {
  const components = getWeakComponents(projection).sort((left, right) => {
    const leftX = Math.min(
      ...left.map((key) => requireDefined(projection.byKey.get(key)).currentPosition.x),
    );
    const rightX = Math.min(
      ...right.map((key) => requireDefined(projection.byKey.get(key)).currentPosition.x),
    );
    return leftX - rightX || getMinimumOrder(left, projection) - getMinimumOrder(right, projection);
  });
  const interactionVertices = projection.vertices.filter(({ kind }) => kind === 'interaction');
  const origin = interactionVertices.length
    ? {
        x: Math.round(
          Math.min(...interactionVertices.map(({ currentPosition }) => currentPosition.x)),
        ),
        y: Math.round(
          Math.min(...interactionVertices.map(({ currentPosition }) => currentPosition.y)),
        ),
      }
    : defaultOrigin;
  const positions = new Map<string, Position>();
  let componentX = origin.x;

  for (const component of components) {
    const laidOut = layoutComponent(component, projection);
    for (const [key, position] of laidOut.positions) {
      positions.set(key, {
        x: Math.round(componentX + position.x),
        y: Math.round(origin.y + position.y),
      });
    }
    componentX += laidOut.width + componentGap;
  }

  return positions;
}

function getWeakComponents(projection: Projection): string[][] {
  const visited = new Set<string>();
  const components: string[][] = [];
  for (const vertex of [...projection.vertices].sort(compareVertexOrder)) {
    if (visited.has(vertex.key)) {
      continue;
    }
    components.push(getWeakComponent(vertex.key, projection, visited));
  }
  return components;
}

function getWeakComponent(start: string, projection: Projection, visited: Set<string>): string[] {
  const component: string[] = [];
  const pending = [start];
  visited.add(start);
  while (pending.length > 0) {
    const key = requireDefined(pending.shift());
    component.push(key);
    addUnvisitedNeighbors(getOrderedNeighbors(key, projection), pending, visited);
  }
  return component;
}

function getOrderedNeighbors(key: string, projection: Projection): string[] {
  const neighbors = new Set([
    ...(projection.incoming.get(key) ?? []),
    ...(projection.outgoing.get(key) ?? []),
  ]);
  return [...neighbors].sort((left, right) =>
    compareVertexOrder(
      requireDefined(projection.byKey.get(left)),
      requireDefined(projection.byKey.get(right)),
    ),
  );
}

function addUnvisitedNeighbors(neighbors: string[], pending: string[], visited: Set<string>): void {
  for (const neighbor of neighbors) {
    if (visited.has(neighbor)) {
      continue;
    }
    visited.add(neighbor);
    pending.push(neighbor);
  }
}

function layoutComponent(
  component: string[],
  projection: Projection,
): { positions: Map<string, Position>; width: number } {
  const ranks = getRanks(component, projection);
  const layers = createLayers(component, ranks);
  sortLayersByCurrentPosition(layers, projection);
  reduceCrossings(layers, projection);
  const measures = measureLayoutLayers(layers, projection);
  const positions = placeLayoutLayers(layers, projection, measures);
  alignLayersToSuccessors(layers, projection, positions, measures.width);
  return { positions, width: measures.width };
}

interface LayoutLayerMeasures {
  widths: Map<number, number>;
  heights: Map<number, number>;
  width: number;
  maximumRank: number;
}

function createLayers(component: string[], ranks: Map<string, number>): Map<number, string[]> {
  const layers = new Map<number, string[]>();
  for (const key of component) {
    const rank = ranks.get(key) ?? 0;
    layers.set(rank, [...(layers.get(rank) ?? []), key]);
  }
  return layers;
}

function sortLayersByCurrentPosition(layers: Map<number, string[]>, projection: Projection): void {
  for (const layer of layers.values()) {
    layer.sort((left, right) => {
      const leftVertex = requireDefined(projection.byKey.get(left));
      const rightVertex = requireDefined(projection.byKey.get(right));
      return (
        leftVertex.currentPosition.x - rightVertex.currentPosition.x ||
        compareVertexOrder(leftVertex, rightVertex)
      );
    });
  }
}

function measureLayoutLayers(
  layers: Map<number, string[]>,
  projection: Projection,
): LayoutLayerMeasures {
  const widths = new Map<number, number>();
  const heights = new Map<number, number>();
  for (const [rank, layer] of layers) {
    widths.set(
      rank,
      layer.reduce(
        (total, key) => total + requireDefined(projection.byKey.get(key)).layoutWidth,
        0,
      ) +
        Math.max(0, layer.length - 1) * horizontalGap,
    );
    heights.set(
      rank,
      Math.max(...layer.map((key) => requireDefined(projection.byKey.get(key)).height)),
    );
  }
  return {
    widths,
    heights,
    width: Math.max(...widths.values(), interactionNodeWidth),
    maximumRank: Math.max(...layers.keys()),
  };
}

function placeLayoutLayers(
  layers: Map<number, string[]>,
  projection: Projection,
  measures: LayoutLayerMeasures,
): Map<string, Position> {
  const positions = new Map<string, Position>();
  let y = 0;
  for (let rank = 0; rank <= measures.maximumRank; rank += 1) {
    const layer = layers.get(rank);
    if (!layer) {
      y += triggerNodeSize + verticalGap;
      continue;
    }
    y = placeLayoutLayer({ layer, rank, projection, positions, measures, y });
  }
  return positions;
}

function placeLayoutLayer(input: {
  layer: string[];
  rank: number;
  projection: Projection;
  positions: Map<string, Position>;
  measures: LayoutLayerMeasures;
  y: number;
}): number {
  const layerWidth = requireDefined(input.measures.widths.get(input.rank));
  const layerHeight = requireDefined(input.measures.heights.get(input.rank));
  let x = (input.measures.width - layerWidth) / 2;
  for (const key of input.layer) {
    const vertex = requireDefined(input.projection.byKey.get(key));
    input.positions.set(key, {
      x: x + (vertex.layoutWidth - vertex.width) / 2,
      y: input.y + (layerHeight - vertex.height) / 2,
    });
    x += vertex.layoutWidth + horizontalGap;
  }
  return input.y + layerHeight + verticalGap;
}

function alignLayersToSuccessors(
  layers: Map<number, string[]>,
  projection: Projection,
  positions: Map<string, Position>,
  width: number,
) {
  const ranks = [...layers.keys()].sort((left, right) => right - left);

  for (let pass = 0; pass < 4; pass += 1) {
    for (const rank of ranks) {
      const layer = layers.get(rank);
      if (!layer || layer.length === 0) {
        continue;
      }
      alignLayerToSuccessors(layer, projection, positions, width);
    }
  }
}

function alignLayerToSuccessors(
  layer: string[],
  projection: Projection,
  positions: Map<string, Position>,
  width: number,
) {
  const vertices = layer.map((key) => requireDefined(projection.byKey.get(key)));
  const centers = vertices.map((vertex) => getSuccessorTargetCenter(vertex, projection, positions));
  enforceMinimumCenterGaps(centers, vertices);
  fitCentersToLayerWidth(centers, vertices, width);
  applyLayerCenters(vertices, centers, positions);
}

function getSuccessorTargetCenter(
  vertex: LayoutVertex,
  projection: Projection,
  positions: Map<string, Position>,
): number {
  const currentCenter = getVertexCenter(vertex, requireDefined(positions.get(vertex.key)));
  const successorCenters = [...(projection.outgoing.get(vertex.key) ?? [])]
    .flatMap((key) => {
      const successor = projection.byKey.get(key);
      const position = positions.get(key);
      return successor && position ? [getVertexCenter(successor, position)] : [];
    })
    .sort((left, right) => left - right);
  return successorCenters.length > 0 ? getMedian(successorCenters) : currentCenter;
}

function enforceMinimumCenterGaps(centers: number[], vertices: LayoutVertex[]): void {
  for (let index = 1; index < centers.length; index += 1) {
    centers[index] = Math.max(
      centers[index],
      centers[index - 1] + getMinimumCenterGap(vertices[index - 1], vertices[index]),
    );
  }
}

function fitCentersToLayerWidth(centers: number[], vertices: LayoutVertex[], width: number): void {
  const rightLimit = width - requireDefined(vertices.at(-1)).layoutWidth / 2;
  const overflow = requireDefined(centers.at(-1)) - rightLimit;
  if (overflow > 0) {
    shiftCenters(centers, -overflow);
  }

  for (let index = centers.length - 2; index >= 0; index -= 1) {
    centers[index] = Math.min(
      centers[index],
      centers[index + 1] - getMinimumCenterGap(vertices[index], vertices[index + 1]),
    );
  }

  const leftLimit = vertices[0].layoutWidth / 2;
  const underflow = leftLimit - centers[0];
  if (underflow > 0) {
    shiftCenters(centers, underflow);
  }
}

function shiftCenters(centers: number[], offset: number): void {
  centers.forEach((center, index) => {
    centers[index] = center + offset;
  });
}

function applyLayerCenters(
  vertices: LayoutVertex[],
  centers: number[],
  positions: Map<string, Position>,
): void {
  vertices.forEach((vertex, index) => {
    const position = requireDefined(positions.get(vertex.key));
    positions.set(vertex.key, { ...position, x: centers[index] - vertex.width / 2 });
  });
}

function getMinimumCenterGap(left: LayoutVertex, right: LayoutVertex) {
  return (left.layoutWidth + right.layoutWidth) / 2 + horizontalGap;
}

function getVertexCenter(vertex: LayoutVertex, position: Position) {
  return position.x + vertex.width / 2;
}

function getMedian(values: number[]) {
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 0 ? (values[middle - 1] + values[middle]) / 2 : values[middle];
}
