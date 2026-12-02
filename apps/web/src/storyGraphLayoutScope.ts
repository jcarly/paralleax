import type { Position, Story } from '@paralleax/shared';
import {
  getInteractionMovesTriggerPositionUpdates,
  interactionNodeHeight,
  interactionNodeWidth,
  type TriggerPositionUpdate,
} from './storyGraph';
import {
  horizontalGap,
  verticalGap,
  type InteractionPositionUpdate,
  type LayoutVertex,
  type Projection,
  type StoryGraphLayoutOptions,
  type StoryGraphLayoutResult,
  type StoryGraphLayoutScope,
} from './storyGraphLayoutTypes';
import { buildProjection } from './storyGraphLayoutProjection';
import {
  getInteractionKey,
  getTriggerUpdateKey,
  positionsEqual,
  requireDefined,
} from './storyGraphLayoutUtils';

export function projectStoryGraphLayoutScope(
  story: Story,
  scope: StoryGraphLayoutScope,
  canonicalPositions: ReadonlyMap<string, Position>,
  options: StoryGraphLayoutOptions = {},
): StoryGraphLayoutResult {
  const projection = buildProjection(story, options);
  return projectStoryGraphLayoutScopeFromProjection(story, projection, scope, canonicalPositions);
}

export function projectStoryGraphLayoutScopeFromProjection(
  story: Story,
  projection: Projection,
  scope: StoryGraphLayoutScope,
  canonicalPositions: ReadonlyMap<string, Position>,
): StoryGraphLayoutResult {
  if (projection.vertices.length === 0) {
    return emptyLayoutResult();
  }
  const selectedKeys = getSelectedKeys(projection, scope);
  if (
    selectedKeys.size === 0 ||
    hasMissingCanonicalPosition(projection, scope, canonicalPositions)
  ) {
    return emptyLayoutResult();
  }
  const positions = getScopedLayoutPositions(projection, scope, canonicalPositions, selectedKeys);
  const interactionUpdates = getInteractionPositionUpdates(projection, positions, selectedKeys);
  return {
    interactionUpdates,
    triggerUpdates: getTriggerPositionUpdates({
      story,
      projection,
      scope,
      positions,
      selectedKeys,
      interactionUpdates,
    }),
    affectedNodeIds: getAffectedNodeIds(projection, selectedKeys),
  };
}

function emptyLayoutResult(): StoryGraphLayoutResult {
  return { interactionUpdates: [], triggerUpdates: [], affectedNodeIds: [] };
}

function hasMissingCanonicalPosition(
  projection: Projection,
  scope: StoryGraphLayoutScope,
  canonicalPositions: ReadonlyMap<string, Position>,
): boolean {
  return (
    scope.kind === 'selection' &&
    projection.vertices.some((vertex) => !canonicalPositions.has(vertex.key))
  );
}

function getScopedLayoutPositions(
  projection: Projection,
  scope: StoryGraphLayoutScope,
  canonicalPositions: ReadonlyMap<string, Position>,
  selectedKeys: Set<string>,
): ReadonlyMap<string, Position> {
  return scope.kind === 'all'
    ? canonicalPositions
    : alignSelectionToFixedGraph(projection, canonicalPositions, selectedKeys);
}

function getInteractionPositionUpdates(
  projection: Projection,
  positions: ReadonlyMap<string, Position>,
  selectedKeys: Set<string>,
): InteractionPositionUpdate[] {
  return projection.vertices.flatMap((vertex) => {
    if (vertex.kind !== 'interaction' || !selectedKeys.has(vertex.key)) {
      return [];
    }
    const position = positions.get(vertex.key);
    if (!position || positionsEqual(position, vertex.currentPosition)) {
      return [];
    }
    return [{ interactionId: vertex.interactionId, position }];
  });
}

function getTriggerPositionUpdates(input: {
  story: Story;
  projection: Projection;
  scope: StoryGraphLayoutScope;
  positions: ReadonlyMap<string, Position>;
  selectedKeys: Set<string>;
  interactionUpdates: InteractionPositionUpdate[];
}): TriggerPositionUpdate[] {
  const updatesByGroup = new Map<string, TriggerPositionUpdate>();
  const interactionOverrides = new Map(
    input.interactionUpdates.map(({ interactionId, position }) => [interactionId, position]),
  );
  if (input.scope.kind === 'selection') {
    for (const update of getInteractionMovesTriggerPositionUpdates(
      input.story,
      interactionOverrides,
    )) {
      updatesByGroup.set(getTriggerUpdateKey(update), update);
    }
  }
  for (const vertex of input.projection.vertices) {
    if (!isSelectedTriggerVertex(vertex, input.selectedKeys)) {
      continue;
    }
    const position = input.positions.get(vertex.key);
    if (!position || !shouldUpdateTriggerPosition(input.story, vertex, position)) {
      continue;
    }
    const update = {
      interactionId: vertex.interactionId,
      triggerIds: vertex.triggerIds,
      position,
    };
    updatesByGroup.set(getTriggerUpdateKey(update), update);
  }
  return [...updatesByGroup.values()];
}

function isSelectedTriggerVertex(
  vertex: LayoutVertex,
  selectedKeys: Set<string>,
): vertex is LayoutVertex & { kind: 'trigger'; triggerIds: string[] } {
  return (
    vertex.kind === 'trigger' && selectedKeys.has(vertex.key) && vertex.triggerIds !== undefined
  );
}

function shouldUpdateTriggerPosition(
  story: Story,
  vertex: LayoutVertex & { kind: 'trigger'; triggerIds: string[] },
  position: Position,
): boolean {
  const owner = story.interactions.find(({ id }) => id === vertex.interactionId);
  return vertex.triggerIds.some((triggerId) => {
    const saved = owner?.triggers.find(({ id }) => id === triggerId)?.position;
    return !saved || !positionsEqual(saved, position);
  });
}

function getAffectedNodeIds(projection: Projection, selectedKeys: Set<string>): string[] {
  return projection.vertices
    .filter((vertex) => selectedKeys.has(vertex.key))
    .map((vertex) => vertex.nodeId);
}

function getSelectedKeys(projection: Projection, scope: StoryGraphLayoutScope): Set<string> {
  if (scope.kind === 'all') {
    return new Set(projection.vertices.map(({ key }) => key));
  }
  const selected = new Set<string>();
  for (const target of scope.targets) {
    if (target.type === 'interaction') {
      const key = getInteractionKey(target.interactionId);
      if (projection.byKey.has(key)) {
        selected.add(key);
      }
      continue;
    }
    const vertex = projection.vertices.find(
      (candidate) =>
        candidate.kind === 'trigger' &&
        candidate.interactionId === target.interactionId &&
        candidate.triggerIds?.includes(target.triggerId) === true,
    );
    if (vertex) {
      selected.add(vertex.key);
    }
  }
  return selected;
}

function alignSelectionToFixedGraph(
  projection: Projection,
  canonical: ReadonlyMap<string, Position>,
  selected: Set<string>,
): Map<string, Position> {
  const boundaryKeys = getSelectionBoundaryKeys(projection, selected);
  const translation = getSelectionTranslation(projection, canonical, selected, boundaryKeys);
  const desired = getDesiredSelectionPositions(canonical, selected, translation);
  const collisionOffset = findCollisionFreeOffset(projection, desired, selected);
  return applyPositionOffset(desired, collisionOffset);
}

function getSelectionBoundaryKeys(projection: Projection, selected: Set<string>): Set<string> {
  const boundaryKeys = new Set<string>();
  for (const key of selected) {
    for (const neighbor of [
      ...(projection.incoming.get(key) ?? []),
      ...(projection.outgoing.get(key) ?? []),
    ]) {
      if (!selected.has(neighbor)) {
        boundaryKeys.add(neighbor);
      }
    }
  }
  return boundaryKeys;
}

function getSelectionTranslation(
  projection: Projection,
  canonical: ReadonlyMap<string, Position>,
  selected: Set<string>,
  boundaryKeys: Set<string>,
): Position {
  return boundaryKeys.size > 0
    ? getBoundaryTranslation(projection, canonical, boundaryKeys)
    : getCenterTranslation(projection, canonical, selected);
}

function getBoundaryTranslation(
  projection: Projection,
  canonical: ReadonlyMap<string, Position>,
  boundaryKeys: Set<string>,
): Position {
  return {
    x: median(
      [...boundaryKeys].map(
        (key) =>
          requireDefined(projection.byKey.get(key)).currentPosition.x -
          requireDefined(canonical.get(key)).x,
      ),
    ),
    y: median(
      [...boundaryKeys].map(
        (key) =>
          requireDefined(projection.byKey.get(key)).currentPosition.y -
          requireDefined(canonical.get(key)).y,
      ),
    ),
  };
}

function getCenterTranslation(
  projection: Projection,
  canonical: ReadonlyMap<string, Position>,
  selected: Set<string>,
): Position {
  const currentCenter = getPositionCenter(
    [...selected].map((key) => requireDefined(projection.byKey.get(key)).currentPosition),
  );
  const canonicalCenter = getPositionCenter(
    [...selected].map((key) => requireDefined(canonical.get(key))),
  );
  return {
    x: currentCenter.x - canonicalCenter.x,
    y: currentCenter.y - canonicalCenter.y,
  };
}

function getDesiredSelectionPositions(
  canonical: ReadonlyMap<string, Position>,
  selected: Set<string>,
  translation: Position,
): Map<string, Position> {
  return new Map(
    [...selected].map((key) => {
      const position = requireDefined(canonical.get(key));
      return [
        key,
        { x: Math.round(position.x + translation.x), y: Math.round(position.y + translation.y) },
      ];
    }),
  );
}

function applyPositionOffset(
  desired: Map<string, Position>,
  offset: Position,
): Map<string, Position> {
  return new Map(
    [...desired].map(([key, position]) => [
      key,
      { x: position.x + offset.x, y: position.y + offset.y },
    ]),
  );
}

function findCollisionFreeOffset(
  projection: Projection,
  desired: Map<string, Position>,
  selected: Set<string>,
): Position {
  const fixed = projection.vertices.filter((vertex) => !selected.has(vertex.key));
  const candidates: Position[] = [{ x: 0, y: 0 }];
  const interactionVertices = projection.vertices.filter(({ kind }) => kind === 'interaction');
  const xStep =
    Math.max(interactionNodeWidth, ...interactionVertices.map(({ width }) => width)) +
    horizontalGap;
  const yStep =
    Math.max(interactionNodeHeight, ...interactionVertices.map(({ height }) => height)) +
    verticalGap;
  for (let ring = 1; ring <= Math.max(8, fixed.length); ring += 1) {
    candidates.push(
      { x: ring * xStep, y: 0 },
      { x: -ring * xStep, y: 0 },
      { x: 0, y: ring * yStep },
      { x: 0, y: -ring * yStep },
      { x: ring * xStep, y: ring * yStep },
      { x: -ring * xStep, y: ring * yStep },
    );
  }

  return (
    candidates.find((offset) =>
      [...desired].every(([key, position]) => {
        const selectedVertex = requireDefined(projection.byKey.get(key));
        const moved = { x: position.x + offset.x, y: position.y + offset.y };
        return fixed.every(
          (fixedVertex) =>
            !rectanglesOverlap(selectedVertex, moved, fixedVertex, fixedVertex.currentPosition),
        );
      }),
    ) ?? { x: 0, y: 0 }
  );
}

function rectanglesOverlap(
  left: LayoutVertex,
  leftPosition: Position,
  right: LayoutVertex,
  rightPosition: Position,
) {
  const clearance = left.kind === 'interaction' || right.kind === 'interaction' ? 54 : 24;
  return !(
    leftPosition.x + left.width + clearance <= rightPosition.x ||
    rightPosition.x + right.width + clearance <= leftPosition.x ||
    leftPosition.y + left.height + clearance <= rightPosition.y ||
    rightPosition.y + right.height + clearance <= leftPosition.y
  );
}

function getPositionCenter(positions: Position[]): Position {
  return {
    x: positions.reduce((total, position) => total + position.x, 0) / positions.length,
    y: positions.reduce((total, position) => total + position.y, 0) / positions.length,
  };
}

function median(values: number[]) {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
