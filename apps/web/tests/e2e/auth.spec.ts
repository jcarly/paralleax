import { expect, test, type Page } from '@playwright/test';
import type { Story } from '@paralleax/shared';
import {
  mockEditorBackgroundRequests,
  mockStory,
  paginated,
  storyWithOpeningPath,
} from './editorTestHarness';

test('registers, verifies email, creates a story, signs out, and signs back in', async ({
  page,
}) => {
  const verificationToken = await setupAuthenticationScenario(page);
  await expectAnonymousAccountEntry(page);
  await registerAndVerifyAccount(page, verificationToken);
  await createStoryFromLibrary(page);
  await signOutAndSignBackIn(page);
  await deleteCreatedStory(page);
});

async function setupAuthenticationScenario(page: Page) {
  const authState = { authenticated: false };
  const stories: Story[] = [];
  const verificationToken = 'v'.repeat(43);
  const user = {
    id: 'user-1',
    email: 'author@example.com',
    displayName: 'Author',
    role: 'user' as const,
    createdAt: '2026-07-18T00:00:00.000Z',
  };
  await mockAuthenticationRoutes(page, user, authState);
  await mockStoryRoutes(page, user, stories);
  await mockStory(page, () => {
    const createdStory = stories.at(0);
    if (createdStory === undefined) {
      throw new Error('The editor requested the Story before creation completed.');
    }
    return createdStory;
  });
  await mockEditorBackgroundRequests(page);
  return verificationToken;
}

async function mockAuthenticationRoutes(
  page: Page,
  user: { id: string; email: string; displayName: string; role: 'user'; createdAt: string },
  authState: { authenticated: boolean },
) {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill(
      authState.authenticated
        ? { json: user }
        : { status: 401, body: JSON.stringify({ message: 'Authentication required' }) },
    ),
  );
  await page.route('**/api/auth/register', (route) =>
    route.fulfill({
      status: 201,
      json: { email: user.email, verificationRequired: true },
    }),
  );
  await page.route('**/api/auth/verify-email', async (route) => {
    authState.authenticated = true;
    await route.fulfill({ json: user });
  });
  await page.route('**/api/auth/logout', async (route) => {
    authState.authenticated = false;
    await route.fulfill({ status: 204 });
  });
  await page.route('**/api/auth/login', async (route) => {
    authState.authenticated = true;
    await route.fulfill({ json: user });
  });
}

async function mockStoryRoutes(
  page: Page,
  user: { id: string; displayName: string },
  stories: Story[],
) {
  await page.route('**/api/stories**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/stories/public')) {
      await route.fulfill({ json: paginated([]) });
      return;
    }
    if (route.request().method() === 'POST') {
      const story: Story = storyWithOpeningPath();
      stories.push(story);
      await route.fulfill({ status: 201, json: story });
      return;
    }
    if (route.request().method() === 'DELETE') {
      const id = url.pathname.split('/').at(-1);
      const index = stories.findIndex((story) => story.id === id);
      if (index >= 0) {
        stories.splice(index, 1);
      }
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    await route.fulfill({
      json: paginated(
        stories.map((story) => ({
          id: story.id,
          title: story.title,
          interactionCount: story.interactions.length,
          access: { visibility: 'private', editPolicy: 'owner', commentPolicy: 'editors' },
          capabilities: { canRead: true, canEdit: true, canManage: true, canComment: true },
          owner: { id: user.id, displayName: user.displayName },
          createdAt: story.createdAt,
          updatedAt: story.updatedAt,
        })),
      ),
    });
  });
}

async function expectAnonymousAccountEntry(page: Page) {
  await page.goto('/');
  const signIn = page.getByRole('link', { name: 'Sign in' });
  const createAccount = page.getByRole('link', { name: 'Create account' });
  await expect(page.getByRole('group', { name: 'Account access' })).toBeVisible();
  await expect(signIn).toBeVisible();
  await expect(createAccount).toBeVisible();
  await signIn.focus();
  await expect(signIn).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(createAccount).toBeFocused();
  const actionStyles = await Promise.all(
    [signIn, createAccount].map((action) =>
      action.evaluate((element) => {
        const style = getComputedStyle(element);
        return { backgroundColor: style.backgroundColor, color: style.color };
      }),
    ),
  );
  expect(actionStyles[0]).not.toEqual(actionStyles[1]);
  await page.setViewportSize({ width: 360, height: 640 });
  await expectAccountActionsToFit(page, 'Sign in', 'Create account');
  await page.getByRole('button', { name: 'en Language' }).click();
  await page.getByRole('radio', { name: 'fr Français' }).click();
  await expectAccountActionsToFit(page, 'Se connecter', 'Créer un compte');
  await page.getByRole('button', { name: 'fr Langue' }).click();
  await page.getByRole('radio', { name: 'en English' }).click();
}

async function registerAndVerifyAccount(page: Page, verificationToken: string) {
  await page.getByRole('link', { name: 'Create account' }).click();
  await page.getByLabel('Display name', { exact: true }).fill('Author');
  await page.getByLabel('Email address').fill('author@example.com');
  await page.getByLabel('Password', { exact: true }).fill('correct horse battery staple');
  await page.getByLabel('Confirm password').fill('correct horse battery staple');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await expect(page.getByText(/author@example\.com/)).toBeVisible();
  await page.goto('/verify-email?token=' + verificationToken);
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible();
  await page.getByRole('button', { name: 'Verify and sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Stories', exact: true })).toBeVisible();
}

async function createStoryFromLibrary(page: Page) {
  await page.getByRole('button', { name: 'New story' }).click();
  await page.getByLabel('Story title').fill('New story');
  await page.getByRole('button', { name: 'Create story' }).click();
  await expect(page).toHaveURL(/\/stories\/story-1\/edit$/);
  await expect(page.getByRole('textbox', { name: 'Story title' })).toHaveValue('New story');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'New story', exact: true })).toBeVisible();
}

async function signOutAndSignBackIn(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  await page.getByLabel('Email address').fill('author@example.com');
  await page.getByLabel('Password', { exact: true }).fill('correct horse battery staple');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'New story', exact: true })).toBeVisible();
}

async function deleteCreatedStory(page: Page) {
  await page.getByRole('button', { name: 'Close guide' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete this story?' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('heading', { name: 'New story', exact: true })).toHaveCount(0);
}

async function expectAccountActionsToFit(page: Page, signInName: string, createName: string) {
  const responsiveSignIn = page.getByRole('link', { name: signInName });
  const responsiveCreateAccount = page.getByRole('link', { name: createName });
  await expect(responsiveSignIn).toBeInViewport();
  await expect(responsiveCreateAccount).toBeInViewport();
  const [signInBox, createAccountBox] = await Promise.all([
    responsiveSignIn.boundingBox(),
    responsiveCreateAccount.boundingBox(),
  ]);
  if (!signInBox || !createAccountBox) {
    throw new Error('Expected both account actions to have bounding boxes.');
  }
  expect(signInBox.x + signInBox.width).toBeLessThanOrEqual(createAccountBox.x);
  expect(createAccountBox.x + createAccountBox.width).toBeLessThanOrEqual(360);
}
