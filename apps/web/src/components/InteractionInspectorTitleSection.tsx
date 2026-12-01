import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { interactionNeedsChoiceLabel } from '../features/story/choiceLabelDiagnostics';
import {
  interactionTitleForDisplay,
  interactionTitlePlaceholder,
} from '../features/story/interactionTitlePresentation';
import { InteractionInputs } from '../features/story-editor/inspectors/InteractionInputs';
import { ChoiceLabelErrorIcon } from '../features/story/ChoiceLabelError';
import { InspectorCommentField } from '../features/comments/InspectorCommentField';
import { updateInteractionInStory } from '@paralleax/shared';
import { InteractionLabel } from '../features/story/InteractionLabel';
import type { InteractionInspectorProps } from './interactionInspector.types';

type EditableTitleProps = NonNullable<ComponentProps<typeof InteractionLabel>['editable']>;

export function InteractionInspectorTitleSection(props: InteractionInspectorProps) {
  return (
    <section className="interaction-inspector-content">
      <InteractionInputs
        story={props.story}
        interaction={props.interaction}
        onSelectInteraction={props.onSelectInteraction}
      />
      <InteractionTitleField {...props} />
    </section>
  );
}

function InteractionTitleField({
  story,
  interaction,
  onChange,
  onPatch,
  textCommentCounts,
  onOpenTextComments,
}: InteractionInspectorProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const needsChoiceLabel = interactionNeedsChoiceLabel(story, interaction);
  const displayedTitle = needsChoiceLabel ? '' : interactionTitleForDisplay(interaction, t);
  const updateLocalTitle = (title: string) => {
    onChange(updateInteractionInStory(story, interaction.id, { title }));
  };
  return (
    <InspectorCommentField
      field="title"
      label={t('interactionInspector.title')}
      textCommentCounts={textCommentCounts}
      onOpenTextComments={onOpenTextComments}
    >
      <InteractionLabel
        label={displayedTitle}
        className={`interaction-inspector-title-bubble${interaction.title.trim() ? '' : ' interaction-label-fallback'}${needsChoiceLabel ? ' choice-label-error' : ''}`}
        leadingIcon="→"
        suffix={needsChoiceLabel ? <ChoiceLabelErrorIcon /> : undefined}
        dataCommentField="title"
        ariaLabel={`${t('interactionInspector.title')}: ${needsChoiceLabel ? t('player.choiceLabelNeeded') : displayedTitle}`}
        onActivate={() => {
          setEditing(true);
        }}
        editable={
          editing
            ? createEditableTitleProps({
                interaction,
                t,
                needsChoiceLabel,
                onChange: updateLocalTitle,
                onPatch,
                onFinish: () => {
                  setEditing(false);
                },
              })
            : undefined
        }
      />
    </InspectorCommentField>
  );
}

function createEditableTitleProps({
  interaction,
  t,
  needsChoiceLabel,
  onChange,
  onPatch,
  onFinish,
}: {
  interaction: InteractionInspectorProps['interaction'];
  t: ReturnType<typeof useTranslation>['t'];
  needsChoiceLabel: boolean;
  onChange: (title: string) => void;
  onPatch: InteractionInspectorProps['onPatch'];
  onFinish: () => void;
}): EditableTitleProps {
  return {
    className: 'interaction-inspector-title-input',
    'aria-label': t('interactionInspector.title'),
    placeholder: needsChoiceLabel ? '' : interactionTitlePlaceholder(interaction, t),
    'aria-invalid': needsChoiceLabel ? true : undefined,
    value: interaction.title,
    onChange: (event) => {
      onChange(event.target.value);
    },
    onBlur: (event) => {
      void onPatch(interaction.id, { title: event.currentTarget.value });
      onFinish();
    },
    onKeyDown: (event) => {
      if (event.key === 'Enter') {
        event.currentTarget.blur();
      }
    },
  };
}
