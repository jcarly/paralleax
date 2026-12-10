import { flushSync } from 'react-dom';

function prefersReducedMotion(): boolean {
  const matchMedia = window.matchMedia;
  if (typeof matchMedia !== 'function') {
    return false;
  }
  return matchMedia.call(window, '(prefers-reduced-motion: reduce)').matches;
}

function getStartViewTransition(): ((callback: () => void) => void) | undefined {
  const startViewTransition = document.startViewTransition;
  if (typeof startViewTransition !== 'function') {
    return undefined;
  }
  return (callback) => {
    startViewTransition.call(document, callback);
  };
}

export function transitionPlayerInteraction(update: () => void): void {
  const startViewTransition = getStartViewTransition();
  if (startViewTransition === undefined || prefersReducedMotion()) {
    update();
    return;
  }

  startViewTransition(() => {
    flushSync(update);
  });
}
