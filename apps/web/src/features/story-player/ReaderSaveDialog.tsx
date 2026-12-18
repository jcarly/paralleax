import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type ReaderProgressState,
  type ReaderSave,
  type ReaderSaveSummary,
  type Story,
} from '@paralleax/shared';
import { api } from '../../api';
import { apiErrorMessage } from '../../apiErrorMessages';
import {
  interactionLabelForAuthoring,
  interactionLabelForReader,
} from '../story/interactionTitlePresentation';
import { ReaderSaveDialogView, type ReaderSaveDialogViewProps } from './ReaderSaveDialogView';

type ReaderSaveDialogProps = {
  story: Story;
  session: ReaderProgressState;
  isSimulationMode: boolean;
  onClose: () => void;
  onLoad: (save: ReaderSave) => void | Promise<void>;
};

type ReaderSaveActionsContext = {
  storyId: string;
  snapshot: ReturnType<typeof readerProgressSnapshot>;
  name: string;
  onClose: () => void;
  onLoad: ReaderSaveDialogProps['onLoad'];
  setSaves: (
    saves: ReaderSaveSummary[] | ((current: ReaderSaveSummary[]) => ReaderSaveSummary[]),
  ) => void;
  setName: (name: string) => void;
  setPending: (pending: string | undefined) => void;
  setError: (error: string) => void;
  t: ReturnType<typeof useTranslation>['t'];
};

export function ReaderSaveDialog(props: ReaderSaveDialogProps) {
  const { t } = useTranslation();
  const [saves, setSaves] = useState<ReaderSaveSummary[]>([]);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState('');
  useReaderSaveList(props.story.id, { setSaves, setLoading, setError, t });
  const interactionTitles = useMemo(
    () =>
      new Map(
        props.story.interactions.map((interaction) => [
          interaction.id,
          props.isSimulationMode
            ? interactionLabelForAuthoring(interaction)
            : interactionLabelForReader(interaction, t),
        ]),
      ),
    [props.isSimulationMode, props.story.interactions, t],
  );
  const actions = createReaderSaveActions({
    storyId: props.story.id,
    snapshot: readerProgressSnapshot(props.session),
    name,
    onClose: props.onClose,
    onLoad: props.onLoad,
    setSaves,
    setName,
    setPending,
    setError,
    t,
  });
  return (
    <ReaderSaveDialogView
      saves={saves}
      name={name}
      loading={loading}
      pending={pending}
      error={error}
      manualCount={saves.filter(({ kind }) => kind === 'manual').length}
      interactionTitles={interactionTitles}
      onClose={props.onClose}
      onCreate={actions.onCreate}
      onNameChange={setName}
      onLoad={actions.onLoad}
      onOverwrite={actions.onOverwrite}
      onRemove={actions.onRemove}
    />
  );
}

function useReaderSaveList(
  storyId: string,
  {
    setSaves,
    setLoading,
    setError,
    t,
  }: Pick<ReaderSaveActionsContext, 'setSaves' | 'setError' | 't'> & {
    setLoading: (loading: boolean) => void;
  },
) {
  useEffect(() => {
    let cancelled = false;
    void api
      .listReaderSaves(storyId)
      .then((nextSaves) => {
        if (!cancelled) {
          setSaves(nextSaves);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(apiErrorMessage(caught, t, t('player.saves.loadListFailed')));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [setError, setLoading, setSaves, storyId, t]);
}

function createReaderSaveActions(context: ReaderSaveActionsContext) {
  return {
    onCreate: (event: FormEvent<HTMLFormElement>) => {
      void createManualReaderSave(event, context);
    },
    onLoad: (saveId: string) => {
      void loadReaderSave(saveId, context);
    },
    onOverwrite: (save: ReaderSaveSummary) => {
      void overwriteReaderSave(save, context);
    },
    onRemove: (save: ReaderSaveSummary) => {
      void removeReaderSave(save, context);
    },
  } satisfies Pick<ReaderSaveDialogViewProps, 'onCreate' | 'onLoad' | 'onOverwrite' | 'onRemove'>;
}

async function createManualReaderSave(
  event: FormEvent<HTMLFormElement>,
  context: ReaderSaveActionsContext,
) {
  event.preventDefault();
  const name = context.name.trim();
  if (!name) {
    return;
  }
  context.setPending('create');
  context.setError('');
  try {
    const save = await api.createReaderSave(context.storyId, { ...context.snapshot, name });
    context.setSaves((current) => [summary(save), ...current]);
    context.setName('');
  } catch (caught) {
    context.setError(apiErrorMessage(caught, context.t, context.t('player.saves.createFailed')));
  } finally {
    context.setPending(undefined);
  }
}

async function loadReaderSave(saveId: string, context: ReaderSaveActionsContext) {
  context.setPending(`load:${saveId}`);
  context.setError('');
  try {
    await context.onLoad(await api.getReaderSave(context.storyId, saveId));
    context.onClose();
  } catch (caught) {
    context.setError(apiErrorMessage(caught, context.t, context.t('player.saves.loadFailed')));
  } finally {
    context.setPending(undefined);
  }
}

async function overwriteReaderSave(save: ReaderSaveSummary, context: ReaderSaveActionsContext) {
  if (save.kind !== 'manual' || save.name === undefined || save.name === '') {
    return;
  }
  context.setPending(`overwrite:${save.id}`);
  context.setError('');
  try {
    const updated = await api.updateReaderSave(context.storyId, save.id, {
      ...context.snapshot,
      name: save.name,
    });
    context.setSaves((current) =>
      current.map((item) => (item.id === save.id ? summary(updated) : item)),
    );
  } catch (caught) {
    context.setError(apiErrorMessage(caught, context.t, context.t('player.saves.overwriteFailed')));
  } finally {
    context.setPending(undefined);
  }
}

async function removeReaderSave(save: ReaderSaveSummary, context: ReaderSaveActionsContext) {
  if (save.kind !== 'manual' || !window.confirm(context.t('player.saves.deleteConfirm'))) {
    return;
  }
  context.setPending(`delete:${save.id}`);
  context.setError('');
  try {
    await api.deleteReaderSave(context.storyId, save.id);
    context.setSaves((current) => current.filter(({ id }) => id !== save.id));
  } catch (caught) {
    context.setError(apiErrorMessage(caught, context.t, context.t('player.saves.deleteFailed')));
  } finally {
    context.setPending(undefined);
  }
}

function readerProgressSnapshot(session: ReaderProgressState) {
  return {
    journeyInteractionIds: session.journeyInteractionIds,
    ownedItemIds: session.ownedItemIds,
    ...(session.randomSeed !== undefined && session.randomSeed !== ''
      ? { randomSeed: session.randomSeed }
      : {}),
    ...(session.stepStartedAt !== undefined ? { stepStartedAt: session.stepStartedAt } : {}),
  };
}

function summary(save: ReaderSave): ReaderSaveSummary {
  return {
    id: save.id,
    kind: save.kind,
    ...(save.name !== undefined && save.name !== '' ? { name: save.name } : {}),
    currentInteractionId: save.state.currentInteractionId,
    journeyLength: save.state.journeyInteractionIds.length,
    createdAt: save.createdAt,
    updatedAt: save.updatedAt,
  };
}
