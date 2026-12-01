import { useDraggable, useDroppable } from '@dnd-kit/core';
import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Group } from '@paralleax/shared';
import { EntityNameInput } from '../../../components/EntityNameInput';
import type { GroupDropTarget } from './groupTree';

export function GroupDropZone({ target }: { target: GroupDropTarget }) {
  const { setNodeRef } = useDroppable({
    id: `${target.groupId ?? 'root'}:${target.position}`,
    data: target,
  });
  return (
    <span
      ref={setNodeRef}
      className={`group-drop-zone group-drop-${target.position === 'root' ? 'root' : 'row'}`}
      aria-hidden="true"
    />
  );
}

type StoryGroupRowProps = {
  group: Group;
  depth: number;
  count: number;
  expanded: boolean;
  hasChildren: boolean;
  selected: boolean;
  editing: boolean;
  disabled: boolean;
  readOnly: boolean;
  dragging: boolean;
  drop?: GroupDropTarget;
  invalid: boolean;
  onToggle: () => void;
  onSelect: () => void;
  onFocus: () => void;
  onMenu: (position: { x: number; y: number }) => void;
  onRename: (title: string) => Promise<boolean>;
  onRenameComplete: (restoreFocus: boolean) => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
};

export function StoryGroupRow({ ...props }: StoryGroupRowProps) {
  const [draft, setDraft] = useState(props.group.title);
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: props.group.id,
    disabled: props.disabled || props.readOnly || props.editing,
  });
  return (
    <StoryGroupRowView
      props={props}
      draft={draft}
      setDraft={setDraft}
      setNodeRef={setNodeRef}
      listeners={listeners}
      isDragging={isDragging}
    />
  );
}

function StoryGroupRowView({
  props,
  draft,
  setDraft,
  setNodeRef,
  listeners,
  isDragging,
}: {
  props: StoryGroupRowProps;
  draft: string;
  setDraft: (draft: string) => void;
  setNodeRef: ReturnType<typeof useDraggable>['setNodeRef'];
  listeners: ReturnType<typeof useDraggable>['listeners'];
  isDragging: boolean;
}) {
  return (
    <div
      ref={setNodeRef}
      id={`story-group-${props.group.id}`}
      role="treeitem"
      aria-level={props.depth + 1}
      aria-selected={props.selected}
      aria-expanded={props.hasChildren ? props.expanded : undefined}
      tabIndex={props.selected ? 0 : -1}
      data-group-id={props.group.id}
      className={`story-group-row ${props.selected ? 'selected' : ''} ${isDragging ? 'dragging' : ''} ${props.drop ? `drop-${props.drop.position}` : ''} ${props.invalid ? 'drop-invalid' : ''}`}
      style={{ paddingLeft: `${props.depth * 16}px` }}
      onKeyDown={props.onKeyDown}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        props.onMenu({ x: event.clientX, y: event.clientY });
      }}
    >
      <GroupRowToggle props={props} />
      <GroupRowTitle props={props} draft={draft} setDraft={setDraft} listeners={listeners} />
      <small className="story-group-count" aria-hidden="true">
        {props.count}
      </small>
      <GroupRowActions props={props} />
      {props.dragging ? (
        <div className="group-drop-zones">
          <GroupDropZone target={{ groupId: props.group.id, position: 'inside' }} />
        </div>
      ) : null}
    </div>
  );
}

function GroupRowToggle({ props }: { props: StoryGroupRowProps }) {
  const { t } = useTranslation();
  return (
    <>
      <button
        type="button"
        className="ghost story-group-toggle"
        tabIndex={-1}
        aria-label={t('editor.groups.toggle', { title: props.group.title })}
        aria-expanded={props.expanded}
        onClick={props.onToggle}
        disabled={!props.hasChildren}
      >
        <span aria-hidden="true">{props.hasChildren ? (props.expanded ? '▾' : '▸') : ''}</span>
      </button>
      <span className="story-group-folder" aria-hidden="true">
        <svg
          viewBox="0 0 20 20"
          width="16"
          height="16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        >
          <path d="M2 5a1 1 0 0 1 1-1h5l2 2h7a1 1 0 0 1 1 1v9H2Z" />
        </svg>
      </span>
    </>
  );
}

function GroupRowTitle({
  props,
  draft,
  setDraft,
  listeners,
}: {
  props: StoryGroupRowProps;
  draft: string;
  setDraft: (draft: string) => void;
  listeners: ReturnType<typeof useDraggable>['listeners'];
}) {
  const { t } = useTranslation();
  if (props.editing) {
    return (
      <EntityNameInput
        focusOnMount
        aria-label={t('editor.graphSelection.groupTitle')}
        maxLength={200}
        value={draft}
        onChange={setDraft}
        onCommit={props.onRename}
        onComplete={props.onRenameComplete}
        onFocus={(event) => {
          event.target.select();
        }}
      />
    );
  }
  return (
    <button
      {...listeners}
      type="button"
      className="ghost story-group-name"
      tabIndex={-1}
      aria-label={`${props.group.title} ${t('editor.groups.count', { count: props.count })}`}
      aria-pressed={props.selected}
      onClick={props.onSelect}
      onDoubleClick={props.onFocus}
      title={props.group.title}
    >
      <strong>{props.group.title}</strong>
    </button>
  );
}

function GroupRowActions({ props }: { props: StoryGroupRowProps }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="ghost story-group-actions"
      aria-label={t('editor.groups.actions', { title: props.group.title })}
      aria-haspopup="menu"
      disabled={props.disabled}
      onClick={(event) => {
        const bounds = event.currentTarget.getBoundingClientRect();
        props.onMenu({ x: bounds.left, y: bounds.bottom });
      }}
    >
      ⋯
    </button>
  );
}
