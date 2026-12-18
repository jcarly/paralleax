import type { Story, TriggerCondition } from '@paralleax/shared';
import { interactionLabelForAuthoring } from '../features/story/interactionTitlePresentation';
import { useTranslation } from 'react-i18next';

type InteractionCondition = Extract<TriggerCondition, { interactionId: string }>;
type LocationCondition = Extract<TriggerCondition, { locationId: string }>;
type CharacterCondition = Extract<TriggerCondition, { characterId: string }>;
type ItemCondition = Extract<TriggerCondition, { itemDefinitionId: string }>;

export function InteractionConditionFields({
  condition,
  story,
  currentInteractionId,
  onChange,
}: {
  condition: InteractionCondition;
  story: Story;
  currentInteractionId: string;
  onChange: (condition: TriggerCondition) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <select
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.conditionInteraction')}
        value={condition.interactionId}
        onChange={(event) => {
          onChange({ ...condition, interactionId: event.target.value });
        }}
      >
        {story.interactions
          .filter(({ id }) => id !== currentInteractionId)
          .map((interaction) => (
            <option key={interaction.id} value={interaction.id}>
              {interactionLabelForAuthoring(interaction)}
            </option>
          ))}
      </select>
      <select
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.interactionOperator')}
        value={condition.hasBeenVisited ? 'visited' : 'not-visited'}
        onChange={(event) => {
          onChange({ ...condition, hasBeenVisited: event.target.value === 'visited' });
        }}
      >
        <option value="visited">{t('triggerInspector.visited')}</option>
        <option value="not-visited">{t('triggerInspector.notVisited')}</option>
      </select>
    </>
  );
}

export function LocationConditionFields({
  condition,
  story,
  onChange,
}: {
  condition: LocationCondition;
  story: Story;
  onChange: (condition: TriggerCondition) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <select
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.conditionLocation')}
        value={condition.locationId}
        onChange={(event) => {
          onChange({ ...condition, locationId: event.target.value });
        }}
      >
        {(story.locations ?? []).map((location) => (
          <option key={location.id} value={location.id}>
            {location.name}
          </option>
        ))}
      </select>
      <select
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.locationOperator')}
        value={condition.isCurrentLocation ? 'current' : 'not-current'}
        onChange={(event) => {
          onChange({ ...condition, isCurrentLocation: event.target.value === 'current' });
        }}
      >
        <option value="current">{t('triggerInspector.currentLocation')}</option>
        <option value="not-current">{t('triggerInspector.notCurrentLocation')}</option>
      </select>
    </>
  );
}

export function CharacterConditionFields({
  condition,
  story,
  onChange,
}: {
  condition: CharacterCondition;
  story: Story;
  onChange: (condition: TriggerCondition) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <select
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.conditionCharacter')}
        value={condition.characterId}
        onChange={(event) => {
          onChange({ ...condition, characterId: event.target.value });
        }}
      >
        {(story.characters ?? []).map((character) => (
          <option key={character.id} value={character.id}>
            {character.name}
          </option>
        ))}
      </select>
      <select
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.characterOperator')}
        value={condition.isPresent ? 'present' : 'absent'}
        onChange={(event) => {
          onChange({ ...condition, isPresent: event.target.value === 'present' });
        }}
      >
        <option value="present">{t('triggerInspector.present')}</option>
        <option value="absent">{t('triggerInspector.absent')}</option>
      </select>
    </>
  );
}

export function ItemConditionFields({
  condition,
  story,
  onChange,
}: {
  condition: ItemCondition;
  story: Story;
  onChange: (condition: TriggerCondition) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <select
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.conditionItem')}
        value={condition.itemDefinitionId}
        onChange={(event) => {
          onChange({ ...condition, itemDefinitionId: event.target.value });
        }}
      >
        {(story.itemDefinitions ?? []).map((definition) => (
          <option key={definition.id} value={definition.id}>
            {definition.name}
          </option>
        ))}
      </select>
      <select
        className="form-control form-control--compact"
        aria-label={t('triggerInspector.itemOperator')}
        value={condition.isOwned ? 'owned' : 'not-owned'}
        onChange={(event) => {
          onChange({ ...condition, isOwned: event.target.value === 'owned' });
        }}
      >
        <option value="owned">{t('triggerInspector.owned')}</option>
        <option value="not-owned">{t('triggerInspector.notOwned')}</option>
      </select>
    </>
  );
}
