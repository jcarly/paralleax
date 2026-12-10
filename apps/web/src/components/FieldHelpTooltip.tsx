import { createPortal } from 'react-dom';
import {
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  type SetStateAction,
  use,
  useCallback,
  useId,
  useRef,
  useState,
} from 'react';
import { isNonEmptyString } from '@paralleax/shared';
import {
  dismissTooltipOnEscape,
  useTooltipCloseTimer,
  useTooltipVisibilityEffects,
} from './fieldHelpTooltipVisibility';
import { ModalPortalContext } from './modalPortalContext';
import { getTooltipPosition, type TooltipPosition } from './fieldHelpTooltipPosition';

export type FieldHelpTooltipTriggerProps = {
  ref: (element: HTMLElement | null) => void;
  'aria-describedby': string;
  'aria-label': string;
  className: string;
  onBlur: () => void;
  onFocus: () => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
};

type FieldHelpTooltipTriggerElement = ReactElement<{
  href?: string;
  to?: string;
  download?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
}>;
type FieldHelpTooltipTriggerRenderer = (children: ReactNode) => FieldHelpTooltipTriggerElement;
type TooltipVisibilityHandlers = Pick<
  FieldHelpTooltipTriggerProps,
  'onBlur' | 'onFocus' | 'onKeyDown' | 'onPointerEnter' | 'onPointerLeave'
> & {
  onTooltipPointerEnter: () => void;
  onTooltipPointerLeave: () => void;
};

type TooltipControllerOptions = {
  tooltipId: string;
  label: string;
  children: ReactNode;
  className: string | undefined;
  onTriggerFocus: () => void;
  onTriggerPointerEnter: () => void;
};

function resolveTriggerRenderer(
  renderTrigger: FieldHelpTooltipTriggerRenderer | undefined,
  disabled: boolean | undefined,
  onClick: (() => void) | undefined,
): FieldHelpTooltipTriggerRenderer {
  if (renderTrigger) {
    return renderTrigger;
  }
  return (children) => (
    <button disabled={disabled} type="button" onClick={onClick}>
      {children ?? '?'}
    </button>
  );
}

export function FieldHelpTooltip({
  label,
  help,
  children,
  className,
  disabled,
  onClick,
  onTriggerFocus = () => undefined,
  onTriggerPointerEnter = () => undefined,
  renderTrigger,
}: {
  label: string;
  help: string;
  children?: ReactNode;
  className?: string;
  disabled?: boolean;
  onClick?: () => void;
  onTriggerFocus?: () => void;
  onTriggerPointerEnter?: () => void;
  renderTrigger?: (children: ReactNode) => FieldHelpTooltipTriggerElement;
}) {
  const modalPortal = use(ModalPortalContext);
  const tooltipId = useId();
  const { open, position, tooltipRef, triggerProps, visibility } = useFieldHelpTooltipController({
    tooltipId,
    label,
    children,
    className,
    onTriggerFocus,
    onTriggerPointerEnter,
  });
  const triggerElement = resolveTriggerRenderer(renderTrigger, disabled, onClick)(children);
  return (
    <FieldHelpTooltipView
      modalPortal={modalPortal?.current ?? document.body}
      triggerElement={triggerElement}
      open={open}
      position={position}
      tooltipRef={tooltipRef}
      triggerProps={triggerProps}
      visibility={visibility}
      tooltipId={tooltipId}
      help={help}
    />
  );
}

function useFieldHelpTooltipController(options: TooltipControllerOptions) {
  const triggerRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const position = useTooltipPosition(triggerRef, tooltipRef);
  const visibility = useTooltipVisibility({
    open,
    setOpen,
    updatePosition: position.updatePosition,
  });
  const setTriggerElement = useCallback((element: HTMLElement | null) => {
    triggerRef.current = element;
  }, []);
  const triggerProps: FieldHelpTooltipTriggerProps = {
    ref: setTriggerElement,
    'aria-describedby': options.tooltipId,
    'aria-label': options.children === undefined ? `? — ${options.label}` : options.label,
    className: `field-help-tooltip-trigger${isNonEmptyString(options.className) ? ` ${options.className}` : ''}`,
    onBlur: visibility.onBlur,
    onFocus: () => {
      visibility.onFocus();
      options.onTriggerFocus();
    },
    onKeyDown: visibility.onKeyDown,
    onPointerEnter: () => {
      visibility.onPointerEnter();
      options.onTriggerPointerEnter();
    },
    onPointerLeave: visibility.onPointerLeave,
  };
  return { open, position, tooltipRef, triggerProps, visibility };
}

function FieldHelpTooltipView({
  modalPortal,
  triggerElement,
  open,
  position,
  tooltipRef,
  triggerProps,
  visibility,
  tooltipId,
  help,
}: {
  modalPortal: Element;
  triggerElement: FieldHelpTooltipTriggerElement;
  open: boolean;
  position: TooltipPosition;
  tooltipRef: RefObject<HTMLSpanElement | null>;
  triggerProps: FieldHelpTooltipTriggerProps;
  visibility: TooltipVisibilityHandlers;
  tooltipId: string;
  help: string;
}) {
  return (
    <>
      <FieldHelpTooltipTrigger element={triggerElement} props={triggerProps} />
      {createPortal(
        <span
          className={`field-help-tooltip-content${open ? ' is-visible' : ''}`}
          id={tooltipId}
          role="tooltip"
          ref={tooltipRef}
          style={{ left: position.left, top: position.top }}
          onPointerEnter={visibility.onTooltipPointerEnter}
          onPointerLeave={visibility.onTooltipPointerLeave}
        >
          {help}
        </span>,
        modalPortal,
      )}
    </>
  );
}

function FieldHelpTooltipTrigger({
  element,
  props,
}: {
  element: FieldHelpTooltipTriggerElement;
  props: FieldHelpTooltipTriggerProps;
}) {
  const Trigger = element.type;
  return <Trigger key={element.key ?? undefined} {...element.props} {...props} />;
}

function useTooltipPosition(
  triggerRef: RefObject<HTMLElement | null>,
  tooltipRef: RefObject<HTMLSpanElement | null>,
) {
  const [position, setPosition] = useState<TooltipPosition>({ left: 0, top: 0 });
  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }
    setPosition(getTooltipPosition(trigger, tooltipRef.current));
  }, [triggerRef, tooltipRef]);
  return { ...position, updatePosition };
}

function useTooltipVisibility({
  open,
  setOpen,
  updatePosition,
}: {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  updatePosition: () => void;
}): TooltipVisibilityHandlers {
  const triggerHovered = useRef(false);
  const tooltipHovered = useRef(false);
  const triggerFocused = useRef(false);
  const dismissedByEscape = useRef(false);
  const closeTimer = useTooltipCloseTimer(() => {
    setOpen(
      !dismissedByEscape.current &&
        (triggerFocused.current || triggerHovered.current || tooltipHovered.current),
    );
  });
  const show = () => {
    closeTimer.cancel();
    dismissedByEscape.current = false;
    updatePosition();
    setOpen(true);
  };
  useTooltipVisibilityEffects(open, updatePosition);
  return useTooltipVisibilityHandlers({
    open,
    setOpen,
    triggerHovered,
    tooltipHovered,
    triggerFocused,
    dismissedByEscape,
    closeTimer,
    show,
  });
}

function useTooltipVisibilityHandlers({
  open,
  setOpen,
  triggerHovered,
  tooltipHovered,
  triggerFocused,
  dismissedByEscape,
  closeTimer,
  show,
}: {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  triggerHovered: RefObject<boolean>;
  tooltipHovered: RefObject<boolean>;
  triggerFocused: RefObject<boolean>;
  dismissedByEscape: RefObject<boolean>;
  closeTimer: ReturnType<typeof useTooltipCloseTimer>;
  show: () => void;
}): TooltipVisibilityHandlers {
  const options = {
    open,
    setOpen,
    triggerHovered,
    tooltipHovered,
    triggerFocused,
    dismissedByEscape,
    closeTimer,
    show,
  };
  return {
    ...useTooltipTriggerVisibilityHandlers(options),
    ...useTooltipSurfaceVisibilityHandlers(options),
  };
}

type TooltipVisibilityHandlerOptions = {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  triggerHovered: RefObject<boolean>;
  tooltipHovered: RefObject<boolean>;
  triggerFocused: RefObject<boolean>;
  dismissedByEscape: RefObject<boolean>;
  closeTimer: ReturnType<typeof useTooltipCloseTimer>;
  show: () => void;
};

function useTooltipTriggerVisibilityHandlers({
  open,
  setOpen,
  triggerHovered,
  triggerFocused,
  dismissedByEscape,
  closeTimer,
  show,
}: TooltipVisibilityHandlerOptions): Pick<
  TooltipVisibilityHandlers,
  'onBlur' | 'onFocus' | 'onKeyDown' | 'onPointerEnter' | 'onPointerLeave'
> {
  return {
    onBlur: () => {
      triggerFocused.current = false;
      closeTimer.schedule();
    },
    onFocus: () => {
      triggerFocused.current = true;
      show();
    },
    onKeyDown: (event) => {
      dismissTooltipOnEscape({
        event,
        open,
        cancelClose: closeTimer.cancel,
        dismissedByEscape,
        setOpen,
      });
    },
    onPointerEnter: () => {
      triggerHovered.current = true;
      show();
    },
    onPointerLeave: () => {
      triggerHovered.current = false;
      closeTimer.schedule();
    },
  };
}

function useTooltipSurfaceVisibilityHandlers({
  tooltipHovered,
  closeTimer,
  show,
}: TooltipVisibilityHandlerOptions): Pick<
  TooltipVisibilityHandlers,
  'onTooltipPointerEnter' | 'onTooltipPointerLeave'
> {
  return {
    onTooltipPointerEnter: () => {
      tooltipHovered.current = true;
      show();
    },
    onTooltipPointerLeave: () => {
      tooltipHovered.current = false;
      closeTimer.schedule();
    },
  };
}
