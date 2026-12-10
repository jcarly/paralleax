import {
  isNonEmptyString,
  getTriggerConditions,
  getStoryItemEntries,
  type Interaction,
  type Story,
  type TriggerCondition,
} from '@paralleax/shared';

export type StoryContextReference =
  | { type: 'location'; id: string }
  | { type: 'character'; id: string }
  | { type: 'stat'; id: string }
  | { type: 'item'; id: string };

interface StoryContextLookup {
  reference: StoryContextReference;
  characterStatIds: ReadonlySet<string>;
  locationStatIds: ReadonlySet<string>;
  definitionStatIds: ReadonlySet<string>;
  itemIds: ReadonlySet<string>;
  characterItemIds: ReadonlySet<string>;
  locationItemIds: ReadonlySet<string>;
}

interface ContextEntityReferenceCounts {
  stats?: readonly { statDefinitionId: string }[];
  items?: readonly { itemDefinitionId: string }[];
}

export function countInteractionTextOccurrences(interaction: Interaction, query: string): number {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) {
    return 0;
  }

  const searchableText =
    `${interaction.title} ${interaction.body.replace(/<[^>]*>/g, ' ')}`.toLocaleLowerCase();
  let count = 0;
  let offset = 0;
  while ((offset = searchableText.indexOf(normalizedQuery, offset)) !== -1) {
    count += 1;
    offset += normalizedQuery.length;
  }
  return count;
}

export function getInteractionTextOccurrenceCounts(
  story: Story | undefined,
  query: string,
): Map<string, number> {
  return new Map(
    (story?.interactions ?? []).flatMap((interaction) => {
      const count = countInteractionTextOccurrences(interaction, query);
      return count > 0 ? [[interaction.id, count] as const] : [];
    }),
  );
}

export function getReferencedInteractionIds(
  story: Story | undefined,
  reference: StoryContextReference | undefined,
): string[] {
  if (!story || !reference) {
    return [];
  }
  const context = createStoryContextLookup(story, reference);
  return story.interactions
    .filter((interaction) => referencesStoryContext(interaction, context))
    .map((interaction) => interaction.id);
}

function createStoryContextLookup(
  story: Story,
  reference: StoryContextReference,
): StoryContextLookup {
  const itemEntries = getStoryItemEntries(story);
  return {
    reference,
    characterStatIds: getCharacterStatIds(story, reference),
    locationStatIds: getLocationStatIds(story, reference),
    definitionStatIds: getDefinitionStatIds(story, reference),
    itemIds: new Set(
      itemEntries
        .filter(({ item }) => reference.type === 'item' && item.itemDefinitionId === reference.id)
        .map(({ item }) => item.id),
    ),
    characterItemIds: new Set(
      itemEntries
        .filter(
          ({ ownerType, ownerId }) =>
            reference.type === 'character' && ownerType === 'character' && ownerId === reference.id,
        )
        .map(({ item }) => item.id),
    ),
    locationItemIds: new Set(
      itemEntries
        .filter(
          ({ ownerType, ownerId }) =>
            reference.type === 'location' && ownerType === 'location' && ownerId === reference.id,
        )
        .map(({ item }) => item.id),
    ),
  };
}

function getCharacterStatIds(story: Story, reference: StoryContextReference): Set<string> {
  return new Set(
    (story.characters ?? []).flatMap((character) => {
      if (reference.type === 'character' && character.id === reference.id) {
        return (character.stats ?? []).map(({ id }) => id);
      }
      return reference.type === 'stat'
        ? (character.stats ?? [])
            .filter(({ statDefinitionId }) => statDefinitionId === reference.id)
            .map(({ id }) => id)
        : [];
    }),
  );
}

function getLocationStatIds(story: Story, reference: StoryContextReference): Set<string> {
  return new Set(
    (story.locations ?? []).flatMap((location) =>
      reference.type === 'location' && location.id === reference.id
        ? (location.stats ?? []).map(({ id }) => id)
        : [],
    ),
  );
}

function getDefinitionStatIds(story: Story, reference: StoryContextReference): Set<string> {
  if (reference.type !== 'stat') {
    return new Set();
  }
  return new Set(
    [
      ...(story.stats ?? []),
      ...(story.characters ?? []).flatMap((character) => character.stats ?? []),
      ...(story.locations ?? []).flatMap((location) => location.stats ?? []),
      ...(story.itemDefinitions ?? []).flatMap((definition) => definition.stats ?? []),
    ]
      .filter(({ statDefinitionId }) => statDefinitionId === reference.id)
      .map(({ id }) => id),
  );
}

function referencesStoryContext(interaction: Interaction, context: StoryContextLookup): boolean {
  switch (context.reference.type) {
    case 'location':
      return referencesLocation(interaction, context);
    case 'character':
      return referencesCharacter(interaction, context);
    case 'stat':
      return referencesStat(interaction, context);
    case 'item':
      return referencesItem(interaction, context);
  }
}

function referencesLocation(interaction: Interaction, context: StoryContextLookup): boolean {
  const { reference, locationItemIds, locationStatIds } = context;
  return (
    reference.type === 'location' &&
    (interaction.locationId === reference.id ||
      (interaction.itemEffects ?? []).some(({ itemId }) => hasItemId(locationItemIds, itemId)) ||
      (interaction.statEffects ?? []).some(
        ({ statId, itemId }) => locationStatIds.has(statId) || hasItemId(locationItemIds, itemId),
      ) ||
      getInteractionConditions(interaction).some((condition) =>
        referencesLocationCondition(condition, reference.id, locationStatIds, locationItemIds),
      ))
  );
}

function referencesLocationCondition(
  condition: TriggerCondition,
  locationId: string,
  statIds: ReadonlySet<string>,
  itemIds: ReadonlySet<string>,
): boolean {
  if ('locationId' in condition && condition.locationId === locationId) {
    return true;
  }
  return (
    'statId' in condition && (statIds.has(condition.statId) || hasItemId(itemIds, condition.itemId))
  );
}

function referencesCharacter(interaction: Interaction, context: StoryContextLookup): boolean {
  const { reference, characterStatIds, characterItemIds } = context;
  return (
    reference.type === 'character' &&
    ((interaction.characterIds ?? []).includes(reference.id) ||
      (interaction.statEffects ?? []).some(({ statId }) => characterStatIds.has(statId)) ||
      (interaction.itemEffects ?? []).some(
        ({ characterId, itemId }) =>
          characterId === reference.id || hasItemId(characterItemIds, itemId),
      ) ||
      (interaction.statEffects ?? []).some(({ itemId }) =>
        hasDefinedItemId(characterItemIds, itemId),
      ) ||
      getInteractionConditions(interaction).some((condition) =>
        referencesCharacterCondition(condition, reference.id, characterStatIds),
      ))
  );
}

function referencesCharacterCondition(
  condition: TriggerCondition,
  characterId: string,
  statIds: ReadonlySet<string>,
): boolean {
  return (
    ('characterId' in condition && condition.characterId === characterId) ||
    ('statId' in condition && statIds.has(condition.statId))
  );
}

function referencesStat(interaction: Interaction, context: StoryContextLookup): boolean {
  const { definitionStatIds } = context;
  return (
    (interaction.statEffects ?? []).some(({ statId }) => definitionStatIds.has(statId)) ||
    getInteractionConditions(interaction).some(
      (condition) => 'statId' in condition && definitionStatIds.has(condition.statId),
    )
  );
}

function referencesItem(interaction: Interaction, context: StoryContextLookup): boolean {
  const { reference, itemIds } = context;
  return (
    reference.type === 'item' &&
    ((interaction.itemEffects ?? []).some(
      ({ itemDefinitionId, itemId }) =>
        itemDefinitionId === reference.id || hasItemId(itemIds, itemId),
    ) ||
      (interaction.statEffects ?? []).some(({ itemId }) => hasDefinedItemId(itemIds, itemId)) ||
      getInteractionConditions(interaction).some(
        (condition) =>
          isItemConditionFor(condition, reference.id) ||
          ('statId' in condition && hasDefinedItemId(itemIds, condition.itemId)),
      ))
  );
}

function getInteractionConditions(interaction: Interaction): TriggerCondition[] {
  return interaction.triggers.flatMap(getTriggerConditions);
}

function hasItemId(itemIds: ReadonlySet<string>, itemId: string | undefined): boolean {
  return isNonEmptyString(itemId) && itemIds.has(itemId);
}

function hasDefinedItemId(itemIds: ReadonlySet<string>, itemId: string | undefined): boolean {
  return itemId !== undefined && itemIds.has(itemId);
}

export function getStoryContextCategorySuggestions(items: Array<{ category?: string }>) {
  const categories = items
    .map(({ category }) => category?.trim())
    .filter((category): category is string => category !== undefined && category !== '');
  return [...new Set(categories)].sort((left, right) => left.localeCompare(right));
}

export function matchesStoryContextSearch(
  entity: { name: string; category?: string },
  query: string,
) {
  return [entity.name, entity.category ?? ''].some((value) =>
    value.toLocaleLowerCase().includes(query),
  );
}

export function getStoryContextReferenceCounts(story: Story | undefined) {
  const locations = new Map<string, number>();
  const characters = new Map<string, number>();
  const stats = new Map<string, number>();
  const items = new Map<string, number>();
  const sources = getStoryReferenceCountSources(story);

  addInteractionReferenceCounts(sources.interactions, { locations, characters });
  addOwnerReferenceCounts(sources.characters, { stats, items });
  addOwnerReferenceCounts(sources.locations, { stats, items });
  addStatReferenceCounts(sources.stats, stats);
  addDefinitionStatReferenceCounts(sources.itemDefinitions, stats);

  return { locations, characters, stats, items };
}

function getStoryReferenceCountSources(story: Story | undefined) {
  return {
    interactions: optionalList(story?.interactions),
    characters: optionalList(story?.characters),
    locations: optionalList(story?.locations),
    stats: optionalList(story?.stats),
    itemDefinitions: optionalList(story?.itemDefinitions),
  };
}

function optionalList<T>(items: readonly T[] | undefined): readonly T[] {
  return items ?? [];
}

function addInteractionReferenceCounts(
  interactions: readonly Interaction[],
  counts: { locations: Map<string, number>; characters: Map<string, number> },
): void {
  for (const interaction of interactions) {
    if (isNonEmptyString(interaction.locationId)) {
      incrementReferenceCount(counts.locations, interaction.locationId);
    }
    for (const characterId of interaction.characterIds ?? []) {
      incrementReferenceCount(counts.characters, characterId);
    }
  }
}

function addOwnerReferenceCounts(
  owners: readonly ContextEntityReferenceCounts[],
  counts: { stats: Map<string, number>; items: Map<string, number> },
): void {
  for (const owner of owners) {
    addStatReferenceCounts(owner.stats ?? [], counts.stats);
    for (const item of owner.items ?? []) {
      incrementReferenceCount(counts.items, item.itemDefinitionId);
    }
  }
}

function addStatReferenceCounts(
  assignments: readonly { statDefinitionId: string }[],
  counts: Map<string, number>,
): void {
  for (const assignment of assignments) {
    incrementReferenceCount(counts, assignment.statDefinitionId);
  }
}

function addDefinitionStatReferenceCounts(
  definitions: readonly { stats?: readonly { statDefinitionId: string }[] }[],
  counts: Map<string, number>,
): void {
  for (const definition of definitions) {
    addStatReferenceCounts(definition.stats ?? [], counts);
  }
}

function incrementReferenceCount(counts: Map<string, number>, id: string): void {
  counts.set(id, (counts.get(id) ?? 0) + 1);
}

function isItemConditionFor(condition: TriggerCondition, itemDefinitionId: string): boolean {
  return 'itemDefinitionId' in condition && condition.itemDefinitionId === itemDefinitionId;
}
