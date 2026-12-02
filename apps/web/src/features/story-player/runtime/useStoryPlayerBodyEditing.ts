import { useCallback, useRef, useState, type FocusEvent } from 'react';
import type { Interaction } from '@paralleax/shared';
import { hasAuthoredRichTextContent } from '../../../components/richTextProjection';

type BodyDraft = { interactionId: string; body: string };
type BodyDraftRef = { current: BodyDraft | undefined };
type SavedBodyRef = { current: string | undefined };
type BodyEditorState = { interactionId?: string; editing: boolean };
type InteractionContentPatch = Partial<
  Pick<Interaction, 'title' | 'body' | 'conditionalTextBlocks'>
>;
type PatchCurrentInteraction = (patch: InteractionContentPatch) => void;
type SaveCurrentInteraction = (patch: InteractionContentPatch) => Promise<void>;

export function useStoryPlayerBodyEditing({
  current,
  patchCurrentInteraction,
  saveCurrentInteraction,
}: {
  current: Interaction | undefined;
  patchCurrentInteraction: PatchCurrentInteraction;
  saveCurrentInteraction: SaveCurrentInteraction;
}) {
  const editorState = useBodyEditorState(current);
  const draftActions = useBodyDraftActions({
    current,
    editorState,
    patchCurrentInteraction,
    saveCurrentInteraction,
  });
  const handleBodyRegionBlur = useBodyRegionBlur(current?.id, editorState.setBodyEditor);

  return { ...editorState, ...draftActions, handleBodyRegionBlur };
}

function useBodyEditorState(current: Interaction | undefined) {
  const [savedBodyEditor, setBodyEditor] = useState<BodyEditorState>({ editing: false });
  const bodyDraftRef = useRef<BodyDraft | undefined>(undefined);
  const savedBodyRef = useRef<string | undefined>(undefined);
  const bodyEditor =
    savedBodyEditor.interactionId === current?.id
      ? savedBodyEditor
      : { interactionId: current?.id, editing: false };

  return { bodyEditor, setBodyEditor, bodyDraftRef, savedBodyRef };
}

function useBodyDraftActions({
  current,
  editorState,
  patchCurrentInteraction,
  saveCurrentInteraction,
}: {
  current: Interaction | undefined;
  editorState: ReturnType<typeof useBodyEditorState>;
  patchCurrentInteraction: PatchCurrentInteraction;
  saveCurrentInteraction: SaveCurrentInteraction;
}) {
  const { bodyDraftRef, savedBodyRef, setBodyEditor } = editorState;
  const draftChanges = useBodyDraftChangeHandlers({
    current,
    bodyDraftRef,
    savedBodyRef,
    patchCurrentInteraction,
    saveCurrentInteraction,
  });
  const commitBodyDraft = useCallback(
    (interactionId: string) => {
      commitStoryPlayerBodyDraft({
        interactionId,
        current,
        bodyDraftRef,
        savedBodyRef,
        patchCurrentInteraction,
        saveCurrentInteraction,
      });
    },
    [current, bodyDraftRef, savedBodyRef, patchCurrentInteraction, saveCurrentInteraction],
  );
  const startBodyEditing = useCallback(() => {
    if (!current) {
      return;
    }
    bodyDraftRef.current = { interactionId: current.id, body: current.body };
    savedBodyRef.current = current.body;
    setBodyEditor({ interactionId: current.id, editing: true });
  }, [bodyDraftRef, current, savedBodyRef, setBodyEditor]);
  const handleBodyBlur = useCallback(() => {
    commitBodyDraft(current?.id ?? '');
  }, [commitBodyDraft, current?.id]);

  return { startBodyEditing, handleBodyBlur, ...draftChanges };
}

function useBodyDraftChangeHandlers({
  current,
  bodyDraftRef,
  savedBodyRef,
  patchCurrentInteraction,
  saveCurrentInteraction,
}: {
  current: Interaction | undefined;
  bodyDraftRef: BodyDraftRef;
  savedBodyRef: SavedBodyRef;
  patchCurrentInteraction: PatchCurrentInteraction;
  saveCurrentInteraction: SaveCurrentInteraction;
}) {
  const handleBodyChange = useCallback(
    (body: string) => {
      if (current) {
        bodyDraftRef.current = { interactionId: current.id, body };
      }
    },
    [bodyDraftRef, current],
  );
  const handleConditionalTextChange = useCallback(
    (body: string, conditionalTextBlocks: Interaction['conditionalTextBlocks']) => {
      if (!current) {
        return;
      }
      bodyDraftRef.current = { interactionId: current.id, body };
      savedBodyRef.current = body;
      patchCurrentInteraction({ body, conditionalTextBlocks });
      void saveCurrentInteraction({ body, conditionalTextBlocks });
    },
    [bodyDraftRef, current, patchCurrentInteraction, saveCurrentInteraction, savedBodyRef],
  );
  return { handleBodyChange, handleConditionalTextChange };
}

function commitStoryPlayerBodyDraft({
  interactionId,
  current,
  bodyDraftRef,
  savedBodyRef,
  patchCurrentInteraction,
  saveCurrentInteraction,
}: {
  interactionId: string;
  current: Interaction | undefined;
  bodyDraftRef: BodyDraftRef;
  savedBodyRef: SavedBodyRef;
  patchCurrentInteraction: PatchCurrentInteraction;
  saveCurrentInteraction: SaveCurrentInteraction;
}) {
  const draft = bodyDraftRef.current;
  if (current?.id !== interactionId || draft?.interactionId !== interactionId) {
    return;
  }
  const currentHasContent = hasAuthoredRichTextContent(current.body);
  const nextBody = hasAuthoredRichTextContent(draft.body)
    ? draft.body
    : currentHasContent
      ? ''
      : current.body;
  bodyDraftRef.current = { interactionId, body: nextBody };
  if (nextBody === current.body || savedBodyRef.current === nextBody) {
    savedBodyRef.current = nextBody;
    return;
  }
  savedBodyRef.current = nextBody;
  patchCurrentInteraction({ body: nextBody });
  void saveCurrentInteraction({ body: nextBody });
}

function useBodyRegionBlur(
  currentInteractionId: string | undefined,
  setBodyEditor: ReturnType<typeof useBodyEditorState>['setBodyEditor'],
) {
  return useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) {
        return;
      }
      const nextElement = event.relatedTarget;
      if (nextElement instanceof Node && event.currentTarget.contains(nextElement)) {
        return;
      }
      window.setTimeout(() => {
        const activeElement = document.activeElement;
        if (
          activeElement instanceof HTMLElement &&
          (activeElement.closest('.rich-text-editor') || activeElement.closest('[role="dialog"]'))
        ) {
          return;
        }
        setBodyEditor({ interactionId: currentInteractionId, editing: false });
      }, 0);
    },
    [currentInteractionId, setBodyEditor],
  );
}
