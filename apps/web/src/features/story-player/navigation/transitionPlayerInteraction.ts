import { flushSync } from 'react-dom';

function prefersReducedMotion(): boolean {
  const matchMedia: unknown = Reflect.get(window, 'matchMedia');
  if (typeof matchMedia !== 'function') {
    return false;
  }
  const result: unknown = Reflect.apply(matchMedia, window, [
    '(prefers-reduced-motion: reduce)',
  ]);
  return (
    typeof result === 'object' &&
    result !== null &&
    'matches' in result &&
    result.matches === true
  );
}

function getStartViewTransition(): ((callback: () => void) => void) | undefined {
  const startViewTransition: unknown = Reflect.get(document, 'startViewTransition');
  if (typeof startViewTransition !== 'function') {
    return undefined;
  }
  return (callback) => {
    Reflect.apply(startViewTransition, document, [callback]);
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
