import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FocusEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type MutableRefObject,
} from 'react';
import { useTranslation } from 'react-i18next';

type EntityNameInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'onBlur' | 'autoFocus'
> & {
  value: string;
  onChange: (value: string) => void;
  onCommit: (value: string) => Promise<boolean | void>;
  onComplete?: (restoreFocus: boolean) => void;
  focusOnMount?: boolean;
};

type EntityNameInputRefs = {
  original: MutableRefObject<string>;
  cancelled: MutableRefObject<boolean>;
  saving: MutableRefObject<boolean>;
  sessionActive: MutableRefObject<boolean>;
  enterPressed: MutableRefObject<boolean>;
};

type EntityNameInputViewProps = {
  props: EntityNameInputProps;
  inputProps: Omit<InputHTMLAttributes<HTMLInputElement>, 'onBlur' | 'onChange' | 'autoFocus'>;
  inputRef: MutableRefObject<HTMLInputElement | null>;
  errorId: string;
  error: string;
  pending: boolean;
  handlers: {
    onFocus: (event: FocusEvent<HTMLInputElement>) => void;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onBlur: (event: FocusEvent<HTMLInputElement>) => void;
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  };
};

/** Shared rename contract: Enter/blur saves, Escape restores the focus-time name. */
export function EntityNameInput(props: EntityNameInputProps) {
  const { t } = useTranslation();
  const errorId = useId();
  const original = useRef(props.value);
  const cancelled = useRef(false);
  const saving = useRef(false);
  const sessionActive = useRef(false);
  const enterPressed = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  useLayoutEffect(() => {
    if (props.focusOnMount === true) {
      inputRef.current?.focus();
    }
  }, [props.focusOnMount]);
  const refs = { original, cancelled, saving, sessionActive, enterPressed };
  const commit = (input: HTMLInputElement) => {
    commitEntityNameInput({ input, props, refs, setError, setPending, t });
  };
  const handlers = {
    onFocus: (event: FocusEvent<HTMLInputElement>) => {
      handleEntityNameFocus(event, { props, refs });
    },
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      handleEntityNameChange(event, { props, setError });
    },
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      commit(event.currentTarget);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      handleEntityNameKeyDown(event, { props, refs, setError });
    },
  };
  const inputProps: Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'onBlur' | 'onChange' | 'autoFocus'
  > = props;
  return (
    <EntityNameInputView
      props={props}
      inputProps={inputProps}
      inputRef={inputRef}
      errorId={errorId}
      error={error}
      pending={pending}
      handlers={handlers}
    />
  );
}

function EntityNameInputView({
  props,
  inputProps,
  inputRef,
  errorId,
  error,
  pending,
  handlers,
}: EntityNameInputViewProps) {
  return (
    <>
      <input
        {...inputProps}
        {...handlers}
        ref={inputRef}
        className={`form-control form-control--compact ${inputProps.className ?? ''}`.trim()}
        value={props.value}
        readOnly={pending || props.readOnly}
        aria-busy={pending || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : props['aria-describedby']}
      />
      {error ? (
        <span id={errorId} role="alert" className="form-field-error">
          {error}
        </span>
      ) : null}
    </>
  );
}

function handleEntityNameFocus(
  event: FocusEvent<HTMLInputElement>,
  { props, refs }: { props: EntityNameInputProps; refs: EntityNameInputRefs },
) {
  if (!refs.sessionActive.current) {
    refs.original.current = props.value;
  }
  refs.sessionActive.current = true;
  refs.cancelled.current = false;
  props.onFocus?.(event);
}

function handleEntityNameChange(
  event: ChangeEvent<HTMLInputElement>,
  { props, setError }: { props: EntityNameInputProps; setError: (error: string) => void },
) {
  setError('');
  props.onChange(event.target.value);
}

function handleEntityNameKeyDown(
  event: KeyboardEvent<HTMLInputElement>,
  {
    props,
    refs,
    setError,
  }: {
    props: EntityNameInputProps;
    refs: EntityNameInputRefs;
    setError: (error: string) => void;
  },
) {
  props.onKeyDown?.(event);
  if (refs.saving.current || event.defaultPrevented || event.nativeEvent.isComposing) {
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    refs.cancelled.current = true;
    refs.sessionActive.current = false;
    props.onChange(refs.original.current);
    setError('');
    event.currentTarget.blur();
    props.onComplete?.(true);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    event.stopPropagation();
    refs.enterPressed.current = true;
    event.currentTarget.blur();
  }
}

function commitEntityNameInput({
  input,
  props,
  refs,
  setError,
  setPending,
  t,
}: {
  input: HTMLInputElement;
  props: EntityNameInputProps;
  refs: EntityNameInputRefs;
  setError: (error: string) => void;
  setPending: (pending: boolean) => void;
  t: (key: string) => string;
}) {
  const restoreFocus = refs.enterPressed.current;
  refs.enterPressed.current = false;
  if (refs.cancelled.current || refs.saving.current) {
    return;
  }
  const name = input.value.trim();
  if (!name) {
    setError(t('rename.empty'));
    input.focus();
    return;
  }
  if (name === refs.original.current) {
    refs.sessionActive.current = false;
    props.onComplete?.(restoreFocus);
    return;
  }
  refs.saving.current = true;
  setPending(true);
  void saveEntityName({ name, input, props, refs, setError, setPending, restoreFocus, t });
}

async function saveEntityName({
  name,
  input,
  props,
  refs,
  setError,
  setPending,
  restoreFocus,
  t,
}: {
  name: string;
  input: HTMLInputElement;
  props: EntityNameInputProps;
  refs: EntityNameInputRefs;
  setError: (error: string) => void;
  setPending: (pending: boolean) => void;
  restoreFocus: boolean;
  t: (key: string) => string;
}) {
  try {
    const result = await props.onCommit(name);
    if (result === false) {
      throw new Error('Save failed');
    }
    props.onChange(name);
    refs.original.current = name;
    refs.sessionActive.current = false;
    setError('');
    props.onComplete?.(restoreFocus);
  } catch {
    setError(t('rename.failed'));
    input.focus();
  } finally {
    refs.saving.current = false;
    setPending(false);
  }
}
