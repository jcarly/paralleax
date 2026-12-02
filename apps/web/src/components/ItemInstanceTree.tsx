import {
  isNonEmptyString,
  getItemDescendantIds,
  groupItemInstancesByParent,
  ITEM_RELATIONSHIP_TYPES,
  type ItemDefinition,
  type ItemInstance,
  type ItemRelationshipType,
  type MoveItemInstanceInput,
  type StatDefinition,
} from '@paralleax/shared';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { RemoveRowButton } from './RemoveRowButton';

type ItemDepthStyle = CSSProperties & { '--item-depth': number };
type ItemDefinitionIndex = Map<string, ItemDefinition>;
type ItemTreeRenderState = {
  items: ItemInstance[];
  definitions: ItemDefinitionIndex;
  statDefinitions: StatDefinition[];
  childrenByParent: Map<string, ItemInstance[]>;
  rootPlacement: Pick<MoveItemInstanceInput, 'characterId' | 'locationId'>;
  onMove: (itemId: string, placement: MoveItemInstanceInput) => Promise<void>;
  onDelete?: (itemId: string) => Promise<void>;
};

function isItemRelationshipType(value: string): value is ItemRelationshipType {
  return ITEM_RELATIONSHIP_TYPES.some((relationshipType) => relationshipType === value);
}

export function ItemInstanceTree({
  items,
  itemDefinitions,
  statDefinitions,
  rootPlacement,
  onMove,
  onDelete,
}: {
  items: ItemInstance[];
  itemDefinitions: ItemDefinition[];
  statDefinitions?: StatDefinition[];
  rootPlacement: Pick<MoveItemInstanceInput, 'characterId' | 'locationId'>;
  onMove: (itemId: string, placement: MoveItemInstanceInput) => Promise<void>;
  onDelete?: (itemId: string) => Promise<void>;
}) {
  const tree = useItemTreeRenderState({
    items,
    itemDefinitions,
    statDefinitions,
    rootPlacement,
    onMove,
    onDelete,
  });
  const roots = getItemTreeRoots(items);
  return (
    <ul className="item-instance-tree">
      {roots.map((item) => (
        <ItemInstanceRow key={item.id} item={item} depth={0} ancestors={new Set()} tree={tree} />
      ))}
    </ul>
  );
}

function useItemTreeRenderState({
  items,
  itemDefinitions,
  statDefinitions = [],
  rootPlacement,
  onMove,
  onDelete,
}: {
  items: ItemInstance[];
  itemDefinitions: ItemDefinition[];
  statDefinitions?: StatDefinition[];
  rootPlacement: Pick<MoveItemInstanceInput, 'characterId' | 'locationId'>;
  onMove: (itemId: string, placement: MoveItemInstanceInput) => Promise<void>;
  onDelete?: (itemId: string) => Promise<void>;
}) {
  return {
    items,
    definitions: new Map(itemDefinitions.map((definition) => [definition.id, definition])),
    statDefinitions,
    childrenByParent: groupItemInstancesByParent(items),
    rootPlacement,
    onMove,
    onDelete,
  };
}

function getItemTreeRoots(items: ItemInstance[]) {
  const itemIds = new Set(items.map(({ id }) => id));
  return items.filter(
    ({ parentItemId }) => !isNonEmptyString(parentItemId) || !itemIds.has(parentItemId),
  );
}

function ItemInstanceRow({
  item,
  depth,
  ancestors,
  tree,
}: {
  item: ItemInstance;
  depth: number;
  ancestors: ReadonlySet<string>;
  tree: ItemTreeRenderState;
}) {
  const nextAncestors = new Set([...ancestors, item.id]);
  const descendants = getItemDescendantIds(tree.items, item.id);
  const childItems = tree.childrenByParent.get(item.id) ?? [];
  const style: ItemDepthStyle = { '--item-depth': depth };
  return (
    <li style={style}>
      <ItemInstanceCard item={item} descendants={descendants} tree={tree} />
      {depth < 12 && childItems.length > 0 ? (
        <ul>
          {childItems
            .filter(({ id }) => !nextAncestors.has(id))
            .map((child) => (
              <ItemInstanceRow
                key={child.id}
                item={child}
                depth={depth + 1}
                ancestors={nextAncestors}
                tree={tree}
              />
            ))}
        </ul>
      ) : null}
    </li>
  );
}

function ItemInstanceCard({
  item,
  descendants,
  tree,
}: {
  item: ItemInstance;
  descendants: Set<string>;
  tree: ItemTreeRenderState;
}) {
  const { t } = useTranslation();
  const definition = tree.definitions.get(item.itemDefinitionId);
  return (
    <div className="item-tree-card">
      <ItemInstanceHeading item={item} definition={definition} />
      <ItemInstanceStats definition={definition} statDefinitions={tree.statDefinitions} />
      <ItemInstancePlacementControls
        item={item}
        definition={definition}
        descendants={descendants}
        tree={tree}
      />
      {tree.onDelete ? (
        <RemoveRowButton
          label={t('inspector.deleteItemInstance')}
          onRemove={() => {
            void tree.onDelete?.(item.id);
          }}
        />
      ) : null}
    </div>
  );
}

function ItemInstanceHeading({
  item,
  definition,
}: {
  item: ItemInstance;
  definition: ItemDefinition | undefined;
}) {
  const { t } = useTranslation();
  return (
    <div className="item-tree-title">
      {isNonEmptyString(definition?.imageUrl) ? (
        <img className="context-picto" src={definition.imageUrl} alt="" />
      ) : null}
      <strong>{definition?.name ?? t('inspector.unknownItem')}</strong>
      {item.relationshipType ? (
        <small>{t(`inspector.relationshipType.${item.relationshipType}`)}</small>
      ) : null}
    </div>
  );
}

function ItemInstanceStats({
  definition,
  statDefinitions,
}: {
  definition: ItemDefinition | undefined;
  statDefinitions: StatDefinition[];
}) {
  const { t } = useTranslation();
  const stats = definition?.stats ?? [];
  if (stats.length === 0) {
    return null;
  }
  return (
    <ul className="item-stat-list">
      {stats.map((stat) => (
        <li key={stat.statDefinitionId}>
          {statDefinitions.find(({ id }) => id === stat.statDefinitionId)?.name ??
            t('inspector.unknownStat')}
          : {stat.initialValue}
        </li>
      ))}
    </ul>
  );
}

function ItemInstancePlacementControls({
  item,
  definition,
  descendants,
  tree,
}: {
  item: ItemInstance;
  definition: ItemDefinition | undefined;
  descendants: Set<string>;
  tree: ItemTreeRenderState;
}) {
  return (
    <>
      <ItemParentSelector
        item={item}
        definition={definition}
        descendants={descendants}
        tree={tree}
      />
      {isNonEmptyString(item.parentItemId) ? (
        <ItemRelationshipControls item={item} definition={definition} tree={tree} />
      ) : null}
    </>
  );
}

function ItemParentSelector({
  item,
  definition,
  descendants,
  tree,
}: {
  item: ItemInstance;
  definition: ItemDefinition | undefined;
  descendants: Set<string>;
  tree: ItemTreeRenderState;
}) {
  const { t } = useTranslation();
  const itemLabel = definition?.name ?? item.id;
  const candidates = tree.items.filter(({ id }) => id !== item.id && !descendants.has(id));
  return (
    <label className="form-field form-field--compact">
      {t('inspector.parent')}
      <select
        className="form-control form-control--compact"
        aria-label={t('inspector.parentFor', { name: itemLabel })}
        value={item.parentItemId ?? ''}
        onChange={(event) => {
          moveItemToParent(item, event.target.value, tree);
        }}
      >
        <option value="">{t('inspector.root')}</option>
        {candidates.map((candidate) => (
          <option key={candidate.id} value={candidate.id}>
            {tree.definitions.get(candidate.itemDefinitionId)?.name ?? t('inspector.unknownItem')}
          </option>
        ))}
      </select>
    </label>
  );
}

function moveItemToParent(item: ItemInstance, parentItemId: string, tree: ItemTreeRenderState) {
  const placement = parentItemId
    ? {
        parentItemId,
        relationshipType: item.relationshipType ?? 'contained',
        ...(isNonEmptyString(item.slotKey) ? { slotKey: item.slotKey } : {}),
      }
    : tree.rootPlacement;
  void tree.onMove(item.id, placement);
}

function ItemRelationshipControls({
  item,
  definition,
  tree,
}: {
  item: ItemInstance;
  definition: ItemDefinition | undefined;
  tree: ItemTreeRenderState;
}) {
  return (
    <>
      <ItemRelationshipSelector item={item} definition={definition} onMove={tree.onMove} />
      <ItemSlotField item={item} definition={definition} onMove={tree.onMove} />
    </>
  );
}

function ItemRelationshipSelector({
  item,
  definition,
  onMove,
}: {
  item: ItemInstance;
  definition: ItemDefinition | undefined;
  onMove: ItemTreeRenderState['onMove'];
}) {
  const { t } = useTranslation();
  const itemLabel = definition?.name ?? item.id;
  return (
    <label className="form-field form-field--compact">
      {t('inspector.relationship')}
      <select
        className="form-control form-control--compact"
        aria-label={t('inspector.relationshipFor', { name: itemLabel })}
        value={item.relationshipType ?? 'contained'}
        onChange={(event) => {
          updateItemRelationship(item, event.target.value, onMove);
        }}
      >
        {ITEM_RELATIONSHIP_TYPES.map((type) => (
          <option key={type} value={type}>
            {t(`inspector.relationshipType.${type}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

function updateItemRelationship(
  item: ItemInstance,
  relationshipType: string,
  onMove: ItemTreeRenderState['onMove'],
) {
  if (!isItemRelationshipType(relationshipType) || !isNonEmptyString(item.parentItemId)) {
    return;
  }
  void onMove(item.id, {
    parentItemId: item.parentItemId,
    relationshipType,
    ...(isNonEmptyString(item.slotKey) ? { slotKey: item.slotKey } : {}),
  });
}

function ItemSlotField({
  item,
  definition,
  onMove,
}: {
  item: ItemInstance;
  definition: ItemDefinition | undefined;
  onMove: ItemTreeRenderState['onMove'];
}) {
  const { t } = useTranslation();
  const itemLabel = definition?.name ?? item.id;
  return (
    <label className="form-field form-field--compact">
      {t('inspector.slot')}
      <input
        className="form-control form-control--compact"
        aria-label={t('inspector.slotFor', { name: itemLabel })}
        defaultValue={item.slotKey ?? ''}
        onBlur={(event) => {
          updateItemSlot(item, event.target.value, onMove);
        }}
      />
    </label>
  );
}

function updateItemSlot(
  item: ItemInstance,
  slotKey: string,
  onMove: ItemTreeRenderState['onMove'],
) {
  if (!isNonEmptyString(item.parentItemId)) {
    return;
  }
  void onMove(item.id, {
    parentItemId: item.parentItemId,
    relationshipType: item.relationshipType ?? 'contained',
    ...(slotKey ? { slotKey } : {}),
  });
}
