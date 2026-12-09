import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { StatValue } from '@paralleax/shared';
import { renderReaderRichText, type ConditionalTextState } from './richTextProjection';

export type { ConditionalTextState } from './richTextProjection';

function getInteractionLinkClickHandler(
  onInteractionLinkClick: ((interactionId: string) => void) | undefined,
  interactionLinksInteractive: boolean,
) {
  if (!interactionLinksInteractive) {
    return undefined;
  }
  return (event: globalThis.MouseEvent) => {
    if (!(event.target instanceof Element)) {
      return;
    }
    const link = event.target.closest<HTMLButtonElement>(
      'button[data-interaction-link-target], button[data-conditional-text-link]',
    );
    if (!link || link.disabled) {
      return;
    }
    onInteractionLinkClick?.(
      link.dataset.interactionLinkTarget ?? link.dataset.conditionalTextLink ?? '',
    );
  };
}

function useInteractionLinkClick(
  contentRef: React.RefObject<HTMLDivElement | null>,
  onInteractionLinkClick: ((interactionId: string) => void) | undefined,
  interactionLinksInteractive: boolean,
) {
  const handleClick = getInteractionLinkClickHandler(
    onInteractionLinkClick,
    interactionLinksInteractive,
  );
  useEffect(() => {
    const content = contentRef.current;
    if (content && handleClick) {
      content.addEventListener('click', handleClick);
      return () => {
        content.removeEventListener('click', handleClick);
      };
    }
  }, [contentRef, handleClick]);
}

export function RichTextContent({
  html,
  className,
  conditionalTextState,
  conditionalTextBlockState,
  statValues,
  itemStatValues,
  onInteractionLinkClick,
  interactionLinksInteractive = true,
}: {
  html: string;
  className?: string;
  conditionalTextState?: ConditionalTextState;
  conditionalTextBlockState?: ConditionalTextState;
  statValues?: Readonly<Record<string, StatValue>>;
  itemStatValues?: Readonly<Record<string, Readonly<Record<string, StatValue>>>>;
  onInteractionLinkClick?: (interactionId: string) => void;
  interactionLinksInteractive?: boolean;
}) {
  const { t } = useTranslation();
  const contentRef = useRef<HTMLDivElement>(null);
  useInteractionLinkClick(contentRef, onInteractionLinkClick, interactionLinksInteractive);

  /* eslint-disable @eslint-react/dom-no-dangerously-set-innerhtml -- This single rich-text sink receives DOMPurify-sanitized markup with an iframe host allow-list; React has no equivalent renderer for the supported rich-text/media markup. */
  return (
    <div
      ref={contentRef}
      className={className}
      dangerouslySetInnerHTML={{
        __html: renderReaderRichText({
          html,
          conditionalTextState,
          conditionalTextBlockState,
          unavailableMessage: t('player.unavailable'),
          statValues,
          itemStatValues,
          interactionLinksInteractive,
        }),
      }}
    />
  );
  /* eslint-enable @eslint-react/dom-no-dangerously-set-innerhtml */
}
