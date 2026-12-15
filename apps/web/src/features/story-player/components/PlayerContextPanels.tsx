import { useTranslation } from 'react-i18next';
import {
  isNonEmptyString,
  type Character,
  type Interaction,
  type StatValue,
  type Story,
} from '@paralleax/shared';

import { ChoiceLabelErrorIcon } from '../../story/ChoiceLabelError';
import {
  interactionLabelForAuthoring,
  simulationTitleHint,
} from '../../story/interactionTitlePresentation';
import { PlayerOwnedItems } from './PlayerOwnedItems';
import type { SimulationArrival, SimulationArrivals } from '../simulation/useSimulationArrivals';

type PlayerContextPanelsProps = {
  story: Story;
  current?: Interaction;
  playedCharacter?: Character;
  playableCharacterCount: number;
  statValues: Record<string, StatValue>;
  ownedItemIds: string[];
  itemStatValues: Record<string, Record<string, StatValue>>;
  visitedIds: string[];
  simulationArrivals?: SimulationArrivals;
  isSimulationMode: boolean;
  forceUnavailableOptions: boolean;
  onForceUnavailableOptionsChange: (checked: boolean) => void;
};

function shouldShowPlayerContextPanel(
  playedCharacter: Character | undefined,
  playableCharacterCount: number,
  hasItemDefinitions: boolean,
  isSimulationMode: boolean,
) {
  return (
    Boolean(playedCharacter) ||
    (playableCharacterCount === 0 && (hasItemDefinitions || isSimulationMode))
  );
}

function shouldShowEncounterPanel(playedCharacter: Character | undefined, current?: Interaction) {
  return (
    playedCharacter !== undefined &&
    current !== undefined &&
    (current.characterIds ?? []).some((id) => id !== playedCharacter.id)
  );
}

export function PlayerContextPanels(props: PlayerContextPanelsProps) {
  const { story, current, playedCharacter, playableCharacterCount } = props;
  const showInventory = shouldShowPlayerContextPanel(
    playedCharacter,
    playableCharacterCount,
    (story.itemDefinitions?.length ?? 0) > 0,
    props.isSimulationMode,
  );
  return (
    <>
      {showInventory ? <PlayerInventoryPanel {...props} /> : null}
      {shouldShowEncounterPanel(playedCharacter, current) ? (
        <EncounterPanel story={story} current={current} playedCharacter={playedCharacter} />
      ) : null}
    </>
  );
}

function PlayerInventoryPanel({
  story,
  playedCharacter,
  statValues,
  ownedItemIds,
  itemStatValues,
  visitedIds,
  simulationArrivals,
  isSimulationMode,
  forceUnavailableOptions,
  onForceUnavailableOptionsChange,
}: PlayerContextPanelsProps) {
  const { t } = useTranslation();
  const hasItemDefinitions = (story.itemDefinitions?.length ?? 0) > 0;
  return (
    <aside
      className="player-inventory"
      aria-label={t(playedCharacter ? 'player.playedCharacter' : 'player.inventory')}
    >
      {playedCharacter ? (
        <PlayerCharacterSummary story={story} character={playedCharacter} statValues={statValues} />
      ) : null}
      {isSimulationMode ? (
        <SimulationControls
          forceUnavailableOptions={forceUnavailableOptions}
          onForceUnavailableOptionsChange={onForceUnavailableOptionsChange}
        />
      ) : null}
      {hasItemDefinitions ? (
        <PlayerOwnedItems
          story={story}
          playedCharacter={playedCharacter}
          ownedItemIds={ownedItemIds}
          itemStatValues={itemStatValues}
        />
      ) : null}
      {isSimulationMode ? (
        <SimulationHistory story={story} visitedIds={visitedIds} arrivals={simulationArrivals} />
      ) : null}
    </aside>
  );
}

function PlayerCharacterSummary({
  story,
  character,
  statValues,
}: {
  story: Story;
  character: Character;
  statValues: Record<string, StatValue>;
}) {
  return (
    <>
      <PlayerCharacterProfile character={character} />
      <PlayerCharacterStats story={story} character={character} statValues={statValues} />
    </>
  );
}

function PlayerCharacterProfile({ character }: { character: Character }) {
  return (
    <div className="player-character-profile">
      {isNonEmptyString(character.imageUrl) ? (
        <img className="player-character-image" src={character.imageUrl} alt={character.name} />
      ) : (
        <span className="player-character-placeholder" aria-hidden="true">
          {character.name.slice(0, 2).toUpperCase()}
        </span>
      )}
      <h2>{character.name}</h2>
      {character.description ? <p>{character.description}</p> : null}
    </div>
  );
}

function PlayerCharacterStats({
  story,
  character,
  statValues,
}: {
  story: Story;
  character: Character;
  statValues: Record<string, StatValue>;
}) {
  const { t } = useTranslation();
  const stats = character.stats ?? [];
  return (
    <>
      <h3>{t('player.stats')}</h3>
      {stats.length === 0 ? (
        <p className="hint">{t('player.noStats')}</p>
      ) : (
        <ul className="player-stat-list">
          {stats.map((stat) => (
            <li key={stat.id}>
              <span className="player-stat-icon" aria-hidden="true">
                ◇
              </span>
              <span>
                {story.statDefinitions?.find(({ id }) => id === stat.statDefinitionId)?.name ??
                  t('player.unknownStat')}
              </span>
              <strong>: {statValues[stat.id] ?? stat.initialValue}</strong>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function SimulationControls({
  forceUnavailableOptions,
  onForceUnavailableOptionsChange,
}: Pick<PlayerContextPanelsProps, 'forceUnavailableOptions' | 'onForceUnavailableOptionsChange'>) {
  const { t } = useTranslation();
  return (
    <section className="simulation-controls">
      <span className="product-eyebrow">{t('player.authorTools')}</span>
      <div className="simulation-controls-option">
        <input
          id="simulation-force-unavailable-options"
          type="checkbox"
          aria-label={t('player.forceUnavailable')}
          checked={forceUnavailableOptions}
          onChange={(event) => {
            onForceUnavailableOptionsChange(event.target.checked);
          }}
        />
        <span>
          <b>{t('player.forceUnavailable')}</b>
          <small>{t('player.forceUnavailableHelp')}</small>
        </span>
      </div>
    </section>
  );
}

function SimulationHistory({
  story,
  visitedIds,
  arrivals,
}: {
  story: Story;
  visitedIds: string[];
  arrivals?: SimulationArrivals;
}) {
  const { t } = useTranslation();
  return (
    <details className="debug player-history">
      <summary>{t('player.simulationHistory')}</summary>
      <ol>
        {visitedIds.map((id, index) => (
          <SimulationHistoryEntry
            key={id}
            interaction={story.interactions.find((item) => item.id === id)}
            arrival={arrivals?.get(id, index)}
          />
        ))}
      </ol>
    </details>
  );
}

function EncounterPanel({
  story,
  current,
  playedCharacter,
}: {
  story: Story;
  current?: Interaction;
  playedCharacter?: Character;
}) {
  const { t } = useTranslation();
  const characterIds = (current?.characterIds ?? []).filter((id) => id !== playedCharacter?.id);
  return (
    <aside className="encounter-panel" aria-label={t('player.encounteredCharacters')}>
      <span className="product-eyebrow">{t('player.currentScene')}</span>
      <h2>{t('player.encounter')}</h2>
      {characterIds.map((characterId) => (
        <EncounterCharacterCard key={characterId} story={story} characterId={characterId} />
      ))}
    </aside>
  );
}

function EncounterCharacterCard({ story, characterId }: { story: Story; characterId: string }) {
  const character = story.characters?.find(({ id }) => id === characterId);
  if (!character) {
    return null;
  }
  return (
    <section className="encounter-card">
      {isNonEmptyString(character.imageUrl) ? (
        <img src={character.imageUrl} alt={character.name} />
      ) : (
        <span className="encounter-placeholder" aria-hidden="true">
          {character.name.slice(0, 2).toUpperCase()}
        </span>
      )}
      <h3>{character.name}</h3>
      {character.description ? <p>{character.description}</p> : null}
    </section>
  );
}

function SimulationHistoryEntry({
  interaction,
  arrival,
}: {
  interaction: Interaction | undefined;
  arrival: SimulationArrival | undefined;
}) {
  const { t } = useTranslation();
  if (!interaction) {
    return null;
  }
  const label = interactionLabelForAuthoring(interaction);
  if (interaction.title.trim()) {
    return <li>{label}</li>;
  }
  const { needsLabel } = simulationTitleHint(arrival, t);
  return (
    <li className="interaction-label-fallback">
      {label}
      {needsLabel ? <ChoiceLabelErrorIcon /> : null}
    </li>
  );
}
