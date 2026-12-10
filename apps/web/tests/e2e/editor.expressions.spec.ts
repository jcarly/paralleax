import { expect, test } from '@playwright/test';
import type { StatEffect } from '@paralleax/shared';
import { cloneStory, mockStory, prepareEditorPage } from './editorTestHarness';

test('saves an expression, retains invalid drafts and restores the saved expression after reload', async ({
  page,
}) => {
  await prepareEditorPage(page);
  const current = cloneStory();
  current.statDefinitions = [{ id: 'number', name: 'Score', valueType: 'number' }];
  current.stats = [{ id: 'score', statDefinitionId: 'number', initialValue: 2 }];
  current.interactions[0].statEffects = [{ statId: 'score', operation: 'set', value: 3 }];
  await mockStory(page, () => current);
  let writes = 0;
  await page.route('**/api/stories/story-1/interactions/interaction-1', async (route) => {
    expect(route.request().method()).toBe('PATCH');
    const patch: unknown = route.request().postDataJSON();
    if (!isRecord(patch) || !isStatEffectList(patch.statEffects)) {
      throw new Error('The interaction update did not contain valid stat effects');
    }
    current.interactions[0].statEffects = patch.statEffects;
    writes += 1;
    await route.fulfill({ json: current });
  });
  await page.goto('/stories/story-1/edit');
  await page.getByTestId('interaction-node').filter({ hasText: 'Original title' }).click();
  await page.locator('.interaction-effect-editor > summary').first().click();
  await page.getByRole('button', { name: 'Use expression', exact: true }).click();
  await expect.poll(() => writes).toBe(1);
  const field = page.getByLabel('Variable effect expression');
  await field.fill('(@{score} + 2) * 3');
  await field.blur();
  await expect.poll(() => writes).toBe(2);
  expect(current.interactions[0].statEffects).toEqual([
    { statId: 'score', operation: 'set', expression: '(@{score} + 2) * 3' },
  ]);
  await field.fill('@{score} +');
  await field.blur();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(writes).toBe(2);
  await field.fill('(@{score} + 2) * 3');
  await field.blur();
  await expect(field).toHaveAttribute('aria-invalid', 'false');
  await page.reload();
  await page.getByTestId('interaction-node').filter({ hasText: 'Original title' }).click();
  await page.locator('.interaction-effect-editor > summary').first().click();
  await expect(page.getByLabel('Variable effect expression')).toHaveValue('(@{score} + 2) * 3');
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStatEffectList(value: unknown): value is StatEffect[] {
  return Array.isArray(value) && value.every(isStatEffect);
}

function isStatEffect(value: unknown): value is StatEffect {
  return (
    isRecord(value) &&
    typeof value.statId === 'string' &&
    isStatOperation(value.operation) &&
    isOptionalString(value, 'itemId') &&
    isOptionalStatValue(value) &&
    isOptionalString(value, 'expression')
  );
}

function isStatOperation(value: unknown): value is StatEffect['operation'] {
  return value === 'add' || value === 'set';
}

function isOptionalString(record: Record<string, unknown>, key: string) {
  return record[key] === undefined || typeof record[key] === 'string';
}

function isOptionalStatValue(record: Record<string, unknown>) {
  const value = record.value;
  return (
    value === undefined ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'string'
  );
}
