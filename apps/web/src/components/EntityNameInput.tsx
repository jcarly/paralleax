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

type EntityNameInputNativeProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'onBlur' | 'autoFocus' | 'onFocus' | 'onKeyDown'
>;

type EntityNameInputViewProps = {
  value: string;
  inputProps: EntityNameInputNativeProps;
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
  const { value, onChange, onCommit, onComplete, focusOnMount, onFocus, onKeyDown, ...inputProps } =
    props;
  const { t } = useTranslation();
  const errorId = useId();
  const refs = useEntityNameInputRefs(value);
  const inputRef = useEntityNameInputRef(focusOnMount);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const commit = (input: HTMLInputElement) => {
    commitEntityNameInput({ input, onChange, onCommit, onComplete, refs, setError, setPending, t });
  };
  const handlers = {
    onFocus: (event: FocusEvent<HTMLInputElement>) => {
      handleEntityNameFocus(event, { value, onFocus, refs });
    },
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      handleEntityNameChange(event, { onChange, setError });
    },
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      commit(event.currentTarget);
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      handleEntityNameKeyDown(event, { onKeyDown, onChange, onComplete, refs, setError });
    },
  };
  return (
    <EntityNameInputView
      value={value}
      inputProps={inputProps}
      inputRef={inputRef}
      errorId={errorId}
      error={error}
      pending={pending}
      handlers={handlers}
    />
  );
}

function useEntityNameInputRefs(value: string): EntityNameInputRefs {
  return {
    original: useRef(value),
    cancelled: useRef(false),
    saving: useRef(false),
    sessionActive: useRef(false),
    enterPressed: useRef(false),
  };
}

function useEntityNameInputRef(focusOnMount: boolean | undefined) {
  const inputRef = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (focusOnMount === true) {
      inputRef.current?.focus();
    }
  }, [focusOnMount]);
  return inputRef;
}

function EntityNameInputView({
  value,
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
        value={value}
        readOnly={pending || inputProps.readOnly}
        aria-busy={pending || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : inputProps['aria-describedby']}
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
  {
    value,
    onFocus,
    refs,
  }: {
    value: string;
    onFocus: EntityNameInputProps['onFocus'];
    refs: EntityNameInputRefs;
  },
) {
  if (!refs.sessionActive.current) {
    refs.original.current = value;
  }
  refs.sessionActive.current = true;
  refs.cancelled.current = false;
  onFocus?.(event);
}

function handleEntityNameChange(
  event: ChangeEvent<HTMLInputElement>,
  {
    onChange,
    setError,
  }: {
    onChange: EntityNameInputProps['onChange'];
    setError: (error: string) => void;
  },
) {
  setError('');
  onChange(event.target.value);
}

function handleEntityNameKeyDown(
  event: KeyboardEvent<HTMLInputElement>,
  {
    onKeyDown,
    onChange,
    onComplete,
    refs,
    setError,
  }: {
    onKeyDown: EntityNameInputProps['onKeyDown'];
    onChange: EntityNameInputProps['onChange'];
    onComplete: EntityNameInputProps['onComplete'];
    refs: EntityNameInputRefs;
    setError: (error: string) => void;
  },
) {
  onKeyDown?.(event);
  if (refs.saving.current || event.defaultPrevented || event.nativeEvent.isComposing) {
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    refs.cancelled.current = true;
    refs.sessionActive.current = false;
    onChange(refs.original.current);
    setError('');
    event.currentTarget.blur();
    onComplete?.(true);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    event.stopPropagation();
    refs.enterPressed.current = true;
    event.currentTarget.blur();
  }
}

function commitEntityNameInput({
  input,
  onChange,
  onCommit,
  onComplete,
  refs,
  setError,
  setPending,
  t,
}: {
  input: HTMLInputElement;
  onChange: EntityNameInputProps['onChange'];
  onCommit: EntityNameInputProps['onCommit'];
  onComplete: EntityNameInputProps['onComplete'];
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
    onComplete?.(restoreFocus);
    return;
  }
  refs.saving.current = true;
  setPending(true);
  void saveEntityName({
    name,
    input,
    onChange,
    onCommit,
    onComplete,
    refs,
    setError,
    setPending,
    restoreFocus,
    t,
  });
}

async function saveEntityName({
  name,
  input,
  onChange,
  onCommit,
  onComplete,
  refs,
  setError,
  setPending,
  restoreFocus,
  t,
}: {
  name: string;
  input: HTMLInputElement;
  onChange: EntityNameInputProps['onChange'];
  onCommit: EntityNameInputProps['onCommit'];
  onComplete: EntityNameInputProps['onComplete'];
  refs: EntityNameInputRefs;
  setError: (error: string) => void;
  setPending: (pending: boolean) => void;
  restoreFocus: boolean;
  t: (key: string) => string;
}) {
  try {
    const result = await onCommit(name);
    if (result === false) {
      throw new Error('Save failed');
    }
    onChange(name);
    refs.original.current = name;
    refs.sessionActive.current = false;
    setError('');
    onComplete?.(restoreFocus);
  } catch {
    setError(t('rename.failed'));
    input.focus();
  } finally {
    refs.saving.current = false;
    setPending(false);
  }
}
