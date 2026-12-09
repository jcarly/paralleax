import { z } from 'zod';
import type { NativeStoryContent } from './native-story.js';

type StoryObjectMode = 'strict' | 'strip';

function storyObject<Shape extends z.ZodRawShape>(shape: Shape, mode: StoryObjectMode) {
  return mode === 'strict' ? z.strictObject(shape) : z.object(shape);
}

function createStorySchemaPrimitives(mode: StoryObjectMode) {
  const object = <Shape extends z.ZodRawShape>(shape: Shape) => storyObject(shape, mode);
  // IDs become keys in reader state and history records; prototype keys are unsafe.
  const id = z
    .string()
    .min(1)
    .refine((value) => !['__proto__', 'prototype', 'constructor'].includes(value));
  return { object, id, position: object({ x: z.number(), y: z.number() }) };
}

function createContextSchemas(primitives: ReturnType<typeof createStorySchemaPrimitives>) {
  const { object, id } = primitives;
  const statValue = z.union([z.number(), z.boolean(), z.string()]);
  const statAssignment = object({ id, statDefinitionId: id, initialValue: statValue });
  const statDefinition = object({
    id,
    name: z.string(),
    valueType: z.enum(['number', 'boolean', 'string']).optional(),
    category: z.string().optional(),
    imageUrl: z.string().optional(),
    changePerHour: z.number().optional(),
  });
  const itemInstance = object({
    id,
    itemDefinitionId: id,
    parentItemId: id.optional(),
    relationshipType: z
      .enum(['contained', 'equipped', 'attached', 'part_of', 'installed', 'worn', 'held'])
      .optional(),
    slotKey: z.string().optional(),
  });
  const contextFields = {
    id,
    name: z.string(),
    description: z.string(),
    category: z.string().optional(),
    imageUrl: z.string().optional(),
    stats: z.array(statAssignment).optional(),
  };
  const location = object({ ...contextFields, items: z.array(itemInstance).optional() });
  const character = object({
    ...contextFields,
    items: z.array(itemInstance).optional(),
    isPlayable: z.boolean().optional(),
  });
  const itemDefinition = object(contextFields);

  return { statValue, statAssignment, statDefinition, location, character, itemDefinition };
}

function createConditionSchemas(
  primitives: ReturnType<typeof createStorySchemaPrimitives>,
  statValue: ReturnType<typeof createContextSchemas>['statValue'],
) {
  const { object, id } = primitives;
  const temporal = object({
    dates: z.array(z.string()).optional(),
    dateRanges: z.array(object({ startDate: z.string(), endDate: z.string() })).optional(),
    weekdays: z
      .array(z.enum(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']))
      .optional(),
    timeSlots: z.array(object({ startTime: z.string(), endTime: z.string() })).optional(),
  });
  const statConditionFields = {
    statId: id,
    itemId: id.optional(),
    operator: z.enum(['eq', 'neq', 'lt', 'lte', 'gt', 'gte']),
  };
  const condition = z.union([
    object({ interactionId: id, hasBeenVisited: z.boolean() }),
    object({ locationId: id, isCurrentLocation: z.boolean() }),
    object({ characterId: id, isPresent: z.boolean() }),
    object({ itemDefinitionId: id, isOwned: z.boolean() }),
    object({ temporal }),
    object({ ...statConditionFields, value: statValue }),
    object({ ...statConditionFields, expression: z.string() }),
    object({ ...statConditionFields, comparisonStatId: id, comparisonItemId: id.optional() }),
  ]);
  return { condition, conditionGroup: object({ id, conditions: z.array(condition) }) };
}

function createTriggerSchema(
  primitives: ReturnType<typeof createStorySchemaPrimitives>,
  conditions: ReturnType<typeof createConditionSchemas>,
) {
  const { object, id, position } = primitives;
  const { condition, conditionGroup } = conditions;
  return object({
    id,
    probabilityKey: z.string().optional(),
    inputInteractionIds: z.array(id),
    conditions: z.array(condition).optional(),
    conditionGroups: z.array(conditionGroup).optional(),
    appearanceProbability: z.number().optional(),
    timerSeconds: z.number().nullable().optional(),
    position: position.optional(),
  });
}

function createInteractionSchema(
  primitives: ReturnType<typeof createStorySchemaPrimitives>,
  conditions: ReturnType<typeof createConditionSchemas>,
  trigger: ReturnType<typeof createTriggerSchema>,
  statValue: ReturnType<typeof createContextSchemas>['statValue'],
) {
  const { object, id, position } = primitives;
  const statEffect = object({
    statId: id,
    itemId: id.optional(),
    operation: z.enum(['add', 'set']),
    value: statValue.optional(),
    expression: z.string().optional(),
  });
  const itemEffect = object({
    itemId: id.optional(),
    itemDefinitionId: id.optional(),
    characterId: id.optional(),
    operation: z.enum(['obtain', 'lose']),
  });
  return object({
    id,
    title: z.string(),
    body: z.string(),
    position,
    locationId: id.nullable().optional(),
    characterIds: z.array(id).optional(),
    statEffects: z.array(statEffect).optional(),
    itemEffects: z.array(itemEffect).optional(),
    conditionalTextBlocks: z
      .array(object({ id, conditions: z.array(conditions.condition) }))
      .optional(),
    durationMinutes: z.number().optional(),
    triggers: z.array(trigger),
  });
}

function createGraphDecorationSchema(
  object: ReturnType<typeof createStorySchemaPrimitives>['object'],
  id: ReturnType<typeof createStorySchemaPrimitives>['id'],
  position: ReturnType<typeof createStorySchemaPrimitives>['position'],
) {
  return z.discriminatedUnion('kind', [
    object({
      id,
      kind: z.literal('frame'),
      position,
      color: z.string(),
      width: z.number(),
      height: z.number(),
    }),
    object({
      id,
      kind: z.literal('text'),
      position,
      color: z.string(),
      text: z.string(),
      fontSize: z.number(),
      fontFamily: z.enum(['sans', 'serif', 'monospace', 'display']),
      fontWeight: z.enum(['normal', 'bold']),
      fontStyle: z.enum(['normal', 'italic']),
    }),
  ]);
}

function createStoryContentSchema(mode: StoryObjectMode) {
  const primitives = createStorySchemaPrimitives(mode);
  const contexts = createContextSchemas(primitives);
  const conditions = createConditionSchemas(primitives, contexts.statValue);
  const trigger = createTriggerSchema(primitives, conditions);
  const interaction = createInteractionSchema(primitives, conditions, trigger, contexts.statValue);
  const { object, id, position } = primitives;
  const { location, character, statAssignment, statDefinition, itemDefinition } = contexts;
  const group = object({
    id,
    title: z.string(),
    interactionIds: z.array(id),
    parentGroupId: id.optional(),
  });

  return object({
    title: z.string(),
    startDateTime: z.string().optional(),
    interactions: z.array(interaction),
    locations: z.array(location).optional(),
    characters: z.array(character).optional(),
    stats: z.array(statAssignment).optional(),
    statDefinitions: z.array(statDefinition).optional(),
    itemDefinitions: z.array(itemDefinition).optional(),
    groups: z.array(group).optional(),
    graphDecorations: z.array(createGraphDecorationSchema(object, id, position)).optional(),
  }) satisfies z.ZodType<NativeStoryContent>;
}

/** Native imports reject unknown properties at every level. */
export const nativeStoryContentSchema = createStoryContentSchema('strict');

/** HTTP responses strip unknown properties while validating the same authored Story shape. */
export const storyContentResponseSchema = createStoryContentSchema('strip');
