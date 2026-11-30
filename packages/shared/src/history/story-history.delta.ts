import type { Story } from '../model/stories.js';
import { toCanonicalTrigger } from '../triggers/model.js';
import {
  cloneJson,
  isEntityArray,
  isJsonObject,
  jsonEquals,
  toJsonValue,
} from './story-history.json.js';
import type {
  EntityArrayDelta,
  EntityDeltaEntry,
  EntityJsonObject,
  EntityPlacement,
  JsonObject,
  JsonValue,
  StoryChangeDelta,
  ValueDelta,
} from './story-history.types.js';

export const authoredStoryKeys = [
  'id',
  'title',
  'startDateTime',
  'locations',
  'characters',
  'stats',
  'statDefinitions',
  'itemDefinitions',
  'groups',
  'graphDecorations',
  'interactions',
] as const;

/**
 * Builds a compact, reversible delta for canonical authored Story content.
 * Access, capabilities, ownership, timestamps, and revisions deliberately stay
 * outside this projection because they have different lifecycles.
 */
export function createStoryChangeDelta(before: Story, after: Story): StoryChangeDelta | undefined {
  return createDelta(true, authoredStoryProjection(before), true, authoredStoryProjection(after));
}

/** Returns the exact reversible event representing the opposite change. */
export function invertStoryChangeDelta(delta: StoryChangeDelta): StoryChangeDelta {
  if (delta.kind === 'value') {
    return {
      kind: 'value',
      beforeExists: delta.afterExists,
      afterExists: delta.beforeExists,
      ...(delta.afterExists ? { before: delta.after } : {}),
      ...(delta.beforeExists ? { after: delta.before } : {}),
    };
  }
  if (delta.kind === 'object') {
    return {
      kind: 'object',
      fields: Object.fromEntries(
        Object.entries(delta.fields).map(([key, field]) => [key, invertStoryChangeDelta(field)]),
      ),
    };
  }
  return {
    kind: 'entities',
    entries: Object.fromEntries(
      Object.entries(delta.entries).map(([id, entry]) => [
        id,
        {
          ...(entry.delta !== undefined ? { delta: invertStoryChangeDelta(entry.delta) } : {}),
          ...(entry.move === true ? { move: true } : {}),
          before: { ...entry.after },
          after: { ...entry.before },
        },
      ]),
    ),
  };
}

/** Identifies a delta that changes only existing interaction or Trigger positions. */
export function isStoryGraphPositionDelta(delta: StoryChangeDelta): boolean {
  if (delta.kind !== 'object' || Object.keys(delta.fields).length !== 1) {
    return false;
  }
  const interactions = delta.fields.interactions;
  if (!Object.hasOwn(delta.fields, 'interactions') || interactions.kind !== 'entities') {
    return false;
  }
  const entries = Object.values(interactions.entries);
  return entries.length > 0 && entries.every(isInteractionGraphPositionEntry);
}

function isInteractionGraphPositionEntry(entry: EntityDeltaEntry): boolean {
  if (entry.move === true || entry.delta?.kind !== 'object') {
    return false;
  }
  const fields = Object.entries(entry.delta.fields);
  return (
    fields.length > 0 &&
    fields.every(([key, delta]) => {
      if (key === 'position') {
        return isPositionDelta(delta);
      }
      if (key !== 'triggers' || delta.kind !== 'entities') {
        return false;
      }
      const triggerEntries = Object.values(delta.entries);
      return triggerEntries.length > 0 && triggerEntries.every(isTriggerGraphPositionEntry);
    })
  );
}

function isTriggerGraphPositionEntry(entry: EntityDeltaEntry): boolean {
  if (entry.move === true || entry.delta?.kind !== 'object') {
    return false;
  }
  const fields = Object.entries(entry.delta.fields);
  return fields.length === 1 && fields[0][0] === 'position' && isPositionDelta(fields[0][1]);
}

function isPositionDelta(delta: StoryChangeDelta): boolean {
  if (delta.kind === 'value') {
    return (
      (!delta.beforeExists || isPositionValue(delta.before)) &&
      (!delta.afterExists || isPositionValue(delta.after))
    );
  }
  if (delta.kind !== 'object') {
    return false;
  }
  const fields = Object.entries(delta.fields);
  return (
    fields.length > 0 &&
    fields.every(([key, field]) => (key === 'x' || key === 'y') && field.kind === 'value')
  );
}

function isPositionValue(value: JsonValue | undefined): boolean {
  return isJsonObject(value) && typeof value.x === 'number' && typeof value.y === 'number';
}

/**
 * Applies a recorded change either in its original direction or in reverse.
 * Every changed value is checked against the value originally observed on that
 * side of the event, so unrelated later edits survive while overlapping edits
 * produce an explicit conflict.
 */
export function authoredStoryProjection(story: Story): JsonValue {
  return toJsonValue({
    id: story.id,
    title: story.title,
    ...(story.startDateTime === undefined ? {} : { startDateTime: story.startDateTime }),
    locations: (story.locations ?? []).map((location) => ({
      ...location,
      stats: location.stats ?? [],
      items: location.items ?? [],
    })),
    characters: (story.characters ?? []).map((character) => ({
      ...character,
      stats: character.stats ?? [],
      items: character.items ?? [],
    })),
    stats: story.stats ?? [],
    statDefinitions: story.statDefinitions ?? [],
    itemDefinitions: (story.itemDefinitions ?? []).map((definition) => ({
      ...definition,
      stats: definition.stats ?? [],
    })),
    groups: story.groups ?? [],
    graphDecorations: story.graphDecorations ?? [],
    interactions: story.interactions.map((interaction) => ({
      ...interaction,
      characterIds: interaction.characterIds ?? [],
      statEffects: interaction.statEffects ?? [],
      itemEffects: interaction.itemEffects ?? [],
      conditionalTextBlocks: interaction.conditionalTextBlocks ?? [],
      triggers: interaction.triggers.map((trigger) => ({
        ...toCanonicalTrigger(trigger),
        inputInteractionIds: trigger.inputInteractionIds,
      })),
    })),
  });
}

function createDelta(
  beforeExists: boolean,
  before: JsonValue | undefined,
  afterExists: boolean,
  after: JsonValue | undefined,
): StoryChangeDelta | undefined {
  if (!beforeExists && !afterExists) {
    return undefined;
  }
  const objects = getObjectChange(beforeExists, before, afterExists, after);
  if (objects) {
    return createObjectDelta(...objects);
  }
  const entityArrays = getNonemptyEntityArrayChange(beforeExists, before, afterExists, after);
  if (entityArrays) {
    return createEntityArrayDelta(...entityArrays);
  }
  if (isSameExistingValue(beforeExists, before, afterExists, after)) {
    return undefined;
  }
  return createValueDelta(beforeExists, before, afterExists, after);
}

function getObjectChange(
  beforeExists: boolean,
  before: JsonValue | undefined,
  afterExists: boolean,
  after: JsonValue | undefined,
): [JsonObject, JsonObject] | undefined {
  if (!beforeExists || !afterExists || !isJsonObject(before) || !isJsonObject(after)) {
    return undefined;
  }
  return [before, after];
}

function createObjectDelta(before: JsonObject, after: JsonObject): StoryChangeDelta | undefined {
  const fields: Record<string, StoryChangeDelta> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const fieldDelta = createDelta(
      Object.hasOwn(before, key),
      before[key],
      Object.hasOwn(after, key),
      after[key],
    );
    if (fieldDelta) {
      fields[key] = fieldDelta;
    }
  }
  return Object.keys(fields).length > 0 ? { kind: 'object', fields } : undefined;
}

function getNonemptyEntityArrayChange(
  beforeExists: boolean,
  before: JsonValue | undefined,
  afterExists: boolean,
  after: JsonValue | undefined,
): [EntityJsonObject[], EntityJsonObject[]] | undefined {
  if (
    !beforeExists ||
    !afterExists ||
    !Array.isArray(before) ||
    !Array.isArray(after) ||
    !isEntityArray(before) ||
    !isEntityArray(after) ||
    before.length + after.length === 0
  ) {
    return undefined;
  }
  return [before, after];
}

function isSameExistingValue(
  beforeExists: boolean,
  before: JsonValue | undefined,
  afterExists: boolean,
  after: JsonValue | undefined,
): boolean {
  return (
    isExistingJsonValue(beforeExists, before) &&
    isExistingJsonValue(afterExists, after) &&
    jsonEquals(before, after)
  );
}

function createValueDelta(
  beforeExists: boolean,
  before: JsonValue | undefined,
  afterExists: boolean,
  after: JsonValue | undefined,
): ValueDelta {
  const hasBefore = isExistingJsonValue(beforeExists, before);
  const hasAfter = isExistingJsonValue(afterExists, after);
  return {
    kind: 'value',
    beforeExists,
    afterExists,
    ...(hasBefore ? { before: cloneJson(before) } : {}),
    ...(hasAfter ? { after: cloneJson(after) } : {}),
  };
}

function isExistingJsonValue(exists: boolean, value: JsonValue | undefined): value is JsonValue {
  return exists && value !== undefined;
}

function createEntityArrayDelta(
  before: EntityJsonObject[],
  after: EntityJsonObject[],
): EntityArrayDelta | undefined {
  const beforeById = new Map(before.map((value) => [value.id, value]));
  const afterById = new Map(after.map((value) => [value.id, value]));
  const movedIds = getMovedEntityIds(before, after, beforeById, afterById);
  const beforePlacements = entityPlacements(before);
  const afterPlacements = entityPlacements(after);
  const context = { beforeById, afterById, movedIds, beforePlacements, afterPlacements };
  const entries: Record<string, EntityDeltaEntry> = {};
  for (const id of new Set([...beforeById.keys(), ...afterById.keys()])) {
    const entry = createEntityDeltaEntry(id, context);
    if (entry) {
      entries[id] = entry;
    }
  }
  return Object.keys(entries).length > 0 ? { kind: 'entities', entries } : undefined;
}

function getMovedEntityIds(
  before: EntityJsonObject[],
  after: EntityJsonObject[],
  beforeById: Map<string, EntityJsonObject>,
  afterById: Map<string, EntityJsonObject>,
): Set<string> {
  const commonIds = new Set([...beforeById.keys()].filter((id) => afterById.has(id)));
  const beforeCommon = before.map(({ id }) => id).filter((id) => commonIds.has(id));
  const afterCommon = after.map(({ id }) => id).filter((id) => commonIds.has(id));
  if (jsonEquals(beforeCommon, afterCommon)) {
    return new Set();
  }

  const beforeIndexes = new Map(beforeCommon.map((id, index) => [id, index]));
  const afterIndexes = new Map(afterCommon.map((id, index) => [id, index]));
  return new Set([...commonIds].filter((id) => beforeIndexes.get(id) !== afterIndexes.get(id)));
}

function createEntityDeltaEntry(
  id: string,
  context: {
    beforeById: Map<string, EntityJsonObject>;
    afterById: Map<string, EntityJsonObject>;
    movedIds: Set<string>;
    beforePlacements: Map<string, EntityPlacement>;
    afterPlacements: Map<string, EntityPlacement>;
  },
): EntityDeltaEntry | undefined {
  const previous = context.beforeById.get(id);
  const next = context.afterById.get(id);
  const delta = createDelta(previous !== undefined, previous, next !== undefined, next);
  const move = previous === undefined || next === undefined || context.movedIds.has(id);
  if (!delta && !move) {
    return undefined;
  }
  return {
    ...(delta ? { delta } : {}),
    ...(move ? { move: true } : {}),
    before: context.beforePlacements.get(id) ?? { index: -1 },
    after: context.afterPlacements.get(id) ?? { index: -1 },
  };
}

function entityPlacements(values: EntityJsonObject[]): Map<string, EntityPlacement> {
  return new Map(
    values.map((value, index) => [
      value.id,
      {
        index,
        ...(index > 0 ? { previousId: values[index - 1].id } : {}),
        ...(index < values.length - 1 ? { nextId: values[index + 1].id } : {}),
      },
    ]),
  );
}
