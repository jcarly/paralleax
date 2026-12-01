export type TooltipPosition = { left: number; top: number };

export function getTooltipPosition(
  trigger: HTMLElement,
  tooltip: HTMLSpanElement | null,
): TooltipPosition {
  const bounds = trigger.getBoundingClientRect();
  const gutter = 12;
  const tooltipWidth = tooltip?.offsetWidth ?? 288;
  const tooltipHeight = tooltip?.offsetHeight ?? 96;
  return {
    left: Math.min(
      Math.max(gutter, bounds.left),
      Math.max(gutter, window.innerWidth - tooltipWidth - gutter),
    ),
    top: Math.min(
      Math.max(gutter, bounds.bottom + 6),
      Math.max(gutter, window.innerHeight - tooltipHeight - gutter),
    ),
  };
}
