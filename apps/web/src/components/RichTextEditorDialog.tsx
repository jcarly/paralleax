import { useId, type MouseEvent, type ReactNode } from 'react';
import { handleModalDialogKeyDown, type ModalDialogKeyboardEvent } from './modalDialogKeyboard';
import { ModalPortal } from './ModalPortal';

function closeOnBackdrop(event: MouseEvent<HTMLDivElement>, onCancel: () => void) {
  if (event.target === event.currentTarget) {
    onCancel();
  }
}

function RichTextDialogHeader({
  title,
  titleId,
  description,
  descriptionId,
  closeLabel,
  onCancel,
}: {
  title: string;
  titleId: string;
  description: string;
  descriptionId: string;
  closeLabel: string;
  onCancel: () => void;
}) {
  return (
    <header className="rich-text-dialog-header">
      <div>
        <h2 id={titleId}>{title}</h2>
        <p id={descriptionId}>{description}</p>
      </div>
      <button
        aria-label={closeLabel}
        className="ghost rich-text-dialog-close"
        title={closeLabel}
        type="button"
        onClick={onCancel}
      >
        ×
      </button>
    </header>
  );
}

function getDialogKeyDownHandler(onCancel: () => void) {
  return (event: ModalDialogKeyboardEvent) => {
    handleModalDialogKeyDown(event, onCancel);
  };
}

export function RichTextEditorDialog({
  title,
  description,
  closeLabel,
  className,
  children,
  onCancel,
}: {
  title: string;
  description: string;
  closeLabel: string;
  className?: string;
  children: ReactNode;
  onCancel: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <ModalPortal onDialogKeyDown={getDialogKeyDownHandler(onCancel)}>
      <div
        className="modal-dialog-backdrop"
        role="presentation"
        onMouseDown={(event) => {
          closeOnBackdrop(event, onCancel);
        }}
      >
        <section
          aria-describedby={descriptionId}
          aria-labelledby={titleId}
          aria-modal="true"
          className={`modal-dialog rich-text-editor-dialog${className !== undefined && className !== '' ? ` ${className}` : ''}`}
          role="dialog"
        >
          <RichTextDialogHeader
            title={title}
            titleId={titleId}
            description={description}
            descriptionId={descriptionId}
            closeLabel={closeLabel}
            onCancel={onCancel}
          />
          {children}
        </section>
      </div>
    </ModalPortal>
  );
}
