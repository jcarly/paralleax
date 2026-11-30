

export function addChange(
  ...[changes, values, column, before, after]: [
    changes: string[],
    values: unknown[],
    column: string,
    before: unknown,
    after: unknown,
  ]
) {
  if (before === after) {
    return;
  }
  values.push(after);
  changes.push(`${column} = $${values.length}`);
}
