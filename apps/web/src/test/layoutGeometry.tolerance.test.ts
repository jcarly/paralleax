import { expect, it } from 'vitest';
import { analyzeLayoutGeometry, layoutGeometryTolerance } from './layoutGeometry';
import { edge, node, subdividePath } from './layoutGeometryTestSupport';

it('keeps densely sampled common stems exempt from overlap reports', () => {
  const first = edge(
    'left',
    [
      [0, 0],
      [0, 4],
      [-2, 4],
    ],
    'shared',
  );
  const second = edge(
    'right',
    [
      [0, 0],
      [0, 4],
      [2, 4],
    ],
    'shared',
  );
  const coarse = analyzeLayoutGeometry([], [first, second]);
  expect(coarse.edgeOverlaps).toEqual([]);
  expect(analyzeLayoutGeometry([], [subdividePath(first, 80), subdividePath(second, 60)])).toEqual(
    coarse,
  );
});

it('does not exempt visually identical routes between different graph endpoints', () => {
  const report = analyzeLayoutGeometry(
    [],
    [
      edge('a', [
        [0, 0],
        [100, 100],
      ]),
      edge('b', [
        [0, 0],
        [100, 100],
      ]),
    ],
  );
  expect(report.edgeOverlaps).toEqual([{ edgeA: 'a', edgeB: 'b' }]);
});

it('does not exempt paths merely because they start at different ports on the same node', () => {
  const report = analyzeLayoutGeometry(
    [],
    [
      edge(
        'a',
        [
          [0, 0],
          [0, 100],
          [100, 100],
        ],
        'shared-node',
      ),
      edge(
        'b',
        [
          [10, 0],
          [0, 50],
          [0, 100],
          [100, 100],
        ],
        'shared-node',
      ),
    ],
  );
  expect(report.edgeOverlaps).toEqual([{ edgeA: 'a', edgeB: 'b' }]);
});

it('uses explicit graph-space tolerance and handles repeated or empty samples', () => {
  const report = analyzeLayoutGeometry(
    [node, { ...node, id: 'almost-touching', x: 100 - layoutGeometryTolerance / 2 }],
    [
      edge('empty', []),
      edge('point', [
        [0, 0],
        [0, 0],
      ]),
      edge('outside', [
        [-20, -1],
        [120, -1],
      ]),
      edge('border-rounding', [
        [-20, layoutGeometryTolerance / 2],
        [120, layoutGeometryTolerance / 2],
      ]),
    ],
  );
  expect(report).toEqual({
    nodeOverlaps: [],
    edgeNodeIntersections: [],
    edgeCrossings: [],
    edgeOverlaps: [],
  });
});
