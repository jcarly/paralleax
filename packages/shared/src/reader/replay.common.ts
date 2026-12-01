import type { StatValue } from '../model/index.js';

export function itemStatExpressionContext(
  statValues: Readonly<Record<string, StatValue | undefined>>,
  itemStatValues: Readonly<Record<string, Readonly<Record<string, StatValue>>>>,
): Record<string, StatValue | undefined> {
  const context: Record<string, StatValue | undefined> = { ...statValues };
  for (const [itemId, itemValues] of Object.entries(itemStatValues)) {
    for (const [statId, value] of Object.entries(itemValues)) {
      context[`${statId}|${itemId}`] = value;
    }
  }
  return context;
}
