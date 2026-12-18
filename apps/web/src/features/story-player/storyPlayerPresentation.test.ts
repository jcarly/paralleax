import { createInstance } from 'i18next';
import { expect, it } from 'vitest';
import type { Interaction, StatValue, Story, Trigger, TriggerCondition } from '@paralleax/shared';
import {
  getConditionSummary,
  getUnavailableReason,
  type UnavailableReasonContext,
} from './storyPlayerPresentation';

const testI18n = createInstance();
void testI18n.init({
  initAsync: false,
  lng: 'en',
  resources: {
    en: {
      translation: {
        'player.condition.and': 'AND',
        'player.condition.or': 'OR',
        'player.condition.noConditions': 'always',
        'player.condition.visited': 'visited:{{title}}',
        'player.condition.notVisited': 'not visited:{{title}}',
        'player.condition.owns': 'owns:{{name}}',
        'player.untitledInteraction': 'Untitled',
        'player.requirement.locationIs': 'location:{{name}}',
      },
    },
  },
});
const t = testI18n.getFixedT('en');

interface FailureCase {
  condition: TriggerCondition;
  expected: string;
  visited?: string[];
  currentLocationId?: string;
  currentCharacterIds?: string[];
  statValues?: Record<string, StatValue>;
  ownedItemDefinitionIds?: string[];
}

const failureCases: FailureCase[] = [
  {
    condition: { interactionId: 'start', hasBeenVisited: true },
    expected: 'player.requirement.visited',
  },
  {
    condition: { interactionId: 'missing', hasBeenVisited: false },
    visited: ['missing'],
    expected: 'player.requirement.notVisited',
  },
  {
    condition: { locationId: 'bridge', isCurrentLocation: false },
    currentLocationId: 'bridge',
    expected: 'player.requirement.locationIsNot',
  },
  {
    condition: { itemDefinitionId: 'key', isOwned: true },
    expected: 'player.requirement.owns',
  },
  {
    condition: { itemDefinitionId: 'missing', isOwned: false },
    ownedItemDefinitionIds: ['missing'],
    expected: 'player.requirement.doesNotOwn',
  },
  {
    condition: { characterId: 'mira', isPresent: true },
    expected: 'player.requirement.present',
  },
  {
    condition: { characterId: 'missing', isPresent: false },
    currentCharacterIds: ['missing'],
    expected: 'player.requirement.absent',
  },
  {
    condition: { statId: 'courage', operator: 'gte', value: 2 },
    statValues: { courage: 1 },
    expected: 'player.requirement.stat',
  },
  {
    condition: { statId: 'missing-stat', itemId: 'missing-item', operator: 'eq', value: true },
    expected: 'player.requirement.stat',
  },
  {
    condition: { temporal: { weekdays: ['monday'] } },
    expected: 'player.requirement.temporal',
  },
];

it('presents trigger conditions as AND clauses and trigger variants as OR clauses', () => {
  const story = storyFixture();

  expect(getConditionSummary(story, story.interactions[2], { currentId: 'source', t })).toBe(
    'visited:Start AND owns:Key OR always',
  );
});

it('presents the first failed trigger requirement without owning its semantics', () => {
  const story = storyFixture();

  expect(unavailableReasonFor(story, story.interactions[3])).toBe('location:Bridge');
});

it('returns no reason when a trigger is available', () => {
  const story = storyFixture();
  expect(
    unavailableReasonFor(story, story.interactions[2], {
      visited: ['start'],
      ownedItemDefinitionIds: ['key'],
    }),
  ).toBeUndefined();
});

it('distinguishes probability and timer failures after conditions pass', () => {
  const story = storyFixture();
  const probability = optionWith({ appearanceProbability: 0 });
  const timer = optionWith({ timerSeconds: 0 });

  expect(
    unavailableReasonFor(story, probability, {
      visited: [],
      evaluationContext: { randomSeed: 'seed', step: 1 },
    }),
  ).toBe('player.requirement.probabilityFailed');
  expect(
    unavailableReasonFor(story, timer, {
      visited: [],
      evaluationContext: { randomSeed: 'seed', step: 1, elapsedTimeMs: 0 },
    }),
  ).toBe('player.requirement.timerExpired');
});

it.each(failureCases)('presents a failed $expected requirement', (testCase) => {
  const story = storyFixture();
  const interaction = optionWith({ conditions: [testCase.condition] });

  expect(
    unavailableReasonFor(story, interaction, {
      visited: testCase.visited ?? [],
      currentLocationId: testCase.currentLocationId ?? null,
      currentCharacterIds: testCase.currentCharacterIds ?? [],
      statValues: testCase.statValues ?? {},
      currentDateTime: '2000-01-04T08:00',
      ownedItemDefinitionIds: testCase.ownedItemDefinitionIds ?? [],
    }),
  ).toBe(testCase.expected);
});

it('summarizes roots, conditional roots, and unmatched inputs', () => {
  const story = storyFixture();
  const root = optionWith({ inputInteractionIds: [] });
  const conditionalRoot = optionWith({
    inputInteractionIds: [],
    conditions: [{ interactionId: 'start', hasBeenVisited: true }],
  });

  expect(getConditionSummary(story, root, { currentId: null, t })).toBe('always');
  expect(getConditionSummary(story, conditionalRoot, { currentId: 'other', t })).toBe(
    'visited:Start',
  );
  expect(getConditionSummary(story, root, { currentId: 'other', t })).toBe(
    'player.condition.noMatching',
  );
});

it('keeps condition labels in Reader mode clear of hidden interaction excerpts', () => {
  const story = storyFixture();
  story.interactions[0] = {
    ...story.interactions[0],
    title: '',
    body: '<p><span data-conditional-text-block="secret">Hidden passage</span></p>',
  };
  const conditionalRoot = optionWith({
    inputInteractionIds: [],
    conditions: [{ interactionId: 'start', hasBeenVisited: false }],
  });

  expect(
    getConditionSummary(story, conditionalRoot, { currentId: null, t, audience: 'reader' }),
  ).toBe('not visited:Untitled');
  expect(
    getConditionSummary(story, conditionalRoot, { currentId: null, t, audience: 'author' }),
  ).toBe('not visited:Hidden passage');
});

function unavailableReasonFor(
  story: Story,
  interaction: Interaction,
  overrides: Partial<Omit<UnavailableReasonContext, 'story' | 'interaction' | 't'>> = {},
): string | undefined {
  return getUnavailableReason({
    story,
    interaction,
    currentId: 'source',
    visited: ['source'],
    currentLocationId: null,
    currentCharacterIds: [],
    statValues: {},
    currentDateTime: '2000-01-03T08:00',
    ownedItemDefinitionIds: [],
    itemStatValues: {},
    t,
    ...overrides,
  });
}

function optionWith(trigger: Partial<Trigger>): Interaction {
  return {
    id: 'option',
    title: 'Option',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [
      {
        id: 'option-trigger',
        inputInteractionIds: ['source'],
        conditions: [],
        ...trigger,
      },
    ],
  };
}

function storyFixture(): Story {
  return {
    id: 'story-1',
    title: 'Presentation',
    createdAt: '2026-08-26T08:00:00.000Z',
    updatedAt: '2026-08-26T08:00:00.000Z',
    locations: [bridgeFixture()],
    characters: [characterFixture()],
    stats: [{ id: 'courage', statDefinitionId: 'courage-definition', initialValue: 0 }],
    statDefinitions: [{ id: 'courage-definition', name: 'Courage', valueType: 'number' }],
    itemDefinitions: [itemFixture()],
    interactions: interactionFixtures(),
  };
}

function bridgeFixture() {
  return { id: 'bridge', name: 'Bridge', description: '', stats: [], items: [] };
}

function characterFixture() {
  return { id: 'mira', name: 'Mira', description: '' };
}

function itemFixture() {
  return { id: 'key', name: 'Key', description: '', imageUrl: '', stats: [] };
}

function interactionFixtures(): Interaction[] {
  return [
    createFixtureInteraction('start', 'Start', 0, [
      { id: 'start-trigger', inputInteractionIds: [], conditions: [] },
    ]),
    createFixtureInteraction('source', 'Source', 100, [
      { id: 'source-trigger', inputInteractionIds: ['start'], conditions: [] },
    ]),
    createFixtureInteraction('target', 'Target', 200, [
      {
        id: 'conditional-trigger',
        inputInteractionIds: ['source'],
        conditions: [
          { interactionId: 'start', hasBeenVisited: true },
          { itemDefinitionId: 'key', isOwned: true },
        ],
      },
      { id: 'fallback-trigger', inputInteractionIds: ['source'], conditions: [] },
    ]),
    {
      ...createFixtureInteraction('located', 'Located', 300, [
        {
          id: 'located-trigger',
          inputInteractionIds: ['source'],
          conditions: [{ locationId: 'bridge', isCurrentLocation: true }],
        },
      ]),
      locationId: 'bridge',
    },
  ];
}

function createFixtureInteraction(
  id: string,
  title: string,
  x: number,
  triggers: Interaction['triggers'],
): Interaction {
  return { id, title, body: '', position: { x, y: 0 }, triggers };
}
