import { useState } from 'react';
import { ContextMenu, ContextMenuAction as BaseContextMenuAction } from './ContextMenu';
import { useTranslation } from 'react-i18next';
import { CanvasActionIcon, type CanvasActionIconName } from './StoryCanvasToolbar';

interface StoryCanvasContextMenuProps {
  position: { x: number; y: number };
  targetKind: 'canvas' | 'interaction' | 'trigger' | 'graphDecoration';
  canEdit: boolean;
  canComment: boolean;
  canOrganize: boolean;
  organizeSelectionCount: number;
  onCreateInteraction?: () => void;
  onAddComment?: () => void;
  onAddFrame?: () => void;
  onAddText?: () => void;
  onAddChild?: () => void;
  onDelete?: () => void;
  onOrganizeAll?: () => void;
  onOrganizeSelection?: () => void;
  onOrganizeTarget?: () => void;
  onClose: () => void;
}

const menuWidth = 220;
const menuHeight = 240;
const viewportMargin = 8;

function runMenuAction(action: () => void, onClose: () => void) {
  onClose();
  action();
}

function menuPosition(position: StoryCanvasContextMenuProps['position']) {
  const left = Math.max(
    viewportMargin,
    Math.min(position.x, window.innerWidth - menuWidth - viewportMargin),
  );
  const top = Math.max(
    viewportMargin,
    Math.min(position.y, window.innerHeight - menuHeight - viewportMargin),
  );
  return {
    position: { x: left, y: top },
    submenuOpensLeft: left + menuWidth * 2 + viewportMargin > window.innerWidth,
  };
}

type ContextMenuActionProps = Omit<StoryCanvasContextMenuProps, 'position' | 'onClose'> & {
  run: (action: () => void) => void;
};

type ContextMenuItemsProps = ContextMenuActionProps & {
  organizeOpen: boolean;
  setOrganizeOpen: (open: boolean) => void;
  toggleOrganizeOpen: () => void;
  submenuOpensLeft: boolean;
};

function CanvasCreationActions({
  canEdit,
  targetKind,
  onCreateInteraction,
  onAddFrame,
  onAddText,
  run,
}: ContextMenuActionProps) {
  const { t } = useTranslation();
  return (
    <>
      {targetKind === 'canvas' && canEdit && onCreateInteraction ? (
        <ContextMenuAction
          icon="root"
          label={t('editor.contextMenu.addInteraction')}
          onClick={() => {
            run(onCreateInteraction);
          }}
        />
      ) : null}
      {targetKind === 'canvas' && canEdit && onAddFrame ? (
        <ContextMenuAction
          icon="frame"
          label={t('decoration.addFrame')}
          onClick={() => {
            run(onAddFrame);
          }}
        />
      ) : null}
      {targetKind === 'canvas' && canEdit && onAddText ? (
        <ContextMenuAction
          icon="text"
          label={t('decoration.addText')}
          onClick={() => {
            run(onAddText);
          }}
        />
      ) : null}
    </>
  );
}

function CommentAction({ targetKind, canComment, onAddComment, run }: ContextMenuActionProps) {
  const { t } = useTranslation();
  if (targetKind === 'graphDecoration' || !canComment || !onAddComment) {
    return null;
  }
  return (
    <ContextMenuAction
      icon="postIt"
      label={t('editor.contextMenu.addComment')}
      onClick={() => {
        run(onAddComment);
      }}
    />
  );
}

function ChildInteractionAction({ targetKind, canEdit, onAddChild, run }: ContextMenuActionProps) {
  const { t } = useTranslation();
  if (targetKind !== 'interaction' || !canEdit || !onAddChild) {
    return null;
  }
  return (
    <ContextMenuAction
      icon="child"
      label={t('editor.contextMenu.addChild')}
      onClick={() => {
        run(onAddChild);
      }}
    />
  );
}

function TargetOrganizationAction({
  canEdit,
  canOrganize,
  targetKind,
  onOrganizeTarget,
  run,
}: ContextMenuActionProps) {
  const { t } = useTranslation();
  if ((targetKind !== 'interaction' && targetKind !== 'trigger') || !canEdit || !onOrganizeTarget) {
    return null;
  }
  return (
    <ContextMenuAction
      icon="organize"
      label={t('editor.contextMenu.organizeTarget')}
      disabled={!canOrganize}
      onClick={() => {
        run(onOrganizeTarget);
      }}
    />
  );
}

type CanvasOrganizationSubmenuProps = Pick<
  ContextMenuActionProps,
  'canOrganize' | 'organizeSelectionCount' | 'onOrganizeAll' | 'onOrganizeSelection' | 'run'
> & {
  organizeOpen: boolean;
  submenuOpensLeft: boolean;
};

function CanvasOrganizationSubmenu({
  canOrganize,
  organizeOpen,
  organizeSelectionCount,
  onOrganizeAll,
  onOrganizeSelection,
  submenuOpensLeft,
  run,
}: CanvasOrganizationSubmenuProps) {
  const { t } = useTranslation();
  if (!organizeOpen || !canOrganize || !onOrganizeAll || !onOrganizeSelection) {
    return null;
  }
  return (
    <div
      className={`canvas-context-submenu ${submenuOpensLeft ? 'opens-left' : ''}`}
      role="menu"
      aria-label={t('editor.contextMenu.organize')}
    >
      <ContextMenuAction
        label={t('editor.contextMenu.organizeAll')}
        onClick={() => {
          run(onOrganizeAll);
        }}
      />
      <ContextMenuAction
        label={t('editor.contextMenu.organizeSelection')}
        disabled={organizeSelectionCount === 0}
        onClick={() => {
          run(onOrganizeSelection);
        }}
      />
    </div>
  );
}

type CanvasOrganizationActionProps = Pick<
  ContextMenuActionProps,
  | 'targetKind'
  | 'canEdit'
  | 'canOrganize'
  | 'organizeSelectionCount'
  | 'onOrganizeAll'
  | 'onOrganizeSelection'
  | 'run'
> & {
  organizeOpen: boolean;
  setOrganizeOpen: (open: boolean) => void;
  toggleOrganizeOpen: () => void;
  submenuOpensLeft: boolean;
};

function CanvasOrganizationAction({
  canEdit,
  canOrganize,
  targetKind,
  organizeOpen,
  organizeSelectionCount,
  onOrganizeAll,
  onOrganizeSelection,
  setOrganizeOpen,
  toggleOrganizeOpen,
  submenuOpensLeft,
  run,
}: CanvasOrganizationActionProps) {
  const { t } = useTranslation();
  if (targetKind !== 'canvas' || !canEdit || !onOrganizeAll || !onOrganizeSelection) {
    return null;
  }
  return (
    <div className="canvas-context-submenu-trigger">
      <ContextMenuAction
        icon="organize"
        label={t('editor.contextMenu.organize')}
        disabled={!canOrganize}
        suffix={<span aria-hidden="true">›</span>}
        ariaExpanded={organizeOpen}
        ariaHasPopup="menu"
        onClick={toggleOrganizeOpen}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') {
            event.preventDefault();
            setOrganizeOpen(true);
          }
        }}
      />
      <CanvasOrganizationSubmenu
        canOrganize={canOrganize}
        organizeOpen={organizeOpen}
        organizeSelectionCount={organizeSelectionCount}
        onOrganizeAll={onOrganizeAll}
        onOrganizeSelection={onOrganizeSelection}
        run={run}
        submenuOpensLeft={submenuOpensLeft}
      />
    </div>
  );
}

function DeleteContextAction({
  targetKind,
  canEdit,
  onDelete,
  run,
}: ContextMenuActionProps) {
  const { t } = useTranslation();
  if (targetKind === 'canvas' || !canEdit || !onDelete) {
    return null;
  }
  return (
    <ContextMenuAction
      icon="delete"
      label={t(`editor.contextMenu.delete.${targetKind}`)}
      danger
      onClick={() => {
        run(onDelete);
      }}
    />
  );
}

function ContextMenuItems({
  ...props
}: ContextMenuItemsProps) {
  return (
    <>
      <CanvasCreationActions {...props} />
      <CommentAction {...props} />
      <ChildInteractionAction {...props} />
      <TargetOrganizationAction {...props} />
      <CanvasOrganizationAction {...props} />
      <DeleteContextAction {...props} />
    </>
  );
}

export function StoryCanvasContextMenu(props: StoryCanvasContextMenuProps) {
  const { t } = useTranslation();
  const [organizeOpen, setOrganizeOpen] = useState(false);
  const { position, submenuOpensLeft } = menuPosition(props.position);
  const run = (action: () => void) => {
    runMenuAction(action, props.onClose);
  };
  const toggleOrganizeOpen = () => {
    setOrganizeOpen((open) => !open);
  };
  const label = t(
    props.targetKind === 'canvas' ? 'editor.contextMenu.label' : 'editor.contextMenu.elementLabel',
  );
  return (
    <ContextMenu position={position} onClose={props.onClose} label={label}>
      <ContextMenuItems
        {...props}
        organizeOpen={organizeOpen}
        setOrganizeOpen={setOrganizeOpen}
        toggleOrganizeOpen={toggleOrganizeOpen}
        submenuOpensLeft={submenuOpensLeft}
        run={run}
      />
    </ContextMenu>
  );
}

function ContextMenuAction({
  icon,
  ...props
}: Omit<Parameters<typeof BaseContextMenuAction>[0], 'icon'> & { icon?: CanvasActionIconName }) {
  return (
    <BaseContextMenuAction {...props} icon={icon ? <CanvasActionIcon name={icon} /> : undefined} />
  );
}
