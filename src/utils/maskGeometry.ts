import type { CameraAspectRatio, CameraMaskShape, CameraOverlayConfig } from '../types/studio';

interface Point {
  x: number;
  y: number;
}

export function getAspectMultiplier(ratio: CameraAspectRatio, shape: CameraMaskShape): number {
  if (shape === 'circle' || shape === 'diamond' || shape === 'star' || shape === 'hexagon' || shape === 'octagon' || shape === 'triangle' || shape === 'polygon') {
    return 1; // symmetrical bounding box for circular & regular polygonal masks
  }
  switch (ratio) {
    case '1:1':
      return 1;
    case '4:3':
      return 3 / 4;
    case '16:9':
      return 9 / 16;
  }
}

export function getPolygonVertices(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  sides: number,
  rotationDeg: number
): Point[] {
  const pts: Point[] = [];
  const radOffset = ((rotationDeg - 90) * Math.PI) / 180;
  for (let i = 0; i < sides; i++) {
    const angle = radOffset + (i * 2 * Math.PI) / sides;
    pts.push({
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
    });
  }
  return pts;
}

export function getStarVertices(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  points: number,
  innerRatio: number,
  rotationDeg: number
): Point[] {
  const pts: Point[] = [];
  const total = points * 2;
  const radOffset = ((rotationDeg - 90) * Math.PI) / 180;
  for (let i = 0; i < total; i++) {
    const isOuter = i % 2 === 0;
    const scale = isOuter ? 1 : innerRatio;
    const angle = radOffset + (i * Math.PI) / points;
    pts.push({
      x: cx + rx * scale * Math.cos(angle),
      y: cy + ry * scale * Math.sin(angle),
    });
  }
  return pts;
}

function traceRoundedPolygon(
  ctx: CanvasRenderingContext2D,
  vertices: Point[],
  smoothnessPercent: number
): void {
  const n = vertices.length;
  if (n < 3) return;

  const t = Math.max(0, Math.min(0.45, smoothnessPercent / 100));

  if (t <= 0.005) {
    ctx.moveTo(vertices[0].x, vertices[0].y);
    for (let i = 1; i < n; i++) {
      ctx.lineTo(vertices[i].x, vertices[i].y);
    }
    ctx.closePath();
    return;
  }

  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const startX = curr.x + v1x * t;
    const startY = curr.y + v1y * t;
    const endX = curr.x + v2x * t;
    const endY = curr.y + v2y * t;

    if (i === 0) {
      ctx.moveTo(startX, startY);
    } else {
      ctx.lineTo(startX, startY);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, endX, endY);
  }
  ctx.closePath();
}

export function traceCameraMaskPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  config: Pick<
    CameraOverlayConfig,
    'maskShape' | 'cornerRadius' | 'polygonSides' | 'polygonRotation' | 'vertexSmoothness' | 'starInnerRatio'
  >
): void {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const rx = width / 2;
  const ry = height / 2;
  const minSide = Math.min(width, height);

  ctx.beginPath();

  switch (config.maskShape) {
    case 'circle': {
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }
    case 'rounded-rect': {
      const radius = (minSide / 2) * (Math.max(0, Math.min(50, config.cornerRadius)) / 50);
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(x, y, width, height, radius);
      } else {
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + width - radius, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        ctx.lineTo(x + width, y + height - radius);
        ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        ctx.lineTo(x + radius, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
      }
      break;
    }
    case 'hexagon': {
      const verts = getPolygonVertices(cx, cy, rx, ry, 6, config.polygonRotation);
      traceRoundedPolygon(ctx, verts, config.vertexSmoothness);
      break;
    }
    case 'octagon': {
      const verts = getPolygonVertices(cx, cy, rx, ry, 8, config.polygonRotation + 22.5);
      traceRoundedPolygon(ctx, verts, config.vertexSmoothness);
      break;
    }
    case 'diamond': {
      const verts = getPolygonVertices(cx, cy, rx, ry, 4, config.polygonRotation);
      traceRoundedPolygon(ctx, verts, config.vertexSmoothness);
      break;
    }
    case 'triangle': {
      const verts = getPolygonVertices(cx, cy, rx, ry, 3, config.polygonRotation);
      traceRoundedPolygon(ctx, verts, config.vertexSmoothness);
      break;
    }
    case 'star': {
      const verts = getStarVertices(
        cx,
        cy,
        rx,
        ry,
        Math.max(4, Math.min(10, config.polygonSides)),
        config.starInnerRatio,
        config.polygonRotation
      );
      traceRoundedPolygon(ctx, verts, config.vertexSmoothness);
      break;
    }
    case 'polygon': {
      const sides = Math.max(3, Math.min(12, config.polygonSides));
      const verts = getPolygonVertices(cx, cy, rx, ry, sides, config.polygonRotation);
      traceRoundedPolygon(ctx, verts, config.vertexSmoothness);
      break;
    }
  }
}

export function buildMaskSvgPath(shape: CameraMaskShape, size = 36): string {
  const c = size / 2;
  const r = size * 0.42;

  if (shape === 'circle') {
    return `M ${c} ${c - r} A ${r} ${r} 0 1 0 ${c} ${c + r} A ${r} ${r} 0 1 0 ${c} ${c - r} Z`;
  }
  if (shape === 'rounded-rect') {
    const x = c - r;
    const y = c - r;
    const w = r * 2;
    const rad = r * 0.38;
    return `M ${x + rad} ${y} H ${x + w - rad} Q ${x + w} ${y} ${x + w} ${y + rad} V ${y + w - rad} Q ${x + w} ${y + w} ${x + w - rad} ${y + w} H ${x + rad} Q ${x} ${y + w} ${x} ${y + w - rad} V ${y + rad} Q ${x} ${y} ${x + rad} ${y} Z`;
  }

  let verts: Point[] = [];
  if (shape === 'hexagon') verts = getPolygonVertices(c, c, r, r, 6, 0);
  else if (shape === 'octagon') verts = getPolygonVertices(c, c, r, r, 8, 22.5);
  else if (shape === 'diamond') verts = getPolygonVertices(c, c, r, r, 4, 0);
  else if (shape === 'triangle') verts = getPolygonVertices(c, c, r, r, 3, 0);
  else if (shape === 'star') verts = getStarVertices(c, c, r, r, 5, 0.48, 0);
  else verts = getPolygonVertices(c, c, r, r, 5, 0);

  return (
    verts
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ') + ' Z'
  );
}
