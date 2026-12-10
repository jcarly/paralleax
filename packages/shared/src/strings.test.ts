import { describe, expect, it } from 'vitest';
import { isNonEmptyString } from './strings.js';

describe('isNonEmptyString', () => {
  it('accepts non-empty strings, including whitespace', () => {
    expect(isNonEmptyString('value')).toBe(true);
    expect(isNonEmptyString(' ')).toBe(true);
  });

  it('rejects empty and missing strings', () => {
    expect(isNonEmptyString('')).toBe(false);
    expect(isNonEmptyString(null)).toBe(false);
    expect(isNonEmptyString(undefined)).toBe(false);
  });
});
