import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type ContextMenuProps = {
  position: { x: number; y: number };
  label: string;
  onClose: () => void;
  children: ReactNode;
  scrollable?: boolean;
};

/** Shared canvas/context-list menu surface and keyboard navigation. */
export function ContextMenu({
  position,
  label,
  onClose,
  children,
  scrollable = false,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const closeRef = useContextMenuLifecycle(menuRef, position, onClose);
  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      tabIndex={-1}
      aria-label={label}
      className={`canvas-context-menu${scrollable ? ' scrollable' : ''}`}
      style={{
        left: position.x,
        top: position.y,
        maxHeight: scrollable ? 'calc(100vh - 16px)' : undefined,
        overflowY: scrollable ? 'auto' : undefined,
      }}
      onContextMenu={(event) => {
        event.preventDefault();
      }}
      onKeyDown={(event) => {
        handleContextMenuKeyDown(event, menuRef, closeRef);
      }}
    >
      {children}
    </div>,
    document.body,
  );
}

function useContextMenuLifecycle(
  menuRef: React.RefObject<HTMLDivElement | null>,
  position: { x: number; y: number },
  onClose: () => void,
) {
  const closeRef = useRef(onClose);
  useLayoutEffect(() => {
    closeRef.current = onClose;
  });
  useContextMenuPosition(menuRef, position);
  useContextMenuDismissal(menuRef, closeRef);
  return closeRef;
}

function useContextMenuPosition(
  menuRef: React.RefObject<HTMLDivElement | null>,
  position: { x: number; y: number },
) {
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) {
      throw new Error('Expected the context menu to be mounted before positioning it.');
    }
    const bounds = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(position.x, window.innerWidth - bounds.width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(position.y, window.innerHeight - bounds.height - 8))}px`;
  }, [menuRef, position]);
}

function useContextMenuDismissal(
  menuRef: React.RefObject<HTMLDivElement | null>,
  closeRef: React.RefObject<() => void>,
) {
  useEffect(() => {
    const menu = menuRef.current;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    menu?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const outside = (event: PointerEvent) => {
      if (!containsEventTarget(menuRef.current, event.target)) {
        closeRef.current();
      }
    };
    const dismiss = () => {
      closeRef.current();
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeRef.current();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('blur', dismiss);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('blur', dismiss);
      window.removeEventListener('resize', dismiss);
      restoreMenuFocus(menu, previous);
    };
  }, [closeRef, menuRef]);
}

function containsEventTarget(menu: HTMLElement | null, target: EventTarget | null) {
  return menu !== null && target instanceof Node && menu.contains(target);
}

function restoreMenuFocus(menu: HTMLElement | null, previous: HTMLElement | null) {
  if (document.activeElement === document.body || menu?.contains(document.activeElement) === true) {
    previous?.focus();
  }
}

function handleContextMenuKeyDown(
  event: React.KeyboardEvent<HTMLDivElement>,
  menuRef: React.RefObject<HTMLDivElement | null>,
  closeRef: React.RefObject<() => void>,
) {
  if (event.key === 'Escape' || event.key === 'Tab') {
    event.stopPropagation();
    closeRef.current();
    return;
  }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const menu = menuRef.current;
  if (!menu) {
    throw new Error('Expected the context menu to be mounted during keyboard navigation.');
  }
  focusContextMenuButton(menu, event.key);
}

function focusContextMenuButton(menu: HTMLElement, key: string) {
  const buttons = [...menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
  const index = buttons.findIndex((button) => button === document.activeElement);
  const next =
    key === 'Home'
      ? 0
      : key === 'End'
        ? buttons.length - 1
        : (index + (key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
  buttons[next]?.focus();
}

export function ContextMenuAction({
  icon,
  label,
  disabled = false,
  suffix,
  ariaExpanded,
  ariaHasPopup,
  danger = false,
  onClick,
  onKeyDown,
}: {
  icon?: ReactNode;
  label: string;
  disabled?: boolean;
  suffix?: ReactNode;
  ariaExpanded?: boolean;
  ariaHasPopup?: 'menu';
  danger?: boolean;
  onClick: () => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={danger ? 'danger' : undefined}
      disabled={disabled}
      aria-expanded={ariaExpanded}
      aria-haspopup={ariaHasPopup}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {icon ?? <span className="canvas-context-icon-spacer" />}
      <span>{label}</span>
      {suffix}
    </button>
  );
}
