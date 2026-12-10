import { validateStoryGroups } from '../operations/groups.js';
import type { Story } from '../model/stories.js';
import {
  cloneJson,
  isEntityArray,
  isEntityJsonObject,
  isJsonObject,
  jsonEquals,
} from './story-history.json.js';
import { authoredStoryProjection, authoredStoryKeys } from './story-history.delta.js';
import type {
  EntityArrayDelta,
  EntityDeltaEntry,
  EntityJsonObject,
  EntityPlacement,
  JsonValue,
  ObjectDelta,
  StoryChangeApplication,
  StoryChangeConflict,
  StoryChangeDelta,
  ValueDelta,
} from './story-history.types.js';

export function applyStoryChangeDelta(
  current: Story,
  delta: StoryChangeDelta,
  direction: 'forward' | 'backward',
): StoryChangeApplication {
  const conflicts: StoryChangeConflict[] = [];
  const result = applyDelta(true, authoredStoryProjection(current), delta, {
    direction,
    path: '$',
    conflicts,
  });
  if (conflicts.length > 0 || !result.exists || !isJsonObject(result.value)) {
    return {
      applied: false,
      conflicts: conflicts.length > 0 ? conflicts : [{ path: '$' }],
    };
  }

  const story = structuredClone(current);
  for (const key of authoredStoryKeys) {
    Reflect.deleteProperty(story, key);
  }
  Object.assign(story, result.value);
  if (validateStoryGroups(story) !== undefined) {
    return { applied: false, conflicts: [{ path: '$.groups' }] };
  }
  return { applied: true, story };
}

type DeltaApplicationValue = { exists: true; value: JsonValue } | { exists: false };

interface DeltaApplicationContext {
  direction: 'forward' | 'backward';
  path: string;
  conflicts: StoryChangeConflict[];
}

interface EntityDeltaApplicationContext extends DeltaApplicationContext {
  entityId: string;
}

interface EntityDeltaApplicationState {
  values: EntityJsonObject[];
  indexesById: Map<string, number>;
  deletedIds: Set<string>;
}

function applyDelta(
  currentExists: boolean,
  current: JsonValue | undefined,
  delta: StoryChangeDelta,
  context: DeltaApplicationContext,
): DeltaApplicationValue {
  if (delta.kind === 'value') {
    return applyValueDelta(currentExists, current, delta, context);
  }
  if (!currentExists) {
    context.conflicts.push({ path: context.path });
    return { exists: false };
  }
  if (delta.kind === 'object') {
    return applyObjectDelta(current, delta, context);
  }
  return applyEntityArrayDelta(current, delta, context);
}

function applyValueDelta(
  currentExists: boolean,
  current: JsonValue | undefined,
  delta: ValueDelta,
  context: DeltaApplicationContext,
): DeltaApplicationValue {
  if (!matchesExpectedValue(currentExists, current, delta, context.direction)) {
    context.conflicts.push({ path: context.path });
    return currentExists && current !== undefined
      ? { exists: true, value: current }
      : { exists: false };
  }
  const replacementExists =
    context.direction === 'forward' ? delta.afterExists : delta.beforeExists;
  const replacement = context.direction === 'forward' ? delta.after : delta.before;
  if (replacementExists && replacement !== undefined) {
    return { exists: true, value: cloneJson(replacement) };
  }
  return { exists: false };
}

function matchesExpectedValue(
  currentExists: boolean,
  current: JsonValue | undefined,
  delta: ValueDelta,
  direction: 'forward' | 'backward',
): boolean {
  const expectedExists = direction === 'forward' ? delta.beforeExists : delta.afterExists;
  const expected = direction === 'forward' ? delta.before : delta.after;
  return currentExists === expectedExists && (!expectedExists || jsonEquals(current, expected));
}

function applyObjectDelta(
  current: JsonValue | undefined,
  delta: ObjectDelta,
  context: DeltaApplicationContext,
): DeltaApplicationValue {
  if (!isJsonObject(current)) {
    context.conflicts.push({ path: context.path });
    return current === undefined ? { exists: false } : { exists: true, value: current };
  }
  const value = { ...current };
  for (const [key, fieldDelta] of Object.entries(delta.fields)) {
    const field = applyDelta(Object.hasOwn(value, key), value[key], fieldDelta, {
      ...context,
      path: `${context.path}.${key}`,
    });
    if (field.exists) {
      value[key] = field.value;
    } else {
      delete value[key];
    }
  }
  return { exists: true, value };
}

function applyEntityArrayDelta(
  current: JsonValue | undefined,
  delta: EntityArrayDelta,
  context: DeltaApplicationContext,
): DeltaApplicationValue {
  if (!Array.isArray(current) || !isEntityArray(current)) {
    context.conflicts.push({ path: context.path });
    return current === undefined ? { exists: false } : { exists: true, value: current };
  }
  const state: EntityDeltaApplicationState = {
    values: [...current],
    indexesById: new Map(current.map((value, index) => [value.id, index])),
    deletedIds: new Set(),
  };
  applyEntityEntries(delta, context, state);
  if (state.deletedIds.size > 0) {
    state.values = state.values.filter((value) => !state.deletedIds.has(value.id));
  }
  if (context.conflicts.length === 0) {
    validateEntityPlacements(state.values, delta, context);
  }
  if (context.conflicts.length === 0) {
    applyEntityPlacements(state.values, delta, context.direction);
  }
  return { exists: true, value: state.values };
}

function applyEntityEntries(
  delta: EntityArrayDelta,
  context: DeltaApplicationContext,
  state: EntityDeltaApplicationState,
): void {
  for (const [id, entry] of Object.entries(delta.entries)) {
    if (entry.delta) {
      applyEntityEntry(id, entry, context, state);
    }
  }
}

function applyEntityEntry(
  id: string,
  entry: EntityDeltaEntry,
  context: DeltaApplicationContext,
  state: EntityDeltaApplicationState,
): void {
  if (!entry.delta) {
    return;
  }
  const index = state.indexesById.get(id) ?? -1;
  const entityPath = `${context.path}[id=${JSON.stringify(id)}]`;
  const entityContext = { ...context, entityId: id, path: entityPath };
  const applied = applyDelta(
    index >= 0,
    index >= 0 ? state.values[index] : undefined,
    entry.delta,
    entityContext,
  );
  if (index >= 0) {
    applyExistingEntity(index, applied, entityContext, state);
    return;
  }
  appendCreatedEntity(applied, entityContext, state);
}

function applyExistingEntity(
  index: number,
  applied: DeltaApplicationValue,
  context: EntityDeltaApplicationContext,
  state: EntityDeltaApplicationState,
): void {
  if (applied.exists && isEntityJsonObject(applied.value)) {
    state.values[index] = applied.value;
  } else if (applied.exists) {
    context.conflicts.push({ path: context.path });
  } else {
    state.deletedIds.add(context.entityId);
  }
}

function appendCreatedEntity(
  applied: DeltaApplicationValue,
  context: EntityDeltaApplicationContext,
  state: EntityDeltaApplicationState,
): void {
  if (!applied.exists) {
    return;
  }
  if (isEntityJsonObject(applied.value)) {
    const index = state.values.length;
    state.indexesById.set(context.entityId, index);
    state.values.push(applied.value);
  } else {
    context.conflicts.push({ path: context.path });
  }
}

function validateEntityPlacements(
  values: EntityJsonObject[],
  delta: EntityArrayDelta,
  context: DeltaApplicationContext,
): void {
  const indexesById = new Map(values.map((value, index) => [value.id, index]));
  for (const [id, entry] of Object.entries(delta.entries)) {
    if (hasEntityPlacementConflict(id, entry, indexesById, context.direction)) {
      context.conflicts.push({ path: `${context.path}[id=${JSON.stringify(id)}]` });
    }
  }
}

function hasEntityPlacementConflict(
  id: string,
  entry: EntityDeltaEntry,
  indexesById: Map<string, number>,
  direction: 'forward' | 'backward',
): boolean {
  if (entry.move !== true) {
    return false;
  }
  const expected = direction === 'forward' ? entry.before : entry.after;
  const replacement = direction === 'forward' ? entry.after : entry.before;
  if (expected.index < 0 || replacement.index < 0) {
    return false;
  }
  const index = indexesById.get(id) ?? -1;
  if (index < 0) {
    return false;
  }
  const previousIndex = getNeighborIndex(expected.previousId, indexesById);
  const nextIndex = getNeighborIndex(expected.nextId, indexesById);
  return hasNeighborOrderConflict(previousIndex, index, nextIndex);
}

function hasNeighborOrderConflict(
  previousIndex: number,
  index: number,
  nextIndex: number,
): boolean {
  return (previousIndex >= 0 && previousIndex > index) || (nextIndex >= 0 && nextIndex < index);
}

function getNeighborIndex(id: string | undefined, indexesById: Map<string, number>): number {
  return id !== undefined && id !== '' ? (indexesById.get(id) ?? -1) : -1;
}

function applyEntityPlacements(
  values: EntityJsonObject[],
  delta: EntityArrayDelta,
  direction: 'forward' | 'backward',
): void {
  const placements = getEntityPlacementsToApply(values, delta, direction);
  const moving = removeMovedEntities(values, placements);
  insertMovedEntities(values, placements, moving);
}

function getEntityPlacementsToApply(
  values: EntityJsonObject[],
  delta: EntityArrayDelta,
  direction: 'forward' | 'backward',
): Array<{ id: string; placement: EntityPlacement }> {
  return Object.entries(delta.entries)
    .filter(([, entry]) => entry.move === true)
    .map(([id, entry]) => ({ id, placement: direction === 'forward' ? entry.after : entry.before }))
    .filter(({ id, placement }) => placement.index >= 0 && values.some((value) => value.id === id))
    .sort((left, right) => left.placement.index - right.placement.index);
}

function removeMovedEntities(
  values: EntityJsonObject[],
  placements: Array<{ id: string; placement: EntityPlacement }>,
): Map<string, EntityJsonObject> {
  const moving = new Map<string, EntityJsonObject>();
  for (const { id } of placements) {
    const index = values.findIndex((value) => value.id === id);
    if (index >= 0) {
      moving.set(id, values.splice(index, 1)[0]);
    }
  }
  return moving;
}

function insertMovedEntities(
  values: EntityJsonObject[],
  placements: Array<{ id: string; placement: EntityPlacement }>,
  moving: Map<string, EntityJsonObject>,
): void {
  for (const { id, placement } of placements) {
    const value = moving.get(id);
    if (!value) {
      continue;
    }
    const index = resolveEntityPlacementIndex(values, placement);
    values.splice(index, 0, value);
  }
}

function resolveEntityPlacementIndex(
  values: EntityJsonObject[],
  placement: EntityPlacement,
): number {
  const previousIndex =
    placement.previousId !== undefined && placement.previousId !== ''
      ? values.findIndex((candidate) => candidate.id === placement.previousId)
      : -1;
  if (previousIndex >= 0) {
    return previousIndex + 1;
  }
  const nextIndex =
    placement.nextId !== undefined && placement.nextId !== ''
      ? values.findIndex((candidate) => candidate.id === placement.nextId)
      : -1;
  if (nextIndex >= 0) {
    return nextIndex;
  }
  return Math.min(placement.index, values.length);
}
