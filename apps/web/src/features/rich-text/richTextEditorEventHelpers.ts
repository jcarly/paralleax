import type { Editor } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { RichTextEditorProps } from './richTextEditorTypes';

type LatestRichTextPropsRef = { current: RichTextEditorProps };
type LastBlurHtmlRef = { current: string | undefined };

export function publishBlurIfChanged(
  html: string,
  latestPropsRef: LatestRichTextPropsRef,
  lastBlurHtmlRef: LastBlurHtmlRef,
) {
  if (lastBlurHtmlRef.current === html) {
    return;
  }
  lastBlurHtmlRef.current = html;
  latestPropsRef.current.onBlur(html);
}

export function publishBlur(
  editor: Editor,
  latestPropsRef: LatestRichTextPropsRef,
  lastBlurHtmlRef: LastBlurHtmlRef,
) {
  const html = editor.getHTML();
  lastBlurHtmlRef.current = html;
  latestPropsRef.current.onBlur(html);
}

export function firstDiagnostic(diagnostics: { message: string }[], fallback: string) {
  return diagnostics[0]?.message ?? fallback;
}

export function stringAttribute(node: ProseMirrorNode, name: string) {
  const value: unknown = node.attrs[name];
  return typeof value === 'string' ? value : undefined;
}
