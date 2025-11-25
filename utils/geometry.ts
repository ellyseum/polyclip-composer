import { Point } from '../types';

export const distance = (a: Point, b: Point): number => {
  return Math.sqrt(Math.pow(b.x - a.x, 2) + Math.pow(b.y - a.y, 2));
};

export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
export const magSq = (a: Point): number => a.x * a.x + a.y * a.y;

// Find the closest point on segment AB to point P
export const closestPointOnSegment = (p: Point, a: Point, b: Point): Point => {
  const ap = sub(p, a);
  const ab = sub(b, a);
  const ab2 = magSq(ab);
  if (ab2 === 0) return a;
  
  const t = Math.max(0, Math.min(1, dot(ap, ab) / ab2));
  return {
    x: a.x + ab.x * t,
    y: a.y + ab.y * t,
  };
};

export const isPointNearLineSegment = (
  p: Point,
  a: Point,
  b: Point,
  threshold: number
): boolean => {
  const projection = closestPointOnSegment(p, a, b);
  return distance(p, projection) < threshold;
};

export const isPointInPolygon = (p: Point, vertices: Point[]): boolean => {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const xi = vertices[i].x, yi = vertices[i].y;
    const xj = vertices[j].x, yj = vertices[j].y;
    
    const intersect = ((yi > p.y) !== (yj > p.y))
        && (p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
};

export const getBoundingBox = (vertices: Point[]) => {
  if (vertices.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const v of vertices) {
      minX = Math.min(minX, v.x);
      minY = Math.min(minY, v.y);
      maxX = Math.max(maxX, v.x);
      maxY = Math.max(maxY, v.y);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
};
