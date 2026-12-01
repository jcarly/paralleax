import {
  getStatValueType,
  isNonEmptyString,
  updateInteractionInStory,
  type Interaction,
  type StatEffect,
  type Story,
} from '@paralleax/shared';
import type { TFunction } from 'i18next';
import { getStatTargets, type StatTarget } from '../storyStats';
import { getInteractionEffectSummaries } from '../features/story/interactionEffectSummaries';
import {
  initialEffectValue,
  isSameStatTarget,
  type EffectType,
} from './interactionInspectorEffectsModel';

export function getInteractionEffectModel({
  story,
  interaction,
  t,
}: {
  story: Story;
  interaction: Interaction;
  t: TFunction;
}) {
  const characters = story.characters ?? [];
  const itemDefinitions = story.itemDefinitions ?? [];
  const statTargets = getStatTargets(story);
  const statEffects = interaction.statEffects ?? [];
  const availableStatTarget = statTargets.find(
    (target) => !statEffects.some((effect) => isSameStatTarget(effect, target)),
  );
  const availableItemEffect = findAvailableItemEffect(characters, itemDefinitions, interaction);
  return {
    characters,
    itemDefinitions,
    statTargets,
    statEffects,
    availableStatTarget,
    availableItemEffect,
    effectSummaries: getInteractionEffectSummaries(story, interaction, t),
    unavailableReasons: getEffectUnavailableReasons({
      availableStatTarget,
      availableItemEffect,
      characters,
      itemDefinitions,
      statTargets,
      t,
    }),
  };
}

function findAvailableItemEffect(
  characters: NonNullable<Story['characters']>,
  itemDefinitions: NonNullable<Story['itemDefinitions']>,
  interaction: Interaction,
) {
  return characters
    .flatMap((character) => itemDefinitions.map((definition) => ({ character, definition })))
    .find(
      ({ character, definition }) =>
        !(interaction.itemEffects ?? []).some(
          ({ itemDefinitionId, characterId }) =>
            itemDefinitionId === definition.id && characterId === character.id,
        ),
    );
}

function getEffectUnavailableReasons({
  availableStatTarget,
  availableItemEffect,
  characters,
  itemDefinitions,
  statTargets,
  t,
}: {
  availableStatTarget: StatTarget | undefined;
  availableItemEffect: ReturnType<typeof findAvailableItemEffect>;
  characters: NonNullable<Story['characters']>;
  itemDefinitions: NonNullable<Story['itemDefinitions']>;
  statTargets: StatTarget[];
  t: TFunction;
}): Record<EffectType, string | undefined> {
  return {
    stat: availableStatTarget
      ? undefined
      : statTargets.length === 0
        ? t('interactionInspector.effectUnavailable.noStat')
        : t('interactionInspector.effectUnavailable.allStatsUsed'),
    inventory: availableItemEffect
      ? undefined
      : characters.length === 0
        ? t('interactionInspector.effectUnavailable.noCharacter')
        : itemDefinitions.length === 0
          ? t('interactionInspector.effectUnavailable.noItemDefinition')
          : t('interactionInspector.effectUnavailable.allInventoryEffectsUsed'),
  };
}

export function createInteractionEffectActions({
  story,
  interaction,
  onChange,
  onPatch,
  statEffects,
  availableStatTarget,
  availableItemEffect,
}: {
  story: Story;
  interaction: Interaction;
  onChange: (story: Story) => void;
  onPatch: (id: string, patch: Partial<Interaction>) => Promise<boolean | void>;
  statEffects: StatEffect[];
  availableStatTarget: StatTarget | undefined;
  availableItemEffect: ReturnType<typeof findAvailableItemEffect>;
}) {
  const updateLocalInteraction = (patch: Partial<Interaction>) => {
    onChange(updateInteractionInStory(story, interaction.id, patch));
  };
  const saveStatEffects = (nextEffects: StatEffect[], persist = true) => {
    updateLocalInteraction({ statEffects: nextEffects });
    if (persist) {
      void onPatch(interaction.id, { statEffects: nextEffects });
    }
  };
  const addEffect = createInteractionEffectAdder({
    interaction,
    onPatch,
    statEffects,
    availableStatTarget,
    availableItemEffect,
    saveStatEffects,
    updateLocalInteraction,
  });
  return { updateLocalInteraction, saveStatEffects, addEffect };
}

function createInteractionEffectAdder({
  interaction,
  onPatch,
  statEffects,
  availableStatTarget,
  availableItemEffect,
  saveStatEffects,
  updateLocalInteraction,
}: {
  interaction: Interaction;
  onPatch: (id: string, patch: Partial<Interaction>) => Promise<boolean | void>;
  statEffects: StatEffect[];
  availableStatTarget: StatTarget | undefined;
  availableItemEffect: ReturnType<typeof findAvailableItemEffect>;
  saveStatEffects: (effects: StatEffect[], persist?: boolean) => void;
  updateLocalInteraction: (patch: Partial<Interaction>) => void;
}) {
  return (type: EffectType) => {
    if (type === 'stat' && availableStatTarget) {
      const isNumber =
        !availableStatTarget.definition ||
        getStatValueType(availableStatTarget.definition) === 'number';
      saveStatEffects([
        ...statEffects,
        {
          statId: availableStatTarget.assignment.id,
          ...(isNonEmptyString(availableStatTarget.itemId)
            ? { itemId: availableStatTarget.itemId }
            : {}),
          operation: isNumber ? 'add' : 'set',
          value: initialEffectValue(availableStatTarget),
        },
      ]);
      return;
    }
    if (type === 'inventory' && availableItemEffect) {
      const itemEffects = [
        ...(interaction.itemEffects ?? []),
        {
          itemDefinitionId: availableItemEffect.definition.id,
          characterId: availableItemEffect.character.id,
          operation: 'obtain' as const,
        },
      ];
      updateLocalInteraction({ itemEffects });
      void onPatch(interaction.id, { itemEffects });
    }
  };
}
