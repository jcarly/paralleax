import type { Queryable } from './stories.persistence.types';

export const query = jest.fn();
export const client = { query } satisfies Queryable;

export function mockContextQueries() {
  query.mockImplementation((sql: string) => Promise.resolve({ rows: contextQueryRows(sql) }));
}

function contextQueryRows(sql: string) {
  if (sql.includes('FROM locations')) {
    return locationRows();
  }
  if (sql.includes('FROM characters')) {
    return characterRows();
  }
  if (sql.includes('FROM stat_definitions')) {
    return statDefinitionRows();
  }
  if (sql.includes('FROM stat_assignments')) {
    return statAssignmentRows();
  }
  if (sql.includes('FROM item_definitions')) {
    return itemDefinitionRows();
  }
  if (sql.includes('FROM item_instances')) {
    return itemInstanceRows();
  }
  if (sql.includes('FROM graph_decorations')) {
    return graphDecorationRows();
  }
  if (sql.includes('FROM story_groups')) {
    return [{ id: 'group-1', title: 'Opening', sort_order: 0 }];
  }
  if (sql.includes('FROM story_group_interactions')) {
    return [
      { group_id: 'group-1', interaction_id: 'interaction-1', sort_order: 0 },
      { group_id: 'group-1', interaction_id: 'interaction-2', sort_order: 1 },
    ];
  }
  throw new Error(`Unexpected query: ${sql}`);
}

function locationRows() {
  return [
    contextRow('location-1', 'Harbor', 'Coast', 'harbor.png'),
    contextRow('location-2', 'Street'),
  ];
}

function characterRows() {
  return [
    { ...contextRow('character-1', 'Mira', 'Allies', 'mira.png'), is_playable: true },
    { ...contextRow('character-2', 'Noah'), is_playable: false },
  ];
}

function statDefinitionRows() {
  return [
    {
      id: 'definition-1',
      name: 'Courage',
      value_type: 'number',
      category: 'Mind',
      image_url: 'courage.png',
      change_per_hour: 2,
      sort_order: 0,
    },
    {
      id: 'definition-2',
      name: 'Alarm',
      value_type: 'boolean',
      category: '',
      image_url: '',
      change_per_hour: 0,
      sort_order: 1,
    },
  ];
}

function statAssignmentRows() {
  return [
    assignmentRow('story-stat', 'story'),
    assignmentRow('character-stat', 'character', { character_id: 'character-1' }),
    assignmentRow('location-stat', 'location', { location_id: 'location-1' }),
    assignmentRow('item-stat', 'item_definition', { item_definition_id: 'definition-item-1' }),
  ];
}

function itemDefinitionRows() {
  return [
    contextRow('definition-item-1', 'Coat', 'Clothing', 'coat.png'),
    contextRow('definition-item-2', 'Key'),
  ];
}

function itemInstanceRows() {
  return [
    itemRow('item-1', { owner_character_id: 'character-1' }),
    itemRow('item-2', { owner_location_id: 'location-1' }),
    itemRow('item-3', {
      parent_item_id: 'item-1',
      relationship_type: 'worn',
      slot_key: 'torso',
    }),
    itemRow('item-4'),
  ];
}

function graphDecorationRows() {
  return [frameDecorationRow(), textDecorationRow()];
}

function frameDecorationRow() {
  return {
    id: 'frame-1',
    kind: 'frame',
    position_x: 10,
    position_y: 20,
    width: 300,
    height: 200,
    text_content: null,
    color: '#fff',
    font_size: null,
    font_family: null,
    font_weight: null,
    font_style: null,
    sort_order: 0,
  };
}

function textDecorationRow() {
  return {
    id: 'text-1',
    kind: 'text',
    position_x: 30,
    position_y: 40,
    width: null,
    height: null,
    text_content: 'Act one',
    color: '#111',
    font_size: 24,
    font_family: 'serif',
    font_weight: 'bold',
    font_style: 'italic',
    sort_order: 1,
  };
}

export function expectedContextPage() {
  return {
    revision: 7,
    page: 1,
    pageSize: 4,
    hasMore: false,
    locations: expectedLocations(),
    characters: expectedCharacters(),
    statDefinitions: expectedStatDefinitions(),
    statAssignments: expectedStatAssignments(),
    itemDefinitions: expectedItemDefinitions(),
    itemInstances: expectedItemInstances(),
    graphDecorations: expectedGraphDecorations(),
    groups: [
      {
        id: 'group-1',
        title: 'Opening',
        interactionIds: ['interaction-1', 'interaction-2'],
      },
    ],
  };
}

function expectedLocations() {
  return [
    {
      id: 'location-1',
      name: 'Harbor',
      description: 'Harbor description',
      category: 'Coast',
      imageUrl: 'harbor.png',
    },
    { id: 'location-2', name: 'Street', description: 'Street description' },
  ];
}

function expectedCharacters() {
  return [
    {
      id: 'character-1',
      name: 'Mira',
      description: 'Mira description',
      category: 'Allies',
      imageUrl: 'mira.png',
      isPlayable: true,
    },
    { id: 'character-2', name: 'Noah', description: 'Noah description' },
  ];
}

function expectedStatDefinitions() {
  return [
    {
      id: 'definition-1',
      name: 'Courage',
      valueType: 'number',
      category: 'Mind',
      imageUrl: 'courage.png',
      changePerHour: 2,
    },
    { id: 'definition-2', name: 'Alarm', valueType: 'boolean' },
  ];
}

function expectedStatAssignments() {
  return [
    { id: 'story-stat', statDefinitionId: 'definition-1', initialValue: 1, ownerType: 'story' },
    {
      id: 'character-stat',
      statDefinitionId: 'definition-1',
      initialValue: 1,
      ownerType: 'character',
      ownerId: 'character-1',
    },
    {
      id: 'location-stat',
      statDefinitionId: 'definition-1',
      initialValue: 1,
      ownerType: 'location',
      ownerId: 'location-1',
    },
    {
      id: 'item-stat',
      statDefinitionId: 'definition-1',
      initialValue: 1,
      ownerType: 'itemDefinition',
      ownerId: 'definition-item-1',
    },
  ];
}

function expectedItemDefinitions() {
  return [
    {
      id: 'definition-item-1',
      name: 'Coat',
      description: 'Coat description',
      category: 'Clothing',
      imageUrl: 'coat.png',
    },
    { id: 'definition-item-2', name: 'Key', description: 'Key description' },
  ];
}

function expectedItemInstances() {
  return [
    {
      id: 'item-1',
      itemDefinitionId: 'definition-item-1',
      ownerType: 'character',
      ownerId: 'character-1',
    },
    {
      id: 'item-2',
      itemDefinitionId: 'definition-item-1',
      ownerType: 'location',
      ownerId: 'location-1',
    },
    {
      id: 'item-3',
      itemDefinitionId: 'definition-item-1',
      parentItemId: 'item-1',
      relationshipType: 'worn',
      slotKey: 'torso',
    },
    { id: 'item-4', itemDefinitionId: 'definition-item-1' },
  ];
}

function expectedGraphDecorations() {
  return [
    {
      id: 'frame-1',
      kind: 'frame',
      position: { x: 10, y: 20 },
      color: '#fff',
      width: 300,
      height: 200,
    },
    {
      id: 'text-1',
      kind: 'text',
      position: { x: 30, y: 40 },
      color: '#111',
      text: 'Act one',
      fontSize: 24,
      fontFamily: 'serif',
      fontWeight: 'bold',
      fontStyle: 'italic',
    },
  ];
}

function contextRow(id: string, name: string, category = '', image_url = '') {
  return {
    id,
    name,
    description: `${name} description`,
    category,
    image_url,
    sort_order: 0,
  };
}

function assignmentRow(
  id: string,
  owner_type: 'story' | 'character' | 'location' | 'item_definition',
  owner: Partial<{
    character_id: string;
    location_id: string;
    item_definition_id: string;
  }> = {},
) {
  return {
    id,
    stat_definition_id: 'definition-1',
    owner_type,
    character_id: owner.character_id ?? null,
    location_id: owner.location_id ?? null,
    item_definition_id: owner.item_definition_id ?? null,
    initial_value: 1,
    sort_order: 0,
  };
}

function itemRow(
  id: string,
  overrides: Partial<{
    owner_character_id: string;
    owner_location_id: string;
    parent_item_id: string;
    relationship_type: 'worn';
    slot_key: string;
  }> = {},
) {
  return {
    id,
    owner_character_id: overrides.owner_character_id ?? null,
    owner_location_id: overrides.owner_location_id ?? null,
    item_definition_id: 'definition-item-1',
    parent_item_id: overrides.parent_item_id ?? null,
    relationship_type: overrides.relationship_type ?? null,
    slot_key: overrides.slot_key ?? null,
    sort_order: 0,
  };
}
