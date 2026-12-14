import {
  useCallback,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { updateInteractionInStory } from '@paralleax/shared';
import { useTranslation } from 'react-i18next';
import { InspectorCommentField } from '../features/comments/InspectorCommentField';
import { interactionLabelForAuthoring } from '../features/story/interactionTitlePresentation';
import { RichTextContent } from './RichTextContent';
import { RichTextEditor } from './RichTextEditor';
import { hasAuthoredRichTextContent } from './richTextProjection';
import type { InteractionInspectorProps } from './interactionInspector.types';

type InteractionInspectorBodyProps = Pick<
  InteractionInspectorProps,
  | 'story'
  | 'interaction'
  | 'onChange'
  | 'onPatch'
  | 'onContentSaved'
  | 'textCommentCounts'
  | 'onOpenTextComments'
>;

export function InteractionInspectorBodySection(props: InteractionInspectorBodyProps) {
  const { t } = useTranslation();
  const helpId = useId();
  return (
    <InspectorCommentField
      field="body"
      label={t('richText.content')}
      textCommentCounts={props.textCommentCounts}
      onOpenTextComments={props.onOpenTextComments}
    >
      <InteractionBodyEditorController props={props} helpId={helpId} />
    </InspectorCommentField>
  );
}

function InteractionBodyEditorController({
  props,
  helpId,
}: {
  props: InteractionInspectorBodyProps;
  helpId: string;
}) {
  const editing = useInteractionBodyEditing();
  const draft = useInteractionBodyDraft(props);
  return (
    <InteractionBodyContent
      props={props}
      helpId={helpId}
      editing={editing.editing}
      onStartEditing={editing.startEditing}
      onPreviewKeyDown={editing.onPreviewKeyDown}
      onRegionBlur={editing.onRegionBlur}
      onDraftChange={draft.onDraftChange}
      onBodyBlur={draft.onBodyBlur}
      onConditionalTextChange={draft.onConditionalTextChange}
    />
  );
}

function useInteractionBodyEditing() {
  const [editing, setEditing] = useState(false);
  const startEditing = useCallback(() => {
    setEditing(true);
  }, []);
  const onPreviewKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.key !== 'Enter' && event.key !== ' ') || isButtonEventTarget(event.target)) {
      return;
    }
    event.preventDefault();
    setEditing(true);
  }, []);
  const onRegionBlur = useCallback((event: FocusEvent<HTMLDivElement>) => {
    if (shouldKeepBodyEditorOpen(event)) {
      return;
    }
    window.setTimeout(() => {
      if (!isRichTextSurfaceFocused(document.activeElement)) {
        setEditing(false);
      }
    }, 0);
  }, []);
  return { editing, startEditing, onPreviewKeyDown, onRegionBlur };
}

function useInteractionBodyDraft(props: InteractionInspectorBodyProps) {
  const bodyDraftRef = useRef<{ interactionId: string; body: string } | undefined>(undefined);
  const { interaction, onChange, onContentSaved, onPatch, story } = props;
  const updateLocalInteraction = useCallback(
    (patch: Partial<InteractionInspectorProps['interaction']>) => {
      onChange(updateInteractionInStory(story, interaction.id, patch));
    },
    [interaction.id, onChange, story],
  );
  const onDraftChange = useCallback(
    (body: string) => {
      bodyDraftRef.current = { interactionId: interaction.id, body };
    },
    [interaction.id],
  );
  const onBodyBlur = useCallback(
    (body: string) => {
      commitBodyDraft({
        body,
        bodyDraftRef,
        interactionId: interaction.id,
        interactionBody: interaction.body,
        onContentSaved,
        onPatch,
        updateLocalInteraction,
      });
    },
    [interaction.body, interaction.id, onContentSaved, onPatch, updateLocalInteraction],
  );
  const onConditionalTextChange = useCallback(
    (
      body: string,
      conditionalTextBlocks: InteractionInspectorProps['interaction']['conditionalTextBlocks'],
    ) => {
      bodyDraftRef.current = undefined;
      updateLocalInteraction({ body, conditionalTextBlocks });
      void onPatch(interaction.id, { body, conditionalTextBlocks }).then((saved) => {
        if (saved !== false) {
          onContentSaved?.(body);
        }
      });
    },
    [interaction.id, onContentSaved, onPatch, updateLocalInteraction],
  );
  return { onDraftChange, onBodyBlur, onConditionalTextChange };
}

function commitBodyDraft({
  body,
  bodyDraftRef,
  interactionId,
  interactionBody,
  onPatch,
  onContentSaved,
  updateLocalInteraction,
}: {
  body: string;
  bodyDraftRef: RefObject<{ interactionId: string; body: string } | undefined>;
  interactionId: string;
  interactionBody: string;
  onPatch: InteractionInspectorProps['onPatch'];
  onContentSaved: InteractionInspectorProps['onContentSaved'];
  updateLocalInteraction: (patch: Partial<InteractionInspectorProps['interaction']>) => void;
}) {
  const draft = bodyDraftRef.current;
  const candidateBody = draft?.interactionId === interactionId ? draft.body : body;
  const currentHasContent = hasAuthoredRichTextContent(interactionBody);
  const nextBody = hasAuthoredRichTextContent(candidateBody)
    ? candidateBody
    : currentHasContent
      ? ''
      : interactionBody;
  bodyDraftRef.current = undefined;
  if (nextBody === interactionBody) {
    return;
  }
  updateLocalInteraction({ body: nextBody });
  void onPatch(interactionId, { body: nextBody }).then((saved) => {
    if (saved !== false) {
      onContentSaved?.(nextBody);
    }
  });
}

function InteractionBodyContent({
  props,
  helpId,
  editing,
  onStartEditing,
  onPreviewKeyDown,
  onRegionBlur,
  onDraftChange,
  onBodyBlur,
  onConditionalTextChange,
}: {
  props: InteractionInspectorBodyProps;
  helpId: string;
  editing: boolean;
  onStartEditing: () => void;
  onPreviewKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  onRegionBlur: (event: FocusEvent<HTMLDivElement>) => void;
  onDraftChange: (body: string) => void;
  onBodyBlur: (body: string) => void;
  onConditionalTextChange: (
    body: string,
    blocks: InteractionInspectorProps['interaction']['conditionalTextBlocks'],
  ) => void;
}) {
  return editing ? (
    <InteractionBodyEditor
      props={props}
      onRegionBlur={onRegionBlur}
      onDraftChange={onDraftChange}
      onBodyBlur={onBodyBlur}
      onConditionalTextChange={onConditionalTextChange}
    />
  ) : (
    <InteractionBodyPreview
      props={props}
      helpId={helpId}
      onStartEditing={onStartEditing}
      onKeyDown={onPreviewKeyDown}
      onBlur={onRegionBlur}
    />
  );
}

function InteractionBodyEditor({
  props,
  onRegionBlur,
  onDraftChange,
  onBodyBlur,
  onConditionalTextChange,
}: {
  props: InteractionInspectorBodyProps;
  onRegionBlur: (event: FocusEvent<HTMLDivElement>) => void;
  onDraftChange: (body: string) => void;
  onBodyBlur: (body: string) => void;
  onConditionalTextChange: (
    body: string,
    blocks: InteractionInspectorProps['interaction']['conditionalTextBlocks'],
  ) => void;
}) {
  return (
    <div onBlurCapture={onRegionBlur}>
      <RichTextEditor
        focusOnMount
        interactionId={props.interaction.id}
        story={props.story}
        value={props.interaction.body}
        onChange={onDraftChange}
        onBlur={onBodyBlur}
        revealToolbarOnFocus
        interactionLinkTargets={props.story.interactions
          .filter((candidate) => candidate.id !== props.interaction.id)
          .map((candidate) => ({
            id: candidate.id,
            title: interactionLabelForAuthoring(candidate),
          }))}
        conditionalTextBlocks={props.interaction.conditionalTextBlocks}
        onConditionalTextChange={onConditionalTextChange}
      />
    </div>
  );
}

function InteractionBodyPreview({
  props,
  helpId,
  onStartEditing,
  onKeyDown,
  onBlur,
}: {
  props: InteractionInspectorBodyProps;
  helpId: string;
  onStartEditing: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  onBlur: (event: FocusEvent<HTMLDivElement>) => void;
}) {
  const { t } = useTranslation();
  if (!hasAuthoredRichTextContent(props.interaction.body)) {
    return (
      <div className="interaction-content-empty">
        <button
          className="secondary interaction-content-edit-toggle"
          data-comment-exclude="true"
          data-onboarding-target="scene-content"
          type="button"
          onClick={onStartEditing}
        >
          {t('richText.addContent')}
        </button>
      </div>
    );
  }
  return (
    <div
      aria-describedby={helpId}
      className="interaction-content-preview"
      onBlurCapture={onBlur}
      role="button"
      tabIndex={0}
      onClick={onStartEditing}
      onKeyDown={onKeyDown}
    >
      <RichTextContent
        className="story-body"
        html={props.interaction.body}
        interactionLinksInteractive={false}
      />
      <span className="sr-only" id={helpId}>
        {t('interactionInspector.editValueHelp')}
      </span>
    </div>
  );
}

function isButtonEventTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button') !== null;
}

function shouldKeepBodyEditorOpen(event: FocusEvent<HTMLDivElement>): boolean {
  if (event.target === event.currentTarget) {
    return true;
  }
  const nextElement = event.relatedTarget;
  return (
    (nextElement instanceof Node && event.currentTarget.contains(nextElement)) ||
    isRichTextSurfaceFocused(nextElement)
  );
}

function isRichTextSurfaceFocused(element: EventTarget | null): boolean {
  if (!(element instanceof HTMLElement)) {
    return false;
  }
  return Boolean(element.closest('.rich-text-editor') ?? element.closest('[role="dialog"]'));
}
