import { isNonEmptyString, type StatValue } from '@paralleax/shared';
import { sanitizeRichTextForDisplay } from '../rich-text';

export type ConditionalTextState = Readonly<
  Record<
    string,
    {
      visible: boolean;
      available: boolean;
      reason?: string;
    }
  >
>;

export type ReaderRichTextOptions = {
  html: string;
  conditionalTextState?: ConditionalTextState;
  conditionalTextBlockState?: ConditionalTextState;
  unavailableMessage: string;
  statValues?: Readonly<Record<string, StatValue>>;
  itemStatValues?: Readonly<Record<string, Readonly<Record<string, StatValue>>>>;
  interactionLinksInteractive?: boolean;
};

export function plainTextFromRichText(html: string): string {
  const template = document.createElement('template');
  template.innerHTML = sanitizeRichTextForDisplay(html);
  template.content.querySelectorAll('br, p, div, h2, h3, blockquote, li').forEach((element) => {
    if (element.tagName === 'BR') {
      element.replaceWith(document.createTextNode(' '));
      return;
    }
    element.before(document.createTextNode(' '));
    element.after(document.createTextNode(' '));
  });
  return template.content.textContent.replace(/\s+/g, ' ').trim();
}

export function renderReaderRichText({
  html,
  conditionalTextState,
  conditionalTextBlockState,
  unavailableMessage,
  statValues,
  itemStatValues,
  interactionLinksInteractive = true,
}: ReaderRichTextOptions) {
  const sanitized = sanitizeRichTextForDisplay(html);
  const template = document.createElement('template');
  template.innerHTML = sanitized;
  if (conditionalTextState) {
    renderConditionalTextFrames(
      template.content,
      conditionalTextState,
      'data-conditional-text-target',
      unavailableMessage,
    );
  }
  if (conditionalTextBlockState) {
    renderConditionalTextFrames(
      template.content,
      conditionalTextBlockState,
      'data-conditional-text-block',
      unavailableMessage,
    );
  }
  renderConditionalTextLinks(template.content, {
    conditionalTextState,
    unavailableMessage,
    interactionLinksInteractive,
  });
  renderInteractionLinkMarkers(template.content, {
    conditionalTextState,
    unavailableMessage,
    interactionLinksInteractive,
  });
  removeUnresolvedStatReferences(template.content);
  renderStatValues(template.content, statValues, itemStatValues);
  return template.innerHTML;
}

function renderConditionalTextFrames(
  content: DocumentFragment,
  states: ConditionalTextState,
  attribute: 'data-conditional-text-target' | 'data-conditional-text-block',
  unavailableMessage: string,
) {
  content.querySelectorAll<HTMLElement>(`[${attribute}]`).forEach((frame) => {
    const targetId = frame.getAttribute(attribute) ?? '';
    if (!Object.hasOwn(states, targetId)) {
      frame.remove();
      return;
    }
    const state = states[targetId];
    if (!state.visible) {
      frame.remove();
      return;
    }
    frame.classList.add('conditional-text');
    if (state.available) {
      return;
    }
    frame.classList.add('conditional-text-unavailable');
    frame.title = state.reason ?? unavailableMessage;
    const explanation = document.createElement('small');
    explanation.className = 'conditional-text-reason';
    explanation.textContent = frame.title;
    frame.append(explanation);
  });
}

function renderConditionalTextLinks(
  content: DocumentFragment,
  options: Pick<
    ReaderRichTextOptions,
    'conditionalTextState' | 'unavailableMessage' | 'interactionLinksInteractive'
  >,
) {
  content
    .querySelectorAll<HTMLButtonElement>('button[data-conditional-text-link]')
    .forEach((link) => {
      if (options.interactionLinksInteractive === false) {
        const preview = document.createElement('span');
        preview.className = 'interaction-link';
        preview.append(...Array.from(link.childNodes));
        link.replaceWith(preview);
        return;
      }
      const state = options.conditionalTextState?.[link.dataset.conditionalTextLink ?? ''];
      if (options.conditionalTextState && state?.available !== true) {
        link.disabled = true;
        link.title = state?.reason ?? options.unavailableMessage;
      }
    });
}

function renderInteractionLinkMarkers(
  content: DocumentFragment,
  options: Pick<
    ReaderRichTextOptions,
    'conditionalTextState' | 'unavailableMessage' | 'interactionLinksInteractive'
  >,
) {
  content.querySelectorAll<HTMLElement>('[data-interaction-link-target]').forEach((marker) => {
    const targetId = marker.dataset.interactionLinkTarget ?? '';
    const state = options.conditionalTextState?.[targetId];
    if (options.interactionLinksInteractive === false) {
      const preview = document.createElement('span');
      preview.className = 'interaction-link';
      preview.textContent = marker.textContent;
      marker.replaceWith(preview);
      return;
    }
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'interaction-link';
    link.dataset.interactionLinkTarget = targetId;
    link.textContent = marker.textContent;
    if (options.conditionalTextState && state?.available !== true) {
      link.disabled = true;
      link.title = state?.reason ?? options.unavailableMessage;
    }
    marker.replaceWith(link);
  });
}

function renderStatValues(
  content: DocumentFragment,
  statValues: ReaderRichTextOptions['statValues'],
  itemStatValues: ReaderRichTextOptions['itemStatValues'],
) {
  content.querySelectorAll<HTMLElement>('[data-stat-value]').forEach((node) => {
    const statId = node.dataset.statValue ?? '';
    const itemId = node.dataset.statItem;
    const value = isNonEmptyString(itemId)
      ? itemStatValues?.[itemId]?.[statId]
      : statValues?.[statId];
    node.textContent = value === undefined ? '' : String(value);
  });
}

function removeUnresolvedStatReferences(content: DocumentFragment) {
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) {
    const currentNode = walker.currentNode;
    if (currentNode instanceof Text) {
      textNodes.push(currentNode);
    }
  }
  textNodes.forEach((node) => {
    if (node.parentElement?.closest('[data-stat-value]')) {
      return;
    }
    node.data = node.data.replace(/\{\{[^{}]*\}\}/g, '');
  });
}

export function hasVisibleRichTextContent(
  options: Omit<ReaderRichTextOptions, 'unavailableMessage'>,
): boolean {
  const rendered = renderReaderRichText({ ...options, unavailableMessage: '' });
  const template = document.createElement('template');
  template.innerHTML = rendered;
  if (template.content.textContent.replace(/[\s\u200B\uFEFF]/gu, '')) {
    return true;
  }
  return Boolean(
    template.content.querySelector('img, video, audio, iframe, hr, canvas, svg, object, embed'),
  );
}

export function hasAuthoredRichTextContent(html: string): boolean {
  const template = document.createElement('template');
  template.innerHTML = sanitizeRichTextForDisplay(html);
  if (template.content.textContent.replace(/[\s\u200B\uFEFF]/gu, '')) {
    return true;
  }
  return Boolean(
    template.content.querySelector(
      'img, video, audio, iframe, hr, canvas, svg, object, embed, [data-stat-value], [data-interaction-link-target], [data-conditional-text-block], [data-conditional-text-target], [data-conditional-text-link]',
    ),
  );
}
