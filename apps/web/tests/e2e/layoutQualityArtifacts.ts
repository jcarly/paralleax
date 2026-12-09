import type { Page } from '@playwright/test';
import { requireValue } from '../../src/test/assertions';
import type {
  LayoutEdgePath,
  LayoutGeometryReport,
  LayoutNodeBounds,
} from '../../src/test/layoutGeometry';

export interface RenderedLayout {
  nodes: LayoutNodeBounds[];
  edges: LayoutEdgePath[];
}

export const pathApproximationTolerance = 0.1;

interface ViewportGeometry {
  origin: { x: number; y: number };
  scale: number;
}

interface Point {
  x: number;
  y: number;
}

interface EdgeMetadata {
  id: string;
  connection: { id: string; source: string; target: string };
  length: number;
}

interface PathSegment {
  edgeId: string;
  from: number;
  to: number;
  start: Point;
  end: Point;
  depth: number;
}

interface PathSampleRequest {
  edgeId: string;
  distance: number;
}

/** Read the actual renderer, independent of the algorithm used to position its nodes. */
export async function readRenderedLayout(
  page: Page,
  connections: Array<{ id: string; source: string; target: string }>,
): Promise<RenderedLayout> {
  const geometry = await readViewportGeometry(page);
  const nodes = await readRenderedNodes(page, geometry);
  const edges = await readRenderedEdges(page, connections, geometry);
  return { nodes, edges };
}

async function readViewportGeometry(page: Page): Promise<ViewportGeometry> {
  return page.locator('.react-flow__viewport').evaluate((viewport) => {
    const box = viewport.getBoundingClientRect();
    const scale = new DOMMatrix(getComputedStyle(viewport).transform).a;
    if (!Number.isFinite(scale) || scale <= 0) {
      throw new Error('Invalid graph viewport scale');
    }
    return { origin: { x: box.x, y: box.y }, scale };
  });
}

async function readRenderedNodes(page: Page, geometry: ViewportGeometry) {
  return page.locator('.react-flow__node').evaluateAll(
    (elements, position) =>
      elements.map((element) => {
        const box = element.getBoundingClientRect();
        const id = element.getAttribute('data-id');
        if (id === null || id.length === 0) {
          throw new Error('Expected rendered node identifier');
        }
        return {
          id,
          x: (box.x - position.origin.x) / position.scale,
          y: (box.y - position.origin.y) / position.scale,
          width: box.width / position.scale,
          height: box.height / position.scale,
        };
      }),
    geometry,
  );
}

async function readRenderedEdges(
  page: Page,
  connections: Array<{ id: string; source: string; target: string }>,
  geometry: ViewportGeometry,
) {
  const metadata = await listRenderedEdges(page, connections);
  const endpoints = await samplePathPoints(
    page,
    metadata.flatMap(({ id, length }) => [
      { edgeId: id, distance: 0 },
      { edgeId: id, distance: length },
    ]),
    geometry,
  );
  const samplesByEdge = new Map<string, Array<{ distance: number; point: Point }>>();
  const segments = metadata.map((edge, index) => {
    const start = requireValue(endpoints[index * 2], `start point for edge ${edge.id}`);
    const end = requireValue(endpoints[index * 2 + 1], `end point for edge ${edge.id}`);
    samplesByEdge.set(edge.id, [{ distance: 0, point: start }]);
    return { edgeId: edge.id, from: 0, to: edge.length, start, end, depth: 0 };
  });
  let pending = segments;
  while (pending.length > 0) {
    const middlePoints = await samplePathPoints(
      page,
      pending.map(({ edgeId, from, to }) => ({ edgeId, distance: (from + to) / 2 })),
      geometry,
    );
    pending = refinePathSegments(pending, middlePoints, samplesByEdge);
  }
  return metadata.map(({ id, connection }) => ({
    ...connection,
    points: requireValue(samplesByEdge.get(id), `sampled points for edge ${id}`)
      .sort((first, second) => first.distance - second.distance)
      .map(({ point }) => point),
  }));
}

async function listRenderedEdges(
  page: Page,
  connections: Array<{ id: string; source: string; target: string }>,
): Promise<EdgeMetadata[]> {
  return page.locator('.react-flow__edge').evaluateAll((elements, requestedConnections) => {
    const byId = new Map(requestedConnections.map((connection) => [connection.id, connection]));
    const rendered: EdgeMetadata[] = [];
    for (const element of elements) {
      const id = element.getAttribute('data-id');
      if (id === null || id.length === 0) {
        throw new Error('Expected rendered edge identifier');
      }
      const connection = byId.get(id);
      const path = element.querySelector('.react-flow__edge-path');
      if (!connection || !(path instanceof SVGPathElement)) {
        throw new Error(`Missing rendered edge metadata: ${id}`);
      }
      const length = path.getTotalLength();
      if (!Number.isFinite(length) || length <= 0) {
        throw new Error(`Invalid rendered edge path: ${id}`);
      }
      rendered.push({ id, connection, length });
    }
    return rendered;
  }, connections);
}

async function samplePathPoints(
  page: Page,
  requests: PathSampleRequest[],
  geometry: ViewportGeometry,
): Promise<Point[]> {
  return page.locator('.react-flow__edge').evaluateAll(
    (elements, input) => {
      const paths = new Map(
        elements.map((element) => [
          element.getAttribute('data-id'),
          element.querySelector('.react-flow__edge-path'),
        ]),
      );
      return input.requests.map(({ edgeId, distance }) => {
        const path = paths.get(edgeId);
        if (!(path instanceof SVGPathElement)) {
          throw new Error(`Missing rendered edge path: ${edgeId}`);
        }
        const matrix = path.getScreenCTM();
        if (!matrix) {
          throw new Error(`Invalid rendered edge path: ${edgeId}`);
        }
        const local = path.getPointAtLength(distance);
        const screen = new DOMPoint(local.x, local.y).matrixTransform(matrix);
        return {
          x: (screen.x - input.geometry.origin.x) / input.geometry.scale,
          y: (screen.y - input.geometry.origin.y) / input.geometry.scale,
        };
      });
    },
    { requests, geometry },
  );
}

function refinePathSegments(
  segments: PathSegment[],
  midpoints: Point[],
  samplesByEdge: Map<string, Array<{ distance: number; point: Point }>>,
) {
  const pending: PathSegment[] = [];
  for (const [index, segment] of segments.entries()) {
    const midpoint = requireValue(midpoints[index], `midpoint for edge ${segment.edgeId}`);
    if (shouldSplitPathSegment(segment, midpoint)) {
      if (segment.depth >= 24) {
        throw new Error(`Path approximation did not converge: ${segment.edgeId}`);
      }
      const half = (segment.from + segment.to) / 2;
      pending.push(
        { ...segment, from: half, start: midpoint, depth: segment.depth + 1 },
        { ...segment, to: half, end: midpoint, depth: segment.depth + 1 },
      );
    } else {
      const samples = requireValue(
        samplesByEdge.get(segment.edgeId),
        `samples for ${segment.edgeId}`,
      );
      samples.push({ distance: segment.to, point: segment.end });
    }
  }
  return pending;
}

function shouldSplitPathSegment({ from, to, start, end }: PathSegment, middle: Point) {
  const chord = Math.hypot(end.x - start.x, end.y - start.y);
  const deviation = chord
    ? Math.abs(
        (end.x - start.x) * (start.y - middle.y) - (start.x - middle.x) * (end.y - start.y),
      ) / chord
    : Math.hypot(middle.x - start.x, middle.y - start.y);
  return to - from - chord > pathApproximationTolerance || deviation > pathApproximationTolerance;
}

export function summarizeLayout(report: LayoutGeometryReport) {
  return {
    nodeOverlaps: report.nodeOverlaps.length,
    edgeNodeIntersections: report.edgeNodeIntersections.length,
    edgeCrossings: report.edgeCrossings.length,
    edgeOverlaps: report.edgeOverlaps.length,
  };
}

/** A portable, zoomable artifact; red routes and orange nodes identify offending IDs. */
export function renderLayoutSvg(
  layout: RenderedLayout,
  report: LayoutGeometryReport,
  title: string,
) {
  const points = [
    ...layout.nodes.flatMap((node) => [
      { x: node.x, y: node.y },
      { x: node.x + node.width, y: node.y + node.height },
    ]),
    ...layout.edges.flatMap((edge) => edge.points),
  ];
  const minX = Math.min(...points.map(({ x }) => x)) - 40;
  const minY = Math.min(...points.map(({ y }) => y)) - 80;
  const width = Math.max(...points.map(({ x }) => x)) - minX + 40;
  const height = Math.max(...points.map(({ y }) => y)) - minY + 40;
  const badEdges = new Set([
    ...report.edgeNodeIntersections.map(({ edgeId }) => edgeId),
    ...[...report.edgeCrossings, ...report.edgeOverlaps].flatMap(({ edgeA, edgeB }) => [
      edgeA,
      edgeB,
    ]),
  ]);
  const badNodes = new Set([
    ...report.nodeOverlaps.flatMap(({ nodeA, nodeB }) => [nodeA, nodeB]),
    ...report.edgeNodeIntersections.map(({ nodeId }) => nodeId),
  ]);
  const routes = layout.edges.map(
    (edge) =>
      `<polyline points="${edge.points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')}" fill="none" stroke="${badEdges.has(edge.id) ? '#bc3548' : '#708090'}" stroke-width="2"><title>${escapeXml(edge.id)}</title></polyline>`,
  );
  const nodes = layout.nodes.map(
    (node) =>
      `<g><title>${escapeXml(node.id)}</title><rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="4" fill="#fff" stroke="${badNodes.has(node.id) ? '#d87914' : '#315a4a'}" stroke-width="2"/>${node.width > 50 ? `<text x="${node.x + 8}" y="${node.y + 22}" font-size="12">${escapeXml(node.id)}</text>` : ''}</g>`,
  );
  const crossings = report.edgeCrossings.map(
    ({ point }) => `<circle cx="${point.x}" cy="${point.y}" r="5" fill="#b321cf"/>`,
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}" width="${Math.ceil(width)}" height="${Math.ceil(height)}"><title>${escapeXml(title)}</title><rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#fafaf8"/><text x="${minX + 20}" y="${minY + 30}" font-family="sans-serif" font-size="18">${escapeXml(title)} — ${escapeXml(JSON.stringify(summarizeLayout(report)))}</text>${routes.join('')}${nodes.join('')}${crossings.join('')}</svg>`;
}

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&apos;',
    };
    return entities[character];
  });
}
