import { expect, it } from 'vitest';
import { getJourneyStatValues } from '../../reader/index.js';
import { getAvailableInteractions, getTriggerConditionGroups } from '../../triggers/index.js';
import {
  expectConditionGroups,
  importSource,
  requireValue,
  storyStatByDefinitionName,
} from './importer.test-helpers.js';

it('maps literal assignments and simple AND/OR action conditions to Story stats', () => {
  const result = importSource({
    name: 'state.qsps',
    format: 'text',
    content: `# Start
score = 10
set $rank = 'captain'
act 'Train':
  score += 2
  goto 'End'
end
if score >= 5 and $rank = 'captain' or no blocked:
  act 'Enter': goto 'End'
end
--- Start ---
# End
--- End ---`,
  });

  expectLiteralAssignmentImport(result);
});

function expectLiteralAssignmentImport(result: ReturnType<typeof importSource>) {
  const story = requireValue(result.story, 'imported story');
  const [score, rank, blocked] = requireValue(story.stats, 'story stats');
  expect(story.interactions.map(({ title }) => title)).toEqual(['Start', 'Train', 'Enter', 'End']);
  expect(story.statDefinitions.map(({ name }) => name)).toEqual(['Score', 'Rank', 'Blocked']);
  expect(story.interactions[0].statEffects).toEqual([
    { statId: score.id, operation: 'set', value: 10 },
    { statId: rank.id, operation: 'set', value: 'captain' },
  ]);
  expect(story.interactions[1].statEffects).toEqual([
    { statId: score.id, operation: 'add', value: 2 },
  ]);
  expectConditionGroups(getTriggerConditionGroups(story.interactions[2].triggers[0]), [
    [
      { statId: score.id, operator: 'gte', value: 5 },
      { statId: rank.id, operator: 'eq', value: 'captain' },
    ],
    [{ statId: blocked.id, operator: 'eq', value: 0 }],
  ]);
  expect(result.report.issues).not.toEqual(
    expect.arrayContaining([
      expect.objectContaining({ code: 'unsupported_variable_statement' }),
      expect.objectContaining({ code: 'unsupported_condition' }),
    ]),
  );
  expect(result.report.coverage.map(({ feature }) => feature)).toEqual(
    expect.arrayContaining(['variables', 'conditions']),
  );
}

it('imports constant arithmetic into reader-observable stat effects and action conditions', () => {
  const result = importSource({
    name: 'constant-arithmetic.qsps',
    format: 'text',
    content: `# Start
score = 2 + 3 * 4
if score > (10 + 1):
  act 'Continue': gt 'End'
end
--- Start ---
# End
--- End ---`,
  });

  expect(result.report.errorCount).toBe(0);
  expect(result.report.issues).not.toEqual(
    expect.arrayContaining([
      expect.objectContaining({ code: 'unsupported_variable_statement' }),
      expect.objectContaining({ code: 'unsupported_condition' }),
    ]),
  );
  const story = requireValue(result.story, 'imported story');
  const [score] = requireValue(story.stats, 'story stats');
  const [start, continueInteraction] = story.interactions;
  const statValues = getJourneyStatValues(story, [start.id]);

  expect(statValues).toEqual({ [score.id]: 14 });
  expect(
    getAvailableInteractions(story, start.id, [start.id], null, [], statValues).map(
      ({ title }) => title,
    ),
  ).toContain(continueInteraction.title);
});

it('flattens literal array cells and keeps ELSEIF and ELSE actions exclusive', () => {
  const result = importSource({
    name: 'branches.qsps',
    format: 'text',
    content: `# Start
$inventory = 'empty'
$inventory[0] = 'pack'
$inventory['weapon'] = 'sword'
points[2] = 10
if points[2] >= 8:
  act 'Excellent': goto 'End'
elseif points[2] >= 5:
  act 'Correct': goto 'End'
else:
  act 'Failure': goto 'End'
end
--- Start ---
# End
--- End ---`,
  });

  expect(result.story?.interactions.map(({ title }) => title)).toEqual([
    'Start',
    'Excellent',
    'Correct',
    'Failure',
    'End',
  ]);
  expect(result.story?.statDefinitions).toEqual([
    expect.objectContaining({ name: 'Inventory', valueType: 'string', category: 'QSP' }),
    expect.objectContaining({
      name: 'Inventory [weapon]',
      valueType: 'string',
      category: 'QSP',
    }),
    expect.objectContaining({ name: 'Points [2]', valueType: 'number', category: 'QSP' }),
  ]);
  const [inventory, weapon, points] = requireValue(
    requireValue(result.story, 'imported story').stats,
    'story stats',
  );
  expect(result.story?.interactions[0].statEffects).toEqual([
    { statId: inventory.id, operation: 'set', value: 'pack' },
    { statId: weapon.id, operation: 'set', value: 'sword' },
    { statId: points.id, operation: 'set', value: 10 },
  ]);
  expectExclusiveArrayConditions(result, points.id);
});

function expectExclusiveArrayConditions(result: ReturnType<typeof importSource>, pointsId: string) {
  const story = requireValue(result.story, 'imported story');
  expectConditionGroups(getTriggerConditionGroups(story.interactions[1].triggers[0]), [
    [{ statId: pointsId, operator: 'gte', value: 8 }],
  ]);
  expectConditionGroups(getTriggerConditionGroups(story.interactions[2].triggers[0]), [
    [
      { statId: pointsId, operator: 'lt', value: 8 },
      { statId: pointsId, operator: 'gte', value: 5 },
    ],
  ]);
  expectConditionGroups(getTriggerConditionGroups(story.interactions[3].triggers[0]), [
    [
      { statId: pointsId, operator: 'lt', value: 8 },
      { statId: pointsId, operator: 'lt', value: 5 },
    ],
  ]);
  expect(result.report.coverage).toContainEqual({
    feature: 'conditions',
    support: 'partial',
    occurrences: 2,
  });
}

it('flattens nested action-only condition branches with sequential exclusivity', () => {
  const result = importSource({
    name: 'nested-actions.qsps',
    format: 'text',
    content: `# Start
if score >= 10:
  if $rank = 'captain':
    act 'Elite': gt 'End'
  elseif score ! 20:
    act 'Qualified': gt 'End'
  else:
    act 'Top score': gt 'End'
  end
elseif score >= 5:
  act 'Regular': gt 'End'
else:
  act 'New': gt 'End'
end
--- Start ---
# End
--- End ---`,
  });

  const story = requireValue(result.story, 'imported story');
  const score = storyStatByDefinitionName(story, 'Score');
  const rank = storyStatByDefinitionName(story, 'Rank');
  const conditionsFor = (title: string) =>
    getTriggerConditionGroups(
      requireValue(
        story.interactions.find((interaction) => interaction.title === title),
        `interaction ${title}`,
      ).triggers[0],
    );

  expect(story.interactions.map(({ title }) => title)).toEqual([
    'Start',
    'Elite',
    'Qualified',
    'Top score',
    'Regular',
    'New',
    'End',
  ]);
  expectNestedBranchConditions(conditionsFor, score.id, rank.id);
});

function expectNestedBranchConditions(
  conditionsFor: (title: string) => ReturnType<typeof getTriggerConditionGroups>,
  scoreId: string,
  rankId: string,
) {
  expectConditionGroups(conditionsFor('Elite'), [
    [
      { statId: scoreId, operator: 'gte', value: 10 },
      { statId: rankId, operator: 'eq', value: 'captain' },
    ],
  ]);
  expectConditionGroups(conditionsFor('Qualified'), [
    [
      { statId: scoreId, operator: 'gte', value: 10 },
      { statId: rankId, operator: 'neq', value: 'captain' },
      { statId: scoreId, operator: 'neq', value: 20 },
    ],
  ]);
  expectConditionGroups(conditionsFor('Top score'), [
    [
      { statId: scoreId, operator: 'gte', value: 10 },
      { statId: rankId, operator: 'neq', value: 'captain' },
      { statId: scoreId, operator: 'eq', value: 20 },
    ],
  ]);
  expectConditionGroups(conditionsFor('Regular'), [
    [
      { statId: scoreId, operator: 'lt', value: 10 },
      { statId: scoreId, operator: 'gte', value: 5 },
    ],
  ]);
  expectConditionGroups(conditionsFor('New'), [
    [
      { statId: scoreId, operator: 'lt', value: 10 },
      { statId: scoreId, operator: 'lt', value: 5 },
    ],
  ]);
}

it('keeps a nested conditional branch with a direct effect in the gap report', () => {
  const result = importSource({
    name: 'nested-effect.qsps',
    format: 'text',
    content: `# Start
if score > 1:
  if score > 2:
    score += 1
    act 'Unsafe': gt 'End'
  end
end
--- Start ---
# End
--- End ---`,
  });

  expect(result.story?.interactions.map(({ title }) => title)).not.toContain('Unsafe');
  expect(result.report.issues).toEqual(
    expect.arrayContaining([expect.objectContaining({ code: 'unsupported_variable_statement' })]),
  );
});

it('keeps calculated assignments and conditional side effects in the gap report', () => {
  const result = importSource({
    name: 'calculated.qsps',
    format: 'text',
    content: `# Start
score = other + 1
$label = 'prefix' & 'suffix'
$inventory[index] = 'pack'
$inventory[] = 'last'
if score > 5:
  score += 2
end
--- Start ---`,
  });

  expect(result.story?.statDefinitions).toEqual([]);
  expect(result.report.issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ code: 'unsupported_variable_statement', line: 2 }),
      expect.objectContaining({ code: 'unsupported_variable_statement', line: 3 }),
      expect.objectContaining({ code: 'unsupported_variable_statement', line: 4 }),
      expect.objectContaining({ code: 'unsupported_variable_statement', line: 5 }),
      expect.objectContaining({ code: 'unsupported_condition', line: 6 }),
      expect.objectContaining({ code: 'unsupported_variable_statement', line: 7 }),
    ]),
  );
});

it('rejects duplicate locations and unresolved static navigation', () => {
  const duplicate = importSource({
    name: 'duplicate.qsps',
    format: 'text',
    content: '# Start\n---\n# start\n---',
  });
  expect(duplicate.story).toBeUndefined();
  expect(duplicate.report.issues).toContainEqual(
    expect.objectContaining({ severity: 'error', code: 'duplicate_location' }),
  );

  const unresolved = importSource({
    name: 'unresolved.qsps',
    format: 'text',
    content: "# Start\ngoto 'Missing'\n---",
  });
  expect(unresolved.story).toBeUndefined();
  expect(unresolved.report.issues).toContainEqual(
    expect.objectContaining({ severity: 'error', code: 'missing_location_target' }),
  );
});
