import { expect, test, type Locator, type Page } from '@playwright/test';
import { z } from 'zod';
import {
  configureStoryAccess,
  expectSuccessful,
  interactionNode,
  interactionTitleValue,
  inviteStoryCollaborator,
  openInteractionTitleEditor,
  openStoryAccess,
  registerAndCreateStory,
  selectInteraction,
  registerUser,
  requireBaseUrl,
  waitForApiResponse,
  waitForInteractionPatch,
} from './realStackTestHarness';

const commentThreadResponseSchema = z.object({ id: z.string().min(1) });

test('a reader and an author review an interaction through persisted live comments', async ({
  browser,
  page: ownerPage,
}, testInfo) => {
  const { storyId, storyTitle } = await prepareReviewStory(ownerPage);
  const readerContext = await browser.newContext({
    baseURL: requireBaseUrl(testInfo.project.use.baseURL),
    locale: 'en-US',
  });
  const readerPage = await readerContext.newPage();
  try {
    await registerUser(readerPage, 'Review reader');
    const threadId = await createReaderComment(ownerPage, readerPage, storyId, storyTitle);
    await replyAndResolveComment(ownerPage, readerPage, storyId, threadId);
    await deleteAndRestoreComment(readerPage, storyId, threadId);
  } finally {
    await readerContext.close();
  }
});

async function prepareReviewStory(ownerPage: Page) {
  const story = await registerAndCreateStory(ownerPage, 'Review acceptance');
  await selectInteraction(ownerPage, 'New interaction');
  const inspector = ownerPage.getByRole('complementary', { name: 'Inspector' });
  const titleField = await openInteractionTitleEditor(inspector, 'New interaction');
  await expect(titleField).toBeVisible();
  const titleUpdate = waitForInteractionPatch(ownerPage);
  await titleField.fill('Reviewed opening');
  await titleField.blur();
  await expectSuccessful(titleUpdate);
  return story;
}

async function createReaderComment(
  ownerPage: Page,
  readerPage: Page,
  storyId: string,
  storyTitle: string,
) {
  const reader = await registerUser(readerPage, 'Review reader');
  await openStoryAccess(ownerPage, storyTitle);
  await configureStoryAccess(ownerPage, storyId, {
    visibility: 'invitation',
    editPolicy: 'owner',
    commentPolicy: 'readers',
  });
  await inviteStoryCollaborator(ownerPage, storyId, reader.email);
  await ownerPage.getByRole('button', { name: 'Close Story settings' }).click();
  await expect(interactionNode(ownerPage, 'Reviewed opening')).toBeVisible();

  const readerCommentStream = waitForApiResponse(
    readerPage,
    'GET',
    new RegExp(`/api/stories/${storyId}/comment-threads/events$`),
  );
  await readerPage.goto(`/stories/${storyId}/play`);
  await expectSuccessful(readerCommentStream);
  await expect(readerPage.getByRole('heading', { name: 'Reviewed opening' })).toBeVisible();
  await readerPage.getByRole('button', { name: 'Comment on this scene' }).click();

  const readerComments = readerPage.getByRole('complementary', { name: 'Story comments' });
  const threadCreation = waitForApiResponse(
    readerPage,
    'POST',
    new RegExp(`/api/stories/${storyId}/comment-threads$`),
  );
  await readerComments
    .getByRole('textbox', { name: 'Comment' })
    .fill('Could this opening be clearer?');
  await readerComments.getByRole('button', { name: 'Send' }).click();
  const threadResponse = await expectSuccessful(threadCreation);
  const threadBody: unknown = await threadResponse.json();
  return commentThreadResponseSchema.parse(threadBody).id;
}

async function replyAndResolveComment(
  ownerPage: Page,
  readerPage: Page,
  storyId: string,
  threadId: string,
) {
  const ownerCommentsButton = ownerPage.getByRole('button', { name: /^Comments/ });
  await expect(ownerCommentsButton).toContainText('1');
  await ownerCommentsButton.click();
  const ownerComments = ownerPage.getByRole('complementary', { name: 'Story comments' });
  await ownerComments
    .getByRole('button')
    .filter({ hasText: 'Could this opening be clearer?' })
    .click();
  const inspector = ownerPage.getByRole('complementary', { name: 'Inspector' });
  await expect(interactionTitleValue(inspector, 'Reviewed opening')).toBeVisible();
  const contextualComments = ownerPage.getByRole('complementary', {
    name: 'Comments for the selected element',
  });
  await expect(contextualComments.getByText('Could this opening be clearer?')).toBeVisible();

  const replyCreation = waitForApiResponse(
    ownerPage,
    'POST',
    new RegExp(`/api/stories/${storyId}/comment-threads/${threadId}/messages$`),
  );
  await contextualComments.getByRole('textbox', { name: 'Reply' }).fill('Yes, I will clarify it.');
  await contextualComments.getByRole('button', { name: 'Send' }).click();
  await expectSuccessful(replyCreation);
  const readerComments = readerPage.getByRole('complementary', { name: 'Story comments' });
  await expect(readerComments.getByText('Yes, I will clarify it.')).toBeVisible();

  const resolution = waitForApiResponse(
    ownerPage,
    'PATCH',
    new RegExp(`/api/stories/${storyId}/comment-threads/${threadId}/status$`),
  );
  await contextualComments.getByRole('button', { name: 'Resolve' }).click();
  await expectSuccessful(resolution);
  await expect(readerComments.getByText('Resolved', { exact: true })).toBeVisible();
}

async function deleteAndRestoreComment(readerPage: Page, storyId: string, threadId: string) {
  await readerPage.reload();
  await expect(readerPage.getByRole('heading', { name: 'Reviewed opening' })).toBeVisible();
  await readerPage.getByRole('button', { name: /^Comments/ }).click();
  const comments = readerPage.getByRole('complementary', { name: 'Story comments' });
  await comments.getByRole('button', { name: 'Resolved' }).click();
  await comments.getByRole('button').filter({ hasText: 'Reviewed opening' }).click();
  await expect(comments.getByText('Yes, I will clarify it.')).toBeVisible();
  await expect(comments.getByText('Resolved', { exact: true })).toBeVisible();

  const deletion = waitForApiResponse(
    readerPage,
    'DELETE',
    new RegExp(`/api/stories/${storyId}/comment-threads/${threadId}$`),
  );
  readerPage.once('dialog', (dialog) => dialog.accept());
  await comments.getByRole('button', { name: 'Delete discussion' }).click();
  await expectSuccessful(deletion);
  await expect(comments.getByText('Could this opening be clearer?')).toHaveCount(0);
  await restoreDeletedComment(readerPage, comments, storyId, threadId);
}

async function restoreDeletedComment(
  readerPage: Page,
  comments: Locator,
  storyId: string,
  threadId: string,
) {
  const deletedProjection = readerPage.waitForResponse(
    (response) => {
      const request = response.request();
      const url = new URL(response.url());
      return (
        request.method() === 'GET' &&
        url.pathname === `/api/stories/${storyId}/comment-threads` &&
        url.searchParams.get('includeDeleted') === 'true'
      );
    },
    { timeout: 60_000 },
  );
  await comments.getByRole('button', { name: 'Deleted' }).click();
  await expectSuccessful(deletedProjection);
  await comments.getByRole('button').filter({ hasText: 'Reviewed opening' }).click();
  await expect(comments.getByText('Yes, I will clarify it.')).toBeVisible();
  const restoration = waitForApiResponse(
    readerPage,
    'PATCH',
    new RegExp(`/api/stories/${storyId}/comment-threads/${threadId}/restore$`),
  );
  await comments.getByRole('button', { name: 'Restore' }).click();
  await expectSuccessful(restoration);
  await expect(comments.getByText('Resolved', { exact: true })).toBeVisible();
  await expect(comments.getByText('Yes, I will clarify it.')).toBeVisible();
}
