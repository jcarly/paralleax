import { requireValue } from '../test/assertions';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { api } from '../api';
import {
  importedStoryFixture,
  mockCleanChoiceScriptImport,
  mockQspConfirmationAndImport,
  openEmptyStoryImport,
  setupStoryListTestSuite,
} from './storyListTestSupport';

vi.mock('../api', () => ({
  api: {
    listStories: vi.fn(),
    listPublicStories: vi.fn(),
    createStory: vi.fn(),
    createDemoStories: vi.fn(),
    importChoiceScript: vi.fn(),
    importReportUrl: vi.fn((importId: string) => `/api/imports/${importId}/report`),
    importQsp: vi.fn(),
    importUnlimitedQsp: vi.fn(),
    deleteStory: vi.fn(),
  },
}));

vi.mock('./storyRouteLoaders', () => ({
  loadStoryEditor: vi.fn(() => Promise.resolve()),
  loadStoryPlayer: vi.fn(() => Promise.resolve()),
}));

setupStoryListTestSuite();

it('imports ChoiceScript scene files with a clean compatibility report', async () => {
  const user = userEvent.setup();
  const importedStory = importedStoryFixture({
    id: 'story-imported',
    title: 'Imported story',
    interactionId: 'interaction-imported',
    interactionTitle: 'Startup',
    body: '<p>Imported prose.</p>',
    date: '2026-08-22T08:00:00.000Z',
  });
  mockCleanChoiceScriptImport(importedStory);
  const input = await openEmptyStoryImport(user);
  const startup = new File(['*title Imported story\n*set score 1\nStart.'], 'startup.txt', {
    type: 'text/plain',
  });
  const ending = new File(['The end.\n*ending'], 'ending.txt', { type: 'text/plain' });
  await user.upload(input, [startup, ending]);
  expect(screen.getByText('2 files selected')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Import story' }));

  expect(
    await screen.findByRole('heading', { name: 'ChoiceScript story imported' }),
  ).toBeInTheDocument();
  expect(api.importChoiceScript).toHaveBeenCalledWith(
    [
      { name: 'startup.txt', content: '*title Imported story\n*set score 1\nStart.' },
      { name: 'ending.txt', content: 'The end.\n*ending' },
    ],
    false,
    expect.any(AbortSignal),
  );
  expect(screen.getByText('No compatibility warning was reported for this import.')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Open in editor' })).toHaveAttribute(
    'href',
    '/stories/story-imported/edit',
  );
  const importedCard = requireValue(
    screen.getByRole('heading', { name: 'Imported story' }).closest('article'),
    'imported story card',
  );
  expect(within(importedCard).queryByText('Interactions')).not.toBeInTheDocument();
});

it('imports a QSP game and displays the compatibility coverage matrix', async () => {
  const user = userEvent.setup();
  const importedStory = importedStoryFixture({
    id: 'story-qsp',
    title: 'QSP story',
    interactionId: 'interaction-start',
    interactionTitle: 'Start',
    body: '<p>Start.</p>',
    date: '2026-09-02T08:00:00.000Z',
  });
  mockQspConfirmationAndImport(importedStory);
  await openEmptyStoryImport(user, 'qsp');
  const source = "# Start\n*pl 'Start.'\n---";
  await user.upload(
    screen.getByLabelText('QSP game or location files'),
    new File([source], 'sample.qsps', { type: 'text/plain' }),
  );
  await user.click(screen.getByRole('button', { name: 'Import story' }));

  expect(
    await screen.findByRole('heading', { name: 'Review the import report' }),
  ).toBeInTheDocument();
  expect(screen.getByText('101')).toBeInTheDocument();
  expect(
    screen.queryByText('Automatic navigation was converted into an explicit choice.'),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Download preview' })).toBeVisible();
  expect(screen.queryByRole('button', { name: /Show more issues/ })).not.toBeInTheDocument();
  expect(screen.getByText('QSP compatibility coverage')).toBeInTheDocument();
  expect(screen.getByText('Variables, arrays, and expressions')).toBeInTheDocument();
  expect(screen.getByText('Partial')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'QSP story' })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Confirm import' }));

  expect(await screen.findByRole('heading', { name: 'QSP story imported' })).toBeInTheDocument();
  expect(api.importQsp).toHaveBeenNthCalledWith(
    1,
    { name: 'sample.qsps', format: 'text', contentBase64: btoa(source) },
    false,
    expect.any(String),
    expect.objectContaining({ aborted: false }),
  );
  expect(api.importQsp).toHaveBeenNthCalledWith(
    2,
    { name: 'sample.qsps', format: 'text', contentBase64: btoa(source) },
    true,
    expect.any(String),
    expect.objectContaining({ aborted: false }),
  );
  expect(screen.getByRole('heading', { name: 'QSP story' })).toBeInTheDocument();
});
