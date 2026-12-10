import { requireValue } from '../test/assertions';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RichTextEditor } from '../features/rich-text/RichTextEditor';
import { conditionalTextStoryFixture, variableStoryFixture } from './richTextEditorTestSupport';
import type { Interaction } from '@paralleax/shared';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'caretRangeFromPoint');
  Reflect.deleteProperty(document, 'elementFromPoint');
  Reflect.deleteProperty(Range.prototype, 'getClientRects');
  Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
});

type ConditionalTextBlocks = NonNullable<Interaction['conditionalTextBlocks']>;

async function updateInteractionLink(user: ReturnType<typeof userEvent.setup>) {
  await user.clear(screen.getByLabelText('Text to display'));
  await user.type(screen.getByLabelText('Text to display'), 'Finish');
  await user.selectOptions(screen.getByLabelText('Target interaction'), 'ending');
  await user.click(screen.getByRole('button', { name: 'Update' }));
}

beforeEach(() => {
  Object.defineProperty(Range.prototype, 'getClientRects', {
    configurable: true,
    value: () => [],
  });
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => new DOMRect(0, 0, 0, 0),
  });
  Object.defineProperty(document, 'elementFromPoint', {
    configurable: true,
    value: () => document.body,
  });
});
it('creates an interaction link through a modal with display text and target', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const { container } = render(
    <RichTextEditor
      value=""
      onChange={onChange}
      onBlur={vi.fn()}
      interactionLinkTargets={[{ id: 'next', title: 'Next scene' }]}
    />,
  );

  const addButton = within(container).getByRole('button', {
    name: 'Add interaction link',
  });
  expect(addButton).toHaveAttribute('title', 'Add interaction link');
  await user.click(addButton);
  expect(screen.getByRole('dialog', { name: 'Add an interaction link' })).toBeInTheDocument();
  await user.type(screen.getByLabelText('Text to display'), 'Continue');
  await user.selectOptions(screen.getByLabelText('Target interaction'), 'next');

  await user.click(screen.getByRole('button', { name: 'Insert' }));
  expect(onChange.mock.lastCall?.[0]).toContain('data-interaction-link-target="next"');
  expect(onChange.mock.lastCall?.[0]).toContain('>Continue</span>');
  expect(
    await screen.findByRole('button', { name: 'Edit link Continue to Next scene' }),
  ).toBeInTheDocument();
});

it('prefills a new interaction link from the selected text', async () => {
  const user = userEvent.setup();
  const { container } = render(
    <RichTextEditor
      value="<p>Continue now</p>"
      onChange={vi.fn()}
      onBlur={vi.fn()}
      interactionLinkTargets={[{ id: 'next', title: 'Next scene' }]}
    />,
  );
  const editor = within(container).getByRole('textbox', { name: 'Content' });
  editor.focus();
  await user.keyboard('{Control>}a{/Control}');

  await user.click(within(container).getByRole('button', { name: 'Add interaction link' }));

  expect(screen.getByLabelText('Text to display')).toHaveValue('Continue now');
});

it('creates a conditional frame around the selected rich text with a Trigger condition', async () => {
  const user = userEvent.setup();
  const story = conditionalTextStoryFixture();
  const onConditionalTextChange = vi.fn<(body: string, blocks: ConditionalTextBlocks) => void>();
  const { container } = render(
    <RichTextEditor
      interactionId="root"
      story={story}
      value="<p>Before <strong>selected text</strong> after</p>"
      onChange={vi.fn()}
      onBlur={vi.fn()}
      onConditionalTextChange={onConditionalTextChange}
    />,
  );
  const editor = within(container).getByRole('textbox', { name: 'Content' });
  editor.focus();
  await user.keyboard('{Control>}a{/Control}');

  await user.click(within(container).getByRole('button', { name: 'Add conditional text' }));
  await user.click(screen.getByRole('button', { name: 'Interaction' }));
  await user.click(screen.getByRole('button', { name: 'Insert' }));

  const [body, blocks] = requireValue(
    onConditionalTextChange.mock.lastCall,
    'conditional text update',
  );
  expect(body).toContain('data-conditional-text-block="');
  expect(blocks).toHaveLength(1);
  expect(blocks[0]).toMatchObject({
    conditions: [{ interactionId: 'next', hasBeenVisited: true }],
  });
  expect(typeof blocks[0]?.id).toBe('string');
});

it('restores selected text when conditional frame creation is cancelled', async () => {
  const user = userEvent.setup();
  const onConditionalTextChange = vi.fn();
  const { container } = render(
    <RichTextEditor
      interactionId="root"
      story={conditionalTextStoryFixture()}
      value="<p>Before <strong>selected text</strong> after</p>"
      onChange={vi.fn()}
      onBlur={vi.fn()}
      onConditionalTextChange={onConditionalTextChange}
    />,
  );
  const editor = within(container).getByRole('textbox', { name: 'Content' });
  editor.focus();
  await user.keyboard('{Control>}a{/Control}');

  await user.click(within(container).getByRole('button', { name: 'Add conditional text' }));
  expect(editor.querySelector('[data-conditional-text-block]')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));

  expect(editor.innerHTML).toBe('<p>Before <strong>selected text</strong> after</p>');
  expect(onConditionalTextChange).not.toHaveBeenCalled();
});

it('edits and removes conditional tokens, unwrapping text after the last condition', async () => {
  const user = userEvent.setup();
  const onConditionalTextChange = vi.fn();
  const story = conditionalTextStoryFixture();
  const blocks = [
    {
      id: 'block-1',
      conditions: [{ interactionId: 'next', hasBeenVisited: true }],
    },
  ];
  const { container } = render(
    <RichTextEditor
      interactionId="root"
      story={story}
      value={'<div data-conditional-text-block="block-1"><p>Secret text</p></div>'}
      onChange={vi.fn()}
      onBlur={vi.fn()}
      conditionalTextBlocks={blocks}
      onConditionalTextChange={onConditionalTextChange}
    />,
  );

  await user.click(await within(container).findByRole('button', { name: 'Edit condition' }));
  await user.selectOptions(screen.getByLabelText('Interaction condition operator'), 'not-visited');
  await user.click(screen.getByRole('button', { name: 'Update' }));
  expect(onConditionalTextChange).toHaveBeenLastCalledWith(
    expect.stringContaining('data-conditional-text-block="block-1"'),
    [{ id: 'block-1', conditions: [{ interactionId: 'next', hasBeenVisited: false }] }],
  );

  const removeCondition = await within(container).findByRole('button', {
    name: 'Remove condition',
  });
  expect(removeCondition).toHaveClass('rich-text-condition-remove');
  expect(removeCondition).not.toHaveClass('trigger-link-delete');
  await user.click(removeCondition);
  expect(onConditionalTextChange).toHaveBeenLastCalledWith('<p>Secret text</p>', []);
});

it('walks story owners and nested items before inserting a stable variable marker', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: string) => void>();
  const story = variableStoryFixture();
  const { container } = render(
    <RichTextEditor value="" onChange={onChange} onBlur={vi.fn()} story={story} />,
  );

  const addVariable = within(container).getByRole('button', { name: /Add variable/ });
  expect(addVariable).toHaveAccessibleName('Add variable');
  await user.click(addVariable);
  expect(screen.getByRole('dialog', { name: 'Add a variable' })).toBeInTheDocument();
  const owner = screen.getByLabelText('Variable owner');
  expect(within(owner).getByRole('option', { name: 'World → Demo' })).toBeInTheDocument();
  expect(within(owner).getByRole('option', { name: 'Character → Mira' })).toBeInTheDocument();
  expect(within(owner).getByRole('option', { name: 'Location → Lab' })).toBeInTheDocument();

  await user.selectOptions(owner, 'owner:character:mira');
  const characterContent = screen.getByLabelText('Variable or item in Mira');
  expect(
    within(characterContent).getByRole('option', { name: 'Variable → Health' }),
  ).toBeInTheDocument();
  expect(within(characterContent).getByRole('option', { name: 'Item → Bag' })).toBeInTheDocument();
  await user.selectOptions(characterContent, 'item:bag');
  await user.selectOptions(screen.getByLabelText('Variable or item in Bag'), 'item:battery');
  await user.selectOptions(
    screen.getByLabelText('Variable or item in Battery'),
    'variable:battery:charge',
  );
  expect(
    within(screen.getByRole('dialog')).getByText('Mira → Bag → Battery → Charge'),
  ).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Insert' }));
  expect(onChange.mock.lastCall?.[0]).toContain('data-stat-value="charge"');
  expect(onChange.mock.lastCall?.[0]).toContain('data-stat-item="battery"');
  expect(onChange.mock.lastCall?.[0]).toContain('{{battery.Charge}}');
  expect(
    await screen.findByRole('button', { name: 'Edit variable Mira → Bag → Battery → Charge' }),
  ).toBeInTheDocument();

  await user.click(addVariable);
  await user.selectOptions(screen.getByLabelText('Variable owner'), 'owner:story:demo');
  await user.selectOptions(
    screen.getByLabelText('Variable or item in Demo'),
    'variable:story:score',
  );
  await user.click(screen.getByRole('button', { name: 'Insert' }));
  expect(onChange.mock.lastCall?.[0]).toContain('data-stat-value="score"');
  expect(onChange.mock.lastCall?.[0]).toContain('{{story.Score}}');
});

it('edits and removes an existing variable token without persisting editor controls', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const { container } = render(
    <RichTextEditor
      value={
        '<p>Value: <span contenteditable="false" data-stat-value="score">{{story.Score}}</span></p>'
      }
      onChange={onChange}
      onBlur={vi.fn()}
      story={variableStoryFixture()}
    />,
  );

  const token = await within(container).findByRole('button', {
    name: 'Edit variable Story → Score',
  });
  await user.click(token);
  expect(screen.getByRole('dialog', { name: 'Edit variable' })).toBeInTheDocument();
  expect(screen.getByLabelText('Variable owner')).toHaveValue('owner:story:demo');
  expect(screen.getByLabelText('Variable or item in Demo')).toHaveValue('variable:story:score');

  await user.selectOptions(screen.getByLabelText('Variable owner'), 'owner:character:mira');
  await user.selectOptions(
    screen.getByLabelText('Variable or item in Mira'),
    'variable:character:health',
  );
  expect(within(screen.getByRole('dialog')).getByText('Mira → Health')).toBeInTheDocument();

  expect(onChange).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Update' }));

  expect(onChange.mock.lastCall?.[0]).toContain('data-stat-value="health"');
  expect(onChange.mock.lastCall?.[0]).toContain('{{Mira.Health}}');
  expect(onChange.mock.lastCall?.[0]).not.toContain('aria-label');
  expect(onChange.mock.lastCall?.[0]).not.toContain('rich-text-variable-selected');
  expect(onChange.mock.lastCall?.[0]).not.toContain('data-rich-text-variable');
  expect(onChange.mock.lastCall?.[0]).not.toContain('trigger-link-delete');

  const removeVariable = await within(container).findByRole('button', {
    name: 'Remove variable Mira → Health',
  });
  expect(removeVariable).toHaveClass('rich-text-token-remove');
  expect(removeVariable).not.toHaveClass('trigger-link-delete');
  expect(removeVariable.closest('[data-stat-value]')).toHaveAttribute('contenteditable', 'false');
  await user.click(removeVariable);

  expect(onChange).toHaveBeenLastCalledWith('<p>Value: </p>');
  expect(container.querySelector('[data-stat-value]')).toBeNull();
});

it('projects variable token labels from stable ids after entity renames', async () => {
  const value =
    '<p>Value: <span contenteditable="false" data-stat-value="health">{{Mira.Health}}</span></p>';
  const { container, rerender } = render(
    <RichTextEditor
      value={value}
      onChange={vi.fn()}
      onBlur={vi.fn()}
      story={variableStoryFixture()}
    />,
  );

  expect(
    await within(container).findByRole('button', { name: 'Edit variable Mira → Health' }),
  ).toBeInTheDocument();

  const renamedStory = variableStoryFixture();
  requireValue(renamedStory.characters?.[0], 'first character').name = 'Alice';
  requireValue(renamedStory.statDefinitions?.[1], 'second stat definition').name = 'Force';
  rerender(
    <RichTextEditor value={value} onChange={vi.fn()} onBlur={vi.fn()} story={renamedStory} />,
  );

  expect(
    await within(container).findByRole('button', { name: 'Edit variable Alice → Force' }),
  ).toBeInTheDocument();
  expect(container.querySelector('[data-stat-value]')).toHaveTextContent('Alice → Force');
  expect(container.querySelector('[data-stat-value]')).not.toHaveTextContent('{{');
});

it('exposes variable references as draggable nodes with separate edit controls', async () => {
  const onChange = vi.fn();
  const { container } = render(
    <RichTextEditor
      value={
        '<p>Before <span contenteditable="false" data-stat-value="score">{{story.Score}}</span> after.</p>'
      }
      onChange={onChange}
      onBlur={vi.fn()}
      story={variableStoryFixture()}
    />,
  );
  const editor = within(container).getByRole('textbox', { name: 'Content' });
  const token = await within(container).findByRole('button', {
    name: 'Edit variable Story → Score',
  });
  const marker = requireValue(token.closest<HTMLElement>('[data-stat-value]'), 'stat token marker');
  expect(token).toHaveAttribute('draggable', 'true');
  expect(marker.closest('[draggable="true"]')).not.toBeNull();
  expect(editor.innerHTML).toContain('rich-text-token-edit');
  expect(editor.innerHTML).toContain('rich-text-token-remove');
  expect(onChange).not.toHaveBeenCalled();
});

it('edits, reprojects, and removes an interaction link token', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn<(value: string) => void>();
  const { container, rerender } = render(
    <RichTextEditor
      value={
        '<p><span contenteditable="false" data-interaction-link-target="next">Continue</span></p>'
      }
      onChange={onChange}
      onBlur={vi.fn()}
      interactionLinkTargets={[
        { id: 'next', title: 'Next scene' },
        { id: 'ending', title: 'Ending' },
      ]}
    />,
  );

  const token = await within(container).findByRole('button', {
    name: 'Edit link Continue to Next scene',
  });
  expect(token).toHaveTextContent('🔗 Continue | Next scene');
  expect(token).toHaveAttribute('draggable', 'true');
  await user.click(token);
  expect(screen.getByRole('dialog', { name: 'Edit interaction link' })).toBeInTheDocument();
  expect(screen.getByLabelText('Text to display')).toHaveValue('Continue');
  expect(screen.getByLabelText('Target interaction')).toHaveValue('next');

  await updateInteractionLink(user);

  expect(onChange.mock.lastCall?.[0]).toContain('data-interaction-link-target="ending"');
  expect(onChange.mock.lastCall?.[0]).toContain('>Finish</span>');
  expect(onChange.mock.lastCall?.[0]).not.toContain('data-rich-text-interaction-link');

  rerender(
    <RichTextEditor
      value={requireValue(onChange.mock.lastCall, 'last onChange call')[0]}
      onChange={onChange}
      onBlur={vi.fn()}
      interactionLinkTargets={[
        { id: 'next', title: 'Next scene' },
        { id: 'ending', title: 'Final chapter' },
      ]}
    />,
  );
  expect(
    await within(container).findByRole('button', { name: 'Edit link Finish to Final chapter' }),
  ).toHaveTextContent('🔗 Finish | Final chapter');

  await user.click(
    await within(container).findByRole('button', {
      name: 'Remove link Finish to Final chapter',
    }),
  );
  expect(onChange).toHaveBeenLastCalledWith('<p></p>');
});
