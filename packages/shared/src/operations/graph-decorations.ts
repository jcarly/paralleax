import type {
  GraphDecoration,
  GraphFrameDecoration,
  GraphTextDecoration,
  Story,
  UpdateGraphDecorationInput,
} from '../model/index.js';

export function updateGraphDecorationInStory(
  story: Story,
  decorationId: string,
  patch: UpdateGraphDecorationInput,
): Story {
  return {
    ...story,
    graphDecorations: (story.graphDecorations ?? []).map((decoration) =>
      decoration.id === decorationId ? patchGraphDecoration(decoration, patch) : decoration,
    ),
  };
}

export function deleteGraphDecorationFromStory(story: Story, decorationId: string): Story {
  return {
    ...story,
    graphDecorations: (story.graphDecorations ?? []).filter(({ id }) => id !== decorationId),
  };
}

function patchGraphDecoration(
  decoration: GraphDecoration,
  patch: UpdateGraphDecorationInput,
): GraphDecoration {
  if (decoration.kind === 'frame') {
    return patchFrameDecoration(decoration, patch, patchCommonDecoration(decoration, patch));
  }
  return patchTextDecoration(decoration, patch, patchCommonDecoration(decoration, patch));
}

function patchCommonDecoration<T extends GraphDecoration>(
  decoration: T,
  patch: UpdateGraphDecorationInput,
): T {
  return {
    ...decoration,
    ...(patch.position === undefined ? {} : { position: patch.position }),
    ...(patch.color === undefined ? {} : { color: patch.color }),
  };
}

function patchFrameDecoration(
  decoration: GraphFrameDecoration,
  patch: UpdateGraphDecorationInput,
  common: GraphFrameDecoration,
): GraphFrameDecoration {
  return {
    ...common,
    kind: 'frame',
    width: patch.width ?? decoration.width,
    height: patch.height ?? decoration.height,
  };
}

function patchTextDecoration(
  decoration: GraphTextDecoration,
  patch: UpdateGraphDecorationInput,
  common: GraphTextDecoration,
): GraphTextDecoration {
  return {
    ...common,
    kind: 'text',
    text: patch.text ?? decoration.text,
    fontSize: patch.fontSize ?? decoration.fontSize,
    fontFamily: patch.fontFamily ?? decoration.fontFamily,
    fontWeight: patch.fontWeight ?? decoration.fontWeight,
    fontStyle: patch.fontStyle ?? decoration.fontStyle,
  };
}
