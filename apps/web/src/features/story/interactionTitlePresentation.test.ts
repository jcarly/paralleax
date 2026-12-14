import { describe, expect, it } from 'vitest';
import type { Interaction } from '@paralleax/shared';
import { changeInterfaceLanguage, i18n } from '../../i18n';
import {
  choiceLabelForDisplay,
  interactionLabelForAuthoring,
  interactionLabelForReader,
  interactionTitlePlaceholder,
  simulationTitleHint,
} from './interactionTitlePresentation';

function interaction(title: string, inputInteractionIds: string[]): Interaction {
  return {
    id: 'interaction-1',
    title,
    body: '',
    position: { x: 0, y: 0 },
    triggers: [{ id: 'trigger-1', inputInteractionIds }],
  };
}

function withContent(title: string, body: string, id = 'interaction-1'): Interaction {
  return { ...interaction(title, []), id, body };
}

describe('interaction title presentation', () => {
  it('uses one generic, localized hint for empty title fields', async () => {
    const t = i18n.t.bind(i18n);
    await i18n.changeLanguage('en');
    expect(interactionTitlePlaceholder(t)).toBe('Title (optional)');
    await changeInterfaceLanguage('fr');
    expect(interactionTitlePlaceholder(t)).toBe('Titre (facultatif)');
    await changeInterfaceLanguage('it');
    expect(interactionTitlePlaceholder(t)).toBe('Titolo (facoltativo)');
    await i18n.changeLanguage('en');
  });

  it('names authoring Interactions by title, then sanitized content, then a short reference', () => {
    expect(interactionLabelForAuthoring(withContent(' Door ', '<p>Hello</p>'))).toBe('Door');
    expect(
      interactionLabelForAuthoring(withContent('', '<p>The <b>lock</b> &amp; the key</p>')),
    ).toBe('The lock & the key');
    expect(
      interactionLabelForAuthoring(
        withContent('', '<p>A very long opening sentence that keeps going and going</p>'),
      ),
    ).toBe('A very long opening sentence that keeps…');
    expect(
      interactionLabelForAuthoring(withContent('', '<p><strong></strong></p>', 'ab12-cd34')),
    ).toBe('○ cd34');
    expect(interactionLabelForAuthoring(withContent('', '', 'ab12-ef56'))).not.toBe(
      interactionLabelForAuthoring(withContent('', '', 'ab12-cd34')),
    );
  });

  it('decodes numeric and named entities while preserving inline and block spacing', () => {
    expect(
      interactionLabelForAuthoring(
        withContent('', '<p>Caf&eacute; <strong>&#233;té</strong></p><p>À voir</p>'),
      ),
    ).toBe('Café été À voir');
  });

  it('does not use interaction body excerpts for Reader labels', async () => {
    await i18n.changeLanguage('en');
    const t = i18n.t.bind(i18n);

    expect(interactionLabelForReader(withContent('', '<p>Hidden passage</p>'), t)).toBe('Untitled');
    expect(interactionLabelForReader(withContent('Door', '<p>Hidden passage</p>'), t)).toBe('Door');
    await i18n.changeLanguage('en');
  });

  it('never stores or injects a generated title into the Interaction', () => {
    const untitled = withContent('', '<p>Hello</p>');
    interactionLabelForAuthoring(untitled);
    expect(untitled.title).toBe('');
  });
});

describe('choice labels', () => {
  it('labels untitled choices for readers', async () => {
    await i18n.changeLanguage('en');
    const t = i18n.t.bind(i18n);

    expect(choiceLabelForDisplay({ title: '' }, { index: 0, count: 1 }, t)).toEqual({
      label: 'Continue',
      authored: false,
      needsLabel: false,
    });
    expect(choiceLabelForDisplay({ title: ' ' }, { index: 1, count: 3 }, t)).toEqual({
      label: 'Option 2',
      authored: false,
      needsLabel: false,
    });
    expect(choiceLabelForDisplay({ title: 'Leave' }, { index: 0, count: 3 }, t)).toEqual({
      label: 'Leave',
      authored: true,
      needsLabel: false,
    });
    expect(choiceLabelForDisplay({ title: ' ' }, { index: 1, count: 3 }, t, 'author')).toEqual({
      label: '',
      authored: false,
      needsLabel: true,
    });
    expect(choiceLabelForDisplay({ title: '' }, { index: 0, count: 1 }, t, 'author').label).toBe(
      'Continue',
    );
    await changeInterfaceLanguage('fr');
    expect(
      choiceLabelForDisplay({ title: '' }, { index: 0, count: 1 }, i18n.t.bind(i18n)).label,
    ).toBe('Continuer');
    await i18n.changeLanguage('en');
  });
});

describe('simulation title hint', () => {
  it('follows how the Simulation reached the Interaction', async () => {
    await i18n.changeLanguage('en');
    const t = i18n.t.bind(i18n);

    expect(simulationTitleHint('start', t)).toEqual({
      hint: 'Title (optional)',
      needsLabel: false,
    });
    expect(simulationTitleHint({ optionCount: 1 }, t)).toEqual({
      hint: 'Title (optional)',
      needsLabel: false,
    });
    expect(simulationTitleHint({ optionCount: 3 }, t)).toEqual({ hint: '', needsLabel: true });
    expect(simulationTitleHint(undefined, t)).toEqual({ hint: '', needsLabel: false });
    expect(choiceLabelForDisplay({ title: '' }, { index: 0, count: 1, start: true }, t).label).toBe(
      'Start',
    );
  });
});
