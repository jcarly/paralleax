import { type Queryable } from "./stories.persistence.types";

export async function insertJsonRows(client: Queryable, sql: string, rows: object[]) {
  if (rows.length === 0) {
    return;
  }
  await client.query(sql, [JSON.stringify(rows)]);
}
