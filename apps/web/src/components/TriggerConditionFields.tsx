import type { Story, TriggerCondition } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { getStatTargets } from '../storyStats';
import { StatConditionFields } from './StatTriggerConditionFields';
import {
  CharacterConditionFields,
  InteractionConditionFields,
  ItemConditionFields,
  LocationConditionFields,
} from './SimpleTriggerConditionFields';
import { TemporalConditionFields } from './TemporalTriggerConditionFields';

export function TriggerConditionFields({
  condition,
  story,
  currentInteractionId,
  onChange,
}: {
  condition: TriggerCondition;
  story: Story;
  currentInteractionId: string;
  onChange: (condition: TriggerCondition) => void;
}) {
  const { t } = useTranslation();
  if ('interactionId' in condition) {
    return (
      <InteractionConditionFields
        condition={condition}
        story={story}
        currentInteractionId={currentInteractionId}
        onChange={onChange}
      />
    );
  }
  if ('locationId' in condition) {
    return <LocationConditionFields condition={condition} story={story} onChange={onChange} />;
  }
  if ('characterId' in condition) {
    return <CharacterConditionFields condition={condition} story={story} onChange={onChange} />;
  }
  if ('statId' in condition) {
    return (
      <StatConditionFields
        condition={condition}
        story={story}
        storyLabel={t('attributes.owner.story')}
        targets={getStatTargets(story)}
        onChange={onChange}
      />
    );
  }
  if ('itemDefinitionId' in condition) {
    return <ItemConditionFields condition={condition} story={story} onChange={onChange} />;
  }
  return (
    <TemporalConditionFields
      condition={condition}
      defaultDate={(story.startDateTime ?? '2000-01-03T08:00').slice(0, 10)}
      onChange={onChange}
    />
  );
}
