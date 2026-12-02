import {
  isNonEmptyString,
  type StoryEditorContextPage,
  type StoryEditorStatOwnerType,
} from '@paralleax/shared';
import type { Queryable } from './stories.persistence.types';
import {
  groupBy,
  pageQueryParameters,
  hasPageLookahead,
  pageRows,
  statOwner,
} from './story-editor.persistence.helpers';
import type {
  ReadPageOptions,
  ContextRow,
  CharacterRow,
  StatDefinitionRow,
  StatAssignmentRow,
  ItemInstanceRow,
  GraphDecorationRow,
  GroupRow,
  GroupInteractionRow,
  ContextPageRows,
} from './story-editor.persistence.rows';

export async function readStoryEditorContextPage(
  queryable: Queryable,
  options: ReadPageOptions,
  includeGraphDecorations = true,
  includeGroups = true,
): Promise<StoryEditorContextPage> {
  const { storyId, revision, page, pageSize } = options;
  const rows = await readContextPageRows(
    queryable,
    options,
    includeGraphDecorations,
    includeGroups,
  );
  const interactionsByGroup = await readGroupInteractions(
    queryable,
    storyId,
    rows.groups,
    pageSize,
  );
  return {
    revision,
    page,
    pageSize,
    hasMore: contextPageHasMore(rows, pageSize),
    locations: mapLocationRows(rows.locations, pageSize),
    characters: mapCharacterRows(rows.characters, pageSize),
    statDefinitions: mapStatDefinitionRows(rows.statDefinitions, pageSize),
    statAssignments: mapStatAssignmentRows(rows.statAssignments, pageSize),
    itemDefinitions: mapItemDefinitionRows(rows.itemDefinitions, pageSize),
    itemInstances: mapItemInstanceRows(rows.itemInstances, pageSize),
    groups: mapGroupRows(rows.groups, pageSize, interactionsByGroup),
    graphDecorations: mapGraphDecorationRows(rows.graphDecorations, pageSize),
  };
}

async function readContextPageRows(
  queryable: Queryable,
  options: ReadPageOptions,
  includeGraphDecorations: boolean,
  includeGroups: boolean,
): Promise<ContextPageRows> {
  const { storyId, page, pageSize } = options;
  const parameters = pageQueryParameters(storyId, pageSize, (page - 1) * pageSize);
  const [locationRows, statRows, itemRows, optionalRows] = await Promise.all([
    readLocationAndCharacterRows(queryable, parameters),
    readStatContextRows(queryable, parameters),
    readItemContextRows(queryable, parameters),
    readOptionalContextRows(queryable, parameters, includeGraphDecorations, includeGroups),
  ]);
  return { ...locationRows, ...statRows, ...itemRows, ...optionalRows };
}

async function readLocationAndCharacterRows(queryable: Queryable, parameters: unknown[]) {
  const [locations, characters] = await Promise.all([
    queryable.query<ContextRow>(
      `SELECT id, name, description, category, image_url, sort_order
       FROM locations WHERE story_id = $1
       ORDER BY sort_order, id LIMIT $2 OFFSET $3`,
      parameters,
    ),
    queryable.query<CharacterRow>(
      `SELECT id, name, description, category, image_url, is_playable, sort_order
       FROM characters WHERE story_id = $1
       ORDER BY sort_order, id LIMIT $2 OFFSET $3`,
      parameters,
    ),
  ]);
  return { locations: locations.rows, characters: characters.rows };
}

async function readStatContextRows(queryable: Queryable, parameters: unknown[]) {
  const [statDefinitions, statAssignments] = await Promise.all([
    queryable.query<StatDefinitionRow>(
      `SELECT id, name, value_type, category, image_url, change_per_hour, sort_order
       FROM stat_definitions WHERE story_id = $1
       ORDER BY sort_order, id LIMIT $2 OFFSET $3`,
      parameters,
    ),
    queryable.query<StatAssignmentRow>(
      `SELECT id, stat_definition_id, owner_type, character_id, location_id,
              item_definition_id, initial_value, sort_order
       FROM stat_assignments WHERE story_id = $1
       ORDER BY owner_type, sort_order, id LIMIT $2 OFFSET $3`,
      parameters,
    ),
  ]);
  return { statDefinitions: statDefinitions.rows, statAssignments: statAssignments.rows };
}

async function readItemContextRows(queryable: Queryable, parameters: unknown[]) {
  const [itemDefinitions, itemInstances] = await Promise.all([
    queryable.query<ContextRow>(
      `SELECT id, name, description, category, image_url, sort_order
       FROM item_definitions WHERE story_id = $1
       ORDER BY sort_order, id LIMIT $2 OFFSET $3`,
      parameters,
    ),
    queryable.query<ItemInstanceRow>(
      `SELECT items.id, items.owner_character_id, items.owner_location_id,
              items.item_definition_id, relationship.parent_item_id,
              relationship.relationship_type, relationship.slot_key, items.sort_order
       FROM item_instances AS items
       LEFT JOIN item_instance_relationships AS relationship
         ON relationship.child_item_id = items.id
       WHERE items.story_id = $1
       ORDER BY items.sort_order, items.id LIMIT $2 OFFSET $3`,
      parameters,
    ),
  ]);
  return { itemDefinitions: itemDefinitions.rows, itemInstances: itemInstances.rows };
}

async function readOptionalContextRows(
  queryable: Queryable,
  parameters: unknown[],
  includeGraphDecorations: boolean,
  includeGroups: boolean,
) {
  const [graphDecorations, groups] = await Promise.all([
    includeGraphDecorations
      ? queryable.query<GraphDecorationRow>(
          `SELECT id, kind, position_x, position_y, width, height, text_content, color,
                  font_size, font_family, font_weight, font_style, sort_order
           FROM graph_decorations WHERE story_id = $1
           ORDER BY sort_order, id LIMIT $2 OFFSET $3`,
          parameters,
        )
      : Promise.resolve({ rows: [] as GraphDecorationRow[] }),
    includeGroups
      ? queryable.query<GroupRow>(
          `SELECT id, title, parent_group_id, sort_order
           FROM story_groups WHERE story_id = $1
           ORDER BY sort_order, id LIMIT $2 OFFSET $3`,
          parameters,
        )
      : Promise.resolve({ rows: [] as GroupRow[] }),
  ]);
  return { graphDecorations: graphDecorations.rows, groups: groups.rows };
}

async function readGroupInteractions(
  queryable: Queryable,
  storyId: string,
  groups: GroupRow[],
  pageSize: number,
) {
  const currentPageGroups = pageRows(groups, pageSize);
  if (currentPageGroups.length === 0) {
    return new Map<string, GroupInteractionRow[]>();
  }
  const result = await queryable.query<GroupInteractionRow>(
    `SELECT group_id, interaction_id, sort_order
     FROM story_group_interactions
     WHERE story_id = $1 AND group_id = ANY($2::text[])
     ORDER BY group_id, sort_order`,
    [storyId, currentPageGroups.map(({ id }) => id)],
  );
  return groupBy(result.rows, ({ group_id }) => group_id);
}

function contextPageHasMore(rows: ContextPageRows, pageSize: number) {
  return Object.values(rows).some((resultRows) => hasPageLookahead(resultRows, pageSize));
}

function mapLocationRows(rows: ContextRow[], pageSize: number) {
  return pageRows(rows, pageSize).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    ...(row.category ? { category: row.category } : {}),
    ...(row.image_url ? { imageUrl: row.image_url } : {}),
  }));
}

function mapCharacterRows(rows: CharacterRow[], pageSize: number) {
  return pageRows(rows, pageSize).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    ...(row.category ? { category: row.category } : {}),
    ...(row.image_url ? { imageUrl: row.image_url } : {}),
    ...(row.is_playable ? { isPlayable: true } : {}),
  }));
}

function mapStatDefinitionRows(rows: StatDefinitionRow[], pageSize: number) {
  return pageRows(rows, pageSize).map((row) => ({
    id: row.id,
    name: row.name,
    valueType: row.value_type,
    ...(row.category ? { category: row.category } : {}),
    ...(row.image_url ? { imageUrl: row.image_url } : {}),
    ...(row.change_per_hour ? { changePerHour: row.change_per_hour } : {}),
  }));
}

function mapStatAssignmentRows(rows: StatAssignmentRow[], pageSize: number) {
  return pageRows(rows, pageSize).map((row) => {
    const ownerType: StoryEditorStatOwnerType =
      row.owner_type === 'item_definition' ? 'itemDefinition' : row.owner_type;
    return {
      id: row.id,
      statDefinitionId: row.stat_definition_id,
      initialValue: row.initial_value,
      ownerType,
      ...statOwner(row),
    };
  });
}

function mapItemDefinitionRows(rows: ContextRow[], pageSize: number) {
  return pageRows(rows, pageSize).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    ...(row.category ? { category: row.category } : {}),
    ...(row.image_url ? { imageUrl: row.image_url } : {}),
  }));
}

function mapItemInstanceRows(rows: ItemInstanceRow[], pageSize: number) {
  return pageRows(rows, pageSize).map((row) => ({
    id: row.id,
    itemDefinitionId: row.item_definition_id,
    ...(isNonEmptyString(row.owner_character_id)
      ? { ownerType: 'character' as const, ownerId: row.owner_character_id }
      : isNonEmptyString(row.owner_location_id)
        ? { ownerType: 'location' as const, ownerId: row.owner_location_id }
        : {}),
    ...(isNonEmptyString(row.parent_item_id) ? { parentItemId: row.parent_item_id } : {}),
    ...(row.relationship_type ? { relationshipType: row.relationship_type } : {}),
    ...(isNonEmptyString(row.slot_key) ? { slotKey: row.slot_key } : {}),
  }));
}

function mapGroupRows(
  rows: GroupRow[],
  pageSize: number,
  interactionsByGroup: Map<string, GroupInteractionRow[]>,
) {
  return pageRows(rows, pageSize).map((group) => ({
    id: group.id,
    title: group.title,
    ...(isNonEmptyString(group.parent_group_id) ? { parentGroupId: group.parent_group_id } : {}),
    interactionIds: (interactionsByGroup.get(group.id) ?? []).map(
      ({ interaction_id }) => interaction_id,
    ),
  }));
}

function mapGraphDecorationRows(rows: GraphDecorationRow[], pageSize: number) {
  return pageRows(rows, pageSize).map(mapGraphDecoration);
}

function mapGraphDecoration(row: GraphDecorationRow) {
  if (row.kind === 'frame') {
    if (row.width === null || row.height === null) {
      throw new Error('Frame graph decoration has missing dimensions');
    }
    return {
      id: row.id,
      kind: 'frame' as const,
      position: { x: row.position_x, y: row.position_y },
      color: row.color,
      width: row.width,
      height: row.height,
    };
  }
  if (
    row.text_content === null ||
    row.font_size === null ||
    row.font_family === null ||
    row.font_weight === null ||
    row.font_style === null
  ) {
    throw new Error('Text graph decoration has missing style or content');
  }
  return {
    id: row.id,
    kind: 'text' as const,
    position: { x: row.position_x, y: row.position_y },
    color: row.color,
    text: row.text_content,
    fontSize: row.font_size,
    fontFamily: row.font_family,
    fontWeight: row.font_weight,
    fontStyle: row.font_style,
  };
}
