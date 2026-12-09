import { expect, test, type Page } from '@playwright/test';
import {
  changeStoryCollaboratorRole,
  configureStoryAccess,
  expectSuccessful,
  interactionNode,
  interactionTitleValue,
  inviteStoryCollaborator,
  openInteractionTitleEditor,
  openStoryAccess,
  registerAndCreateStory,
  requireBaseUrl,
  selectInteraction,
  registerUser,
  waitForInteractionPatch,
} from './realStackTestHarness';

test('an owner grants reader then editor access and receives the collaborator edit live', async ({
  browser,
  page: ownerPage,
}, testInfo) => {
  const { storyId, storyTitle } = await prepareCollaborativeStory(ownerPage);
  const collaboratorContext = await browser.newContext({
    baseURL: requireBaseUrl(testInfo.project.use.baseURL),
    locale: 'en-US',
  });
  const collaboratorPage = await collaboratorContext.newPage();

  try {
    const collaborator = await registerUser(collaboratorPage, 'Collaboration editor');
    const collaboratorGrant = await grantReaderAccess({
      ownerPage,
      collaboratorPage,
      storyId,
      storyTitle,
      email: collaborator.email,
    });
    await promoteCollaborator(ownerPage, storyId, collaboratorGrant);
    await editAsCollaborator(collaboratorPage, storyTitle);
    await expect(interactionNode(ownerPage, 'Changed by collaborator')).toBeVisible();
    await expect(
      interactionTitleValue(
        ownerPage.getByRole('complementary', { name: 'Inspector' }),
        'Changed by collaborator',
      ),
    ).toBeVisible();

    await ownerPage.reload();
    await collaboratorPage.reload();
    await expect(interactionNode(ownerPage, 'Changed by collaborator')).toBeVisible();
    await expect(interactionNode(collaboratorPage, 'Changed by collaborator')).toBeVisible();
  } finally {
    await collaboratorContext.close();
  }
});

async function prepareCollaborativeStory(ownerPage: Page) {
  const story = await registerAndCreateStory(ownerPage, 'Collaboration acceptance');
  await selectInteraction(ownerPage, 'New interaction');
  const inspector = ownerPage.getByRole('complementary', { name: 'Inspector' });
  const titleField = await openInteractionTitleEditor(inspector, 'New interaction');
  await expect(titleField).toBeVisible();
  const titleUpdate = waitForInteractionPatch(ownerPage);
  await titleField.fill('Shared opening');
  await titleField.blur();
  await expectSuccessful(titleUpdate);
  return story;
}

async function grantReaderAccess({
  ownerPage,
  collaboratorPage,
  storyId,
  storyTitle,
  email,
}: {
  ownerPage: Page;
  collaboratorPage: Page;
  storyId: string;
  storyTitle: string;
  email: string;
}) {
  await openStoryAccess(ownerPage, storyTitle);
  await configureStoryAccess(ownerPage, storyId, {
    visibility: 'invitation',
    editPolicy: 'collaborators',
    commentPolicy: 'editors',
  });
  const grant = await inviteStoryCollaborator(ownerPage, storyId, email);
  await expectReaderAccess(collaboratorPage, storyId, storyTitle);
  return grant;
}

async function expectReaderAccess(collaboratorPage: Page, storyId: string, storyTitle: string) {
  await collaboratorPage.goto('/');
  await expect(collaboratorPage.getByRole('region', { name: 'Loading stories' })).toBeHidden();
  const storyCard = collaboratorPage.locator('.library-card').filter({ hasText: storyTitle });
  await expect(storyCard).toBeVisible();
  await expect(storyCard.getByRole('link', { name: 'Read' })).toBeVisible();
  await expect(storyCard.getByRole('link', { name: 'Edit' })).toHaveCount(0);
  await expect(storyCard.getByRole('link', { name: 'Access' })).toHaveCount(0);
  await collaboratorPage.goto(`/stories/${storyId}/edit`);
  await expect(collaboratorPage).toHaveURL(new RegExp(`/stories/${storyId}/play$`));
  await expect(collaboratorPage.getByRole('heading', { name: 'Shared opening' })).toBeVisible();
  await expect(collaboratorPage.getByRole('button', { name: 'Shared opening' })).toHaveCount(0);
}

async function promoteCollaborator(
  ownerPage: Page,
  storyId: string,
  grant: Awaited<ReturnType<typeof inviteStoryCollaborator>>,
) {
  await changeStoryCollaboratorRole(ownerPage, storyId, grant, 'editor');
  await ownerPage.getByRole('button', { name: 'Close Story settings' }).click();
  await expect(interactionNode(ownerPage, 'Shared opening')).toBeVisible();
  await interactionNode(ownerPage, 'Shared opening').click();
}

async function editAsCollaborator(collaboratorPage: Page, storyTitle: string) {
  await collaboratorPage.goto('/');
  await expect(collaboratorPage.getByRole('region', { name: 'Loading stories' })).toBeHidden();
  const storyCard = collaboratorPage.locator('.library-card').filter({ hasText: storyTitle });
  await expect(storyCard.getByRole('link', { name: 'Edit' })).toBeVisible();
  await expect(storyCard.getByRole('link', { name: 'Access' })).toHaveCount(0);
  await storyCard.getByRole('link', { name: 'Edit' }).click();
  await expect(interactionNode(collaboratorPage, 'Shared opening')).toBeVisible();
  await interactionNode(collaboratorPage, 'Shared opening').click();
  const inspector = collaboratorPage.getByRole('complementary', { name: 'Inspector' });
  const titleField = await openInteractionTitleEditor(inspector, 'Shared opening');
  await expect(titleField).toBeVisible();
  const titleUpdate = waitForInteractionPatch(collaboratorPage);
  await titleField.fill('Changed by collaborator');
  await titleField.blur();
  await expectSuccessful(titleUpdate);
}
