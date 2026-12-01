import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  isNonEmptyString,
  getTriggerAppearanceProbability,
  getTriggerConditionGroups,
  getTriggerTimerSeconds,
  getStatValueType,
  isStatValueOfType,
  expressionReferencesAny,
  removeStatConditionsReferencing,
  cleanStatConditionalTextReferences,
  type StatAssignment,
  type StatDefinition,
  type StatValue,
  type StatValueType,
  type Story,
} from '@paralleax/shared';

export type StatOwnerType = 'story' | 'character' | 'location' | 'itemDefinition';

type StatDefinitionInput = {
  name: string;
  valueType: StatValueType;
  category?: string;
  imageUrl?: string;
  changePerHour?: number;
};

type StatAssignmentInput = {
  statDefinitionId: string;
  ownerType: StatOwnerType;
  ownerId?: string;
  initialValue: unknown;
};

export type StatAssignmentReference = {
  assignment: StatAssignment;
  ownerType: StatOwnerType;
  ownerId?: string;
};

export function createStatDefinition(
  story: Story,
  id: string,
  input: StatDefinitionInput,
): StatDefinition {
  const definition = statDefinitionFromInput(id, input);
  (story.statDefinitions ??= []).push(definition);
  return definition;
}

function statDefinitionFromInput(id: string, input: StatDefinitionInput): StatDefinition {
  const name = requiredStatName(input.name);
  validateChangePerHour(input.valueType, input.changePerHour);
  return {
    id,
    name,
    valueType: input.valueType,
    ...optionalCategory(input.category),
    ...optionalImageUrl(input.imageUrl),
    ...optionalChangePerHour(input.valueType, input.changePerHour),
  };
}

function requiredStatName(name: string) {
  const normalized = name.trim();
  if (!normalized) {
    throw new BadRequestException('Stat name cannot be blank');
  }
  return normalized;
}

function validateChangePerHour(valueType: StatValueType, changePerHour?: number) {
  if (valueType !== 'number' && changePerHour !== undefined && changePerHour !== 0) {
    throw new BadRequestException('Only numeric stats can change over time');
  }
}

function optionalCategory(category?: string) {
  const normalized = category?.trim();
  return isNonEmptyString(normalized) ? { category: normalized } : {};
}

function optionalImageUrl(imageUrl?: string) {
  const normalized = imageUrl?.trim();
  return isNonEmptyString(normalized) ? { imageUrl: normalized } : {};
}

function optionalChangePerHour(valueType: StatValueType, changePerHour?: number) {
  return valueType === 'number' && changePerHour !== undefined && changePerHour !== 0
    ? { changePerHour }
    : {};
}

export function updateStatDefinition(
  story: Story,
  id: string,
  input: { name?: string; category?: string; imageUrl?: string; changePerHour?: number },
): StatDefinition {
  const definition = findStatDefinition(story, id);
  updateStatName(definition, input.name);
  updateStatCategory(definition, input.category);
  updateStatImageUrl(definition, input.imageUrl);
  updateStatChangePerHour(definition, input.changePerHour);
  return definition;
}

function updateStatName(definition: StatDefinition, name?: string) {
  if (name !== undefined) {
    definition.name = requiredStatName(name);
  }
}

function updateStatCategory(definition: StatDefinition, category?: string) {
  if (category === undefined) {
    return;
  }
  const normalized = category.trim();
  if (normalized) {
    definition.category = normalized;
  } else {
    delete definition.category;
  }
}

function updateStatImageUrl(definition: StatDefinition, imageUrl?: string) {
  if (imageUrl === undefined) {
    return;
  }
  const normalized = imageUrl.trim();
  if (normalized) {
    definition.imageUrl = normalized;
  } else {
    delete definition.imageUrl;
  }
}

function updateStatChangePerHour(definition: StatDefinition, changePerHour?: number) {
  if (changePerHour === undefined) {
    return;
  }
  if (getStatValueType(definition) !== 'number' && changePerHour !== 0) {
    throw new BadRequestException('Only numeric stats can change over time');
  }
  if (changePerHour) {
    definition.changePerHour = changePerHour;
  } else {
    delete definition.changePerHour;
  }
}

export function deleteStatDefinition(story: Story, id: string) {
  findStatDefinition(story, id);
  const assignmentIds = new Set(
    getStatAssignments(story)
      .filter(({ assignment }) => assignment.statDefinitionId === id)
      .map(({ assignment }) => assignment.id),
  );
  story.statDefinitions = (story.statDefinitions ?? []).filter(
    (definition) => definition.id !== id,
  );
  removeStatAssignments(story, assignmentIds);
}

export function createStatAssignment(
  story: Story,
  id: string,
  input: StatAssignmentInput,
): StatAssignment {
  const definition = findStatDefinition(story, input.statDefinitionId);
  const initialValue = assertStatValue(input.initialValue, definition);
  const assignments = ownerAssignments(story, input.ownerType, input.ownerId);
  if (assignments.some(({ statDefinitionId }) => statDefinitionId === input.statDefinitionId)) {
    throw new BadRequestException('An owner can only assign a stat once');
  }
  const assignment = { id, statDefinitionId: definition.id, initialValue };
  assignments.push(assignment);
  return assignment;
}

export function updateStatAssignment(
  story: Story,
  id: string,
  initialValue: unknown,
): StatAssignment {
  const reference = findStatAssignment(story, id);
  const definition = findStatDefinition(story, reference.assignment.statDefinitionId);
  reference.assignment.initialValue = assertStatValue(initialValue, definition);
  return reference.assignment;
}

export function deleteStatAssignment(story: Story, id: string) {
  findStatAssignment(story, id);
  removeStatAssignments(story, new Set([id]));
}

export function findStatDefinition(story: Story, id: string): StatDefinition {
  const definition = (story.statDefinitions ?? []).find((candidate) => candidate.id === id);
  if (!definition) {
    throw new NotFoundException('Stat definition not found');
  }
  return definition;
}

export function findStatAssignment(story: Story, id: string): StatAssignmentReference {
  const reference = getStatAssignments(story).find(({ assignment }) => assignment.id === id);
  if (!reference) {
    throw new NotFoundException('Stat assignment not found');
  }
  return reference;
}

export function getStatAssignments(story: Story): StatAssignmentReference[] {
  return [
    ...(story.stats ?? []).map((assignment) => ({ assignment, ownerType: 'story' as const })),
    ...(story.characters ?? []).flatMap((character) =>
      (character.stats ?? []).map((assignment) => ({
        assignment,
        ownerType: 'character' as const,
        ownerId: character.id,
      })),
    ),
    ...(story.locations ?? []).flatMap((location) =>
      (location.stats ?? []).map((assignment) => ({
        assignment,
        ownerType: 'location' as const,
        ownerId: location.id,
      })),
    ),
    ...(story.itemDefinitions ?? []).flatMap((definition) =>
      (definition.stats ?? []).map((assignment) => ({
        assignment,
        ownerType: 'itemDefinition' as const,
        ownerId: definition.id,
      })),
    ),
  ];
}

function ownerAssignments(
  story: Story,
  ownerType: StatOwnerType,
  ownerId?: string,
): StatAssignment[] {
  if (ownerType === 'story') {
    if (ownerId !== undefined) {
      throw new BadRequestException('Story stats do not use an owner id');
    }
    return (story.stats ??= []);
  }
  if (!isNonEmptyString(ownerId)) {
    throw new BadRequestException('Stat owner id is required');
  }
  switch (ownerType) {
    case 'character':
      return ownerStatAssignments(story.characters, ownerId);
    case 'location':
      return ownerStatAssignments(story.locations, ownerId);
    case 'itemDefinition':
      return ownerStatAssignments(story.itemDefinitions, ownerId);
  }
}

function ownerStatAssignments<TOwner extends { id: string; stats?: StatAssignment[] }>(
  owners: TOwner[] | undefined,
  ownerId: string,
) {
  const owner = (owners ?? []).find(({ id }) => id === ownerId);
  if (!owner) {
    throw new BadRequestException('Stat owner must belong to the same story');
  }
  return (owner.stats ??= []);
}

export function assertStatValue(value: unknown, definition: StatDefinition): StatValue {
  if (
    (typeof value !== 'number' && typeof value !== 'boolean' && typeof value !== 'string') ||
    !isStatValueOfType(value, getStatValueType(definition))
  ) {
    throw new BadRequestException(`Stat value must be a ${getStatValueType(definition)}`);
  }
  return value;
}

function removeStatAssignments(story: Story, assignmentIds: ReadonlySet<string>) {
  story.stats = (story.stats ?? []).filter(({ id }) => !assignmentIds.has(id));
  removeAssignmentsFromOwners(story.characters, assignmentIds);
  removeAssignmentsFromOwners(story.locations, assignmentIds);
  removeAssignmentsFromOwners(story.itemDefinitions, assignmentIds);
  for (const interaction of story.interactions) {
    removeStatReferencesFromInteraction(interaction, assignmentIds);
  }
}

function removeAssignmentsFromOwners<TOwner extends { stats?: StatAssignment[] }>(
  owners: TOwner[] | undefined,
  assignmentIds: ReadonlySet<string>,
) {
  for (const owner of owners ?? []) {
    owner.stats = (owner.stats ?? []).filter(({ id }) => !assignmentIds.has(id));
  }
}

function removeStatReferencesFromInteraction(
  interaction: Story['interactions'][number],
  assignmentIds: ReadonlySet<string>,
) {
  Object.assign(interaction, cleanStatConditionalTextReferences(interaction, assignmentIds));
  interaction.statEffects = (interaction.statEffects ?? []).filter(
    ({ statId, expression }) =>
      !assignmentIds.has(statId) && !expressionReferencesAny(expression, assignmentIds),
  );
  for (const trigger of interaction.triggers) {
    removeStatReferencesFromTrigger(trigger, assignmentIds);
  }
}

function removeStatReferencesFromTrigger(
  trigger: Story['interactions'][number]['triggers'][number],
  assignmentIds: ReadonlySet<string>,
) {
  trigger.conditionGroups = getTriggerConditionGroups(trigger).map((group) => ({
    ...group,
    conditions: removeStatConditionsReferencing(group.conditions, assignmentIds),
  }));
  trigger.appearanceProbability = getTriggerAppearanceProbability(trigger);
  trigger.timerSeconds = getTriggerTimerSeconds(trigger);
  delete trigger.conditions;
}
