import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RichTextContent } from './RichTextContent';
import { RichTextEditor } from '../features/rich-text/RichTextEditor';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'caretRangeFromPoint');
  Reflect.deleteProperty(document, 'elementFromPoint');
  Reflect.deleteProperty(Range.prototype, 'getClientRects');
  Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect');
});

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
it('edits rich HTML and offers image, GIF, and video insertion', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const onBlur = vi.fn();
  vi.spyOn(window, 'prompt')
    .mockReturnValueOnce('https://media.example/scene.gif')
    .mockReturnValueOnce('https://www.youtube.com/watch?v=video-1');

  render(<RichTextEditor value="<p></p>" onChange={onChange} onBlur={onBlur} />);

  const editor = screen.getByRole('textbox', { name: 'Content' });
  await user.click(editor);
  await user.type(editor, 'Opening');
  await user.keyboard('{Control>}a{/Control}');
  await user.click(screen.getByRole('button', { name: 'Bold' }));
  expect(editor.innerHTML).toBe('<p><strong>Opening</strong></p>');
  expect(onChange).toHaveBeenLastCalledWith('<p><strong>Opening</strong></p>');

  const addImageButton = screen.getByRole('button', { name: /Add image or GIF/ });
  expect(addImageButton).toHaveAccessibleName('Add image or GIF');
  await user.click(addImageButton);
  expect(editor.querySelector('img[src]')).toHaveAttribute(
    'src',
    'https://media.example/scene.gif',
  );

  await user.click(screen.getByRole('button', { name: 'Add video' }));
  expect(editor.querySelector('iframe')).toHaveAttribute(
    'src',
    'https://www.youtube-nocookie.com/embed/video-1',
  );
  fireEvent.blur(editor);
  expect(onBlur).toHaveBeenLastCalledWith(onChange.mock.lastCall?.[0]);
});

it.each([null, '', '   '])('ignores an empty or cancelled media URL: %s', async (url) => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  vi.spyOn(window, 'prompt').mockReturnValue(url);
  render(<RichTextEditor value="<p>Body</p>" onChange={onChange} onBlur={vi.fn()} />);

  await user.click(screen.getByRole('button', { name: /Add image or GIF/ }));
  await user.click(screen.getByRole('button', { name: 'Add video' }));

  expect(screen.getByRole('textbox', { name: 'Content' }).innerHTML).toBe('<p>Body</p>');
  expect(onChange).not.toHaveBeenCalled();
});

it('omits empty optional video attributes when publishing HTML', () => {
  const onBlur = vi.fn();
  render(
    <RichTextEditor
      value={'<video src="" poster=""></video>'}
      onChange={vi.fn()}
      onBlur={onBlur}
    />,
  );

  fireEvent.blur(screen.getByRole('textbox', { name: 'Content' }));
  expect(onBlur).toHaveBeenCalledWith(expect.stringContaining('<video'));
  expect(onBlur).toHaveBeenCalledWith(expect.not.stringContaining('src='));
  expect(onBlur).toHaveBeenCalledWith(expect.not.stringContaining('poster='));
});

it('places the toolbar after the text so revealing it does not move the text', () => {
  render(<RichTextEditor value="<p>Body</p>" onChange={vi.fn()} onBlur={vi.fn()} />);

  const text = screen.getByRole('textbox', { name: 'Content' });
  const bold = screen.getByRole('button', { name: 'Bold' });
  expect(text.compareDocumentPosition(bold) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('makes the toolbar a single Tab stop navigated with arrow keys', async () => {
  const user = userEvent.setup();
  render(<RichTextEditor value="<p>Body</p>" onChange={vi.fn()} onBlur={vi.fn()} />);
  const toolbar = screen.getByRole('toolbar', { name: 'Content formatting' });
  const buttons = within(toolbar)
    .getAllByRole('button')
    .filter((button) => !button.hasAttribute('disabled'));

  expect(buttons.filter((button) => button.tabIndex === 0)).toHaveLength(1);
  await user.click(screen.getByRole('textbox', { name: 'Content' }));
  await user.tab();
  expect(buttons[0]).toHaveFocus();
  await user.keyboard('{ArrowRight}');
  expect(buttons[1]).toHaveFocus();
  await user.keyboard('{End}');
  expect(buttons.at(-1)).toHaveFocus();
  await user.keyboard('{ArrowRight}');
  expect(buttons[0]).toHaveFocus();
  await user.keyboard('{ArrowLeft}');
  expect(buttons.at(-1)).toHaveFocus();
  await user.tab();
  expect(toolbar.contains(document.activeElement)).toBe(false);
});

it('removes scripts, event handlers, and unsafe URLs when rendering', () => {
  const { container } = render(
    <RichTextContent
      html={
        '<p>Hello</p><img src="javascript:alert(1)" onerror="alert(1)">' +
        '<iframe src="https://evil.example/embed"></iframe><script>alert(1)</script>'
      }
    />,
  );

  expect(container).toHaveTextContent('Hello');
  expect(container.querySelector('script')).toBeNull();
  expect(container.querySelector('img')).not.toHaveAttribute('src');
  expect(container.querySelector('img')).not.toHaveAttribute('onerror');
  expect(container.querySelector('iframe')).toBeNull();
});

it('keeps unsupported authored markup visible and disables edits instead of saving a lossy parse', async () => {
  const onChange = vi.fn();
  const onBlur = vi.fn();
  const source = '<p>Keep this</p><script>alert(1)</script>';
  const { container } = render(
    <RichTextEditor value={source} onChange={onChange} onBlur={onBlur} />,
  );

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'This content cannot be edited without losing supported markup.',
  );
  expect(container.querySelector('.ProseMirror')).toHaveAttribute('contenteditable', 'false');
  expect(container.querySelector('pre')).toHaveTextContent(source);
  expect(onChange).not.toHaveBeenCalled();
  expect(onBlur).not.toHaveBeenCalled();
});

it('warns before the authored HTML limit and reports content over the limit', async () => {
  const { container, rerender } = render(
    <RichTextEditor
      value="<p>123456789012</p>"
      onChange={vi.fn()}
      onBlur={vi.fn()}
      maxLength={20}
    />,
  );

  expect(within(container).getByRole('status', { name: 'Content length' })).toHaveTextContent(
    '1 character remaining.',
  );
  expect(within(container).getByRole('status', { name: 'Content length' })).toHaveClass('warning');

  rerender(
    <RichTextEditor
      value="<p>123456789012345</p>"
      onChange={vi.fn()}
      onBlur={vi.fn()}
      maxLength={20}
    />,
  );
  await waitFor(() => {
    expect(within(container).getByRole('status', { name: 'Content length' })).toHaveTextContent(
      '2 characters over limit. This content cannot be saved.',
    );
  });
  expect(within(container).getByRole('status', { name: 'Content length' })).toHaveClass('error');
});

it('commits the source content before following a conditional interaction link', () => {
  const events: string[] = [];
  const onBlur = vi.fn(() => events.push('blur'));
  const onConditionalTargetClick = vi.fn(() => events.push('navigate'));
  const { container } = render(
    <RichTextEditor
      value={
        '<div data-conditional-text-target="next"><button data-conditional-text-link="next">Next</button><p>Source-only clue</p></div>'
      }
      onChange={vi.fn()}
      onBlur={onBlur}
      onConditionalTargetClick={onConditionalTargetClick}
    />,
  );

  within(container).getByRole('textbox', { name: 'Content' }).focus();
  fireEvent.click(within(container).getByRole('button', { name: 'Next' }));

  expect(onBlur).toHaveBeenCalledWith(expect.stringContaining('Source-only clue'));
  expect(onConditionalTargetClick).toHaveBeenCalledWith('next');
  expect(events).toEqual(['blur', 'navigate']);
});

it('hides conditional text in reading and explains unavailable simulation text', () => {
  const html =
    '<div data-conditional-text-target="next"><button data-conditional-text-link="next">Next</button><p>Clue</p></div>';
  const { rerender } = render(
    <RichTextContent
      html={html}
      conditionalTextState={{
        next: { visible: false, available: false, reason: 'Condition failed.' },
      }}
    />,
  );
  expect(screen.queryByText('Clue')).not.toBeInTheDocument();

  rerender(
    <RichTextContent
      html={html}
      conditionalTextState={{
        next: { visible: true, available: false, reason: 'Condition failed.' },
      }}
    />,
  );
  expect(screen.getByText('Clue').closest('.conditional-text')).toHaveClass(
    'conditional-text-unavailable',
  );
  expect(screen.getByText('Condition failed.')).toBeInTheDocument();
});

it('projects structured conditional frames in reader and simulation modes', () => {
  const html = '<div data-conditional-text-block="clue"><p>Structured clue</p></div>';
  const { container, rerender } = render(
    <RichTextContent
      html={html}
      conditionalTextBlockState={{
        clue: { visible: false, available: false, reason: 'Condition failed.' },
      }}
    />,
  );
  expect(within(container).queryByText('Structured clue')).not.toBeInTheDocument();

  rerender(
    <RichTextContent
      html={html}
      conditionalTextBlockState={{
        clue: { visible: true, available: false, reason: 'Condition failed.' },
      }}
    />,
  );
  expect(within(container).getByText('Structured clue').closest('.conditional-text')).toHaveClass(
    'conditional-text-unavailable',
  );
  expect(within(container).getByText('Condition failed.')).toBeInTheDocument();
});

it('renders interaction links as reader controls without bypassing unavailable targets', async () => {
  const user = userEvent.setup();
  const onInteractionLinkClick = vi.fn();
  render(
    <RichTextContent
      html={
        '<p><span data-interaction-link-target="next">Continue</span> or ' +
        '<span data-interaction-link-target="hidden">Secret</span></p>'
      }
      conditionalTextState={{
        next: { visible: true, available: true },
        hidden: { visible: true, available: false, reason: 'Condition failed.' },
      }}
      onInteractionLinkClick={onInteractionLinkClick}
    />,
  );

  const availableLink = screen.getByRole('button', { name: 'Continue' });
  const unavailableLink = screen.getByRole('button', { name: 'Secret' });
  expect(unavailableLink).toBeDisabled();
  expect(unavailableLink).toHaveAttribute('title', 'Condition failed.');
  await user.click(unavailableLink);
  expect(onInteractionLinkClick).not.toHaveBeenCalled();
  await user.click(availableLink);
  expect(onInteractionLinkClick).toHaveBeenCalledWith('next');
});

it('keeps legacy conditional links navigable from the Reader projection', async () => {
  const user = userEvent.setup();
  const onInteractionLinkClick = vi.fn();
  const html =
    '<div data-conditional-text-target="next">' +
    '<button data-conditional-text-link="next">Next</button><p>Clue</p></div>';
  const { rerender } = render(
    <RichTextContent
      html={html}
      conditionalTextState={{ next: { visible: true, available: true } }}
      onInteractionLinkClick={onInteractionLinkClick}
    />,
  );

  await user.click(screen.getByRole('button', { name: 'Next' }));
  expect(onInteractionLinkClick).toHaveBeenCalledWith('next');

  rerender(
    <RichTextContent
      html={html}
      conditionalTextState={{
        next: { visible: true, available: false, reason: 'Condition failed.' },
      }}
      onInteractionLinkClick={onInteractionLinkClick}
    />,
  );
  const unavailableLink = screen.getByRole('button', { name: 'Next' });
  expect(unavailableLink).toBeDisabled();
  expect(unavailableLink).toHaveAttribute('title', 'Condition failed.');
  await user.click(unavailableLink);
  expect(onInteractionLinkClick).toHaveBeenCalledOnce();
});

it('renders inert typed-stat interpolation markers from replayed values', () => {
  const html =
    '<p>Score: <span data-stat-value="score"></span></p>' +
    '<p>Charge: <span data-stat-value="charge" data-stat-item="battery"></span></p>';
  render(
    <RichTextContent
      html={html}
      statValues={{ score: 7 }}
      itemStatValues={{ battery: { charge: 3 } }}
    />,
  );

  expect(
    screen.getByText(
      (_, element) => element?.tagName === 'P' && element.textContent === 'Score: 7',
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      (_, element) => element?.tagName === 'P' && element.textContent === 'Charge: 3',
    ),
  ).toBeInTheDocument();
});

it('hides unresolved author references without altering interpolated string values', () => {
  render(
    <RichTextContent
      html={
        '<p>Known: <span data-stat-value="message">{{Mira.Message}}</span></p>' +
        '<p>Unknown: {{Unknown.Message}}</p>' +
        '<p>Malformed: {{}}</p>'
      }
      statValues={{ message: 'Keep {{literal}}' }}
    />,
  );

  expect(
    screen.getByText(
      (_, element) => element?.tagName === 'P' && element.textContent === 'Known: Keep {{literal}}',
    ),
  ).toBeInTheDocument();
  expect(screen.getByText('Unknown:')).toBeInTheDocument();
  expect(screen.getByText('Malformed:')).toBeInTheDocument();
  expect(screen.queryByText(/Unknown\.Message/)).not.toBeInTheDocument();
});

it('keeps legacy plain-text interaction bodies editable', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<RichTextEditor value="Legacy plain text" onChange={onChange} onBlur={vi.fn()} />);

  const editor = screen.getByRole('textbox', { name: 'Content' });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await user.click(editor);
  await user.type(editor, '!');

  expect(editor).toHaveTextContent(/(?:!Legacy plain text|Legacy plain text!)/);
  expect(onChange).toHaveBeenCalledWith(
    expect.stringMatching(/<p>(?:!Legacy plain text|Legacy plain text!)<\/p>/),
  );
});
