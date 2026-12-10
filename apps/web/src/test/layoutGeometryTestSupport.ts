import {
  layoutEndpointStubAllowance,
  type LayoutEdgePath,
  type LayoutNodeBounds,
} from './layoutGeometry';

export function edge(
  id: string,
  coordinates: [number, number][],
  source = `${id}-source`,
  target = `${id}-target`,
): LayoutEdgePath {
  return { id, source, target, points: coordinates.map(([x, y]) => ({ x, y })) };
}

export function subdividePath(path: LayoutEdgePath, subdivisions: number): LayoutEdgePath {
  return {
    ...path,
    points: path.points.flatMap((point, index) => {
      const next = path.points.at(index + 1);
      if (next === undefined) {
        return [point];
      }
      return Array.from({ length: subdivisions }, (_, part) => ({
        x: point.x + ((next.x - point.x) * part) / subdivisions,
        y: point.y + ((next.y - point.y) * part) / subdivisions,
      }));
    }),
  };
}

export const node: LayoutNodeBounds = { id: 'node', x: 0, y: 0, width: 100, height: 80 };

export const portStubRoutes: LayoutEdgePath[] = [
  edge(
    'leaves',
    [
      [50, 80 - layoutEndpointStubAllowance / 2],
      [50, 120],
    ],
    'node',
  ),
  edge(
    'arrives',
    [
      [50, -30],
      [50, layoutEndpointStubAllowance / 2],
    ],
    'other',
    'node',
  ),
  edge(
    'reenters',
    [
      [50, 80],
      [50, 120],
      [-20, 120],
      [-20, 40],
      [120, 40],
    ],
    'node',
  ),
  edge(
    'wrong-direction',
    [
      [50, 80],
      [50, -30],
    ],
    'node',
  ),
  edge(
    'self-loop',
    [
      [50, 80],
      [50, 120],
      [-20, 120],
      [-20, 40],
      [120, 40],
      [50, 0],
    ],
    'node',
    'node',
  ),
];
