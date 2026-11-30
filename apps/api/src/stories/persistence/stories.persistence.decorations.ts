import { type GraphDecoration, type Story } from '@paralleax/shared';
import { type Queryable } from './stories.persistence.types';
import { addChange } from './stories.persistence.fields';

export async function insertGraphDecoration(
  client: Queryable,
  storyId: string,
  decoration: GraphDecoration,
  sortOrder: number,
) {
  await client.query(
    `INSERT INTO graph_decorations
     (id, story_id, kind, position_x, position_y, width, height, text_content, color,
      font_size, font_family, font_weight, font_style, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      decoration.id,
      storyId,
      decoration.kind,
      decoration.position.x,
      decoration.position.y,
      decoration.kind === 'frame' ? decoration.width : null,
      decoration.kind === 'frame' ? decoration.height : null,
      decoration.kind === 'text' ? decoration.text : null,
      decoration.color,
      decoration.kind === 'text' ? decoration.fontSize : null,
      decoration.kind === 'text' ? decoration.fontFamily : null,
      decoration.kind === 'text' ? decoration.fontWeight : null,
      decoration.kind === 'text' ? decoration.fontStyle : null,
      sortOrder,
    ],
  );
}

export async function persistGraphDecorationDifference(
  client: Queryable,
  before: Story,
  after: Story,
) {
  const beforeDecorations = new Map(
    (before.graphDecorations ?? []).map((decoration) => [decoration.id, decoration]),
  );
  const afterDecorations = new Map(
    (after.graphDecorations ?? []).map((decoration) => [decoration.id, decoration]),
  );
  await deleteRemovedGraphDecorations(
    client,
    before.graphDecorations ?? [],
    after.id,
    afterDecorations,
  );
  for (const [index, decoration] of (after.graphDecorations ?? []).entries()) {
    await persistGraphDecorationRow({
      client,
      storyId: after.id,
      beforeDecorations: before.graphDecorations ?? [],
      previous: beforeDecorations.get(decoration.id),
      decoration,
      sortOrder: index,
    });
  }
}

async function deleteRemovedGraphDecorations(
  client: Queryable,
  beforeDecorations: GraphDecoration[],
  storyId: string,
  afterDecorations: Map<string, GraphDecoration>,
) {
  for (const decoration of beforeDecorations) {
    if (!afterDecorations.has(decoration.id)) {
      await client.query('DELETE FROM graph_decorations WHERE id = $1 AND story_id = $2', [
        decoration.id,
        storyId,
      ]);
    }
  }
}

async function persistGraphDecorationRow(input: {
  client: Queryable;
  storyId: string;
  beforeDecorations: GraphDecoration[];
  previous: GraphDecoration | undefined;
  decoration: GraphDecoration;
  sortOrder: number;
}) {
  const { client, storyId, beforeDecorations, previous, decoration, sortOrder } = input;
  if (!previous) {
    await insertGraphDecoration(client, storyId, decoration, sortOrder);
    return;
  }
  const { changes, values } = graphDecorationChanges(
    previous,
    decoration,
    beforeDecorations.findIndex(({ id }) => id === decoration.id),
    sortOrder,
  );
  if (changes.length > 0) {
    await client.query(`UPDATE graph_decorations SET ${changes.join(', ')} WHERE id = $1`, values);
  }
}

function graphDecorationChanges(
  previous: GraphDecoration,
  decoration: GraphDecoration,
  previousSortOrder: number,
  sortOrder: number,
) {
  const changes: string[] = [];
  const values: unknown[] = [decoration.id];
  addChange(changes, values, 'position_x', previous.position.x, decoration.position.x);
  addChange(changes, values, 'position_y', previous.position.y, decoration.position.y);
  addChange(changes, values, 'color', previous.color, decoration.color);
  addGraphDecorationDimensions(changes, values, previous, decoration);
  addGraphDecorationText(changes, values, previous, decoration);
  addChange(changes, values, 'sort_order', previousSortOrder, sortOrder);
  return { changes, values };
}

function addGraphDecorationDimensions(
  changes: string[],
  values: unknown[],
  previous: GraphDecoration,
  decoration: GraphDecoration,
) {
  addChange(
    changes,
    values,
    'width',
    previous.kind === 'frame' ? previous.width : null,
    decoration.kind === 'frame' ? decoration.width : null,
  );
  addChange(
    changes,
    values,
    'height',
    previous.kind === 'frame' ? previous.height : null,
    decoration.kind === 'frame' ? decoration.height : null,
  );
}

function addGraphDecorationText(
  changes: string[],
  values: unknown[],
  previous: GraphDecoration,
  decoration: GraphDecoration,
) {
  addGraphDecorationTextContent(changes, values, previous, decoration);
  addGraphDecorationTextStyle(changes, values, previous, decoration);
}

function addGraphDecorationTextContent(
  changes: string[],
  values: unknown[],
  previous: GraphDecoration,
  decoration: GraphDecoration,
) {
  addChange(
    changes,
    values,
    'text_content',
    previous.kind === 'text' ? previous.text : null,
    decoration.kind === 'text' ? decoration.text : null,
  );
  addChange(
    changes,
    values,
    'font_size',
    previous.kind === 'text' ? previous.fontSize : null,
    decoration.kind === 'text' ? decoration.fontSize : null,
  );
}

function addGraphDecorationTextStyle(
  changes: string[],
  values: unknown[],
  previous: GraphDecoration,
  decoration: GraphDecoration,
) {
  addChange(
    changes,
    values,
    'font_family',
    previous.kind === 'text' ? previous.fontFamily : null,
    decoration.kind === 'text' ? decoration.fontFamily : null,
  );
  addChange(
    changes,
    values,
    'font_weight',
    previous.kind === 'text' ? previous.fontWeight : null,
    decoration.kind === 'text' ? decoration.fontWeight : null,
  );
  addChange(
    changes,
    values,
    'font_style',
    previous.kind === 'text' ? previous.fontStyle : null,
    decoration.kind === 'text' ? decoration.fontStyle : null,
  );
}
