export function referenceAttribute(kind: string | undefined) {
  return kind === 'stat' ? 'data-stat-value' : 'data-interaction-link-target';
}

export function referenceLabel(kind: string | undefined) {
  return kind === 'stat' ? 'variable' : 'interaction';
}

export function narrativeReferenceCounts(root: ParentNode): Map<string, number> {
  const result = new Map<string, number>();
  root
    .querySelectorAll<HTMLElement>(
      '[data-stat-value], [data-interaction-link-target], [data-conditional-text-target], [data-conditional-text-link]',
    )
    .forEach((element) => {
      result.set(
        getNarrativeReferenceKey(element),
        (result.get(getNarrativeReferenceKey(element)) ?? 0) + 1,
      );
    });
  return result;
}

function getNarrativeReferenceKey(element: HTMLElement) {
  if (element.hasAttribute('data-stat-value')) {
    return `stat|${element.getAttribute('data-stat-value') ?? ''}|${element.getAttribute('data-stat-item') ?? ''}`;
  }
  if (element.hasAttribute('data-interaction-link-target')) {
    return `interaction|${element.getAttribute('data-interaction-link-target') ?? ''}`;
  }
  return `interaction|${element.getAttribute('data-conditional-text-target') ?? element.getAttribute('data-conditional-text-link') ?? ''}`;
}

export function markupFingerprint(html: string): string {
  const root = parseFragment(html);
  const walk = (node: Node): unknown => {
    if (node.nodeType === Node.TEXT_NODE) {
      return ['text', node.textContent ?? ''];
    }
    if (!(node instanceof HTMLElement)) {
      return null;
    }
    const tag = node.tagName.toLocaleLowerCase();
    const attributes = Array.from(node.attributes)
      .filter(
        ({ name }) => !['contenteditable', 'target', 'rel', 'controls', 'type'].includes(name),
      )
      .map(({ name, value }) => [name, value])
      .sort(([left], [right]) => String(left).localeCompare(String(right)));
    return [tag, attributes, Array.from(node.childNodes).map(walk)];
  };
  const blocks: unknown[] = [];
  let inlineContent: unknown[] = [];
  const flushInlineContent = () => {
    if (!inlineContent.length) {
      return;
    }
    blocks.push(['p', [], inlineContent]);
    inlineContent = [];
  };
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE && !(node.textContent ?? '').trim()) {
      continue;
    }
    if (
      node instanceof HTMLElement &&
      ['p', 'h2', 'h3', 'blockquote', 'ul', 'ol', 'div'].includes(node.tagName.toLocaleLowerCase())
    ) {
      flushInlineContent();
      blocks.push(walk(node));
    } else {
      inlineContent.push(walk(node));
    }
  }
  flushInlineContent();
  if (!blocks.length) {
    blocks.push(['p', [], []]);
  }
  return JSON.stringify(blocks);
}

export function parseFragment(html: string): DocumentFragment {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
}

export function markerValues(root: ParentNode, selector: string, attribute: string): string[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(selector),
    (element) => element.getAttribute(attribute) ?? '',
  );
}

export function countValues(values: string[]): Map<string, number> {
  const result = new Map<string, number>();
  for (const value of values) {
    result.set(value, (result.get(value) ?? 0) + 1);
  }
  return result;
}

export function markerOffset(source: string, attribute: string, value: string): number {
  const escapedValue = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return Math.max(
    0,
    source.search(new RegExp(`<[^>]*\\b${attribute}=["']${escapedValue}["']`, 'i')),
  );
}

export function elementOffset(source: string, element: Element): number {
  const tag = element.tagName.toLocaleLowerCase();
  const pattern = new RegExp(`<${tag}(?:\\s|>)`, 'i');
  return Math.max(0, source.search(pattern));
}

export function diagnosticAt(source: string, offset: number, message: string) {
  const from = Math.min(Math.max(offset, 0), source.length);
  const lineStart = source.lastIndexOf('\n', from - 1) + 1;
  const lineEnd = source.indexOf('\n', from);
  return { from: lineStart, to: lineEnd < 0 ? source.length : lineEnd, message };
}
