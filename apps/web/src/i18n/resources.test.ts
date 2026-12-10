import { describe, expect, it } from 'vitest';
import { englishTranslation } from './english';
import { frenchTranslation } from './french';
import { italianTranslation } from './italian';

function collectStrings(value: unknown, path = '', result = new Map<string, string>()) {
  if (typeof value === 'string') {
    result.set(path, value);
    return result;
  }

  if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      collectStrings(child, path ? `${path}.${key}` : key, result);
    }
  }
  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function placeholders(value: string) {
  return value.match(/\{\{[^{}]+\}\}/g)?.sort() ?? [];
}

describe('Italian interface resources', () => {
  it('matches the English catalogue and preserves interpolation variables', () => {
    const english = collectStrings(englishTranslation);
    const italian = collectStrings(italianTranslation);

    expect([...italian.keys()].sort()).toEqual([...english.keys()].sort());
    for (const [key, englishValue] of english) {
      expect(placeholders(italian.get(key) ?? '')).toEqual(placeholders(englishValue));
    }
  });
});

describe('condition operator resources', () => {
  const symbols = {
    eq: '=',
    neq: '≠',
    lt: '<',
    lte: '≤',
    gt: '>',
    gte: '≥',
  };

  it.each([
    ['English', englishTranslation],
    ['French', frenchTranslation],
    ['Italian', italianTranslation],
  ])('uses mathematical symbols throughout the %s interface', (_language, translation) => {
    expect(translation.player.condition.operator).toEqual(symbols);
    expect(translation.player.requirement.operator).toEqual(symbols);
    expect({
      eq: translation.triggerInspector.equals,
      neq: translation.triggerInspector.notEquals,
      lt: translation.triggerInspector.lessThan,
      lte: translation.triggerInspector.atMost,
      gt: translation.triggerInspector.greaterThan,
      gte: translation.triggerInspector.atLeast,
    }).toEqual(symbols);
  });
});

describe('empty Interaction title placeholder', () => {
  it.each([
    [englishTranslation, 'Title (optional)'],
    [frenchTranslation, 'Titre (facultatif)'],
    [italianTranslation, 'Titolo (facoltativo)'],
  ])('is a generic hint, not a name that looks authored', (translation, placeholder) => {
    expect(translation.interactionInspector.titlePlaceholder).toBe(placeholder);
    expect(translation.interactionInspector).not.toHaveProperty('startTitlePlaceholder');
    expect(translation.interactionInspector).not.toHaveProperty('newTitlePlaceholder');
  });
});
