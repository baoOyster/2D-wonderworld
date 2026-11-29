import { mat3Apply, ellipsePolygon } from '../../core/mat3.ts';
import { Node } from '../../core/node.ts';
import type { Env, SceneObject } from '../types.ts';
import type { Renderer, WorldMask } from '../../core/renderer-types.ts';
import type { Vec2 } from '../../core/vec2.ts';

interface Bush { x: number; y: number; rx: number; ry: number; }
const PUFFS: Bush[] = [
  { x: 64, y: 474, rx: 19, ry: 14 }, { x: 86, y: 469, rx: 22, ry: 16 }, { x: 108, y: 475, rx: 17, ry: 13 },
  { x: 724, y: 475, rx: 20, ry: 14 }, { x: 747, y: 470, rx: 23, ry: 17 }, { x: 769, y: 476, rx: 18, ry: 13 },
];
const GROUPS = [PUFFS.slice(0, 3), PUFFS.slice(3, 6)]
  .map((cluster) => ({
    cluster,
    anchor: { x: cluster[1].x, y: cluster[1].y },
    baseY: Math.max(...cluster.map((puff) => puff.y + puff.ry)) - 1,
  }))
  .sort((a, b) => a.baseY - b.baseY);
const ROOTS = GROUPS.map(() => new Node());
const HOVERED = GROUPS.map(() => false);
const TRIGGERED_AT = GROUPS.map(() => -Infinity);

function makeBushMask(r: Renderer, cluster: Bush[], root: Node, anchor: Vec2): WorldMask {
  const mask = r.mask();
  const matrix = root.worldMatrix();
  for (const puff of cluster) {
    const points = ellipsePolygon(puff.x - anchor.x, puff.y - anchor.y, puff.rx, puff.ry, 20).map((point) => mat3Apply(matrix, point));
    mask.polygon(points);
  }
  return mask;
}

function pointerOver(pointer: Vec2 | null | undefined, cluster: Bush[]): boolean {
  return !!pointer && cluster.some((puff) => ((pointer.x - puff.x) / puff.rx) ** 2 + ((pointer.y - puff.y) / puff.ry) ** 2 <= 1);
}

export class Bushes implements SceneObject {
  readonly id = 'foreground-bushes'; readonly name = 'Bụi cây';
  readonly description = 'Các bụi lá thấp dọc mép đất và gốc cây.';
  readonly algorithms = ['Midpoint ellipse', 'Mask union', 'Node damped rotation', 'Three-tone shading'];
  readonly layer = 19; readonly interactive = false;
  draw(r: Renderer, env: Env): void {
    const pointer = (env as Env & { pointer?: Vec2 | null }).pointer;
    for (let i = 0; i < GROUPS.length; i++) {
      const { cluster, anchor, baseY } = GROUPS[i], root = ROOTS[i];
      const over = pointerOver(pointer, cluster);
      if (over && !HOVERED[i]) TRIGGERED_AT[i] = env.time;
      HOVERED[i] = over;
      const age = env.time - TRIGGERED_AT[i];
      const sway = age >= 0 && age < 1.35 ? Math.sin(age * 25) * Math.exp(-3.2 * age) * 0.16 : 0;
      root.transform = { x: anchor.x, y: anchor.y, rotation: sway, scaleX: 1, scaleY: 1 };
      const span = (cluster[cluster.length - 1].x + cluster[cluster.length - 1].rx) - (cluster[0].x - cluster[0].rx);
      r.ellipse(anchor.x, baseY, span * 0.46, 5, env.palette.shadow, true);
      const mask = makeBushMask(r, cluster, root, anchor);
      r.shape(mask, { fill: env.palette.canopy, shade: env.palette.canopyDark, highlight: env.palette.canopyLight, outline: env.palette.inkSoft, outlineWidth: 1 });
      const center = cluster[Math.floor(cluster.length / 2)];
      const transformed = mat3Apply(root.worldMatrix(), { x: center.x - anchor.x - 5, y: center.y - anchor.y - center.ry * 0.45 });
      r.ellipse(transformed.x, transformed.y, 4, 2, env.palette.canopyLight, true);
    }
  }
}
