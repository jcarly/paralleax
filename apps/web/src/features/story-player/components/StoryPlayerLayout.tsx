import type { ComponentProps, FocusEventHandler, ReactNode } from 'react';
import type { Character, Interaction, Story } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { StoryCommentsPanel } from '../../comments/StoryCommentsPanel';
import { InteractionLabel } from '../../story/InteractionLabel';
import { ReaderSaveDialog } from '../ReaderSaveDialog';
import { PlayerChoices } from './PlayerChoices';
import { PlayerContextPanels } from './PlayerContextPanels';
import { PlayerInteractionBody } from './PlayerInteractionBody';
import { PlayerScene } from './PlayerScene';
import { PlayerToolbar } from './PlayerToolbar';
import { SimulationInteractionTitle } from './SimulationInteractionTitle';
import type { SimulationArrival, SimulationArrivals } from '../simulation/useSimulationArrivals';

type PlayerCardProps = {
  story: Story;
  current?: Interaction;
  isSimulationMode: boolean;
  isPassingThrough: boolean;
  onFocusCapture: FocusEventHandler<HTMLElement>;
  onBlurCapture: FocusEventHandler<HTMLElement>;
  heading: {
    playableCharacterCount: number;
    playedCharacter?: Character;
    simulationArrivals: SimulationArrivals;
    journeyIndex: number;
    onTitleChange: (title: string) => void;
    onTitleSave: (title: string) => void;
  };
  scene: ComponentProps<typeof PlayerScene>;
  content: PlayerStoryContentProps;
};

type PlayerStoryContentProps = {
  current?: Interaction;
  playableCharacters: Character[];
  playedCharacter?: Character;
  onChooseCharacter: (characterId: string) => void;
  body?: ComponentProps<typeof PlayerInteractionBody>;
  runtimeOptionsError: string;
  runtimeSliceReady: boolean;
  choices: ComponentProps<typeof PlayerChoices>;
  simulationArrivals: SimulationArrivals;
  journeyLength: number;
};

export type StoryPlayerLayoutProps = {
  pendingSaveGuard: ReactNode;
  toolbar: ComponentProps<typeof PlayerToolbar>;
  card: PlayerCardProps;
  contextPanels: ComponentProps<typeof PlayerContextPanels>;
  commentsPanel: ComponentProps<typeof StoryCommentsPanel>;
  saveDialog?: ComponentProps<typeof ReaderSaveDialog>;
};

export function StoryPlayerLayout(props: StoryPlayerLayoutProps) {
  return (
    <main
      className={`player-page ${props.card.isSimulationMode ? 'simulation-mode' : 'reader-mode'}`}
      onFocusCapture={props.card.onFocusCapture}
      onBlurCapture={props.card.onBlurCapture}
    >
      {props.pendingSaveGuard}
      <PlayerToolbar {...props.toolbar} />
      <PlayerInteractionCard {...props.card} />
      <PlayerContextPanels {...props.contextPanels} />
      <StoryCommentsPanel {...props.commentsPanel} />
      {props.saveDialog ? <ReaderSaveDialog {...props.saveDialog} /> : null}
    </main>
  );
}

function PlayerInteractionCard(props: PlayerCardProps) {
  return (
    <article
      aria-hidden={props.isPassingThrough || undefined}
      className={`player-card${props.isPassingThrough ? ' player-card-passing' : ''}`}
      inert={props.isPassingThrough}
    >
      <PlayerInteractionHeading {...props} />
      <PlayerScene {...props.scene} />
      <div className="player-story-content">
        <PlayerStoryContent {...props.content} />
      </div>
    </article>
  );
}

function PlayerInteractionHeading(props: PlayerCardProps) {
  const { current, heading, isSimulationMode } = props;
  if (!current || (heading.playableCharacterCount > 0 && !heading.playedCharacter)) {
    return null;
  }
  if (isSimulationMode) {
    return (
      <SimulationInteractionTitle
        interaction={current}
        arrival={heading.simulationArrivals.get(current.id, heading.journeyIndex)}
        onChange={heading.onTitleChange}
        onSave={heading.onTitleSave}
      />
    );
  }
  if (!current.title.trim()) {
    return null;
  }
  return (
    <InteractionLabel
      label={current.title}
      className="player-interaction-label"
      leadingIcon="→"
      heading
    />
  );
}

function PlayerStoryContent(props: PlayerStoryContentProps) {
  const { t } = useTranslation();
  const needsCharacter = props.playableCharacters.length > 0 && !props.playedCharacter;
  return (
    <>
      {needsCharacter ? (
        <PlayerCharacterSelection
          characters={props.playableCharacters}
          onChooseCharacter={props.onChooseCharacter}
        />
      ) : props.current ? (
        props.body ? (
          <PlayerInteractionBody {...props.body} />
        ) : null
      ) : (
        <h1 className="sr-only">{t('player.startStory')}</h1>
      )}
      <PlayerRuntimeFeedback
        error={props.runtimeOptionsError}
        isLoading={!props.runtimeSliceReady}
      />
      {!needsCharacter && (props.playableCharacters.length === 0 || props.playedCharacter) ? (
        <PlayerChoiceSection {...props} />
      ) : null}
    </>
  );
}

function PlayerCharacterSelection({
  characters,
  onChooseCharacter,
}: {
  characters: Character[];
  onChooseCharacter: (characterId: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="character-selection" aria-label={t('player.chooseCharacter')}>
      <span className="product-eyebrow">{t('player.beforeStory')}</span>
      <h1>{t('player.chooseCharacter')}</h1>
      <p>{t('player.chooseCharacterDescription')}</p>
      <div>
        {characters.map((character) => (
          <button
            className="character-choice-card"
            key={character.id}
            type="button"
            onClick={() => {
              onChooseCharacter(character.id);
            }}
          >
            {character.imageUrl !== undefined && character.imageUrl !== '' ? (
              <img src={character.imageUrl} alt="" />
            ) : (
              <span aria-hidden="true">{character.name.slice(0, 2).toUpperCase()}</span>
            )}
            <strong>{character.name}</strong>
            {character.description ? <small>{character.description}</small> : null}
            <i aria-hidden="true">→</i>
          </button>
        ))}
      </div>
    </section>
  );
}

function PlayerRuntimeFeedback({ error, isLoading }: { error: string; isLoading: boolean }) {
  const { t } = useTranslation();
  if (error) {
    return (
      <p className="error" role="alert">
        {error}
      </p>
    );
  }
  return isLoading ? (
    <p className="hint" role="status">
      {t('player.loadingOptions')}
    </p>
  ) : null;
}

function PlayerChoiceSection(props: PlayerStoryContentProps) {
  const onChoose = (interaction: Interaction) => {
    const arrival: SimulationArrival = props.current
      ? { optionCount: props.choices.choices.length }
      : 'start';
    props.simulationArrivals.record(interaction.id, arrival);
    props.choices.onChoose(interaction);
  };
  return (
    <PlayerChoices
      {...props.choices}
      journeyLength={props.journeyLength}
      currentInteractionId={props.current?.id}
      onChoose={onChoose}
    />
  );
}
