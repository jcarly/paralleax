import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { isolateModalDialog } from './modalDialogIsolation';
import { ModalPortalContext } from './modalPortalContext';
import type { ModalDialogKeyboardEvent } from './modalDialogKeyboard';

function useLatestValue<T>(value: T) {
  const valueRef = useRef(value);
  useLayoutEffect(() => {
    valueRef.current = value;
  }, [value]);
  return valueRef;
}

function stopPortalPropagation(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

/** Owns modal layering and background isolation, leaving cancellation to the dialog. */
export function ModalPortal({
  children,
  onDialogKeyDown,
}: {
  children: ReactNode;
  onDialogKeyDown?: (event: ModalDialogKeyboardEvent) => void;
}) {
  const portalRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef(document.activeElement);
  const onDialogKeyDownRef = useLatestValue(onDialogKeyDown);

  useLayoutEffect(() => {
    const portal = portalRef.current;
    if (!portal) {
      return;
    }

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      event.stopPropagation();
      onDialogKeyDownRef.current?.({
        key: event.key,
        shiftKey: event.shiftKey,
        currentTarget: portal,
        preventDefault: () => {
          event.preventDefault();
        },
      });
    };

    portal.addEventListener('keydown', handleKeyDown);
    const releaseIsolation = isolateModalDialog(portal, openerRef.current);
    return () => {
      portal.removeEventListener('keydown', handleKeyDown);
      releaseIsolation();
    };
  }, [onDialogKeyDownRef]);

  /* eslint-disable jsx-a11y-x/no-static-element-interactions -- This wrapper isolates portal events from the application; it is not a user-facing control. */
  return createPortal(
    <div
      className="modal-portal"
      ref={portalRef}
      tabIndex={-1}
      onKeyUp={stopPortalPropagation}
      onMouseDown={stopPortalPropagation}
      onClick={stopPortalPropagation}
    >
      <ModalPortalContext value={portalRef}>{children}</ModalPortalContext>
    </div>,
    document.body,
  );
  /* eslint-enable jsx-a11y-x/no-static-element-interactions */
}
