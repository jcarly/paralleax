import { requireValue } from '../test/assertions';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { getStoryGraphClickCreationPosition } from '../storyGraphCreationLayout';
import * as elkLayout from '../storyGraphElkLayout';
import {
  api,
  renderPlayer,
  setupStoryPlayerTestSuite,
  story,
} from '../test/storyPlayerTestHarness';

vi.mock('../api', async () => {
  const { createStoryApiMock } = await import('../test/mockStoryApi');
  return { api: createStoryApiMock() };
});

async function verifyEmptySimulationBodyEntry(user: ReturnType<typeof userEvent.setup>) {
  expect(screen.queryByText('No content yet.')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('textbox', { name: 'Current interaction content' }),
  ).not.toBeInTheDocument();
  const addContent = screen.getByRole('button', { name: 'Add content' });
  await user.click(addContent);
  expect(
    await screen.findByRole('textbox', { name: 'Current interaction content' }),
  ).toBeInTheDocument();
  await user.click(screen.getByLabelText('Current interaction title'));
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Add content' })).toBeInTheDocument();
  });
  expect(document.querySelector('.simulation-body-editor')).toBeNull();
}

setupStoryPlayerTestSuite();

beforeEach(() => {
  Object.defineProperty(Range.prototype, 'getClientRects', {
    configurable: true,
    value: () => [],
  });
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(0, 0, 0, 0),
  });
  Object.defineProperty(HTMLElement.prototype, 'getClientRects', {
    configurable: true,
    value: () => [],
  });
  Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(0, 0, 0, 0),
  });
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => document.body,
  });
  vi.spyOn(elkLayout, 'computeStoryGraphElkLayout').mockResolvedValue({
    interactionUpdates: [],
    triggerUpdates: [],
    affectedNodeIds: [],
  });
});

it('shows unavailable interactions in simulation mode and lets authors force them', async () => {
  const user = userEvent.setup();
  await renderPlayer('/stories/story-1/play?mode=simulation&startInteractionId=next');

  expect(screen.getByText('Simulation')).toBeInTheDocument();
  expect(screen.getByRole('status', { name: 'Live updates unavailable' })).toHaveClass(
    'editor-sync-indicator',
  );
  expect(screen.queryByText('Simulation synced live')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Current interaction title')).toHaveValue('Next');
  expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  const unavailableOption = screen.getByRole('button', { name: /Secret/ });
  expect(unavailableOption).toHaveClass('unavailable');
  expect(unavailableOption).toBeDisabled();
  expect(screen.getByText(/Requires "Start" to be visited/)).toBeInTheDocument();

  await user.click(screen.getByRole('checkbox', { name: /Force unavailable options/ }));
  expect(unavailableOption).toBeEnabled();
  expect(unavailableOption).toHaveClass('forced');
  await user.click(unavailableOption);

  expect(screen.getByLabelText('Current interaction title')).toHaveValue('Secret');
  expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  expect(screen.queryByText('End of this branch.')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Back' }));

  expect(screen.getByLabelText('Current interaction title')).toHaveValue('Next');
  expect(screen.getByRole('button', { name: /Secret/ })).toHaveClass('unavailable');
  expect(screen.getByText(/Requires "Start" to be visited/)).toBeInTheDocument();
});

it('keeps the Reader body in an editable field and opens the editor on activation', async () => {
  const user = userEvent.setup();
  const renamed = structuredClone(story);
  renamed.interactions[1].title = 'Renamed step';
  const rewritten = structuredClone(renamed);
  rewritten.interactions[1].body = 'Rewritten content.';
  vi.mocked(api.updateInteraction).mockResolvedValueOnce(renamed).mockResolvedValueOnce(rewritten);

  await renderPlayer('/stories/story-1/play?mode=simulation&startInteractionId=next');
  expect(screen.getByRole('button', { name: 'Current interaction content' })).toBeInTheDocument();

  const titleInput = screen.getByLabelText('Current interaction title');
  await user.clear(titleInput);
  await user.type(titleInput, 'Renamed step');
  await user.click(screen.getByText('You continue.'));

  expect(api.updateInteraction).toHaveBeenCalledWith('story-1', 'next', {
    title: 'Renamed step',
  });
  expect(await screen.findByDisplayValue('Renamed step')).toBeInTheDocument();

  const bodyInput = await screen.findByRole(
    'textbox',
    { name: 'Current interaction content' },
    { timeout: 10_000 },
  );
  expect(bodyInput).toHaveTextContent('You continue.');
  expect(screen.queryByRole('button', { name: 'Edit content' })).not.toBeInTheDocument();

  await user.clear(bodyInput);
  await user.type(bodyInput, 'Rewritten content.');
  // One Tab stop for the formatting toolbar below the text, then out of the editor.
  await user.tab();
  await user.tab();

  await waitFor(() => {
    expect(api.updateInteraction).toHaveBeenCalledWith('story-1', 'next', {
      body: '<p>Rewritten content.</p>',
    });
  });
  expect(screen.getByText('Rewritten content.')).toBeInTheDocument();
  expect(document.querySelector('.simulation-body-editor .rich-text-editor')).toBeNull();
});

it('opens the simulation body editor from keyboard activation', async () => {
  const user = userEvent.setup();
  await renderPlayer('/stories/story-1/play?mode=simulation&startInteractionId=next');

  const preview = screen.getByRole('button', { name: 'Current interaction content' });
  preview.focus();
  expect(screen.queryByRole('textbox', { name: 'Current interaction content' })).toBeNull();

  await user.keyboard('{Enter}');
  expect(
    await screen.findByRole('textbox', { name: 'Current interaction content' }),
  ).toHaveTextContent('You continue.');
});

it('shows a failed simulation mutation and retries the same safe update', async () => {
  const user = userEvent.setup();
  const renamed = structuredClone(story);
  renamed.interactions[1].title = 'Recovered title';
  vi.mocked(api.updateInteraction)
    .mockRejectedValueOnce(new Error('Connection lost'))
    .mockResolvedValueOnce(renamed);

  await renderPlayer('/stories/story-1/play?mode=simulation&startInteractionId=next');

  const titleInput = screen.getByLabelText('Current interaction title');
  await user.clear(titleInput);
  await user.type(titleInput, 'Recovered title');
  await user.tab();

  expect(await screen.findByRole('alert')).toHaveTextContent('Story changes could not be saved');
  expect(screen.getByRole('alert')).toHaveTextContent('Connection lost');
  await user.click(screen.getByRole('button', { name: 'Retry' }));

  await waitFor(() => {
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  expect(document.querySelector('.editor-sync-indicator')).not.toHaveClass('error');
  expect(document.querySelector('.editor-sync-indicator')).not.toHaveClass('saving');
  expect(api.updateInteraction).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText('Current interaction title')).toHaveValue('Recovered title');
});

it('reloads after an uncertain option creation instead of offering a duplicate retry', async () => {
  const user = userEvent.setup();
  vi.mocked(api.createInteraction).mockRejectedValueOnce(new Error('Response lost'));

  await renderPlayer('/stories/story-1/play?mode=simulation&startInteractionId=next');
  vi.mocked(api.getStoryRuntimeBootstrap).mockClear();
  vi.mocked(api.getStory).mockResolvedValue(story);
  await user.click(screen.getByRole('button', { name: 'Add option' }));

  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Response lost');
  expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Reload Story' }));

  await waitFor(() => {
    expect(api.getStoryRuntimeBootstrap).toHaveBeenCalled();
  });
  await waitFor(() => {
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  expect(document.querySelector('.editor-sync-indicator')).not.toHaveClass('error');
  expect(document.querySelector('.editor-sync-indicator')).not.toHaveClass('saving');
  expect(api.createInteraction).toHaveBeenCalledOnce();
});

it('keeps conditional text on its source interaction when its link is followed', async () => {
  const conditionalStory = structuredClone(story);
  conditionalStory.interactions[0].body =
    '<div data-conditional-text-target="next"><button type="button" contenteditable="false" aria-label="Open target interaction: Next" data-conditional-text-link="next">Next</button><p>Source-only clue</p></div>';

  await renderPlayer(
    '/stories/story-1/play?mode=simulation&startInteractionId=start',
    conditionalStory,
  );

  const link = await screen.findByRole('button', {
    name: 'Open target interaction: Next',
  });
  fireEvent.click(link);

  expect(await screen.findByDisplayValue('Next')).toBeInTheDocument();
  expect(screen.getByText('You continue.')).toBeInTheDocument();
  expect(screen.queryByText('Source-only clue')).not.toBeInTheDocument();
  const authoredUpdates = vi.mocked(api.updateInteraction).mock.calls;
  expect(
    authoredUpdates.some(
      ([storyId, interactionId, update]) =>
        storyId === 'story-1' &&
        interactionId === 'next' &&
        update.body?.includes('Source-only clue') === true,
    ),
  ).toBe(false);
});

it('adds an option in simulation mode and focuses its title', async () => {
  const user = userEvent.setup();
  const position = requireValue(
    await getStoryGraphClickCreationPosition(story, { kind: 'child', sourceId: 'next' }),
    'child creation position',
  );
  const withOption = structuredClone(story);
  withOption.interactions.push({
    id: 'option-1',
    title: 'New option',
    body: '',
    position,
    triggers: [{ id: 'trigger-option-1', inputInteractionIds: ['next'], conditions: [] }],
  });
  const renamedOption = structuredClone(withOption);
  renamedOption.interactions[3].title = 'Ask the guard';
  vi.mocked(api.createInteraction).mockResolvedValue(withOption);
  vi.mocked(api.updateInteraction).mockResolvedValue(renamedOption);

  await renderPlayer('/stories/story-1/play?mode=simulation&startInteractionId=next');
  await user.click(screen.getByRole('button', { name: 'Add option' }));

  expect(api.createInteraction).toHaveBeenCalledWith('story-1', {
    parentId: 'next',
    position,
  });
  const optionTitleInput = await screen.findByLabelText('New option title');
  expect(optionTitleInput).toHaveFocus();
  expect(optionTitleInput).toHaveValue('New option');

  await user.clear(optionTitleInput);
  await user.type(optionTitleInput, 'Ask the guard{Enter}');

  expect(api.updateInteraction).toHaveBeenCalledWith('story-1', 'option-1', {
    title: 'Ask the guard',
  });
  expect(await screen.findByRole('button', { name: 'Ask the guard' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Ask the guard' }));

  expect(screen.getByLabelText('Current interaction title')).toHaveValue('Ask the guard');
  await verifyEmptySimulationBodyEntry(user);
});

it('adds an option from a newly created option without a stored position', async () => {
  const user = userEvent.setup();
  const withOption = structuredClone(story);
  withOption.interactions.push({
    id: 'option-1',
    title: 'New option',
    body: '',
    position: { x: 300, y: 0 },
    triggers: [{ id: 'trigger-option-1', inputInteractionIds: ['next'], conditions: [] }],
  });
  delete (withOption.interactions[3] as Partial<(typeof withOption.interactions)[number]>).position;
  const nestedPosition = requireValue(
    await getStoryGraphClickCreationPosition(withOption, { kind: 'child', sourceId: 'option-1' }),
    'nested child creation position',
  );
  const nestedOption = {
    id: 'option-2',
    title: 'Nested option',
    body: '',
    position: nestedPosition,
    triggers: [{ id: 'trigger-option-2', inputInteractionIds: ['option-1'], conditions: [] }],
  };
  vi.mocked(api.createInteraction).mockResolvedValueOnce(withOption).mockResolvedValueOnce({
    interaction: nestedOption,
    revision: 1,
    updatedAt: story.updatedAt,
  });
  vi.mocked(api.updateInteraction).mockResolvedValue(withOption);

  await renderPlayer('/stories/story-1/play?mode=simulation&startInteractionId=next');
  await user.click(screen.getByRole('button', { name: 'Add option' }));
  await user.keyboard('{Enter}');

  await user.click(await screen.findByRole('button', { name: 'New option' }));
  await user.click(screen.getByRole('button', { name: 'Add option' }));

  const nestedCreation = vi.mocked(api.createInteraction).mock.lastCall?.[1];
  expect(vi.mocked(api.createInteraction).mock.lastCall?.[0]).toBe('story-1');
  expect(nestedCreation?.parentId).toBe('option-1');
  expect(Number.isFinite(nestedCreation?.position?.x)).toBe(true);
  expect(Number.isFinite(nestedCreation?.position?.y)).toBe(true);
  expect(await screen.findByLabelText('New option title')).toHaveValue('Nested option');
});

it('adds a root option at the beginning of simulation mode', async () => {
  const user = userEvent.setup();
  const runtimeStory = { ...story, interactions: [story.interactions[0]] };
  const position = requireValue(
    await getStoryGraphClickCreationPosition(runtimeStory, { kind: 'root' }),
    'root creation position',
  );
  const rootOption = {
    id: 'root-2',
    title: 'New option',
    body: '',
    position,
    triggers: [{ id: 'trigger-root-2', inputInteractionIds: [], conditions: [] }],
  };
  vi.mocked(api.createInteraction).mockResolvedValue({
    interaction: rootOption,
    revision: 1,
    updatedAt: story.updatedAt,
  });

  await renderPlayer('/stories/story-1/play?mode=simulation');

  expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add option' })).toBeInTheDocument();
  expect(
    screen
      .getByRole('button', { name: 'Start' })
      .compareDocumentPosition(screen.getByRole('button', { name: 'Add option' })) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Add option' }));

  expect(api.createInteraction).toHaveBeenCalledWith('story-1', {
    position,
  });
  const optionTitleInput = await screen.findByLabelText('New option title');
  expect(optionTitleInput).toHaveFocus();
  expect(optionTitleInput).toHaveValue('New option');
});
