import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import type { Interaction, Story, TriggerTimerResult } from '@paralleax/shared';
import { ChoiceTimerBar } from '../ChoiceTimerBar';
import { ChoiceLabelErrorIcon } from '../../story/ChoiceLabelError';
import { getConditionSummary } from '../storyPlayerPresentation';
import {
  choiceLabelForDisplay,
  interactionTitlePlaceholder,
} from '../../story/interactionTitlePresentation';

type VisibleChoice = {
  interaction: Interaction;
  available: boolean;
  timerState: TriggerTimerResult | null;
  unavailableReason?: string;
};

type InteractionTitlePatch = Pick<Interaction, 'title'>;
type ChoiceLabel = ReturnType<typeof choiceLabelForDisplay>;

type PlayerChoicesProps = {
  choices: VisibleChoice[];
  editingChoiceId?: string;
  editingChoiceInputRef: Ref<HTMLInputElement>;
  isSimulationMode: boolean;
  forceUnavailableOptions: boolean;
  journeyLength: number;
  currentStepStartedAt?: string;
  story: Story;
  currentInteractionId?: string;
  showEnding: boolean;
  onChoose: (interaction: Interaction) => void;
  onPatchInteraction: (interactionId: string, patch: InteractionTitlePatch) => void;
  onSaveChoiceTitle: (interaction: Interaction, title: string) => void | Promise<void>;
  onAddOption: () => void | Promise<void>;
};

export function PlayerChoices(props: PlayerChoicesProps) {
  const { choices, isSimulationMode, onAddOption, showEnding } = props;
  return (
    <div className="choices">
      {choices.map((choice, index) => (
        <PlayerChoiceRow key={choice.interaction.id} {...props} choice={choice} index={index} />
      ))}
      {isSimulationMode ? <AddOptionButton onAddOption={onAddOption} /> : null}
      {showEnding ? <ChoiceEnding /> : null}
    </div>
  );
}

type PlayerChoiceRowProps = PlayerChoicesProps & { choice: VisibleChoice; index: number };

function PlayerChoiceRow(props: PlayerChoiceRowProps) {
  const { choice, index } = props;
  const { t } = useTranslation();
  const { interaction, available, timerState, unavailableReason } = choice;
  const choiceLabel = choiceLabelForDisplay(
    interaction,
    { index, count: props.choices.length, start: props.currentInteractionId === undefined },
    t,
    props.isSimulationMode ? 'author' : 'reader',
  );
  return (
    <div className="choice-row">
      {timerState ? (
        <ChoiceCountdownTimer
          timer={timerState}
          journeyLength={props.journeyLength}
          interactionId={interaction.id}
          currentStepStartedAt={props.currentStepStartedAt}
        />
      ) : null}
      {props.editingChoiceId === interaction.id ? (
        <ChoiceTitleInput
          inputRef={props.editingChoiceInputRef}
          interaction={interaction}
          choiceLabel={choiceLabel}
          onPatchInteraction={props.onPatchInteraction}
          onSaveChoiceTitle={props.onSaveChoiceTitle}
        />
      ) : (
        <ChoiceButton
          interaction={interaction}
          choiceLabel={choiceLabel}
          available={available}
          unavailableReason={unavailableReason}
          isSimulationMode={props.isSimulationMode}
          forceUnavailableOptions={props.forceUnavailableOptions}
          story={props.story}
          currentInteractionId={props.currentInteractionId}
          onChoose={props.onChoose}
        />
      )}
    </div>
  );
}

function ChoiceCountdownTimer({
  timer,
  journeyLength,
  interactionId,
  currentStepStartedAt,
}: {
  timer: TriggerTimerResult;
  journeyLength: number;
  interactionId: string;
  currentStepStartedAt?: string;
}) {
  return (
    <ChoiceTimerBar
      key={`${journeyLength}:${interactionId}:${timer.triggerId}:${currentStepStartedAt ?? ''}`}
      timer={timer}
    />
  );
}

function ChoiceTitleInput({
  inputRef,
  interaction,
  choiceLabel,
  onPatchInteraction,
  onSaveChoiceTitle,
}: {
  inputRef: Ref<HTMLInputElement>;
  interaction: Interaction;
  choiceLabel: ChoiceLabel;
  onPatchInteraction: PlayerChoicesProps['onPatchInteraction'];
  onSaveChoiceTitle: PlayerChoicesProps['onSaveChoiceTitle'];
}) {
  const { t } = useTranslation();
  return (
    // eslint-disable-next-line design-system/require-shared-form-control -- Simulation choice-title editing keeps its narrative control styling
    <input
      ref={inputRef}
      className="choice-title-input"
      aria-label={t('player.newOptionTitle')}
      placeholder={choiceLabel.needsLabel ? '' : interactionTitlePlaceholder(t)}
      aria-invalid={choiceLabel.needsLabel ? true : undefined}
      value={interaction.title}
      onChange={(event) => {
        onPatchInteraction(interaction.id, { title: event.target.value });
      }}
      onBlur={(event) => void onSaveChoiceTitle(interaction, event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}

type ChoiceButtonProps = {
  interaction: Interaction;
  choiceLabel: ChoiceLabel;
  available: boolean;
  unavailableReason?: string;
  isSimulationMode: boolean;
  forceUnavailableOptions: boolean;
  story: Story;
  currentInteractionId?: string;
  onChoose: PlayerChoicesProps['onChoose'];
};

function ChoiceButton(props: ChoiceButtonProps) {
  const {
    interaction,
    choiceLabel,
    available,
    unavailableReason,
    isSimulationMode,
    forceUnavailableOptions,
    story,
    currentInteractionId,
    onChoose,
  } = props;
  const { t } = useTranslation();
  return (
    <button
      className={getChoiceButtonClassName(
        available,
        isSimulationMode,
        forceUnavailableOptions,
        choiceLabel,
      )}
      disabled={isChoiceButtonDisabled(available, isSimulationMode, forceUnavailableOptions)}
      onClick={() => {
        onChoose(interaction);
      }}
      title={getChoiceButtonTitle({
        available,
        story,
        interaction,
        currentInteractionId,
        isSimulationMode,
        unavailableReason,
        translate: t,
      })}
    >
      <ChoiceButtonCopy
        choiceLabel={choiceLabel}
        isSimulationMode={isSimulationMode}
        available={available}
        forceUnavailableOptions={forceUnavailableOptions}
        unavailableReason={unavailableReason}
      />
      {choiceLabel.needsLabel ? <ChoiceLabelErrorIcon /> : null}
      <span className="choice-arrow" aria-hidden="true">
        →
      </span>
    </button>
  );
}

function getChoiceButtonClassName(
  available: boolean,
  isSimulationMode: boolean,
  forceUnavailableOptions: boolean,
  choiceLabel: ChoiceLabel,
) {
  const availabilityClass = available ? 'available' : 'unavailable';
  const forcedClass = isSimulationMode && !available && forceUnavailableOptions ? 'forced' : '';
  const labelClass = choiceLabel.needsLabel ? ' choice-label-error' : '';
  return `choice ${availabilityClass} ${forcedClass}${labelClass}`;
}

function isChoiceButtonDisabled(
  available: boolean,
  isSimulationMode: boolean,
  forceUnavailableOptions: boolean,
) {
  return isSimulationMode && !available && !forceUnavailableOptions;
}

function getChoiceButtonTitle({
  available,
  story,
  interaction,
  currentInteractionId,
  isSimulationMode,
  unavailableReason,
  translate,
}: {
  available: boolean;
  story: Story;
  interaction: Interaction;
  currentInteractionId?: string;
  isSimulationMode: boolean;
  unavailableReason?: string;
  translate: ReturnType<typeof useTranslation>['t'];
}) {
  return available
    ? getConditionSummary(story, interaction, {
        currentId: currentInteractionId ?? null,
        t: translate,
        audience: isSimulationMode ? 'author' : 'reader',
      })
    : (unavailableReason ?? translate('player.unavailable'));
}

function ChoiceButtonCopy({
  choiceLabel,
  isSimulationMode,
  available,
  forceUnavailableOptions,
  unavailableReason,
}: {
  choiceLabel: ChoiceLabel;
  isSimulationMode: boolean;
  available: boolean;
  forceUnavailableOptions: boolean;
  unavailableReason?: string;
}) {
  const { t } = useTranslation();
  return (
    <span className="choice-copy">
      <strong className={choiceLabel.authored ? undefined : 'choice-label-fallback'}>
        {choiceLabel.label}
      </strong>
      {isSimulationMode && !available ? (
        <small>
          {unavailableReason ?? t('player.unavailable')}
          {forceUnavailableOptions ? t('player.forced') : ''}
        </small>
      ) : null}
    </span>
  );
}

function AddOptionButton({ onAddOption }: { onAddOption: PlayerChoicesProps['onAddOption'] }) {
  const { t } = useTranslation();
  return (
    <button
      className="choice add-option"
      aria-label={t('player.addOption')}
      onClick={() => void onAddOption()}
    >
      <span className="choice-copy">
        <strong>{t('player.addOption')}</strong>
        <small>{t('player.addOptionHelp')}</small>
      </span>
      <span className="choice-arrow" aria-hidden="true">
        ＋
      </span>
    </button>
  );
}

function ChoiceEnding() {
  const { t } = useTranslation();
  return (
    <div className="ending">
      <span aria-hidden="true">◇</span>
      <div>
        <b>{t('player.branchEnd')}</b>
        <p>{t('player.branchEndHelp')}</p>
      </div>
    </div>
  );
}
