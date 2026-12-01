import { useTranslation } from 'react-i18next';
import { InspectorCommentSlot } from '../features/comments/InspectorCommentField';
import { InspectorEffectCounters } from '../features/story-editor/inspectors/InspectorEffectCounters';
import { AddInteractionEffectControl } from './AddInteractionEffectControl';
import { InteractionItemEffectsSection } from './InteractionItemEffectsSection';
import { InteractionStatEffectsSection } from './InteractionStatEffectsSection';
import {
  createInteractionEffectActions,
  getInteractionEffectModel,
} from './interactionInspectorEffects';
import type { InteractionInspectorProps } from './interactionInspector.types';

type InteractionInspectorEffectsProps = Pick<
  InteractionInspectorProps,
  | 'story'
  | 'interaction'
  | 'onChange'
  | 'onPatch'
  | 'semanticCommentCounts'
  | 'onOpenSemanticComments'
>;

export function InteractionInspectorEffectsSection(props: InteractionInspectorEffectsProps) {
  const { t } = useTranslation();
  const { model, actions } = createInspectorEffects(props, t);
  return (
    <InspectorCommentSlot
      slot={{ kind: 'section', section: 'effects' }}
      label={t('interactionInspector.effects')}
      semanticCommentCounts={props.semanticCommentCounts}
      onOpenSemanticComments={props.onOpenSemanticComments}
    >
      <section className="interaction-inspector-effects">
        <EffectsHeading
          statCount={model.statEffects.length}
          itemCount={props.interaction.itemEffects?.length ?? 0}
          unavailableReasons={model.unavailableReasons}
          onAdd={actions.addEffect}
        />
        <InteractionStatEffectsSection
          story={props.story}
          interaction={props.interaction}
          onPatch={props.onPatch}
          statTargets={model.statTargets}
          effectSummaries={model.effectSummaries}
          onSave={actions.saveStatEffects}
        />
        <InteractionItemEffectsSection
          story={props.story}
          interaction={props.interaction}
          onChange={props.onChange}
          onPatch={props.onPatch}
          effectSummaries={model.effectSummaries}
          characters={model.characters}
          itemDefinitions={model.itemDefinitions}
        />
      </section>
    </InspectorCommentSlot>
  );
}

function createInspectorEffects(
  props: InteractionInspectorEffectsProps,
  t: ReturnType<typeof useTranslation>['t'],
) {
  const model = getInteractionEffectModel({
    story: props.story,
    interaction: props.interaction,
    t,
  });
  const actions = createInteractionEffectActions({
    story: props.story,
    interaction: props.interaction,
    onChange: props.onChange,
    onPatch: props.onPatch,
    statEffects: model.statEffects,
    availableStatTarget: model.availableStatTarget,
    availableItemEffect: model.availableItemEffect,
  });
  return { model, actions };
}

function EffectsHeading({
  statCount,
  itemCount,
  unavailableReasons,
  onAdd,
}: {
  statCount: number;
  itemCount: number;
  unavailableReasons: ReturnType<typeof getInteractionEffectModel>['unavailableReasons'];
  onAdd: ReturnType<typeof createInteractionEffectActions>['addEffect'];
}) {
  const { t } = useTranslation();
  return (
    <div className="interaction-inspector-section-heading">
      <h3 className="sr-only">{t('interactionInspector.effects')}</h3>
      <InspectorEffectCounters statCount={statCount} itemCount={itemCount} />
      <AddInteractionEffectControl unavailableReasons={unavailableReasons} onAdd={onAdd} />
    </div>
  );
}
