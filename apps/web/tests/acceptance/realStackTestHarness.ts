import { expect, type Locator, type Page, type Response } from '@playwright/test';
import {
  NATIVE_STORY_FORMAT,
  NATIVE_STORY_VERSION,
  isNonEmptyString,
  type CharacterMutationResult,
  type InteractionMutationResult,
  type ItemDefinitionMutationResult,
  type NativeStoryContent,
  type ReaderProgress,
  type StatDefinitionMutationResult,
  type Story,
  type TriggerMutationResult,
} from '@paralleax/shared';
import { validateNativeStoryStructure } from '@paralleax/shared/native-story-validation';
import { z } from 'zod';

interface CreatedInteraction {
  id: string;
  triggers: Array<{ id: string }>;
}

export interface AcceptanceAccount {
  email: string;
  password: string;
}

interface TestEmail {
  text: string;
}

interface StoryAccessOptions {
  visibility: 'private' | 'authenticated' | 'public' | 'invitation';
  editPolicy: 'owner' | 'collaborators' | 'authenticated';
  commentPolicy: 'editors' | 'readers';
}

interface AcceptanceStorySession extends AcceptanceAccount {
  storyId: string;
  storyTitle: string;
}

export async function registerAndCreateStory(
  page: Page,
  prefix: string,
): Promise<AcceptanceStorySession> {
  const account = await registerUser(page, prefix);
  const { storyId, storyTitle } = await createStory(page, prefix);

  return { ...account, storyId, storyTitle };
}

export async function registerUser(page: Page, prefix: string): Promise<AcceptanceAccount> {
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const emailPrefix = prefix.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const email = `${emailPrefix}-${runId}@example.com`;
  const password = 'acceptance-test-password';

  await page.goto('/register');
  await page.getByLabel('Display name', { exact: true }).fill(`${prefix} author`);
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  const registration = waitForApiResponse(page, 'POST', /\/api\/auth\/register$/);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expectSuccessful(registration);

  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  const verificationEmail = await latestTestEmail(page, email);
  const verificationUrl = verificationEmail.text.match(
    /https?:\/\/[^\s]+\/verify-email\?token=[A-Za-z0-9_-]{43}/,
  )?.[0];
  if (!isNonEmptyString(verificationUrl)) {
    throw new Error('The verification email did not contain an account action link');
  }
  await page.goto(verificationUrl);
  const verification = waitForApiResponse(page, 'POST', /\/api\/auth\/verify-email$/);
  await page.getByRole('button', { name: 'Verify and sign in' }).click();
  await expectSuccessful(verification);

  await expect(page.getByRole('heading', { name: 'Stories', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Loading stories' })).toBeHidden();

  return { email, password };
}

async function latestTestEmail(page: Page, recipient: string): Promise<TestEmail> {
  const response = await page.request.get(
    `/api/test/auth/emails/latest?to=${encodeURIComponent(recipient)}`,
  );
  if (!response.ok()) {
    throw new Error(`The test email outbox returned ${response.status()} for ${recipient}`);
  }
  const payload: unknown = await response.json();
  return { text: readString(asRecord(payload, 'test email'), 'text') };
}

export async function createStory(page: Page, prefix: string) {
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const storyTitle = `${prefix} ${runId}`;

  await page.getByRole('button', { name: 'New story' }).click();
  await page.getByLabel('Story title').fill(storyTitle);
  const storyCreation = waitForApiResponse(page, 'POST', /\/api\/stories$/);
  await page.getByRole('button', { name: 'Create story' }).click();
  const response = await expectSuccessful(storyCreation);
  const payload: unknown = await response.json();
  const storyId = readString(asRecord(payload, 'created story'), 'id');

  await expect(page).toHaveURL(new RegExp(`/stories/${storyId}/edit`));
  await expect(page.locator('.story-title-input')).toHaveValue(storyTitle);
  await expect(page.getByTestId('interaction-node').first()).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Story context' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Inspector' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add root' })).toBeEnabled();
  await expect(page.getByRole('link', { name: 'Test from start' })).toBeVisible();
  const closeGuide = page.getByRole('button', { name: 'Close guide' });
  await expect(closeGuide).toBeVisible();
  await closeGuide.click();

  return { storyId, storyTitle };
}

export async function openStoryAccess(page: Page, storyTitle: string) {
  await page.getByRole('link', { name: 'Stories', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Loading stories' })).toBeHidden();
  const storyCard = page.locator('.library-card').filter({ hasText: storyTitle });
  await expect(storyCard).toBeVisible();
  await storyCard.getByRole('link', { name: 'Access' }).click();
  await expect(page.getByRole('heading', { name: 'Story settings' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Access' })).toHaveAttribute('aria-selected', 'true');
}

export async function configureStoryAccess(
  page: Page,
  storyId: string,
  options: StoryAccessOptions,
) {
  await autoSaveAccessOption(page, storyId, 'Reading', options.visibility);
  await autoSaveAccessOption(page, storyId, 'Editing', options.editPolicy);
  await autoSaveAccessOption(page, storyId, 'Comments', options.commentPolicy);
  await expect(page.getByRole('combobox', { name: 'Reading' })).toHaveValue(options.visibility);
  await expect(page.getByRole('combobox', { name: 'Editing' })).toHaveValue(options.editPolicy);
  await expect(page.getByRole('combobox', { name: 'Comments' })).toHaveValue(options.commentPolicy);
}

async function autoSaveAccessOption(
  page: Page,
  storyId: string,
  label: 'Reading' | 'Editing' | 'Comments',
  value: string,
) {
  const field = page.getByRole('combobox', { name: label });
  if ((await field.inputValue()) === value) {
    return;
  }
  const accessUpdate = waitForApiResponse(
    page,
    'PATCH',
    new RegExp(`/api/stories/${storyId}/access$`),
  );
  await field.selectOption(value);
  const response = await expectSuccessful(accessUpdate);
  expect(response.request().postDataJSON()).toMatchObject({
    [label === 'Reading' ? 'visibility' : label === 'Editing' ? 'editPolicy' : 'commentPolicy']:
      value,
  });
}

export async function inviteStoryCollaborator(
  page: Page,
  storyId: string,
  email: string,
  role: 'viewer' | 'editor' = 'viewer',
) {
  await page.getByLabel('User email').fill(email);
  await page.getByRole('combobox', { name: 'Access', exact: true }).selectOption(role);
  const invitation = waitForApiResponse(
    page,
    'POST',
    new RegExp(`/api/stories/${storyId}/access/collaborators$`),
  );
  await page.getByRole('button', { name: 'Add user' }).click();
  await expectSuccessful(invitation);

  const grant = page.locator('.access-list li').filter({ hasText: email });
  await expect(grant).toBeVisible();
  await expect(grant.getByRole('combobox')).toHaveValue(role);
  return grant;
}

export async function changeStoryCollaboratorRole(
  page: Page,
  storyId: string,
  grant: Locator,
  role: 'viewer' | 'editor',
) {
  const update = waitForApiResponse(
    page,
    'POST',
    new RegExp(`/api/stories/${storyId}/access/collaborators$`),
  );
  await grant.getByRole('combobox').selectOption(role);
  await expectSuccessful(update);
  await expect(grant.getByRole('combobox')).toHaveValue(role);
}

export function interactionNode(page: Page, title: string) {
  const nodes = page.getByTestId('interaction-node');
  if (title === 'Start') {
    return nodes.filter({ has: page.locator('.root-trigger-marker') });
  }
  if (title === UNLABELLED_OPTION) {
    return nodes.filter({ has: page.locator('.choice-label-error') });
  }
  if (title === 'New interaction') {
    return nodes
      .filter({ hasNot: page.locator('.interaction-node-label') })
      .filter({ hasNot: page.locator('.root-trigger-marker') });
  }
  return nodes.filter({ hasText: title });
}

export function interactionTitleField(inspector: Locator) {
  return inspector.getByRole('textbox', { name: 'Title', exact: true });
}

export function interactionTitleValue(inspector: Locator, title: string) {
  return inspector.getByRole('button', {
    name: `Title: ${displayedTitleLabel(title)}`,
    exact: true,
  });
}

export function interactionBodyPreview(inspector: Locator) {
  return inspector.locator('.interaction-content-preview');
}

export function interactionBodyContent(inspector: Locator) {
  return interactionBodyPreview(inspector).locator('.story-body');
}

export async function openInteractionBodyEditor(inspector: Locator) {
  const contentField = inspector.getByRole('textbox', { name: 'Content', exact: true });
  if (await contentField.count()) {
    return contentField;
  }

  const addContent = inspector.getByRole('button', { name: 'Add content', exact: true });
  if (await addContent.count()) {
    await addContent.click();
  } else {
    await interactionBodyPreview(inspector).click();
  }
  return contentField;
}

export function editorSyncIndicator(page: Page) {
  return page.locator('.editor-sync-indicator');
}

export async function openInteractionTitleEditor(inspector: Locator, title: string) {
  await interactionTitleValue(inspector, title).click();
  return interactionTitleField(inspector);
}

/** Fits the graph, which renders only visible nodes, then selects the last matching Interaction. */
export async function selectInteraction(page: Page, title: string) {
  await page.getByRole('button', { name: 'Fit View' }).click();
  const target = interactionNode(page, title).last();
  await expect(target).toBeInViewport();
  await target.click();
}

/**
 * Stands for an untitled Interaction offered among several options. The graph and Inspector show
 * it as an authoring error with an empty title instead of the generic optional-title hint.
 */
export const UNLABELLED_OPTION = 'Unlabelled option';
const CHOICE_LABEL_ERROR =
  'Label required: this is one of several options. Readers see “Option N” until it has a title.';
const OPTIONAL_TITLE_HINT = 'Title (optional)';

function displayedTitleLabel(title: string) {
  return title === 'Start' || title === 'New interaction' ? OPTIONAL_TITLE_HINT : title;
}

export async function editInteraction(
  page: Page,
  currentTitle: string,
  title: string,
  body: string,
) {
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  const unlabelled = currentTitle === UNLABELLED_OPTION;
  const shownTitle = unlabelled ? CHOICE_LABEL_ERROR : displayedTitleLabel(currentTitle);
  await selectInteraction(page, currentTitle);
  await expect(interactionTitleValue(inspector, shownTitle)).toBeVisible();
  const titleField = await openInteractionTitleEditor(inspector, shownTitle);
  await expect(titleField).toBeVisible();
  await expect(titleField).toHaveValue('');
  await expect(titleField).toHaveAttribute('placeholder', unlabelled ? '' : OPTIONAL_TITLE_HINT);
  const titleUpdate = waitForInteractionPatch(page);
  await titleField.fill(title);
  await titleField.blur();
  await expectSuccessful(titleUpdate);

  const contentField = await openInteractionBodyEditor(inspector);
  await expect(contentField).toBeVisible();
  const bodyUpdate = waitForInteractionPatch(page);
  await contentField.fill(body);
  await contentField.blur();
  await expectSuccessful(bodyUpdate);
}

export async function editInspectorField(page: Page, label: string, value: string, path: RegExp) {
  const inspector = page.getByRole('complementary', { name: 'Inspector' });
  const update = waitForApiResponse(page, 'PATCH', path);
  await inspector.getByLabel(label, { exact: true }).fill(value);
  await inspector.getByLabel(label, { exact: true }).blur();
  await expectSuccessful(update);
}

export function waitForInteractionPatch(page: Page) {
  return waitForApiResponse(page, 'PATCH', /\/api\/stories\/[^/]+\/interactions\/[^/]+$/);
}

export function waitForTriggerPatch(page: Page) {
  return waitForApiResponse(
    page,
    'PATCH',
    /\/api\/stories\/[^/]+\/interactions\/[^/]+\/triggers\/[^/]+$/,
  );
}

export function waitForApiResponse(page: Page, method: string, path: RegExp, timeout = 60_000) {
  return page.waitForResponse(
    (response) => {
      const request = response.request();
      return request.method() === method && path.test(new URL(response.url()).pathname);
    },
    { timeout },
  );
}

export async function expectSuccessful(responsePromise: Promise<Response>) {
  const response = await responsePromise;
  if (!response.ok()) {
    throw new Error(
      `${response.request().method()} ${response.url()} returned ${response.status()}: ${await response.text()}`,
    );
  }
  return response;
}

export function requireBaseUrl(value: string | undefined): string {
  if (value === undefined || value === '') {
    throw new Error(
      'The Playwright project must define a base URL for the second browser context.',
    );
  }
  return value;
}

export async function createdInteraction(responsePromise: Promise<Response>) {
  const response = await expectSuccessful(responsePromise);
  const payload: unknown = await response.json();
  const body = asRecord(payload, 'created interaction response');
  const interaction = parseInteraction(body.interaction);
  return {
    id: interaction.id,
    triggers: interaction.triggers.map(({ id }) => ({ id })),
  } satisfies CreatedInteraction;
}

export async function requestApiJson<T>(
  page: Page,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  options: { parse: (value: unknown) => T; data?: unknown },
): Promise<T> {
  const { parse, data } = options;
  const response = await page.request.fetch(path, {
    method,
    ...(data === undefined ? {} : { data }),
  });
  if (!response.ok()) {
    throw new Error(`${method} ${path} returned ${response.status()}: ${await response.text()}`);
  }
  const payload: unknown = await response.json();
  return parse(payload);
}

const statValueSchema = z.union([z.number(), z.boolean(), z.string()]);
const readerProgressSchema = z.object({
  state: z.object({
    version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    randomSeed: z.string().optional(),
    stepStartedAt: z.array(z.string()).optional(),
    journeyInteractionIds: z.array(z.string()),
    currentInteractionId: z.string().nullable(),
    visitedInteractionIds: z.array(z.string()),
    currentDateTime: z.string(),
    currentLocationId: z.string().nullable(),
    statValues: z.record(z.string(), statValueSchema),
    ownedItemIds: z.array(z.string()),
    itemStatValues: z.record(z.string(), z.record(z.string(), statValueSchema)).optional(),
  }),
  updatedAt: z.string(),
});

export function parseStoryResponse(value: unknown): Story {
  const record = asRecord(value, 'story response');
  const content = Object.fromEntries(
    Object.entries(record).filter(
      ([key]) =>
        !['id', 'revision', 'createdAt', 'updatedAt', 'access', 'capabilities', 'owner'].includes(
          key,
        ),
    ),
  );
  const story = validateStoryContent(content);
  const revision = optionalNumber(record, 'revision');
  return {
    ...story,
    id: readString(record, 'id'),
    ...(revision === undefined ? {} : { revision }),
    createdAt: readString(record, 'createdAt'),
    updatedAt: readString(record, 'updatedAt'),
  };
}

export function parseCharacterMutationResponse(value: unknown): CharacterMutationResult {
  const record = asRecord(value, 'character mutation response');
  const story = validateStoryContent({
    title: 'Acceptance response',
    interactions: [],
    characters: [record.character],
  });
  return {
    revision: readNumber(record, 'revision'),
    updatedAt: readString(record, 'updatedAt'),
    character: requiredValue(story.characters?.[0], 'character'),
  };
}

export function parseStatDefinitionMutationResponse(value: unknown): StatDefinitionMutationResult {
  const record = asRecord(value, 'stat definition mutation response');
  const story = validateStoryContent({
    title: 'Acceptance response',
    interactions: [],
    statDefinitions: [record.statDefinition],
  });
  return {
    revision: readNumber(record, 'revision'),
    updatedAt: readString(record, 'updatedAt'),
    statDefinition: requiredValue(story.statDefinitions?.[0], 'stat definition'),
  };
}

export function parseItemDefinitionMutationResponse(value: unknown): ItemDefinitionMutationResult {
  const record = asRecord(value, 'item definition mutation response');
  const story = validateStoryContent({
    title: 'Acceptance response',
    interactions: [],
    itemDefinitions: [record.itemDefinition],
  });
  return {
    revision: readNumber(record, 'revision'),
    updatedAt: readString(record, 'updatedAt'),
    itemDefinition: requiredValue(story.itemDefinitions?.[0], 'item definition'),
  };
}

export function parseInteractionMutationResponse(value: unknown): InteractionMutationResult {
  const record = asRecord(value, 'interaction mutation response');
  return {
    revision: readNumber(record, 'revision'),
    updatedAt: readString(record, 'updatedAt'),
    interaction: parseInteraction(record.interaction),
  };
}

export function parseTriggerMutationResponse(value: unknown): TriggerMutationResult {
  const record = asRecord(value, 'trigger mutation response');
  const interaction = parseInteraction({
    id: 'acceptance-trigger-owner',
    title: 'Acceptance response',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [record.trigger],
  });
  return {
    revision: readNumber(record, 'revision'),
    updatedAt: readString(record, 'updatedAt'),
    interactionId: readString(record, 'interactionId'),
    trigger: requiredValue(interaction.triggers[0], 'trigger'),
  };
}

export function parseReaderProgress(value: unknown): ReaderProgress {
  return readerProgressSchema.parse(value);
}

export function parseReaderProgressResponse(value: unknown): { progress: ReaderProgress } {
  return z.object({ progress: readerProgressSchema }).parse(value);
}

function validateStoryContent(value: unknown): NativeStoryContent {
  const result = validateNativeStoryStructure({
    format: NATIVE_STORY_FORMAT,
    version: NATIVE_STORY_VERSION,
    story: value,
  });
  if (result.status !== 'structurally_valid') {
    throw new Error('The API returned invalid story content');
  }
  return result.story;
}

function parseInteraction(value: unknown): Story['interactions'][number] {
  const story = validateStoryContent({
    title: 'Acceptance response',
    interactions: [value],
  });
  return requiredValue(story.interactions[0], 'interaction');
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`The API returned an invalid ${label}`);
  }
  return value;
}

function readString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (!isNonEmptyString(value)) {
    throw new Error(`The API returned an invalid ${key} value`);
  }
  return value;
}

function readNumber(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`The API returned an invalid ${key} value`);
  }
  return value;
}

function optionalNumber(record: Record<string, unknown>, key: string): number | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`The API returned an invalid ${key} value`);
  }
  return value;
}

function requiredValue<T>(value: T | undefined, label: string): T {
  if (value === undefined) {
    throw new Error(`The API returned an invalid ${label}`);
  }
  return value;
}
