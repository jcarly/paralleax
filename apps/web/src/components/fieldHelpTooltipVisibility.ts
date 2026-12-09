import {
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
  type SetStateAction,
  useEffect,
  useRef,
} from 'react';

export function useTooltipCloseTimer(onTimeout: () => void) {
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => {
    if (timer.current !== undefined) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
    }
  };
  const schedule = () => {
    cancel();
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      onTimeout();
    }, 160);
  };
  useEffect(
    () => () => {
      if (timer.current !== undefined) {
        window.clearTimeout(timer.current);
      }
    },
    [timer],
  );
  return { cancel, schedule };
}

export function dismissTooltipOnEscape({
  event,
  open,
  cancelClose,
  dismissedByEscape,
  setOpen,
}: {
  event: ReactKeyboardEvent<HTMLElement>;
  open: boolean;
  cancelClose: () => void;
  dismissedByEscape: RefObject<boolean>;
  setOpen: Dispatch<SetStateAction<boolean>>;
}) {
  if (event.key !== 'Escape' || !open) {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  cancelClose();
  dismissedByEscape.current = true;
  setOpen(false);
}

export function useTooltipVisibilityEffects(open: boolean, updatePosition: () => void) {
  useEffect(() => {
    if (!open) {
      return;
    }
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);
}
