import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage } from '../../apiErrorMessages';

export type SimulationMutationStatus = 'idle' | 'saving' | 'saved' | 'error';

interface SimulationMutationOptions {
  retryable?: boolean;
}

export function useSimulationMutationPersistence({
  storyId,
  fallbackError,
}: {
  storyId: string;
  fallbackError: string;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<SimulationMutationStatus>('idle');
  const [error, setError] = useState('');
  const [canRetry, setCanRetry] = useState(false);
  const { run, retry, hasActiveMutations, clear } = useMutationActions({
    fallbackError,
    t,
    setCanRetry,
    setError,
    setStatus,
  });

  useEffect(() => {
    clear();
  }, [clear, storyId]);

  return { status, error, canRetry, hasActiveMutations, run, retry, clear };
}

type MutationActionOptions = {
  fallbackError: string;
  t: ReturnType<typeof useTranslation>['t'];
  setCanRetry: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string>>;
  setStatus: Dispatch<SetStateAction<SimulationMutationStatus>>;
};

type MutableRef<T> = { current: T };

type MutationRunner = <T>(
  operation: () => Promise<T>,
  applyResult: (result: T) => void,
  options?: SimulationMutationOptions,
) => Promise<void>;

type MutationPersistenceInput<T> = MutationActionOptions & {
  operation: () => Promise<T>;
  applyResult: (result: T) => void;
  options: SimulationMutationOptions;
  activeCountRef: MutableRef<number>;
  latestAttemptRef: MutableRef<number>;
  latestOutcomeRef: MutableRef<SimulationMutationStatus>;
  retryRef: MutableRef<(() => void) | undefined>;
  retry: () => void;
};

function useMutationActions({
  fallbackError,
  t,
  setCanRetry,
  setError,
  setStatus,
}: MutationActionOptions) {
  const activeCountRef = useRef(0);
  const latestAttemptRef = useRef(0);
  const latestOutcomeRef = useRef<SimulationMutationStatus>('idle');
  const retryRef = useRef<(() => void) | undefined>(undefined);
  const run: MutationRunner = useCallback(
    async function persist<T>(
      operation: () => Promise<T>,
      applyResult: (result: T) => void,
      options: SimulationMutationOptions = {},
    ) {
      await persistMutation({
        operation,
        applyResult,
        options,
        activeCountRef,
        latestAttemptRef,
        latestOutcomeRef,
        retryRef,
        retry: () => void persist(operation, applyResult, options),
        fallbackError,
        t,
        setCanRetry,
        setError,
        setStatus,
      });
    },
    [fallbackError, setCanRetry, setError, setStatus, t],
  );
  const retry = useCallback(() => {
    retryRef.current?.();
  }, []);
  const hasActiveMutations = useCallback(() => activeCountRef.current > 0, []);
  const clear = useCallback(() => {
    latestAttemptRef.current += 1;
    latestOutcomeRef.current = 'idle';
    retryRef.current = undefined;
    setCanRetry(false);
    setError('');
    setStatus('idle');
  }, [setCanRetry, setError, setStatus]);

  return { run, retry, hasActiveMutations, clear };
}

async function persistMutation<T>(input: MutationPersistenceInput<T>): Promise<void> {
  const {
    operation,
    applyResult,
    options,
    activeCountRef,
    latestAttemptRef,
    latestOutcomeRef,
    retryRef,
    retry,
    fallbackError,
    t,
    setCanRetry,
    setError,
    setStatus,
  } = input;
  const attempt = beginMutationAttempt({
    activeCountRef,
    latestAttemptRef,
    latestOutcomeRef,
    retryRef,
    setCanRetry,
    setError,
    setStatus,
  });
  try {
    const result = await operation();
    applyResult(result);
    if (attempt === latestAttemptRef.current) {
      latestOutcomeRef.current = 'saved';
      retryRef.current = undefined;
      setCanRetry(false);
    }
  } catch (caught: unknown) {
    if (attempt === latestAttemptRef.current) {
      latestOutcomeRef.current = 'error';
      setError(apiErrorMessage(caught, t, fallbackError));
      if (options.retryable !== false) {
        retryRef.current = retry;
        setCanRetry(true);
      }
    }
  } finally {
    activeCountRef.current = Math.max(0, activeCountRef.current - 1);
    if (activeCountRef.current === 0) {
      setStatus(latestOutcomeRef.current);
    }
  }
}

function beginMutationAttempt({
  activeCountRef,
  latestAttemptRef,
  latestOutcomeRef,
  retryRef,
  setCanRetry,
  setError,
  setStatus,
}: {
  activeCountRef: MutableRef<number>;
  latestAttemptRef: MutableRef<number>;
  latestOutcomeRef: MutableRef<SimulationMutationStatus>;
  retryRef: MutableRef<(() => void) | undefined>;
  setCanRetry: MutationActionOptions['setCanRetry'];
  setError: MutationActionOptions['setError'];
  setStatus: MutationActionOptions['setStatus'];
}) {
  const attempt = ++latestAttemptRef.current;
  activeCountRef.current += 1;
  latestOutcomeRef.current = 'saving';
  retryRef.current = undefined;
  setCanRetry(false);
  setError('');
  setStatus('saving');
  return attempt;
}
