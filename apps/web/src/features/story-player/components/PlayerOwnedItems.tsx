import { useTranslation } from 'react-i18next';
import {
  isNonEmptyString,
  type Character,
  type StatValue,
  type Story,
  getItemDefinitionIdForInstance,
  getItemOwnerIdForInstance,
} from '@paralleax/shared';

type PlayerOwnedItemsProps = {
  story: Story;
  playedCharacter?: Character;
  ownedItemIds: string[];
  itemStatValues: Record<string, Record<string, StatValue>>;
};

export function PlayerOwnedItems({
  story,
  playedCharacter,
  ownedItemIds,
  itemStatValues,
}: PlayerOwnedItemsProps) {
  const { t } = useTranslation();
  const visibleItemIds = ownedItemIds.filter((itemId) =>
    isOwnedByPlayedCharacter(story, itemId, playedCharacter),
  );
  return (
    <>
      <h2>{t('player.inventory')}</h2>
      {visibleItemIds.length === 0 ? (
        <p className="hint">{t('player.noItems')}</p>
      ) : (
        <ul className="player-item-list">
          {visibleItemIds.map((itemId) => (
            <PlayerOwnedItem
              key={itemId}
              story={story}
              itemId={itemId}
              itemStatValues={itemStatValues}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function isOwnedByPlayedCharacter(
  story: Story,
  itemId: string,
  playedCharacter: Character | undefined,
) {
  return !playedCharacter || getItemOwnerIdForInstance(story, itemId) === playedCharacter.id;
}

function PlayerOwnedItem({
  story,
  itemId,
  itemStatValues,
}: {
  story: Story;
  itemId: string;
  itemStatValues: Record<string, Record<string, StatValue>>;
}) {
  const { t } = useTranslation();
  const ownerId = getItemOwnerIdForInstance(story, itemId);
  const owner = (story.characters ?? []).find((character) => character.id === ownerId);
  const definitionId = getItemDefinitionIdForInstance(story, itemId);
  const definition = story.itemDefinitions?.find(({ id }) => id === definitionId);
  return (
    <li>
      <PlayerOwnedItemSummary definition={definition} fallback={t('player.unknownItem')} />
      <PlayerOwnedItemDetails
        story={story}
        itemId={itemId}
        definition={definition}
        ownerName={owner?.name}
        itemStatValues={itemStatValues}
      />
    </li>
  );
}

type ItemDefinition = NonNullable<Story['itemDefinitions']>[number];

function PlayerOwnedItemSummary({
  definition,
  fallback,
}: {
  definition: ItemDefinition | undefined;
  fallback: string;
}) {
  return (
    <>
      {isNonEmptyString(definition?.imageUrl) ? (
        <img className="context-picto" src={definition.imageUrl} alt="" />
      ) : null}
      {definition?.name ?? fallback}
    </>
  );
}

function PlayerOwnedItemDetails({
  story,
  itemId,
  definition,
  ownerName,
  itemStatValues,
}: {
  story: Story;
  itemId: string;
  definition: ItemDefinition | undefined;
  ownerName: string | undefined;
  itemStatValues: Record<string, Record<string, StatValue>>;
}) {
  const stats = definition?.stats ?? [];
  return (
    <>
      {stats.length > 0 ? (
        <PlayerOwnedItemStats
          story={story}
          itemId={itemId}
          stats={stats}
          itemStatValues={itemStatValues}
        />
      ) : null}
      {ownerName !== undefined ? <small> — {ownerName}</small> : null}
    </>
  );
}

function PlayerOwnedItemStats({
  story,
  itemId,
  stats,
  itemStatValues,
}: {
  story: Story;
  itemId: string;
  stats: NonNullable<ItemDefinition['stats']>;
  itemStatValues: Record<string, Record<string, StatValue>>;
}) {
  const { t } = useTranslation();
  return (
    <ul className="item-stat-list">
      {stats.map((stat) => (
        <li key={stat.statDefinitionId}>
          {story.statDefinitions?.find(({ id }) => id === stat.statDefinitionId)?.name ??
            t('player.unknownStat')}
          :{' '}
          {Object.hasOwn(itemStatValues, itemId)
            ? (itemStatValues[itemId][stat.id] ?? stat.initialValue)
            : stat.initialValue}
        </li>
      ))}
    </ul>
  );
}
