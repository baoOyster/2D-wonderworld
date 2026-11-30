import { lerpColor } from '../../core/color.ts';
import { ellipsePolygon, mat3Apply, transformPoints, type Mat3 } from '../../core/mat3.ts';
import { Node } from '../../core/node.ts';
import type { Palette } from '../../core/palette.ts';
import type { Renderer, WorldMask } from '../../core/renderer-types.ts';
import { vec2, type Vec2 } from '../../core/vec2.ts';
import { Layer } from '../layers.ts';
import type { Env, SceneObject } from '../types.ts';

export const BUTTERFLY_COUNT = 3;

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
  readonly tone: 0 | 1 | 2;
}

export const BUTTERFLY_SPECS: readonly ButterflySpec[] = [
  { size: 1.05, phase: 0.04, speed: 0.13, pathScale: 1, offset: vec2(0, 0), bob: 2.8, flapPhase: 0, tone: 0 },
  { size: 0.88, phase: 0.38, speed: 0.16, pathScale: 0.92, offset: vec2(18, 10), bob: 2.2, flapPhase: 1.3, tone: 1 },
  { size: 0.74, phase: 0.71, speed: 0.105, pathScale: 0.8, offset: vec2(-8, 20), bob: 2.5, flapPhase: 2.6, tone: 2 },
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

export function butterflyFlight(spec: ButterflySpec, time: number): ButterflyPose {
  const t = ((spec.phase + time * spec.speed) % 1 + 1) % 1;
  const point = pathPoint(BUTTERFLY_PATH, t);
  const tangent = pathTangent(BUTTERFLY_PATH, t);
  return {
    x: PATH_CENTER.x + (point.x - PATH_CENTER.x) * spec.pathScale + spec.offset.x,
    y: PATH_CENTER.y + (point.y - PATH_CENTER.y) * spec.pathScale + spec.offset.y
      + Math.sin(time * 2.6 + spec.flapPhase) * spec.bob,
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
  readonly description = 'Ba chú bướm lượn theo quỹ đạo Bézier khép kín quanh cụm hoa và mép tán cây.';
  readonly algorithms = [
    'Bézier bậc 3 & de Casteljau',
    'Tiếp tuyến quỹ đạo',
    'Midpoint ellipse (cánh, thân)',
    'Biến đổi gập cánh bằng Node/mat3',
    'Scanline polygon fill & clip',
  ];
  readonly layer = Layer.BUTTERFLY;
  readonly interactive = false;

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

  private applyFlight(index: number, time: number): void {
    const spec = this.specs[index];
    const pose = butterflyFlight(spec, time);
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
    for (let i = 0; i < this.specs.length; i++) this.applyFlight(i, env.time);
  }

  private wingColors(tone: 0 | 1 | 2, p: Palette): { fill: number; shade: number; highlight: number } {
    const fill = tone === 0 ? p.butterflyA : tone === 1 ? p.butterflyB : p.butterflyC;
    return {
      fill,
      shade: lerpColor(fill, p.inkSoft, 0.32),
      highlight: lerpColor(fill, p.mushroomSpot, 0.55),
    };
  }

  private drawWing(
    r: Renderer,
    matrix: Mat3,
    shape: readonly Vec2[],
    dots: readonly Dot[],
    colors: { fill: number; shade: number; highlight: number },
    p: Palette,
  ): void {
    const mask = r.mask();
    mask.polygon(transformPoints(matrix, shape));
    r.shape(mask, {
      fill: colors.fill,
      shade: colors.shade,
      highlight: colors.highlight,
      outline: p.ink,
      outlineWidth: 1,
    });

    const dotMask: WorldMask = r.mask();
    for (const dot of dots) {
      const center = mat3Apply(matrix, vec2(dot.x, dot.y));
      dotMask.circle(center.x, center.y, dot.r);
    }
    r.shape(dotMask, { fill: p.mushroomSpot, clip: mask });
  }

  draw(r: Renderer, env: Env): void {
    const p = env.palette;
    for (let i = 0; i < this.specs.length; i++) {
      this.applyFlight(i, env.time);
      const root = this.roots[i];
      const wings = this.wingNodes[i];
      const geometry = WING_GEOMETRY;
      const colors = this.wingColors(this.specs[i].tone, p);

      this.drawWing(
        r,
        wings.leftBack.worldMatrix(),
        geometry.left.back,
        geometry.left.backDots,
        colors,
        p,
      );
      this.drawWing(
        r,
        wings.rightBack.worldMatrix(),
        geometry.right.back,
        geometry.right.backDots,
        colors,
        p,
      );
      this.drawWing(
        r,
        wings.leftFront.worldMatrix(),
        geometry.left.front,
        geometry.left.frontDots,
        colors,
        p,
      );
      this.drawWing(
        r,
        wings.rightFront.worldMatrix(),
        geometry.right.front,
        geometry.right.frontDots,
        colors,
        p,
      );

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
