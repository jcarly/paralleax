import { expect, it } from 'vitest';
import { importQsp } from './importer.js';
import { expectNoDanglingGraphReferences, importSource } from './importer.test-helpers.js';
import type { QspImportProgress } from './types.js';

it('contains deterministically fuzzed malformed source without throwing or dangling graph ids', () => {
  const fragments = [
    "'Readable text'",
    "*pl '<script>alert(1)</script>'",
    "act 'Loop': gt 'fuzz'",
    "act 'Broken'",
    'if score > 1:',
    'elseif score = 2:',
    'else:',
    'end',
    "gt 'fuzz', <<$dynamic>>",
    "$items[0] = 'key'",
    'score += other',
    'loop while score < 3:',
    '! ignored comment',
    '\u0000 malformed byte',
  ];

  for (let seed = 1; seed <= 64; seed += 1) {
    const result = importSource(createFuzzSource(seed, fragments));
    expectNoDanglingGraphReferences(result.story);
  }
});

function createFuzzSource(seed: number, fragments: string[]): Parameters<typeof importSource>[0] {
  let state = seed;
  const lines = Array.from({ length: 64 }, () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return fragments[state % fragments.length];
  });
  return {
    name: `fuzz-${seed}.qsps`,
    format: 'text',
    content: `# fuzz\n${lines.join('\n')}\n--- fuzz ---`,
  };
}

it('handles deeply nested incomplete control blocks as a compatibility error', () => {
  const depth = 2_000;
  const source = `# deep\n${'if score = 1:\n'.repeat(depth)}'text'\n${'end\n'.repeat(
    depth - 1,
  )}--- deep ---`;

  expect(() => importSource({ name: 'deep.qsps', format: 'text', content: source })).not.toThrow();
});

it('reports import progress without changing the result', () => {
  const events: QspImportProgress[] = [];
  let id = 0;

  const result = importQsp(
    {
      name: 'progress.qsps',
      format: 'text',
      content: "# Start\n'Hello'\n--- Start ---",
    },
    {
      storyId: 'story-progress',
      timestamp: '2026-09-02T10:00:00.000Z',
      createId: () => `generated-${++id}`,
      onProgress: (progress) => {
        events.push(progress);
      },
    },
  );

  expect(result.story).toBeDefined();

  expect(events).toEqual([
    { phase: 'decoding', completed: 0, total: 1 },
    {
      phase: 'decoding',
      completed: 1,
      total: 1,
      currentFile: 'progress.qsps',
    },
    { phase: 'parsing', completed: 0, total: 1 },
    {
      phase: 'parsing',
      completed: 1,
      total: 1,
      currentFile: 'progress.qsps',
    },
    { phase: 'mapping', completed: 0, total: 3 },
    {
      phase: 'mapping',
      completed: 1,
      total: 3,
      currentFile: 'progress.qsps',
    },
    {
      phase: 'mapping',
      completed: 3,
      total: 3,
      currentFile: 'progress.qsps',
    },
  ]);
});

it('reports incremental progress for many QSRC files', () => {
  const events: QspImportProgress[] = [];
  let id = 0;

  const files = Array.from({ length: 52 }, (_, index) => ({
    name: `location-${index}.qsrc`,
    content: `# location_${index}\n--- location_${index} ---`,
  }));

  const result = importQsp(
    {
      name: 'large.qsrc',
      format: 'locations',
      content: files,
    },
    {
      storyId: 'story-progress',
      timestamp: '2026-09-02T10:00:00.000Z',
      createId: () => `generated-${++id}`,
      onProgress: (progress) => events.push(progress),
    },
  );

  expect(result.story).toBeDefined();
  expect(result.report.locationCount).toBe(52);

  const decoding = events.filter((event) => event.phase === 'decoding' && event.completed > 0);

  const parsing = events.filter((event) => event.phase === 'parsing' && event.completed > 0);

  expect(decoding.map(({ completed }) => completed)).toEqual([1, 25, 50, 52]);
  expect(parsing.map(({ completed }) => completed)).toEqual([1, 25, 50, 52]);

  const mapping = events.filter((event) => event.phase === 'mapping' && event.completed > 0);

  expect(mapping.map(({ completed }) => completed)).toEqual([1, 25, 50, 75, 100, 125, 150, 156]);
  expect(mapping.every(({ total }) => total === 156)).toBe(true);
});
