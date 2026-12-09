import { describe, expect, it } from 'vitest';
import { withStableOccurrenceKeys } from './stableListEntries';

describe('stable list entries', () => {
  it('keeps keys tied to values and distinguishes repeated values', () => {
    const first = withStableOccurrenceKeys(['Monday', 'Tuesday', 'Monday'], (day) => day);
    const reordered = withStableOccurrenceKeys(['Tuesday', 'Monday', 'Monday'], (day) => day);

    expect(first.map(({ key }) => key)).toEqual(['Monday:0', 'Tuesday:0', 'Monday:1']);
    expect(reordered.map(({ key }) => key)).toEqual(['Tuesday:0', 'Monday:0', 'Monday:1']);
  });
});
