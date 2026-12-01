import { createStoryChangeDelta, type Story } from '@paralleax/shared';
import type { QueryResult, QueryResultRow } from 'pg';
import type { Queryable } from './stories.persistence.types';
import { persistStoryDifference } from './stories.persistence.writer';

it('persists a graph-wide position change with two bulk graph updates', async () => {
  const before = graphStory(2_000);
  const after = shiftedGraph(before);
  const delta = createStoryChangeDelta(before, after);
  if (!delta) {
    throw new Error('Expected a story change delta');
  }
  const { client, query } = queryable();

  await persistStoryDifference(client, before, after, delta);

  expect(query).toHaveBeenCalledTimes(3);
  expect(query).toHaveBeenCalledWith(expect.stringContaining('UPDATE interactions AS target'), [
    expect.any(String),
    before.id,
  ]);
  expect(query).toHaveBeenCalledWith(expect.stringContaining('UPDATE triggers AS target'), [
    expect.any(String),
    before.id,
  ]);
  expect(graphPayloads(query)).toHaveLength(2);
  expect(graphPayloads(query).map((rows) => rows.length)).toEqual([2_000, 2_000]);
});

it('persists conditional text blocks with an interaction content update', async () => {
  const before = graphStory(1);
  const after = structuredClone(before);
  after.revision = 2;
  after.updatedAt = '2026-08-30T10:00:00.000Z';
  after.interactions[0].conditionalTextBlocks = [
    {
      id: 'clue',
      conditions: [{ interactionId: 'interaction-0', hasBeenVisited: true }],
    },
  ];
  const { client, query } = queryable();

  await persistStoryDifference(client, before, after);

  expect(query).toHaveBeenCalledWith(
    'UPDATE interactions SET conditional_text_blocks = $2 WHERE id = $1',
    ['interaction-0', JSON.stringify(after.interactions[0].conditionalTextBlocks)],
  );
});

it('persists a changed probability identity for history replay', async () => {
  const before = graphStory(1);
  const after = structuredClone(before);
  after.interactions[0].triggers[0].probabilityKey = 'original-trigger';
  const { client, query } = queryable();

  await persistStoryDifference(client, before, after);

  expect(query).toHaveBeenCalledWith(
    expect.stringContaining('probability_key = $5'),
    expect.arrayContaining(['trigger-0', 'original-trigger']),
  );
});

function queryable() {
  const query = jest.fn((_sql: string, _values?: unknown[]) => undefined);
  const client: Queryable = {
    query: async <Row extends QueryResultRow>(
      sql: string,
      values?: unknown[],
    ): Promise<QueryResult<Row>> => {
      query(sql, values);
      return {
        command: 'UPDATE',
        rowCount: 1,
        oid: 0,
        fields: [],
        rows: [],
      };
    },
  };
  return { client, query };
}

function graphPayloads(query: ReturnType<typeof queryable>['query']): unknown[][] {
  return query.mock.calls.flatMap(([sql, values]) => {
    if (!sql.includes('jsonb_to_recordset')) {
      return [];
    }
    const payload = values?.[0];
    if (typeof payload !== 'string') {
      throw new Error('Expected the graph update payload to be JSON text');
    }
    const rows: unknown = JSON.parse(payload);
    if (!Array.isArray(rows)) {
      throw new Error('Expected the graph update payload to be an array');
    }
    return [rows];
  });
}

function shiftedGraph(before: Story): Story {
  const after = structuredClone(before);
  after.revision = 2;
  after.updatedAt = '2026-08-29T10:00:00.000Z';
  for (const interaction of after.interactions) {
    interaction.position.x += 25;
    interaction.position.y += 50;
    const trigger = interaction.triggers[0];
    trigger.position = {
      x: (trigger.position?.x ?? 0) + 25,
      y: (trigger.position?.y ?? 0) + 50,
    };
  }
  return after;
}

function graphStory(interactionCount: number): Story {
  return {
    id: 'large-story',
    revision: 1,
    title: 'Large story',
    createdAt: '2026-08-29T08:00:00.000Z',
    updatedAt: '2026-08-29T08:00:00.000Z',
    interactions: Array.from({ length: interactionCount }, (_, index) => ({
      id: `interaction-${index}`,
      title: `Interaction ${index}`,
      body: '',
      position: { x: index * 10, y: index * 20 },
      triggers: [
        {
          id: `trigger-${index}`,
          inputInteractionIds: index === 0 ? [] : [`interaction-${index - 1}`],
          conditions: [],
          position: { x: index * 10, y: index * 20 - 50 },
        },
      ],
    })),
  };
}
