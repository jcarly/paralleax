import { expect, test, type Locator } from '@playwright/test';
import { cloneStory, prepareEditorPage } from './editorTestHarness';

test('keeps catalogue effect fields visually aligned with the interaction inspector', async ({
  page,
}) => {
  const story = createEffectStory();
  const inspectorPresentation = await readInspectorEffectFields(page, story);
  await verifyCatalogueEffectFields(page, inspectorPresentation);
  await verifyStandardFieldPresentation(page);
  await verifyMobileCatalogueWidth(page);
  await verifyMobileInspectorWidth(page);
});

function createEffectStory() {
  const story = cloneStory();
  story.statDefinitions = [{ id: 'score-definition', name: 'Score', valueType: 'number' }];
  story.stats = [{ id: 'score', statDefinitionId: 'score-definition', initialValue: 2 }];
  story.interactions[0].statEffects = [{ statId: 'score', operation: 'add', value: 2 }];
  return story;
}

async function readInspectorEffectFields(
  page: Parameters<typeof prepareEditorPage>[0],
  story: ReturnType<typeof createEffectStory>,
) {
  await prepareEditorPage(page, story);
  await page.goto('/stories/story-1/edit');
  await page.getByTestId('interaction-node').filter({ hasText: 'Original title' }).click();
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  const effectEditor = inspector.locator('.interaction-effect-editor').first();
  await expect(effectEditor).toBeVisible();
  await effectEditor.locator('summary').click();
  const card = inspector.locator('.interaction-effect-card');
  await expect(card).toBeVisible();
  return readEffectFieldPresentation(card);
}

async function verifyCatalogueEffectFields(
  page: Parameters<typeof prepareEditorPage>[0],
  inspectorPresentation: Awaited<ReturnType<typeof readEffectFieldPresentation>>,
) {
  await page.goto('/design-system');
  const card = page.locator('.narrative-reference .interaction-effect-card');
  await expect(card).toBeVisible();
  const presentation = await readEffectFieldPresentation(card);
  expect(presentation).toEqual(inspectorPresentation);
  expect(presentation.label.fontSize).toBe('12px');
  expect(presentation.input.fontSize).toBe('14px');
  expect(presentation.select.fontSize).toBe('14px');
  expect(presentation.input.height).toBe('36px');
  expect(presentation.select.height).toBe('36px');
  expect(presentation.input.widthToParent).toBeCloseTo(1, 2);
  expect(presentation.select.widthToParent).toBeCloseTo(1, 2);
}

async function verifyStandardFieldPresentation(page: Parameters<typeof prepareEditorPage>[0]) {
  const presentation = await readStandardFieldPresentation(page.locator('.form-reference'));
  expect(presentation.labelSize).toBe('12px');
  expect(presentation.inputSize).toBe('14px');
  expect(presentation.selectSize).toBe('14px');
  expect(presentation.inputHeight).toBe('44px');
  expect(presentation.selectHeight).toBe('44px');
  expect(presentation.inputSelectTopDelta).toBeLessThan(0.5);
  expect(presentation.labelControlGap).toBe('6px');
  expect(presentation.errorBorderColor).toBe('rgb(165, 69, 63)');
  expect(presentation.disabled).toBe(true);
  expect(presentation.readOnly).toBe(true);
  expect(presentation.selectBackground).toBe(presentation.inputBackground);
  expect(presentation.disabledBackground).toBe('rgb(251, 251, 248)');
  expect(presentation.readOnlyBackground).toBe('rgb(251, 251, 248)');
  expect(presentation.textareaHeight).toBeGreaterThan(44);
  expect(presentation.textareaResize).toBe('vertical');
  await verifyLocationKeyboardFocus(page);
}

async function verifyLocationKeyboardFocus(page: Parameters<typeof prepareEditorPage>[0]) {
  await page.getByRole('textbox', { name: 'Story title' }).focus();
  await page.keyboard.press('Tab');
  const focusedSelect = page.getByRole('combobox', { name: 'Location' });
  await expect(focusedSelect).toBeFocused();
  const focusIndicator = await focusedSelect.evaluate((element) => {
    const style = getComputedStyle(element);
    return { width: style.outlineWidth, style: style.outlineStyle };
  });
  expect(focusIndicator).toEqual({ width: '2px', style: 'solid' });
}

async function verifyMobileCatalogueWidth(page: Parameters<typeof prepareEditorPage>[0]) {
  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.locator('.form-reference').evaluate((element) => ({
    viewportWidth: window.innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    controls: Array.from(element.querySelectorAll<HTMLElement>('.form-control')).map((field) => {
      const bounds = field.getBoundingClientRect();
      return { left: bounds.left, right: bounds.right };
    }),
  }));
  expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
  expect(dimensions.controls.every(({ left, right }) => left >= 0 && right <= 390)).toBe(true);
}

async function verifyMobileInspectorWidth(page: Parameters<typeof prepareEditorPage>[0]) {
  await page.goto('/stories/story-1/edit');
  await page.getByRole('button', { name: 'Collapse story context' }).click();
  await page.getByTestId('interaction-node').filter({ hasText: 'Original title' }).click();
  const inspector = page.locator('.inspector');
  await expect(inspector).toBeVisible();
  const bounds = await inspector.evaluate((element) => {
    const parent = element.getBoundingClientRect();
    const controls = Array.from(element.querySelectorAll<HTMLElement>('.form-control')).map(
      (control) => {
        const rect = control.getBoundingClientRect();
        return { left: rect.left, right: rect.right };
      },
    );
    return {
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      left: parent.left,
      right: parent.right,
      controls,
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
    };
  });
  expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth);
  expect(bounds.documentWidth).toBeLessThanOrEqual(bounds.viewportWidth);
  expect(
    bounds.controls.every(
      ({ left, right }) => left >= bounds.left - 0.5 && right <= bounds.right + 0.5,
    ),
  ).toBe(true);
}

async function readStandardFieldPresentation(form: Locator) {
  const controls = await readStandardControlStyles(form);
  const states = await readStandardFieldStates(form);
  return { ...controls, ...states };
}

async function readStandardControlStyles(form: Locator) {
  return form.evaluate((element) => {
    const titleField = element.querySelector<HTMLElement>('.form-field--standard');
    const titleInput = titleField?.querySelector<HTMLInputElement>('.form-control');
    const locationField = titleField?.nextElementSibling;
    const titleLabel = titleField?.querySelector('span');
    if (!titleField || !titleInput || !(locationField instanceof HTMLElement) || !titleLabel) {
      throw new Error('Expected standard field controls');
    }
    const locationSelect = locationField.querySelector<HTMLSelectElement>('.form-control');
    if (!locationSelect) {
      throw new Error('Expected a standard location control');
    }
    const titleInputStyle = getComputedStyle(titleInput);
    const locationSelectStyle = getComputedStyle(locationSelect);
    const titleInputBounds = titleInput.getBoundingClientRect();
    const locationInputBounds = locationSelect.getBoundingClientRect();
    return {
      labelSize: getComputedStyle(titleLabel).fontSize,
      inputSize: titleInputStyle.fontSize,
      selectSize: locationSelectStyle.fontSize,
      inputBackground: titleInputStyle.backgroundColor,
      selectBackground: locationSelectStyle.backgroundColor,
      inputHeight: titleInputStyle.height,
      selectHeight: locationSelectStyle.height,
      inputSelectTopDelta: Math.abs(titleInputBounds.top - locationInputBounds.top),
      labelControlGap: getComputedStyle(titleField).rowGap,
    };
  });
}

async function readStandardFieldStates(form: Locator) {
  return form.evaluate((element) => {
    const errorInput = element.querySelector<HTMLInputElement>('[aria-invalid="true"]');
    const disabledInput = element.querySelector<HTMLInputElement>('.form-control:disabled');
    const readOnlyInput = element.querySelector<HTMLInputElement>('.form-control[readonly]');
    const textarea = element.querySelector<HTMLTextAreaElement>('textarea.form-control');
    if (!errorInput || !disabledInput || !readOnlyInput || !textarea) {
      throw new Error('Expected standard field states');
    }
    return {
      errorBorderColor: getComputedStyle(errorInput).borderTopColor,
      disabled: disabledInput.disabled,
      readOnly: readOnlyInput.readOnly,
      disabledBackground: getComputedStyle(disabledInput).backgroundColor,
      readOnlyBackground: getComputedStyle(readOnlyInput).backgroundColor,
      textareaHeight: textarea.getBoundingClientRect().height,
      textareaResize: getComputedStyle(textarea).resize,
    };
  });
}

async function readEffectFieldPresentation(card: Locator) {
  const label = card.locator('.interaction-effect-fields > label').first();
  const input = card.locator('.interaction-effect-fields input[type="number"]');
  const select = card.locator('.interaction-effect-fields > label').last().locator('select');
  const labelStyle = await label.evaluate((element) => {
    if (!(element instanceof HTMLLabelElement)) {
      throw new Error('Expected an effect field label');
    }
    const style = getComputedStyle(element);
    return {
      display: style.display,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      color: style.color,
      marginTop: style.marginTop,
      marginBottom: style.marginBottom,
    };
  });
  await input.focus();
  const inputPresentation = await captureEffectField(input);
  const inputIsFocusVisible = await input.evaluate((element) => element.matches(':focus-visible'));
  await select.focus();
  const selectPresentation = await captureEffectField(select);
  const selectIsFocusVisible = await select.evaluate((element) =>
    element.matches(':focus-visible'),
  );
  return {
    label: labelStyle,
    input: inputPresentation,
    select: selectPresentation,
    inputIsFocusVisible,
    selectIsFocusVisible,
  };
}

async function captureEffectField(field: Locator) {
  return field.evaluate((element) => {
    if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement)) {
      throw new Error('Expected an effect input or select');
    }
    const style = getComputedStyle(element);
    const bounds = element.getBoundingClientRect();
    const parentBounds = element.parentElement?.getBoundingClientRect();
    return {
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      color: style.color,
      backgroundColor: style.backgroundColor,
      borderTopWidth: style.borderTopWidth,
      borderTopStyle: style.borderTopStyle,
      borderTopColor: style.borderTopColor,
      borderRadius: style.borderRadius,
      padding: style.padding,
      marginTop: style.marginTop,
      outlineWidth: style.outlineWidth,
      outlineStyle: style.outlineStyle,
      outlineColor: style.outlineColor,
      boxShadow: style.boxShadow,
      height: style.height,
      widthToParent:
        parentBounds !== undefined && parentBounds.width !== 0
          ? bounds.width / parentBounds.width
          : 0,
    };
  });
}
