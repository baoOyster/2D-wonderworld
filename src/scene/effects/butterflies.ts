import { lerpColor, withAlpha } from '../../core/color.ts';
import { ellipsePolygon, mat3Apply, transformPoints, type Mat3 } from '../../core/mat3.ts';
import { Node } from '../../core/node.ts';
import type { Palette } from '../../core/palette.ts';
import type { Renderer, WorldMask } from '../../core/renderer-types.ts';
import { vec2, type Vec2 } from '../../core/vec2.ts';
import { Layer } from '../layers.ts';
import type { Env, SceneObject } from '../types.ts';

export const BUTTERFLY_COUNT = 10;

export const BUTTERFLY_PATH_POINTS: readonly Vec2[] = [
  vec2(150, 552),
  vec2(242, 582),
  vec2(292, 450),
  vec2(196, 322),
];

export interface BezierSegment {
  readonly p0: Vec2;
  readonly p1: Vec2;
  readonly p2: Vec2;
  readonly p3: Vec2;
}

function buildClosedCubicPath(points: readonly Vec2[]): readonly BezierSegment[] {
  const n = points.length;
  return points.map((point, i) => {
    const previous = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    const nextNext = points[(i + 2) % n];
    return {
      p0: point,
      p1: vec2(
        point.x + (next.x - previous.x) / 6,
        point.y + (next.y - previous.y) / 6,
      ),
      p2: vec2(
        next.x - (nextNext.x - point.x) / 6,
        next.y - (nextNext.y - point.y) / 6,
      ),
      p3: next,
    };
  });
}

export const BUTTERFLY_PATH = buildClosedCubicPath(BUTTERFLY_PATH_POINTS);

const PATH_CENTER = BUTTERFLY_PATH_POINTS.reduce(
  (sum, point) => vec2(sum.x + point.x / BUTTERFLY_PATH_POINTS.length, sum.y + point.y / BUTTERFLY_PATH_POINTS.length),
  vec2(0, 0),
);

export interface ButterflySpec {
  readonly size: number;
  readonly phase: number;
  readonly speed: number;
  readonly pathScale: number;
  readonly offset: Vec2;
  readonly bob: number;
  readonly flapPhase: number;
  readonly tone: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
}

export const BUTTERFLY_SPECS: readonly ButterflySpec[] = [
  { size: 1.05, phase: 0.02, speed: 0.13, pathScale: 1, offset: vec2(0, 0), bob: 2.8, flapPhase: 0, tone: 0 },
  { size: 0.9, phase: 0.12, speed: 0.16, pathScale: 0.92, offset: vec2(15, 8), bob: 2.2, flapPhase: 1.3, tone: 1 },
  { size: 0.78, phase: 0.22, speed: 0.105, pathScale: 0.84, offset: vec2(-10, 15), bob: 2.5, flapPhase: 2.6, tone: 2 },
  { size: 0.96, phase: 0.32, speed: 0.12, pathScale: 0.96, offset: vec2(-18, -8), bob: 2.4, flapPhase: 3.7, tone: 3 },
  { size: 0.72, phase: 0.42, speed: 0.15, pathScale: 0.78, offset: vec2(20, 12), bob: 2.1, flapPhase: 4.6, tone: 4 },
  { size: 1.02, phase: 0.52, speed: 0.11, pathScale: 0.98, offset: vec2(8, -12), bob: 2.7, flapPhase: 5.4, tone: 5 },
  { size: 0.84, phase: 0.62, speed: 0.14, pathScale: 0.88, offset: vec2(-14, 10), bob: 2.3, flapPhase: 6.2, tone: 6 },
  { size: 0.76, phase: 0.72, speed: 0.10, pathScale: 0.82, offset: vec2(12, 18), bob: 2.6, flapPhase: 7.1, tone: 7 },
  { size: 0.92, phase: 0.82, speed: 0.125, pathScale: 0.94, offset: vec2(-6, -10), bob: 2.0, flapPhase: 8.0, tone: 8 },
  { size: 0.8, phase: 0.92, speed: 0.155, pathScale: 0.86, offset: vec2(18, -2), bob: 2.4, flapPhase: 8.9, tone: 9 },
];

export interface ButterflyPose {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
}

export function bezierPoint(segment: BezierSegment, t: number): Vec2 {
  const u = 1 - t;
  const a = vec2(
    segment.p0.x * u + segment.p1.x * t,
    segment.p0.y * u + segment.p1.y * t,
  );
  const b = vec2(
    segment.p1.x * u + segment.p2.x * t,
    segment.p1.y * u + segment.p2.y * t,
  );
  const c = vec2(
    segment.p2.x * u + segment.p3.x * t,
    segment.p2.y * u + segment.p3.y * t,
  );
  const d = vec2(a.x * u + b.x * t, a.y * u + b.y * t);
  const e = vec2(b.x * u + c.x * t, b.y * u + c.y * t);
  return vec2(d.x * u + e.x * t, d.y * u + e.y * t);
}

export function bezierTangent(segment: BezierSegment, t: number): Vec2 {
  const u = 1 - t;
  return vec2(
    3 * u * u * (segment.p1.x - segment.p0.x)
      + 6 * u * t * (segment.p2.x - segment.p1.x)
      + 3 * t * t * (segment.p3.x - segment.p2.x),
    3 * u * u * (segment.p1.y - segment.p0.y)
      + 6 * u * t * (segment.p2.y - segment.p1.y)
      + 3 * t * t * (segment.p3.y - segment.p2.y),
  );
}

export function pathPoint(path: readonly BezierSegment[], t: number): Vec2 {
  const wrapped = ((t % 1) + 1) % 1;
  const n = path.length;
  const index = Math.min(n - 1, Math.floor(wrapped * n));
  const local = wrapped * n - index;
  return bezierPoint(path[index], local);
}

export function pathTangent(path: readonly BezierSegment[], t: number): Vec2 {
  const wrapped = ((t % 1) + 1) % 1;
  const n = path.length;
  const index = Math.min(n - 1, Math.floor(wrapped * n));
  const local = wrapped * n - index;
  return bezierTangent(path[index], local);
}

export function wingFlap(time: number, phase: number): number {
  return 0.25 + 0.75 * Math.abs(Math.sin(time * 10 + phase));
}

export function butterflyFlight(spec: ButterflySpec, time: number, pointer?: Vec2 | null): ButterflyPose {
  const t = ((spec.phase + time * spec.speed) % 1 + 1) % 1;
  const point = pathPoint(BUTTERFLY_PATH, t);
  const tangent = pathTangent(BUTTERFLY_PATH, t);
  let x = PATH_CENTER.x + (point.x - PATH_CENTER.x) * spec.pathScale + spec.offset.x;
  let y = PATH_CENTER.y + (point.y - PATH_CENTER.y) * spec.pathScale + spec.offset.y
    + Math.sin(time * 2.6 + spec.flapPhase) * spec.bob;
  if (pointer) {
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    const distance = Math.hypot(dx, dy);
    const proximity = Math.max(0, Math.min(1, (125 - distance) / 125));
    const influence = proximity * proximity * (3 - 2 * proximity);
    const angle = distance > 0.001 ? Math.atan2(dy, dx) : spec.phase * Math.PI * 2;
    const flee = influence * 36;
    x += Math.cos(angle) * flee;
    y += Math.sin(angle) * flee;
  }
  return {
    x,
    y,
    rotation: Math.atan2(tangent.y, tangent.x) + Math.PI / 2,
  };
}

interface Dot {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

interface WingGeometry {
  readonly front: readonly Vec2[];
  readonly back: readonly Vec2[];
  readonly frontDots: readonly Dot[];
  readonly backDots: readonly Dot[];
}

function mirrorPoints(points: readonly Vec2[]): Vec2[] {
  return points.map((point) => vec2(-point.x, point.y));
}

function mirrorDots(dots: readonly Dot[]): Dot[] {
  return dots.map((dot) => ({ x: -dot.x, y: dot.y, r: dot.r }));
}

const LEFT_FRONT = ellipsePolygon(-7.8, -3.8, 8.8, 6, 24);
const LEFT_BACK = ellipsePolygon(-6.2, 4.2, 6.4, 4.4, 20);
const LEFT_FRONT_DOTS: readonly Dot[] = [
  { x: -6.4, y: -5.2, r: 1.45 },
  { x: -10.2, y: -2.6, r: 1.15 },
  { x: -5.4, y: -1.4, r: 1.1 },
];
const LEFT_BACK_DOTS: readonly Dot[] = [
  { x: -5.4, y: 3.4, r: 1.15 },
  { x: -8.2, y: 4.8, r: 0.95 },
];

const WING_GEOMETRY: Readonly<{ left: WingGeometry; right: WingGeometry }> = {
  left: {
    front: LEFT_FRONT,
    back: LEFT_BACK,
    frontDots: LEFT_FRONT_DOTS,
    backDots: LEFT_BACK_DOTS,
  },
  right: {
    front: mirrorPoints(LEFT_FRONT),
    back: mirrorPoints(LEFT_BACK),
    frontDots: mirrorDots(LEFT_FRONT_DOTS),
    backDots: mirrorDots(LEFT_BACK_DOTS),
  },
};

interface WingNodes {
  readonly leftFront: Node;
  readonly leftBack: Node;
  readonly rightFront: Node;
  readonly rightBack: Node;
}

export class Butterflies implements SceneObject {
  readonly id = 'butterflies';
  readonly name = 'Bướm';
  readonly description = 'Mười chú bướm nhiều màu lượn theo quỹ đạo Bézier quanh cụm hoa và mép tán cây; đốm cánh phát sáng ban đêm.';
  readonly algorithms = [
    'Bézier bậc 3 & de Casteljau',
    'Tiếp tuyến quỹ đạo',
    'Midpoint ellipse (cánh, thân)',
    'Biến đổi gập cánh bằng Node/mat3',
    'Scanline polygon fill & clip',
  ];
  readonly layer = Layer.BUTTERFLY;
  readonly interactive = true;

  readonly specs = BUTTERFLY_SPECS;
  readonly roots: readonly Node[];
  readonly wingNodes: readonly WingNodes[];

  constructor() {
    this.roots = BUTTERFLY_SPECS.map(() => new Node());
    this.wingNodes = BUTTERFLY_SPECS.map(() => {
      const leftFront = new Node();
      const leftBack = new Node();
      const rightFront = new Node();
      const rightBack = new Node();
      return { leftFront, leftBack, rightFront, rightBack };
    });
    this.roots.forEach((root, i) => {
      const wings = this.wingNodes[i];
      root.add(wings.leftBack).add(wings.rightBack).add(wings.leftFront).add(wings.rightFront);
    });
  }

  private applyFlight(index: number, time: number, pointer?: Vec2 | null): void {
    const spec = this.specs[index];
    const pose = butterflyFlight(spec, time, pointer);
    const root = this.roots[index];
    const wings = this.wingNodes[index];
    const flap = wingFlap(time, spec.flapPhase);

    root.transform.x = pose.x;
    root.transform.y = pose.y;
    root.transform.rotation = pose.rotation;
    root.transform.scaleX = spec.size;
    root.transform.scaleY = spec.size;

    wings.leftFront.transform.x = -1.6;
    wings.leftFront.transform.y = -3.2;
    wings.leftFront.transform.rotation = -0.12;
    wings.leftFront.transform.scaleX = flap;
    wings.leftFront.transform.scaleY = 1;

    wings.leftBack.transform.x = -1.4;
    wings.leftBack.transform.y = 0.6;
    wings.leftBack.transform.rotation = 0.08;
    wings.leftBack.transform.scaleX = flap;
    wings.leftBack.transform.scaleY = 1;

    wings.rightFront.transform.x = 1.6;
    wings.rightFront.transform.y = -3.2;
    wings.rightFront.transform.rotation = 0.12;
    wings.rightFront.transform.scaleX = flap;
    wings.rightFront.transform.scaleY = 1;

    wings.rightBack.transform.x = 1.4;
    wings.rightBack.transform.y = 0.6;
    wings.rightBack.transform.rotation = -0.08;
    wings.rightBack.transform.scaleX = flap;
    wings.rightBack.transform.scaleY = 1;
  }

  update(env: Env): void {
    for (let i = 0; i < this.specs.length; i++) this.applyFlight(i, env.time, env.pointer);
  }

  /** Vùng bắt chuột theo vị trí bay hiện tại của từng con. */
  hitPolygons(env: Env): Vec2[][] {
    return this.specs.map((spec, index) => {
      const pose = butterflyFlight(spec, env.time, env.pointer);
      this.applyFlight(index, env.time, env.pointer);
      return ellipsePolygon(
        pose.x,
        pose.y - 3 * spec.size,
        Math.max(14, 19 * spec.size),
        Math.max(12, 15 * spec.size),
        20,
      );
    });
  }

  private wingColors(tone: ButterflySpec['tone'], p: Palette): { fill: number; shade: number; highlight: number } {
    const fills = [
      p.butterflyA,
      lerpColor(p.butterflyA, p.butterflyB, 0.5),
      p.butterflyB,
      lerpColor(p.butterflyB, p.butterflyC, 0.5),
      p.butterflyC,
      lerpColor(p.butterflyC, p.flowerRed, 0.5),
      p.flowerRed,
      p.flowerBlue,
      p.flowerYellow,
      p.flowerPurple,
    ];
    const fill = fills[tone];
    return {
      fill,
      shade: lerpColor(fill, p.inkSoft, 0.32),
      highlight: lerpColor(fill, p.mushroomSpot, 0.55),
    };
  }

  private drawWings(
    r: Renderer,
    wings: WingNodes,
    env: Env,
    colors: { fill: number; shade: number; highlight: number },
    p: Palette,
    glowPhase: number,
  ): void {
    const wingMask = r.mask();
    const dotMask = r.mask();
    const dotCenters: Dot[] = [];
    const parts = [
      { node: wings.leftBack, geometry: WING_GEOMETRY.left.back, dots: WING_GEOMETRY.left.backDots },
      { node: wings.rightBack, geometry: WING_GEOMETRY.right.back, dots: WING_GEOMETRY.right.backDots },
      { node: wings.leftFront, geometry: WING_GEOMETRY.left.front, dots: WING_GEOMETRY.left.frontDots },
      { node: wings.rightFront, geometry: WING_GEOMETRY.right.front, dots: WING_GEOMETRY.right.frontDots },
    ];

    for (const part of parts) {
      const matrix = part.node.worldMatrix();
      wingMask.polygon(transformPoints(matrix, part.geometry));
      for (const dot of part.dots) {
        const center = mat3Apply(matrix, vec2(dot.x, dot.y));
        dotMask.circle(center.x, center.y, dot.r);
        dotCenters.push({ x: center.x, y: center.y, r: dot.r });
      }
    }

    r.shape(wingMask, {
      fill: colors.fill,
      shade: colors.shade,
      highlight: colors.highlight,
      outline: p.ink,
      outlineWidth: 1,
    });

    const night = Math.max(0, Math.min(1, (env.dayPhase - 0.25) / 0.75));
    if (night > 0) {
      dotCenters.forEach((dot, index) => {
        const pulse = 0.5 + 0.5 * Math.sin(env.time * 1.15 + glowPhase + index * 0.31);
        r.circle(dot.x, dot.y, dot.r * 1.55,
          withAlpha(p.mushroomSpot, night * (0.04 + pulse * 0.06)), true);
        r.circle(dot.x, dot.y, dot.r * 1.15,
          withAlpha(p.mushroomSpot, night * (0.08 + pulse * 0.11)), true);
      });
    }

    r.shape(dotMask, { fill: p.mushroomSpot, clip: wingMask });
  }

  draw(r: Renderer, env: Env): void {
    const p = env.palette;
    for (let i = 0; i < this.specs.length; i++) {
      this.applyFlight(i, env.time, env.pointer);
      const root = this.roots[i];
      const wings = this.wingNodes[i];
      const colors = this.wingColors(this.specs[i].tone, p);

      this.drawWings(r, wings, env, colors, p, this.specs[i].flapPhase);

      const rootMatrix = root.worldMatrix();
      const bodyMask = r.mask();
      bodyMask.polygon(transformPoints(rootMatrix, ellipsePolygon(0, 2.4, 1.9, 6.5, 20)));
      bodyMask.polygon(transformPoints(rootMatrix, ellipsePolygon(0, -5.2, 2.7, 3.3, 20)));
      bodyMask.polygon(transformPoints(rootMatrix, ellipsePolygon(0, -9.2, 2.3, 2.3, 18)));
      r.shape(bodyMask, {
        fill: lerpColor(p.inkSoft, p.ink, 0.45),
        shade: p.ink,
        highlight: lerpColor(p.inkSoft, p.trunkLight, 0.35),
        outline: p.ink,
        outlineWidth: 1,
      });

      for (const side of [-1, 1]) {
        const base = mat3Apply(rootMatrix, vec2(side * 0.7, -10.4));
        const tip = mat3Apply(rootMatrix, vec2(side * 4.4, -16.4));
        r.line(base.x, base.y, tip.x, tip.y, p.ink, 1, 'bresenham');
        r.circle(tip.x, tip.y, 0.85, p.ink, true);
      }

      const eyeLeft = mat3Apply(rootMatrix, vec2(-1.1, -9.6));
      const eyeRight = mat3Apply(rootMatrix, vec2(1.1, -9.6));
      r.circle(eyeLeft.x, eyeLeft.y, 0.55, p.mushroomSpot, true);
      r.circle(eyeRight.x, eyeRight.y, 0.55, p.mushroomSpot, true);
    }
  }
}
