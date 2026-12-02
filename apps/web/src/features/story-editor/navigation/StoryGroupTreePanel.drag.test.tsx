import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import type * as DndKit from '@dnd-kit/core';
import { afterEach, expect, it, vi } from 'vitest';
import type { Story } from '@paralleax/shared';
import { StoryGroupTreePanel } from './StoryGroupTreePanel';

const captured = vi.hoisted(() => ({
  props: undefined as ComponentProps<typeof DndKit.DndContext> | undefined,
}));

vi.mock('@dnd-kit/core', async (importOriginal) => {
  const module = await importOriginal<typeof DndKit>();
  return {
    ...module,
    DndContext: (props: ComponentProps<typeof module.DndContext>) => {
      captured.props = props;
      return <module.DndContext {...props} />;
    },
  };
});

afterEach(cleanup);

function setup() {
  const story: Story = {
    id: 'story',
    title: 'Story',
    createdAt: '2026-10-21',
    updatedAt: '2026-10-21',
    interactions: [
      { id: 'scene', title: 'Scene', body: '', triggers: [], position: { x: 0, y: 0 } },
    ],
    groups: [
      { id: 'parent', title: 'Parent', interactionIds: ['scene'] },
      { id: 'child', title: 'Child', parentGroupId: 'parent', interactionIds: [] },
      { id: 'other', title: 'Other', interactionIds: [] },
    ],
  };
  const onUpdate = vi.fn().mockResolvedValue(true);
  const onSelect = vi.fn();
  const onFocus = vi.fn();
  render(
    <StoryGroupTreePanel
      story={story}
      searchQuery=""
      matchingInteractionIds={[]}
      open
      onToggle={vi.fn()}
      onAdd={vi.fn()}
      selectionIds={[]}
      readOnly={false}
      selectedInteractionId={undefined}
      onSelect={onSelect}
      onSelectInteraction={vi.fn()}
      onFocus={onFocus}
      onSelectInteractions={vi.fn()}
      onEditingChange={vi.fn()}
      onCreate={vi.fn()}
      onDelete={vi.fn()}
      onUpdate={onUpdate}
    />,
  );
  return { onUpdate, onSelect, onFocus };
}

function active(id: string): DndKit.Active {
  return {
    id,
    data: { current: {} },
    rect: { current: { initial: null, translated: null } },
  };
}

function over(id: string, position: 'inside' | 'root' = 'inside'): DndKit.Over {
  return {
    id,
    rect: new DOMRect(0, 0, 100, 100),
    disabled: false,
    data: { current: { groupId: id, position } },
  };
}

function dragEvent(overTarget: DndKit.Over | null): DndKit.DragEndEvent {
  return {
    activatorEvent: new Event('pointerdown'),
    active: active('child'),
    collisions: null,
    delta: { x: 0, y: 0 },
    over: overTarget,
  };
}

function drag(groupId: string, position: 'inside' | 'root' = 'inside') {
  return dragEvent(over(groupId, position));
}

function rootDrop() {
  return drag('', 'root');
}

function dragStartEvent(): DndKit.DragStartEvent {
  return { active: active('child'), activatorEvent: new Event('pointerdown') };
}

async function verifyRejectedDrag(
  user: ReturnType<typeof userEvent.setup>,
  onUpdate: ReturnType<typeof setup>['onUpdate'],
) {
  onUpdate.mockRejectedValueOnce(new Error('offline'));
  await act(async () => captured.props?.onDragEnd?.(rootDrop()));
  expect(screen.getByText(/Group could not be saved/)).toBeVisible();
  expect(screen.getByRole('treeitem', { name: /Parent/ })).toBeVisible();
}

async function verifyContextActions(
  user: ReturnType<typeof userEvent.setup>,
  onUpdate: ReturnType<typeof setup>['onUpdate'],
  onFocus: ReturnType<typeof setup>['onFocus'],
) {
  await user.click(screen.getByRole('button', { name: 'Actions for Parent' }));
  await user.click(screen.getByRole('menuitem', { name: 'Center on group' }));
  expect(onFocus).toHaveBeenCalledWith(['scene']);
  await user.click(screen.getByRole('button', { name: 'Expand or collapse Parent' }));
  await verifyMoveMenuActions(user, onUpdate);
}

async function verifyMoveMenuActions(
  user: ReturnType<typeof userEvent.setup>,
  onUpdate: ReturnType<typeof setup>['onUpdate'],
) {
  for (const [title, action, patch] of [
    ['Parent', 'Move down', { parentGroupId: null, beforeGroupId: null }],
    ['Other', 'Move up', { parentGroupId: null, beforeGroupId: 'parent' }],
    ['Other', 'Move into previous group', { parentGroupId: 'parent', beforeGroupId: null }],
    ['Child', 'Move to parent level', { parentGroupId: null, beforeGroupId: 'other' }],
    ['Child', 'Move to root', { parentGroupId: null, beforeGroupId: null }],
  ] as const) {
    await user.click(screen.getByRole('button', { name: `Actions for ${title}` }));
    await user.click(screen.getByRole('menuitem', { name: action }));
    expect(onUpdate).toHaveBeenLastCalledWith(title.toLowerCase(), patch);
  }
}

it('offers equivalent context actions and reports a rejected move without losing the tree', async () => {
  const { onUpdate, onFocus } = setup();
  const user = userEvent.setup();
  await verifyRejectedDrag(user, onUpdate);
  await verifyContextActions(user, onUpdate, onFocus);
});
it('previews a move and persists nesting, sibling placement and a return to the root', async () => {
  const { onUpdate } = setup();
  const panel = screen.getByRole('region', { name: 'Groups' });
  for (const [y, beforeGroupId, parentGroupId] of [
    [50, null, 'other'],
    [10, 'other', null],
    [90, null, null],
  ] as const) {
    act(() => captured.props?.onDragStart?.(dragStartEvent()));
    fireEvent(panel, new MouseEvent('pointermove', { bubbles: true, clientY: y }));
    const event = drag('other');
    act(() => captured.props?.onDragOver?.(event));
    act(() => captured.props?.onDragOver?.(event));
    await act(async () => captured.props?.onDragEnd?.(event));
    expect(onUpdate).toHaveBeenLastCalledWith('child', { parentGroupId, beforeGroupId });
  }
  act(() => captured.props?.onDragStart?.(dragStartEvent()));
  await act(async () => captured.props?.onDragEnd?.(rootDrop()));
  expect(onUpdate).toHaveBeenLastCalledWith('child', {
    parentGroupId: null,
    beforeGroupId: null,
  });
});

it('cancels a gesture and ignores drops without a valid destination', async () => {
  const { onUpdate } = setup();
  act(() => captured.props?.onDragStart?.(dragStartEvent()));
  expect(document.querySelector('.story-group-root-drop')).toBeInTheDocument();
  act(() => captured.props?.onDragCancel?.(dragEvent(null)));
  expect(document.querySelector('.story-group-root-drop')).toHaveAttribute('aria-hidden', 'true');
  const outside = dragEvent(null);
  await act(async () => captured.props?.onDragEnd?.(outside));
  await act(async () => captured.props?.onDragEnd?.(drag('child')));
  expect(onUpdate).not.toHaveBeenCalled();
  const announcements = captured.props?.accessibility?.announcements;
  if (announcements === undefined) {
    throw new Error('Expected drag announcements to be configured');
  }
  expect(announcements.onDragStart(dragStartEvent())).toBeTruthy();
  expect(announcements.onDragOver({ ...dragEvent(null), over: null })).toBeUndefined();
  expect(
    announcements.onDragOver({ ...dragEvent(over('other')), over: over('other') }),
  ).toBeTruthy();
  expect(announcements.onDragEnd(dragEvent(null))).toBeTruthy();
  expect(announcements.onDragCancel(dragEvent(null))).toBeTruthy();
});

it('recovers the last hovered group when the drag end has no collision target', async () => {
  const { onUpdate } = setup();
  const panel = screen.getByRole('region', { name: 'Groups' });
  const other = screen.getByRole('treeitem', { name: /Other/ });
  vi.spyOn(other, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
  const end = dragEvent(null);

  act(() => {
    captured.props?.onDragOver?.({ ...drag('other'), over: over('other') });
    fireEvent.pointerMove(panel, { clientX: 50, clientY: 50 });
  });
  await act(async () => captured.props?.onDragEnd?.(end));

  expect(onUpdate).toHaveBeenLastCalledWith('child', {
    parentGroupId: 'other',
    beforeGroupId: null,
  });
});

it('navigates visible rows, expands children and selects with the keyboard', async () => {
  const { onSelect } = setup();
  const user = userEvent.setup();
  screen.getByRole('tree', { name: 'Groups' }).focus();
  await user.keyboard('{Home}{ArrowRight}{ArrowRight}');
  expect(screen.getByRole('treeitem', { name: /Child/ })).toHaveFocus();
  await user.keyboard('{ArrowLeft}');
  expect(screen.getByRole('treeitem', { name: /Parent/ })).toHaveFocus();
  await user.keyboard('{ArrowLeft}{End}{Enter}');
  expect(onSelect).toHaveBeenLastCalledWith('other');
  await user.keyboard('{Home}{ArrowDown}{ArrowUp} ');
  expect(onSelect).toHaveBeenLastCalledWith('parent');
});
