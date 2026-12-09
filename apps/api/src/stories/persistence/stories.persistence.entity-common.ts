import { type Queryable } from './stories.persistence.types';
import { addChange } from './stories.persistence.fields';

type PersistEntityRowsInput<T extends { id: string }> = {
  client: Queryable;
  storyId: string;
  table: string;
  before: T[];
  after: T[];
  insert: (item: T, sortOrder: number) => Promise<void>;
  update: (previous: T, current: T, previousSortOrder: number, sortOrder: number) => Promise<void>;
};

export async function persistEntityRows<T extends { id: string }>(
  input: PersistEntityRowsInput<T>,
) {
  const beforeById = new Map(input.before.map((item) => [item.id, item]));
  const afterIds = new Set(input.after.map(({ id }) => id));
  const beforeIndexes = new Map(input.before.map(({ id }, index) => [id, index]));
  for (const item of input.before) {
    if (!afterIds.has(item.id)) {
      await input.client.query(`DELETE FROM ${input.table} WHERE id = $1 AND story_id = $2`, [
        item.id,
        input.storyId,
      ]);
    }
  }
  for (const [index, item] of input.after.entries()) {
    const previous = beforeById.get(item.id);
    if (!previous) {
      await input.insert(item, index);
    } else {
      await input.update(previous, item, beforeIndexes.get(item.id) ?? -1, index);
    }
  }
}

export async function updateEntityRow(
  client: Queryable,
  table: string,
  changes: string[],
  values: unknown[],
) {
  if (changes.length > 0) {
    await client.query(`UPDATE ${table} SET ${changes.join(', ')} WHERE id = $1`, values);
  }
}

export async function updateEntityFields(
  client: Queryable,
  table: string,
  id: string,
  fields: Array<{ column: string; previous: unknown; current: unknown }>,
) {
  const changes: string[] = [];
  const values: unknown[] = [id];
  for (const field of fields) {
    addChange(changes, values, field.column, field.previous, field.current);
  }
  await updateEntityRow(client, table, changes, values);
}
