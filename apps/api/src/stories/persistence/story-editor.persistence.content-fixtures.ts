import { query } from './story-editor.persistence.context-fixtures';

export function contentPageOptions() {
  return { storyId: 'story-1', revision: 8, page: 1, pageSize: 1 };
}

export function mockContentQueries() {
  query.mockImplementation((sql: string) => Promise.resolve({ rows: contentRowsForQuery(sql) }));
}

function contentRowsForQuery(sql: string) {
  if (sql.includes('FROM interactions WHERE story_id')) {
    return interactionContentRows();
  }
  if (sql.includes('FROM interaction_characters')) {
    return interactionCharacterRows();
  }
  if (sql.includes('FROM interaction_stat_effects')) {
    return statEffectRows();
  }
  if (sql.includes('FROM interaction_item_effects')) {
    return itemEffectRows();
  }
  if (sql.includes('FROM triggers')) {
    return triggerContentRows();
  }
  throw new Error(`Unexpected query: ${sql}`);
}

function interactionContentRows() {
  return [
    {
      id: 'interaction-1',
      body: '<p>Opening</p>',
      duration_minutes: 15,
      conditional_text_blocks: [],
      sort_order: 0,
    },
    {
      id: 'interaction-lookahead',
      body: '<p>Deferred</p>',
      duration_minutes: 0,
      conditional_text_blocks: [],
      sort_order: 1,
    },
  ];
}

function interactionCharacterRows() {
  return [{ interaction_id: 'interaction-1', character_id: 'character-1', sort_order: 0 }];
}

function statEffectRows() {
  return [
    {
      interaction_id: 'interaction-1',
      stat_id: 'stat-1',
      item_id: null,
      operation: 'add',
      value: 2,
      sort_order: 0,
    },
    {
      interaction_id: 'interaction-1',
      stat_id: 'stat-2',
      item_id: 'item-1',
      operation: 'set',
      value: 5,
      sort_order: 1,
    },
  ];
}

function itemEffectRows() {
  return [
    {
      interaction_id: 'interaction-1',
      item_id: 'item-1',
      item_definition_id: 'definition-item-1',
      character_id: 'character-1',
      operation: 'obtain',
      sort_order: 0,
    },
    {
      interaction_id: 'interaction-1',
      item_id: null,
      item_definition_id: null,
      character_id: null,
      operation: 'lose',
      sort_order: 1,
    },
  ];
}

function triggerContentRows() {
  return [
    {
      id: 'trigger-1',
      condition_groups: [{ id: 'group-1', conditions: [] }],
      appearance_probability: 60,
      probability_key: 'original-trigger-id',
      timer_seconds: 12,
      interaction_sort_order: 0,
      sort_order: 0,
    },
    {
      id: 'trigger-lookahead',
      condition_groups: [],
      appearance_probability: 100,
      timer_seconds: null,
      interaction_sort_order: 1,
      sort_order: 0,
    },
  ];
}

export function expectedInteractionContentPage() {
  return {
    revision: 8,
    page: 1,
    pageSize: 1,
    hasMore: true,
    interactions: [
      {
        interactionId: 'interaction-1',
        body: '<p>Opening</p>',
        durationMinutes: 15,
        conditionalTextBlocks: [],
        characterIds: ['character-1'],
        statEffects: [
          { statId: 'stat-1', operation: 'add', value: 2 },
          { statId: 'stat-2', itemId: 'item-1', operation: 'set', value: 5 },
        ],
        itemEffects: [
          {
            itemId: 'item-1',
            itemDefinitionId: 'definition-item-1',
            characterId: 'character-1',
            operation: 'obtain',
          },
          { operation: 'lose' },
        ],
      },
    ],
  };
}

export function expectedTriggerContentPage() {
  return {
    revision: 8,
    page: 1,
    pageSize: 1,
    hasMore: true,
    triggers: [
      {
        triggerId: 'trigger-1',
        probabilityKey: 'original-trigger-id',
        conditionGroups: [{ id: 'group-1', conditions: [] }],
        appearanceProbability: 60,
        timerSeconds: 12,
      },
    ],
  };
}
