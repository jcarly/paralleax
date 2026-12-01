import { query } from './story-editor.persistence.context-fixtures';

export function structurePageOptions() {
  return { storyId: 'story-1', revision: 4, page: 1, pageSize: 2 };
}

export function mockStructureQueries() {
  query
    .mockResolvedValueOnce({ rows: interactionStructureRows() })
    .mockResolvedValueOnce({ rows: triggerStructureRows() })
    .mockResolvedValueOnce({ rows: triggerInputRows() });
}

function interactionStructureRows() {
  return [
    interactionStructureRow({
      id: 'interaction-1',
      title: 'Opening',
      position_x: 10,
      position_y: 20,
      location_id: 'location-1',
      sort_order: 0,
    }),
    interactionStructureRow({
      id: 'interaction-2',
      title: 'Next',
      position_x: 30,
      position_y: 40,
      location_id: null,
      sort_order: 1,
    }),
    interactionStructureRow({
      id: 'interaction-lookahead',
      title: 'Lookahead',
      position_x: 50,
      position_y: 60,
      location_id: null,
      sort_order: 2,
    }),
  ];
}

function interactionStructureRow(row: {
  id: string;
  title: string;
  position_x: number;
  position_y: number;
  location_id: string | null;
  sort_order: number;
}) {
  return row;
}

function triggerStructureRows() {
  return [
    {
      id: 'trigger-1',
      output_interaction_id: 'interaction-2',
      position_x: 25,
      position_y: 30,
      interaction_sort_order: 1,
      sort_order: 0,
    },
    {
      id: 'trigger-2',
      output_interaction_id: 'interaction-2',
      position_x: 50,
      position_y: null,
      interaction_sort_order: 1,
      sort_order: 1,
    },
    {
      id: 'trigger-lookahead',
      output_interaction_id: 'interaction-lookahead',
      position_x: 70,
      position_y: 80,
      interaction_sort_order: 2,
      sort_order: 0,
    },
  ];
}

function triggerInputRows() {
  return [
    { trigger_id: 'trigger-1', input_interaction_id: 'interaction-1', sort_order: 0 },
    { trigger_id: 'trigger-1', input_interaction_id: 'interaction-3', sort_order: 1 },
  ];
}

export function expectedInteractionStructurePage() {
  return {
    revision: 4,
    page: 1,
    pageSize: 2,
    hasMore: true,
    interactions: [
      {
        id: 'interaction-1',
        title: 'Opening',
        position: { x: 10, y: 20 },
        locationId: 'location-1',
      },
      { id: 'interaction-2', title: 'Next', position: { x: 30, y: 40 } },
    ],
  };
}

export function expectedTriggerStructurePage() {
  return {
    revision: 4,
    page: 1,
    pageSize: 2,
    hasMore: true,
    triggers: [
      {
        id: 'trigger-1',
        outputInteractionId: 'interaction-2',
        inputInteractionIds: ['interaction-1', 'interaction-3'],
        position: { x: 25, y: 30 },
      },
      { id: 'trigger-2', outputInteractionId: 'interaction-2', inputInteractionIds: [] },
    ],
  };
}
