import type { Story } from '@paralleax/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InteractionInspector } from './InteractionInspector';
import { registerInteractionInspectorTestHooks } from './InteractionInspector.test-support';

registerInteractionInspectorTestHooks();


function storyWithOptions(titles: string[]): {
  story: Story;
  interaction: Story['interactions'][number];
} {
  const interaction: Story['interactions'][number] = {
    id: 'source',
    title: '',
    body: '',
    position: { x: 0, y: 0 },
    triggers: [{ id: 'source-trigger', inputInteractionIds: [], conditions: [] }],
  };
  const options = titles.map((title, index) => ({
    id: `option-${String(index)}`,
    title,
    body: '',
    position: { x: index * 200, y: 400 },
    triggers: [{ id: `trigger-${String(index)}`, inputInteractionIds: ['source'], conditions: [] }],
  }));
  return {
    interaction,
    story: {
      id: 'story-1',
      title: 'Story',
      interactions: [interaction, ...options],
      createdAt: '2026-11-20T08:00:00Z',
      updatedAt: '2026-11-20T08:00:00Z',
    },
  };
}

function renderOptions(titles: string[]) {
  const { story, interaction } = storyWithOptions(titles);
  render(
    <InteractionInspector
      story={story}
      interaction={interaction}
      onChange={vi.fn()}
      onPatch={vi.fn().mockResolvedValue(true)}
    />,
  );
}

describe('InteractionInspector option labels', () => {
  it('shows the reader label of a lone untitled option without a warning', () => {
    renderOptions(['']);

    expect(screen.getByText('Continue').closest('.interaction-label-bubble')).toHaveClass(
      'interaction-label-fallback',
    );
    expect(screen.queryByText('New interaction')).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Label required/ })).not.toBeInTheDocument();
  });

  it('leaves an untitled option among several empty and flags it as an error', () => {
    renderOptions(['Leave', '']);

    expect(screen.getByText('Leave').closest('.interaction-label-bubble')).not.toHaveClass(
      'choice-label-error',
    );
    const error = screen.getByRole('img', { name: /Label required/ });
    expect(error.closest('.interaction-label-bubble')).toHaveClass('choice-label-error');
    expect(error.closest('.interaction-label-bubble')).toHaveTextContent(/^!$/);
    expect(screen.queryByText('Option 2')).not.toBeInTheDocument();
  });

  it('flags the selected Interaction title when it is an unlabelled option', () => {
    const { story } = storyWithOptions(['Leave', '']);
    render(
      <InteractionInspector
        story={story}
        interaction={story.interactions[2]}
        onChange={vi.fn()}
        onPatch={vi.fn().mockResolvedValue(true)}
      />,
    );

    const title = screen.getByRole('button', { name: /^Title: Label required/ });
    expect(title).toHaveClass('choice-label-error');
    expect(screen.queryByText('New interaction')).not.toBeInTheDocument();
  });
});
