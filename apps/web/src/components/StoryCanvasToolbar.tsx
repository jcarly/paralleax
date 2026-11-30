import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type CanvasActionIconName =
  | 'sidebar'
  | 'undo'
  | 'redo'
  | 'history'
  | 'root'
  | 'child'
  | 'frame'
  | 'text'
  | 'organize'
  | 'postIt'
  | 'delete'
  | 'comments'
  | 'play'
  | 'playFromInteraction'
  | 'syncSaved'
  | 'syncSaving'
  | 'syncOffline'
  | 'syncError';

interface StoryCanvasToolbarProps {
  contextPanelOpen: boolean;
  onToggleContextPanel: () => void;
  canEdit: boolean;
  canComment: boolean;
  canOrganize: boolean;
  organizeSelectionCount: number;
  placingComment: boolean;
  canUndo: boolean;
  canRedo: boolean;
  historyBusy: boolean;
  historyOpen: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onToggleHistory: () => void;
  onCreateRoot: () => void;
  onAddFrame: () => void;
  onAddText: () => void;
  onOrganize: () => void;
  onToggleCommentPlacement: () => void;
}

export function StoryCanvasToolbar(props: StoryCanvasToolbarProps) {
  return <CanvasToolbarContents {...props} />;
}

function CanvasToolbarContents(props: StoryCanvasToolbarProps) {
  const { t } = useTranslation();
  return (
    <div className="canvas-tools" role="toolbar" aria-label={t('editor.canvasTools')}>
      <CanvasPanelToggle
        contextPanelOpen={props.contextPanelOpen}
        onToggleContextPanel={props.onToggleContextPanel}
      />
      {props.canEdit && <CanvasEditActions props={props} />}
      {!props.canEdit && props.canComment && <CanvasCommentAction props={props} />}
    </div>
  );
}

function CanvasPanelToggle({
  contextPanelOpen,
  onToggleContextPanel,
}: Pick<StoryCanvasToolbarProps, 'contextPanelOpen' | 'onToggleContextPanel'>) {
  const { t } = useTranslation();
  return (
    <CanvasToolButton
      label={t(contextPanelOpen ? 'editor.collapseContext' : 'editor.expandContext')}
      icon="sidebar"
      active={contextPanelOpen}
      expanded={contextPanelOpen}
      controls="story-context-panel-content"
      onClick={onToggleContextPanel}
    />
  );
}

function CanvasEditActions({ props }: { props: StoryCanvasToolbarProps }) {
  return (
    <>
      <CanvasHistoryActions props={props} />
      <CanvasCreationActions props={props} />
      <CanvasOrganizeAction props={props} />
    </>
  );
}

function CanvasHistoryActions({ props }: { props: StoryCanvasToolbarProps }) {
  const { t } = useTranslation();
  return (
    <>
      <CanvasToolsSeparator />
      <div className="canvas-tools-row">
        <CanvasToolButton
          label={t('editor.undo')}
          icon="undo"
          disabled={!props.canUndo || props.historyBusy}
          onClick={props.onUndo}
        />
        <CanvasToolButton
          label={t('editor.redo')}
          icon="redo"
          disabled={!props.canRedo || props.historyBusy}
          onClick={props.onRedo}
        />
      </div>
      <CanvasToolButton
        label={t('editor.history.open')}
        icon="history"
        active={props.historyOpen}
        pressed={props.historyOpen}
        onClick={props.onToggleHistory}
      />
      <CanvasToolsSeparator />
    </>
  );
}

function CanvasCreationActions({ props }: { props: StoryCanvasToolbarProps }) {
  const { t } = useTranslation();
  return (
    <>
      <CanvasToolButton label={t('editor.addRoot')} icon="root" onClick={props.onCreateRoot} />
      <CanvasToolButton label={t('decoration.addFrame')} icon="frame" onClick={props.onAddFrame} />
      <CanvasToolButton label={t('decoration.addText')} icon="text" onClick={props.onAddText} />
      {props.canComment && <CanvasCommentAction props={props} />}
      <CanvasToolsSeparator />
    </>
  );
}

function CanvasOrganizeAction({ props }: { props: StoryCanvasToolbarProps }) {
  const { t } = useTranslation();
  const label = props.organizeSelectionCount
    ? t('editor.organizeSelected', { count: props.organizeSelectionCount })
    : t('editor.organizeGraph');
  return (
    <CanvasToolButton
      label={label}
      icon="organize"
      disabled={!props.canOrganize}
      onClick={props.onOrganize}
    />
  );
}

function CanvasCommentAction({ props }: { props: StoryCanvasToolbarProps }) {
  return (
    <>
      {!props.canEdit && <CanvasToolsSeparator />}
      <CanvasPostItButton
        placingComment={props.placingComment}
        onClick={props.onToggleCommentPlacement}
      />
    </>
  );
}

function CanvasPostItButton({
  placingComment,
  onClick,
}: {
  placingComment: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <CanvasToolButton
      label={t(placingComment ? 'comments.clickCanvas' : 'comments.placeOnCanvas')}
      icon="postIt"
      active={placingComment}
      pressed={placingComment}
      onClick={onClick}
    />
  );
}

/** Splits the rail into groups: panel, history, creation, layout. */
function CanvasToolsSeparator() {
  return <div className="canvas-tools-separator" role="separator" aria-orientation="horizontal" />;
}

function CanvasToolButton({
  label,
  icon,
  active = false,
  disabled = false,
  pressed,
  expanded,
  controls,
  onClick,
}: {
  label: string;
  icon: CanvasActionIconName;
  active?: boolean;
  disabled?: boolean;
  pressed?: boolean;
  expanded?: boolean;
  controls?: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`canvas-tool-action ${active ? 'active' : ''}`}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-controls={controls}
      data-tooltip={label}
      disabled={disabled}
      onClick={onClick}
    >
      <CanvasActionIcon name={icon} />
    </button>
  );
}

const canvasActionPaths = {
    sidebar: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M9 4v16M5.5 8h1.5M5.5 11h1.5" />
      </>
    ),
    undo: (
      <>
        <path d="M9 7 4 12l5 5" />
        <path d="M5 12h8a6 6 0 0 1 6 6" />
      </>
    ),
    redo: (
      <>
        <path d="m15 7 5 5-5 5" />
        <path d="M19 12h-8a6 6 0 0 0-6 6" />
      </>
    ),
    history: (
      <>
        <path d="M5 6h14M5 12h14M5 18h14" />
        <circle cx="3" cy="6" r="0.7" />
        <circle cx="3" cy="12" r="0.7" />
        <circle cx="3" cy="18" r="0.7" />
      </>
    ),
    root: (
      <>
        <path d="M12 3v7M8.5 6.5h7" />
        <path d="M12 10v4" />
        <rect x="5" y="14" width="14" height="7" rx="2" />
      </>
    ),
    child: (
      <>
        <rect x="4" y="3" width="7" height="6" rx="1.5" />
        <rect x="13" y="15" width="7" height="6" rx="1.5" />
        <path d="M7.5 9v4h9v2M13 12l3.5 3 3.5-3" />
      </>
    ),
    frame: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M8 4v3M4 8h3M16 4v3M17 8h3M8 20v-3M4 16h3M16 20v-3M17 16h3" />
      </>
    ),
    text: <path d="M5 7V4h14v3M12 4v16M8.5 20h7" />,
    organize: (
      <>
        <rect x="9" y="3" width="6" height="5" rx="1.5" />
        <rect x="3" y="16" width="6" height="5" rx="1.5" />
        <rect x="15" y="16" width="6" height="5" rx="1.5" />
        <path d="M12 8v4M6 16v-4h12v4" />
      </>
    ),
    postIt: (
      <>
        <path d="M5 3h10l4 4v14H5V3Z" />
        <path d="M15 3v5h4M8 12h8M8 16h5" />
      </>
    ),
    delete: (
      <>
        <path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14" />
        <path d="M10 11v6M14 11v6" />
      </>
    ),
    comments: (
      <>
        <path d="M4 5h16v12H9l-5 3V5Z" />
        <path d="M8 9h8M8 13h5" />
      </>
    ),
    play: <path d="m8 5 11 7-11 7V5Z" />,
    playFromInteraction: (
      <>
        <circle cx="6.5" cy="12" r="3.5" />
        <path d="m13 7 7 5-7 5V7Z" />
        <path d="M10 12h3" />
      </>
    ),
    syncSaved: (
      <>
        <path d="M7 18h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 7 8a4 4 0 0 0 0 10Z" />
        <path d="m9 13 2 2 4-4" />
      </>
    ),
    syncSaving: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </>
    ),
    syncOffline: (
      <>
        <path d="M7 18h10a4 4 0 0 0 .5-8A5.5 5.5 0 0 0 7 8a4 4 0 0 0 0 10Z" />
        <path d="m5 5 14 14" />
      </>
    ),
    syncError: (
      <>
        <path d="M12 3 22 20H2L12 3Z" />
        <path d="M12 9v5M12 17h.01" />
      </>
    ),
} satisfies Record<CanvasActionIconName, ReactNode>;

export function CanvasActionIcon({ name }: { name: CanvasActionIconName }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      {canvasActionPaths[name]}
    </svg>
  );
}
