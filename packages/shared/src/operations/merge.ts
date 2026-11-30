import type { InteractionContentPatch, Story } from '../model/index.js';

function hasOwn<T extends object, K extends PropertyKey>(
  item: T,
  key: K,
): item is T & Record<K, unknown> {
  return Object.prototype.hasOwnProperty.call(item, key);
}

export function mergeServerStory(
  current: Story,
  incoming: Story,
  edited?: { interactionId: string; patch: InteractionContentPatch },
  options: {
    preserveCurrentTriggers?: boolean;
    deletedTriggerIds?: ReadonlySet<string>;
    deletedTriggerInputKeys?: ReadonlySet<string>;
  } = {},
): Story {
  if (incomingStoryIsOlder(current, incoming)) {
    return current;
  }
  return {
    ...incoming,
    interactions: incoming.interactions.map((interaction) => {
      const currentInteraction = current.interactions.find(({ id }) => id === interaction.id);
      return mergeServerInteraction(interaction, currentInteraction, edited, options);
    }),
  };
}

function incomingStoryIsOlder(current: Story, incoming: Story) {
  return (
    current.id === incoming.id &&
    current.revision !== undefined &&
    incoming.revision !== undefined &&
    incoming.revision < current.revision
  );
}

function mergeServerInteraction(
  incoming: Story['interactions'][number],
  current: Story['interactions'][number] | undefined,
  edited: { interactionId: string; patch: InteractionContentPatch } | undefined,
  options: {
    preserveCurrentTriggers?: boolean;
    deletedTriggerIds?: ReadonlySet<string>;
    deletedTriggerInputKeys?: ReadonlySet<string>;
  },
) {
  const triggers = mergeServerTriggers(incoming, current, options);
  if (current === undefined) {
    return { ...incoming, triggers };
  }
  const patch = incoming.id === edited?.interactionId ? edited.patch : undefined;
  return { ...incoming, ...mergeInteractionContent(current, patch), triggers };
}

function mergeServerTriggers(
  incoming: Story['interactions'][number],
  current: Story['interactions'][number] | undefined,
  options: {
    preserveCurrentTriggers?: boolean;
    deletedTriggerIds?: ReadonlySet<string>;
    deletedTriggerInputKeys?: ReadonlySet<string>;
  },
) {
  const triggers =
    options.preserveCurrentTriggers === true && current !== undefined
      ? current.triggers
      : incoming.triggers;
  return triggers
    .filter((trigger) => options.deletedTriggerIds?.has(trigger.id) !== true)
    .map((trigger) => ({
      ...trigger,
      inputInteractionIds: trigger.inputInteractionIds.filter(
        (inputId) => options.deletedTriggerInputKeys?.has(`${trigger.id}:${inputId}`) !== true,
      ),
    }));
}

function mergeInteractionContent(
  current: Story['interactions'][number],
  patch: InteractionContentPatch | undefined,
) {
  return {
    ...mergeInteractionFields(current, patch),
    ...mergeInteractionEffects(current, patch),
  };
}

function mergeInteractionFields(
  current: Story['interactions'][number],
  patch: InteractionContentPatch | undefined,
) {
  return {
    title: mergeContentField({
      patch,
      field: 'title',
      currentValue: current.title,
      clearedValue: '',
      readPatch: ({ title }) => title,
    }),
    body: mergeContentField({
      patch,
      field: 'body',
      currentValue: current.body,
      clearedValue: '',
      readPatch: ({ body }) => body,
    }),
    position: mergeContentField({
      patch,
      field: 'position',
      currentValue: current.position,
      clearedValue: current.position,
      readPatch: ({ position }) => position,
    }),
    locationId: mergeContentField({
      patch,
      field: 'locationId',
      currentValue: current.locationId,
      clearedValue: null,
      readPatch: ({ locationId }) => locationId,
    }),
    characterIds: mergeContentField({
      patch,
      field: 'characterIds',
      currentValue: current.characterIds,
      clearedValue: [],
      readPatch: ({ characterIds }) => characterIds,
    }),
  };
}

function mergeInteractionEffects(
  current: Story['interactions'][number],
  patch: InteractionContentPatch | undefined,
) {
  return {
    statEffects: mergeContentField({
      patch,
      field: 'statEffects',
      currentValue: current.statEffects,
      clearedValue: [],
      readPatch: ({ statEffects }) => statEffects,
    }),
    itemEffects: mergeContentField({
      patch,
      field: 'itemEffects',
      currentValue: current.itemEffects,
      clearedValue: [],
      readPatch: ({ itemEffects }) => itemEffects,
    }),
    conditionalTextBlocks: mergeContentField({
      patch,
      field: 'conditionalTextBlocks',
      currentValue: current.conditionalTextBlocks,
      clearedValue: [],
      readPatch: ({ conditionalTextBlocks }) => conditionalTextBlocks,
    }),
    durationMinutes: mergeContentField({
      patch,
      field: 'durationMinutes',
      currentValue: current.durationMinutes,
      clearedValue: 0,
      readPatch: ({ durationMinutes }) => durationMinutes,
    }),
  };
}

function mergeContentField<T>({
  patch,
  field,
  currentValue,
  clearedValue,
  readPatch,
}: {
  patch: InteractionContentPatch | undefined;
  field: keyof InteractionContentPatch;
  currentValue: T;
  clearedValue: T;
  readPatch: (patch: InteractionContentPatch) => T | undefined;
}): T {
  return hasOwn(patch ?? {}, field) && patch !== undefined
    ? (readPatch(patch) ?? clearedValue)
    : currentValue;
}
