import { lerpColor, withAlpha } from '../../core/color.ts';
import { ellipsePolygon, mat3Apply, transformPoints } from '../../core/mat3.ts';
import { Node } from '../../core/node.ts';
import type { Renderer } from '../../core/renderer-types.ts';
import { vec2, type Vec2 } from '../../core/vec2.ts';
import { Layer } from '../layers.ts';
import type { Env, SceneObject } from '../types.ts';

export const FISH_ORBIT = { cx: 1010, cy: 600, rx: 220, ry: 36 } as const;
export const FISH_COUNT = 5;
export const BUBBLES_PER_FISH = 2;

export interface FishSpec {
  readonly size: number;
  readonly orbitScaleX: number;
  readonly orbitScaleY: number;
  readonly phase: number;
  readonly speed: number;
  readonly direction: 1 | -1;
  readonly tone: 0 | 1;
  readonly bob: number;
  readonly bubblePhase: number;
  readonly bubbleSpeed: number;
}

export const FISH_SPECS: readonly FishSpec[] = [
  { size: 44, orbitScaleX: 0.95, orbitScaleY: 0.76, phase: 0.3, speed: 0.31, direction: 1, tone: 0, bob: 1.6, bubblePhase: 0.1, bubbleSpeed: 0.22 },
  { size: 36, orbitScaleX: 1, orbitScaleY: 0.88, phase: 2.4, speed: 0.24, direction: -1, tone: 1, bob: 1.2, bubblePhase: 0.55, bubbleSpeed: 0.19 },
  { size: 28, orbitScaleX: 0.84, orbitScaleY: 0.6, phase: 4.2, speed: 0.43, direction: 1, tone: 0, bob: 2, bubblePhase: 0.8, bubbleSpeed: 0.26 },
  { size: 38, orbitScaleX: 0.9, orbitScaleY: 0.8, phase: 5.5, speed: 0.27, direction: -1, tone: 1, bob: 1.4, bubblePhase: 0.32, bubbleSpeed: 0.21 },
  { size: 30, orbitScaleX: 0.76, orbitScaleY: 0.55, phase: 1.25, speed: 0.48, direction: 1, tone: 0, bob: 1.8, bubblePhase: 0.7, bubbleSpeed: 0.24 },
];

export interface FishGeometry {
  readonly body: readonly Vec2[];
  readonly tail: readonly Vec2[];
  readonly topFin: readonly Vec2[];
  readonly bottomFin: readonly Vec2[];
  readonly gill: readonly Vec2[];
  readonly eye: Vec2;
  readonly eyeRadius: number;
}

export interface FishPose {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
  readonly scaleX: number;
}

export interface FishBubble {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly alpha: number;
}

export function createFishGeometry(size: number): FishGeometry {
  const bodyRx = size * 0.5;
  const bodyRy = size * 0.3;
  const tailX = bodyRx * 0.88;
  const tailLength = size * 0.42;
  const tailHeight = size * 0.28;
  const finHeight = bodyRy * 1.75;

  return {
    body: ellipsePolygon(0, 0, bodyRx, bodyRy, 24),
    tail: [
      vec2(-tailX, 0),
      vec2(-tailX - tailLength, -tailHeight),
      vec2(-tailX - tailLength * 0.74, 0),
      vec2(-tailX - tailLength, tailHeight),
    ],
    topFin: [
      vec2(-bodyRx * 0.12, -bodyRy * 0.82),
      vec2(-bodyRx * 0.48, -finHeight),
      vec2(-bodyRx * 0.72, -bodyRy * 0.72),
    ],
    bottomFin: [
      vec2(-bodyRx * 0.08, bodyRy * 0.82),
      vec2(-bodyRx * 0.42, finHeight),
      vec2(-bodyRx * 0.68, bodyRy * 0.72),
    ],
    gill: [
      vec2(bodyRx * 0.18, -bodyRy * 0.42),
      vec2(bodyRx * 0.04, 0),
      vec2(bodyRx * 0.18, bodyRy * 0.42),
    ],
    eye: vec2(bodyRx * 0.56, -bodyRy * 0.26),
    eyeRadius: Math.max(1.25, size * 0.052),
  };
}

export function fishOrbitPoint(spec: FishSpec, time: number): Vec2 {
  const theta = spec.phase + time * spec.speed * spec.direction;
  const bob = Math.sin(time * 1.35 + spec.phase * 2) * spec.bob;
  return vec2(
    FISH_ORBIT.cx + Math.cos(theta) * FISH_ORBIT.rx * spec.orbitScaleX,
    FISH_ORBIT.cy + Math.sin(theta) * FISH_ORBIT.ry * spec.orbitScaleY + bob,
  );
}

export function fishTangent(spec: FishSpec, time: number): Vec2 {
  const theta = spec.phase + time * spec.speed * spec.direction;
  const delta = spec.speed * spec.direction;
  const x = -Math.sin(theta) * FISH_ORBIT.rx * spec.orbitScaleX * delta;
  const y = Math.cos(theta) * FISH_ORBIT.ry * spec.orbitScaleY * delta;
  const length = Math.hypot(x, y);
  return vec2(x / length, y / length);
}

export function fishPose(spec: FishSpec, time: number): FishPose {
  const position = fishOrbitPoint(spec, time);
  const tangent = fishTangent(spec, time);
  const facingLeft = tangent.x < 0;
  return {
    x: position.x,
    y: position.y,
    rotation: facingLeft
      ? Math.atan2(-tangent.y, -tangent.x)
      : Math.atan2(tangent.y, tangent.x),
    scaleX: facingLeft ? -1 : 1,
  };
}

export function fishBubble(
  spec: FishSpec,
  index: number,
  time: number,
  position: Vec2,
): FishBubble {
  const cycle = ((time * spec.bubbleSpeed + spec.bubblePhase + index * 0.43) % 1 + 1) % 1;
  return {
    x: position.x - spec.size * 0.12 + index * spec.size * 0.2 + Math.sin(time * 2.1 + index) * 1.5,
    y: position.y - 2 - cycle * (20 + spec.size * 0.45),
    radius: 1 + cycle * 1.5,
    alpha: (1 - cycle) * 0.62,
  };
}

function applyPose(node: Node, pose: FishPose): void {
  node.transform.x = pose.x;
  node.transform.y = pose.y;
  node.transform.rotation = pose.rotation;
  node.transform.scaleX = pose.scaleX;
  node.transform.scaleY = 1;
}

export class Fish implements SceneObject {
  readonly id = 'fish';
  readonly name = 'Đàn cá';
  readonly description = 'Năm chú cá nhỏ bơi thành vòng dưới mặt hồ, thỉnh thoảng thả bong bóng.';
  readonly algorithms = [
    'Midpoint ellipse (thân, mắt)',
    'Scanline polygon fill (đuôi, vây)',
    'Quỹ đạo ellipse tham số',
    'Tiếp tuyến & biến đổi 2D',
    'Alpha blending (bong bóng)',
  ];
  readonly layer = Layer.FISH;
  readonly interactive = false;

  readonly specs = FISH_SPECS;
  readonly geometries: readonly FishGeometry[];
  readonly roots: readonly Node[];

  constructor() {
    this.geometries = FISH_SPECS.map((spec) => createFishGeometry(spec.size));
    this.roots = FISH_SPECS.map(() => new Node());
  }

  update(env: Env): void {
    for (let i = 0; i < this.specs.length; i++) {
      applyPose(this.roots[i], fishPose(this.specs[i], env.time));
    }
  }

  draw(r: Renderer, env: Env): void {
    const p = env.palette;
    for (let i = 0; i < this.specs.length; i++) {
      const spec = this.specs[i];
      const geometry = this.geometries[i];
      const pose = fishPose(spec, env.time);
      const node = this.roots[i];
      applyPose(node, pose);
      const matrix = node.worldMatrix();

      const base = spec.tone === 0 ? p.fish : p.fishDark;
      const shade = spec.tone === 0 ? p.fishDark : lerpColor(p.fishDark, p.inkSoft, 0.5);
      const highlight = lerpColor(base, p.mushroomSpot, 0.48);

      const bodyMask = r.mask();
      bodyMask.polygon(transformPoints(matrix, geometry.body));
      bodyMask.polygon(transformPoints(matrix, geometry.tail));
      bodyMask.polygon(transformPoints(matrix, geometry.topFin));
      bodyMask.polygon(transformPoints(matrix, geometry.bottomFin));
      r.shape(bodyMask, {
        fill: base,
        shade,
        highlight,
        outline: p.ink,
        outlineWidth: 1,
      });

      r.polyline(transformPoints(matrix, geometry.gill), p.inkSoft, 1);

      const eye = mat3Apply(matrix, geometry.eye);
      r.circle(eye.x, eye.y, geometry.eyeRadius, p.ink, true);
      const glint = mat3Apply(matrix, vec2(
        geometry.eye.x + geometry.eyeRadius * 0.42,
        geometry.eye.y - geometry.eyeRadius * 0.42,
      ));
      r.circle(glint.x, glint.y, Math.max(0.55, geometry.eyeRadius * 0.34), p.mushroomSpot, true);

      for (let b = 0; b < BUBBLES_PER_FISH; b++) {
        const bubble = fishBubble(spec, b, env.time, pose);
        r.circle(bubble.x, bubble.y, bubble.radius, withAlpha(p.waterHighlight, bubble.alpha), false);
      }
    }
  }
}
