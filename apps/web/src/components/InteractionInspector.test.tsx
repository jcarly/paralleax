import type { Story } from '@paralleax/shared';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { InteractionInspector } from './InteractionInspector';
import { registerInteractionInspectorTestHooks } from './InteractionInspector.test-support';

registerInteractionInspectorTestHooks();

function contextStory() {
  const interaction: Story['interactions'][number] = {
    id: 'interaction-1',
    title: 'Meet Mira',
    body: '',
    position: { x: 0, y: 0 },
    locationId: 'harbor',
    characterIds: ['mira'],
    triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
  };
  const story: Story = {
    id: 'story-1',
    title: 'Story',
    locations: [{ id: 'harbor', name: 'Harbor', description: '' }],
    characters: [{ id: 'mira', name: 'Mira Vale', description: '' }],
    interactions: [interaction],
    createdAt: '2026-07-26T00:00:00.000Z',
    updatedAt: '2026-07-26T00:00:00.000Z',
  };
  return { interaction, story };
}

function expectPresentationContainsContext(
  titleReadout: HTMLElement,
  locationReadout: HTMLElement,
) {
  const presentation = titleReadout.closest('.interaction-inspector-presentation');
  expect(presentation).toContainElement(locationReadout);
  expect(titleReadout.querySelector('.interaction-label-leading')).toHaveTextContent('→');
}

function richTextPreviewStory(body: string) {
  const interaction: Story['interactions'][number] = {
    id: 'interaction-1',
    title: 'Start',
    body,
    position: { x: 0, y: 0 },
    triggers: [],
  };
  const target: Story['interactions'][number] = {
    id: 'interaction-2',
    title: 'Next',
    body: '',
    position: { x: 200, y: 0 },
    triggers: [],
  };
  return {
    interaction,
    story: {
      id: 'story-1',
      title: 'Story',
      interactions: [interaction, target],
      createdAt: '2026-10-21T08:00:00Z',
      updatedAt: '2026-10-21T08:00:00Z',
    } satisfies Story,
  };
}

describe('InteractionInspector rich text preview', () => {
  it.each([
    {
      body: '<p><span data-interaction-link-target="interaction-2">Continue</span></p>',
      text: 'Continue',
    },
    {
      body: '<p><button data-conditional-text-link="interaction-2">Read the clue</button></p>',
      text: 'Read the clue',
    },
  ])('opens editing instead of navigating when "$text" is clicked', async ({ body, text }) => {
    const user = userEvent.setup();
    const { interaction, story } = richTextPreviewStory(body);
    const onSelectInteraction = vi.fn();

    render(
      <InteractionInspector
        story={story}
        interaction={interaction}
        onChange={vi.fn()}
        onPatch={vi.fn().mockResolvedValue(true)}
        onSelectInteraction={onSelectInteraction}
      />,
    );

    const preview = screen.getByRole('button', { name: `${text} Select to edit` });
    expect(preview.querySelectorAll('button')).toHaveLength(0);

    await user.click(within(preview).getByText(text));

    expect(
      await screen.findByRole('textbox', { name: 'Content' }, { timeout: 5_000 }),
    ).toBeInTheDocument();
    expect(onSelectInteraction).not.toHaveBeenCalled();
  });
});

it('reports authored scene content after the save succeeds', async () => {
  const user = userEvent.setup();
  const interaction: Story['interactions'][number] = {
    id: 'interaction-1',
    title: 'Start',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [],
  };
  const story: Story = {
    id: 'story-1',
    title: 'Story',
    interactions: [interaction],
    createdAt: '2026-10-21T08:00:00Z',
    updatedAt: '2026-10-21T08:00:00Z',
  };
  const onPatch = vi.fn(
    async (_id: string, _patch: Partial<Story['interactions'][number]>) => true,
  );
  const onContentSaved = vi.fn();

  render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={vi.fn()}
      onPatch={onPatch}
      onContentSaved={onContentSaved}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Add content' }));
  const editor = await screen.findByRole('textbox', { name: 'Content' }, { timeout: 5_000 });
  await user.type(editor, 'A scene');
  await user.click(screen.getByRole('button', { name: 'Title: Start' }));

  await waitFor(() => {
    expect(onContentSaved).toHaveBeenCalledOnce();
  });
  const savedPatch = onPatch.mock.calls[0]?.[1];
  expect(savedPatch.body).toContain('A scene');
});

it('does not report scene content when its save fails', async () => {
  const user = userEvent.setup();
  const interaction: Story['interactions'][number] = {
    id: 'interaction-1',
    title: 'Start',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [],
  };
  const story: Story = {
    id: 'story-1',
    title: 'Story',
    interactions: [interaction],
    createdAt: '2026-10-21T08:00:00Z',
    updatedAt: '2026-10-21T08:00:00Z',
  };
  const onPatch = vi.fn().mockResolvedValue(false);
  const onContentSaved = vi.fn();

  render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={vi.fn()}
      onPatch={onPatch}
      onContentSaved={onContentSaved}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Add content' }));
  const editor = await screen.findByRole('textbox', { name: 'Content' }, { timeout: 5_000 });
  await user.type(editor, 'A scene');
  await user.click(screen.getByRole('button', { name: 'Title: Start' }));

  await waitFor(() => {
    expect(onPatch).toHaveBeenCalled();
  });
  expect(onContentSaved).not.toHaveBeenCalled();
});

it('shows authored context and content before exposing their editors', async () => {
  const { interaction, story } = contextStory();

  render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={vi.fn()}
      onPatch={vi.fn().mockResolvedValue(undefined)}
    />,
  );

  const titleReadout = screen.getByRole('button', { name: 'Title: Meet Mira' });
  const locationReadout = screen.getByRole('button', { name: 'Location: Harbor' });
  expectPresentationContainsContext(titleReadout, locationReadout);
  expect(screen.queryByRole('heading', { name: 'Context and timing' })).not.toBeInTheDocument();
  expect(
    titleReadout.compareDocumentPosition(locationReadout) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(screen.queryByRole('textbox', { name: 'Content' })).not.toBeInTheDocument();
  expect(screen.queryByText('Describe what happens here.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Add content' }));
  expect(
    await screen.findByRole('textbox', { name: 'Content' }, { timeout: 5_000 }),
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Location: Harbor' })).toBeInTheDocument();
  const charactersReadout = screen.getByRole('button', {
    name: 'Characters present: Mira Vale',
  });
  const durationReadout = screen.getByRole('button', { name: 'Duration: No time change' });
  const locationTooltip = screen.getByText('Harbor');
  const charactersTooltip = screen.getByText('Mira Vale');
  const durationTooltip = screen.getByText('No time change');
  expect(locationReadout).toHaveAttribute('aria-describedby', locationTooltip.id);
  expect(charactersReadout).toHaveAttribute('aria-describedby', charactersTooltip.id);
  expect(durationReadout).toHaveAttribute('aria-describedby', durationTooltip.id);
  expect(charactersReadout).not.toHaveTextContent('Mira Vale');
  expect(durationReadout).not.toHaveTextContent('No time change');
  expect(locationReadout).toHaveTextContent('H');
  expect(screen.getByText('MV')).toBeInTheDocument();
  expect(locationReadout.querySelector('.interaction-metadata-avatar')).toBeInTheDocument();
  expect(charactersReadout.querySelector('.interaction-metadata-avatar')).toBeInTheDocument();
  expect(
    durationReadout.querySelector('[data-interaction-metadata-icon="time"]'),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Location: Harbor' }));
  expect(screen.getByLabelText('Location')).toHaveValue('harbor');
  fireEvent.click(screen.getByRole('button', { name: 'Characters present: Mira Vale' }));
  expect(screen.getByRole('checkbox')).toBeChecked();
  expect(screen.getByRole('heading', { name: 'Effects' })).toBeInTheDocument();
});

it('lists each outgoing destination once and adds options through its callback', () => {
  const interaction: Story['interactions'][number] = {
    id: 'source',
    title: 'Source',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [{ id: 'source-root', inputInteractionIds: [], conditions: [] }],
  };
  const destination: Story['interactions'][number] = {
    id: 'destination',
    title: 'Destination',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [
      { id: 'route-one', inputInteractionIds: ['source'], conditions: [] },
      { id: 'route-two', inputInteractionIds: ['source'], conditions: [] },
    ],
  };
  const story: Story = {
    id: 'story-1',
    title: 'Story',
    interactions: [interaction, destination],
    createdAt: '2026-07-26T00:00:00.000Z',
    updatedAt: '2026-07-26T00:00:00.000Z',
  };
  const onAddOption = vi.fn();
  const onSelectInteraction = vi.fn();

  render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={vi.fn()}
      onPatch={vi.fn().mockResolvedValue(undefined)}
      onAddOption={onAddOption}
      onSelectInteraction={onSelectInteraction}
    />,
  );

  expect(screen.getAllByRole('button', { name: 'Destination' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Destination' }));
  expect(onSelectInteraction).toHaveBeenCalledWith('destination');
  fireEvent.click(screen.getByRole('button', { name: 'Add option' }));
  expect(onAddOption).toHaveBeenCalledOnce();
});

it('edits and persists a non-negative integer duration', () => {
  const interaction: Story['interactions'][number] = {
    id: 'interaction-1',
    title: 'Wait',
    body: '',
    position: { x: 0, y: 0 },
    durationMinutes: 15,
    triggers: [{ id: 'trigger-1', inputInteractionIds: [], conditions: [] }],
  };
  const story: Story = {
    id: 'story-1',
    title: 'Story',
    interactions: [interaction],
    createdAt: '2026-07-26T00:00:00.000Z',
    updatedAt: '2026-07-26T00:00:00.000Z',
  };
  const onChange = vi.fn();
  const onPatch = vi.fn().mockResolvedValue(undefined);

  render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={onChange}
      onPatch={onPatch}
    />,
  );

  fireEvent.click(screen.getByRole('button', { name: 'Duration: 15 min' }));
  const duration = screen.getByLabelText('Duration (minutes)');
  fireEvent.change(duration, { target: { value: '42.8' } });
  fireEvent.blur(duration, { target: { value: '42.8' } });

  expect(onChange).toHaveBeenLastCalledWith(
    expect.objectContaining({
      interactions: [expect.objectContaining({ durationMinutes: 42 })],
    }),
  );
  expect(onPatch).toHaveBeenCalledWith('interaction-1', { durationMinutes: 42 });
});
