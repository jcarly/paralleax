import { requireValue } from '../test/assertions';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as XYFlow from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { TriggerNode, type TriggerNodeData } from './TriggerNode';

vi.mock('@xyflow/react', async (importOriginal) => {
  const actual = await importOriginal<typeof XYFlow>();
  return {
    ...actual,
    Handle: ({ id }: { id?: string }) => <span data-handle-id={id} />,
  };
});

describe('TriggerNode', () => {
  afterEach(cleanup);

  it('opens the trigger discussion associated with its comment badge', () => {
    const onSelectTrigger = vi.fn();
    const onOpenComments = vi.fn();
    const data: TriggerNodeData = {
      interactionId: 'interaction-1',
      triggerId: 'trigger-1',
      triggerIds: ['trigger-1'],
      conditionCount: 2,
      conditionSummary: '"Start" has been visited AND Owns "Key"',
      inputCount: 1,
      orGroupCount: 1,
      selected: true,
      commentCount: 3,
      commentTargetId: 'comment-target-1',
      onSelectTrigger,
      onOpenComments,
    };
    const props = triggerNodeProps(data);

    const { container, rerender } = render(<TriggerNode {...props} />);
    expect(screen.getByTestId('flow-trigger-interaction-1-trigger-1')).toHaveAttribute(
      'title',
      '1 input, "Start" has been visited AND Owns "Key", 1 trigger variant',
    );
    fireEvent.click(screen.getByTestId('flow-trigger-interaction-1-trigger-1'));
    fireEvent.click(
      requireValue(container.querySelector('.trigger-comment-badge'), 'trigger comment badge'),
    );

    expect(onSelectTrigger).toHaveBeenCalledWith('interaction-1', 'trigger-1');
    expect(onOpenComments).toHaveBeenCalledWith('trigger', 'comment-target-1');

    rerender(<TriggerNode {...props} data={{ ...data, conditionSummary: '', commentCount: 0 }} />);
    const triggerButton = screen.getByTestId('flow-trigger-interaction-1-trigger-1');
    expect(triggerButton.getAttribute('aria-label')?.endsWith(', ')).toBe(false);
    expect(container.querySelector('.trigger-comment-badge')).not.toBeInTheDocument();

    rerender(<TriggerNode {...props} data={{ ...data, commentCount: Number.NaN }} />);
    expect(container.querySelector('.trigger-comment-badge')).not.toBeInTheDocument();
  });
});

function triggerNodeProps(data: TriggerNodeData): NodeProps<Node<TriggerNodeData, 'trigger'>> {
  return {
    id: 'trigger-1',
    type: 'trigger',
    data,
    selected: true,
    dragging: false,
    zIndex: 0,
    selectable: true,
    deletable: true,
    draggable: true,
    isConnectable: true,
    positionAbsoluteX: 0,
    positionAbsoluteY: 0,
  };
}
