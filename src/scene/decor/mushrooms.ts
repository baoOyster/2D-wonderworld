import { withAlpha } from '../../core/color.ts';
import { mat3Apply, mat3Multiply, mat3Rotate, mat3Translate, ellipsePolygon, transformPoints } from '../../core/mat3.ts';
import type { Renderer } from '../../core/renderer-types.ts';
import { Layer } from '../layers.ts';
import type { Env, GroundDrawable, SceneObject } from '../types.ts';
import type { Vec2 } from '../../core/vec2.ts';

interface Mushroom { x: number; y: number; capRx: number; capRy: number; stemH: number; small?: boolean; angle?: number; glowPhase?: number; }
const LARGE: Mushroom[] = [
  { x: 118, y: 508, capRx: 28, capRy: 18, stemH: 24, glowPhase: 0 },
  { x: 722, y: 505, capRx: 19, capRy: 13, stemH: 17, glowPhase: 2.1 },
];
const SMALL: Mushroom[] = [
  { x: 148, y: 511, capRx: 13, capRy: 9, stemH: 13, small: true, angle: 0.05 },
  { x: 92, y: 512, capRx: 11, capRy: 8, stemH: 11, small: true, angle: -0.06 },
  { x: 744, y: 508, capRx: 9, capRy: 6, stemH: 9, small: true, angle: 0.06 },
  { x: 703, y: 509, capRx: 8, capRy: 6, stemH: 8, small: true, angle: -0.05 },
];

function capShape(m: Mushroom): Vec2[] {
  const points = ellipsePolygon(0, -m.stemH, m.capRx, m.capRy, 32);
  // Keep the upper half of the ellipse to form a shallow dome with a flat brim.
  const upper = points.filter((p) => p.y <= -m.stemH);
  return [{ x: -m.capRx, y: -m.stemH }, ...upper, { x: m.capRx, y: -m.stemH }];
}

function drawOne(r: Renderer, env: Env, m: Mushroom): void {
  r.ellipse(m.x, m.y + 1, m.capRx * 0.45, Math.max(2.5, m.capRx * 0.14), env.palette.shadow, true);
  const rotation = m.angle ?? 0;
  const transform = mat3Multiply(mat3Translate(m.x, m.y), mat3Rotate(rotation));
  const stemLocal = [
    { x: -m.capRx * 0.32, y: -m.stemH }, { x: m.capRx * 0.32, y: -m.stemH },
    { x: m.capRx * 0.22, y: 0 }, { x: -m.capRx * 0.22, y: 0 },
  ];
  const stem = transformPoints(transform, stemLocal);
  const cap = transformPoints(transform, capShape(m));
  const stemMask = r.mask(); stemMask.polygon(stem);
  r.shape(stemMask, { fill: env.palette.mushroomStem, shade: env.palette.mushroomCapDark, highlight: env.palette.mushroomSpot, outline: env.palette.ink, outlineWidth: 1 });
  const capMask = r.mask(); capMask.polygon(cap);
  r.shape(capMask, { fill: env.palette.mushroomCap, shade: env.palette.mushroomCapDark, highlight: env.palette.flowerRed, outline: env.palette.ink, outlineWidth: 1 });
  const spots = r.mask();
  const radius = m.small ? 2 : Math.max(3, m.capRx * 0.09);
  const spotPoints: Vec2[] = [];
  for (const [dx, dy, scale] of [[-0.48, -0.18, 0.7], [-0.16, -0.52, 0.65], [0.2, -0.27, 0.82], [0.5, -0.48, 0.58], [0.43, 0.06, 0.55]] as const) {
    const point = mat3Apply(transform, { x: dx * m.capRx, y: -m.stemH + dy * m.capRy });
    spots.circle(point.x, point.y, radius * scale);
    spotPoints.push(point);
  }
  if (!m.small && env.dayPhase > 0.25) {
    const night = Math.max(0, Math.min(1, (env.dayPhase - 0.25) / 0.75));
    const pulse = 0.5 + 0.5 * Math.sin(env.time * 1.15 + (m.glowPhase ?? 0));
    for (const point of spotPoints) {
      r.circle(point.x, point.y, radius * 1.55, withAlpha(env.palette.mushroomSpot, night * (0.04 + pulse * 0.06)), true);
      r.circle(point.x, point.y, radius * 1.15, withAlpha(env.palette.mushroomSpot, night * (0.08 + pulse * 0.11)), true);
    }
  }
  r.shape(spots, { fill: env.palette.mushroomSpot, clip: capMask });
}

const ALL_MUSHROOMS: readonly Mushroom[] = [...LARGE, ...SMALL].sort((a, b) => a.y - b.y);

export class Mushrooms implements SceneObject {
  readonly id = 'mushrooms'; readonly name = 'Nấm rừng';
  readonly description = 'Nấm lớn và nấm nhỏ mọc thành cụm sát gốc cây và mép đất.';
  readonly algorithms = ['Ellipse polygon', 'Node-style transform', 'Mask clipping', 'Midpoint circle', 'Painter\'s algorithm'];
  readonly layer = Layer.SMALL_DECOR; readonly interactive = false;
  private readonly drawables: readonly GroundDrawable[] = ALL_MUSHROOMS.map((mushroom) => ({
    y: mushroom.y,
    draw: (r, env) => drawOne(r, env, mushroom),
  }));

  groundDrawables(): readonly GroundDrawable[] { return this.drawables; }
  draw(r: Renderer, env: Env): void { for (const mushroom of ALL_MUSHROOMS) drawOne(r, env, mushroom); }
}
