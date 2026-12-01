import type { FocusEventHandler } from 'react';
import type { Interaction, StatValue, Story } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { RichTextContent, type ConditionalTextState } from '../../../components/RichTextContent';
import { RichTextEditor } from '../../../components/RichTextEditor';
import { hasAuthoredRichTextContent } from '../../../components/richTextProjection';
import { InteractionEffectsSummary } from '../../story/InteractionEffectsSummary';

type PlayerInteractionBodyProps = {
  interaction: Interaction;
  story: Story;
  isSimulationMode: boolean;
  isEditing: boolean;
  canUseReaderComments: boolean;
  conditionalTextState: ConditionalTextState;
  conditionalTextBlockState: ConditionalTextState;
  statValues: Readonly<Record<string, StatValue>>;
  itemStatValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>>;
  interactionLinkTargets: Story['interactions'];
  availableChoiceIds: ReadonlySet<string>;
  forceUnavailableOptions: boolean;
  onStartEditing: () => void;
  onBodyChange: (body: string) => void;
  onConditionalTextChange: (
    body: string,
    conditionalTextBlocks: Interaction['conditionalTextBlocks'],
  ) => void;
  onBodyBlur: () => void;
  onBodyRegionBlur: FocusEventHandler<HTMLDivElement>;
  onChoose: (interaction: Interaction) => void;
  onReaderComment: () => void;
};

export function PlayerInteractionBody(props: PlayerInteractionBodyProps) {
  return props.isSimulationMode ? (
    <SimulationInteractionBody {...props} />
  ) : (
    <ReaderInteractionBody {...props} />
  );
}

function SimulationInteractionBody(props: PlayerInteractionBodyProps) {
  const { t } = useTranslation();
  const hasContent = hasAuthoredRichTextContent(props.interaction.body);
  return (
    <>
      <SimulationBodyContent {...props} hasContent={hasContent} />
      {!props.isEditing && !hasContent ? (
        <button
          className="secondary simulation-content-edit-toggle simulation-content-add"
          type="button"
          onClick={props.onStartEditing}
        >
          {t('richText.addContent')}
        </button>
      ) : null}
      <section className="simulation-current-effects">
        <h2>{t('interactionInspector.effects')}</h2>
        <InteractionEffectsSummary story={props.story} interaction={props.interaction} />
      </section>
    </>
  );
}

function SimulationBodyContent(props: PlayerInteractionBodyProps & { hasContent: boolean }) {
  if (props.isEditing) {
    return <SimulationBodyEditor {...props} />;
  }
  return props.hasContent ? <SimulationBodyPreview {...props} /> : null;
}

function SimulationBodyEditor(props: PlayerInteractionBodyProps) {
  const { t } = useTranslation();
  return (
    <div className="simulation-body-editor" onBlurCapture={props.onBodyRegionBlur}>
      <RichTextEditor
        ariaLabel={t('player.currentInteractionContent')}
        interactionId={props.interaction.id}
        story={props.story}
        value={props.interaction.body}
        focusOnMount
        revealToolbarOnFocus
        onChange={props.onBodyChange}
        onBlur={props.onBodyBlur}
        interactionLinkTargets={props.interactionLinkTargets}
        conditionalTextBlocks={props.interaction.conditionalTextBlocks}
        onConditionalTextChange={props.onConditionalTextChange}
        onConditionalTargetClick={(interactionId) => {
          chooseLinkedInteraction(props, interactionId, true);
        }}
      />
    </div>
  );
}

function SimulationBodyPreview(props: PlayerInteractionBodyProps) {
  const { t } = useTranslation();
  return (
    <div
      aria-label={t('player.currentInteractionContent')}
      className="simulation-body-preview"
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) {
          return;
        }
        event.preventDefault();
        props.onStartEditing();
      }}
      onClick={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest(
            'button[data-interaction-link-target], button[data-conditional-text-link]',
          )
        ) {
          return;
        }
        props.onStartEditing();
      }}
      role="button"
      tabIndex={0}
    >
      <RichTextContent
        className="story-body"
        html={props.interaction.body}
        conditionalTextState={props.conditionalTextState}
        conditionalTextBlockState={props.conditionalTextBlockState}
        statValues={props.statValues}
        itemStatValues={props.itemStatValues}
        onInteractionLinkClick={(interactionId) => {
          chooseLinkedInteraction(props, interactionId, true);
        }}
      />
    </div>
  );
}

function ReaderInteractionBody(props: PlayerInteractionBodyProps) {
  const { t } = useTranslation();
  return (
    <>
      <RichTextContent
        className="story-body"
        html={props.interaction.body}
        conditionalTextState={props.conditionalTextState}
        conditionalTextBlockState={props.conditionalTextBlockState}
        statValues={props.statValues}
        itemStatValues={props.itemStatValues}
        onInteractionLinkClick={(interactionId) => {
          chooseLinkedInteraction(props, interactionId);
        }}
      />
      {props.canUseReaderComments ? (
        <div className="reader-comment-actions">
          <button type="button" onClick={props.onReaderComment}>
            {t('comments.commentScene')}
          </button>
        </div>
      ) : null}
    </>
  );
}

function chooseLinkedInteraction(
  props: PlayerInteractionBodyProps,
  interactionId: string,
  allowUnavailable = false,
) {
  const target = props.story.interactions.find(({ id }) => id === interactionId);
  const canChoose =
    props.availableChoiceIds.has(interactionId) ||
    (allowUnavailable && props.forceUnavailableOptions);
  if (target && canChoose) {
    props.onChoose(target);
  }
}
