/**
 * Bãi hoa cỏ tiền cảnh (#17): gộp hoa và cỏ thành một vật thể để vẽ chung theo
 * độ sâu (thuật toán hoạ sĩ, painter's algorithm).
 *
 * Mọi bông hoa và khóm cỏ được sắp theo y của gốc: gốc càng cao (xa hơn) vẽ
 * trước, gốc càng thấp (gần hơn) vẽ sau. Nhờ vậy vật mọc phía trên trong hình
 * không bao giờ che vật mọc phía dưới nó.
 */
import type { Renderer } from '../../core/renderer-types.ts';
import { pointInPolygon } from '../../core/hit-test.ts';
import type { Vec2 } from '../../core/vec2.ts';
import { Layer } from '../layers.ts';
import type { Env, GroundDrawable, SceneObject } from '../types.ts';
import { Flowers } from './flowers.ts';
import { Grass } from './grass.ts';

/** Một mục trong thứ tự vẽ: hoa hoặc khóm cỏ, chỉ số và y gốc. */
export interface MeadowItem {
  readonly kind: 'flower' | 'tuft';
  readonly index: number;
  readonly y: number;
}

/** Thứ tự vẽ theo y gốc tăng dần; cùng y thì cỏ trước hoa. */
export function meadowOrder(flowers: Flowers, grass: Grass): MeadowItem[] {
  const items: MeadowItem[] = [
    ...grass.tufts.map((t, index) => ({ kind: 'tuft' as const, index, y: t.base.y })),
    ...flowers.specs.map((f, index) => ({ kind: 'flower' as const, index, y: f.base.y })),
  ];
  return items.sort((a, b) => a.y - b.y || (a.kind === b.kind ? 0 : a.kind === 'tuft' ? -1 : 1));
}

export class Meadow implements SceneObject {
  readonly id = 'meadow';
  readonly name = 'Hoa và cỏ';
  readonly description = 'Hoa nhiều màu và các khóm cỏ ở tiền cảnh, lay nhẹ theo gió.';
  readonly algorithms: readonly string[];
  readonly layer = Layer.FLOWER;
  readonly interactive = true;

  readonly flowers: Flowers;
  readonly grass: Grass;
  readonly order: readonly MeadowItem[];
  private readonly drawables: readonly GroundDrawable[];

  constructor(flowers = new Flowers(), grass = new Grass()) {
    this.flowers = flowers;
    this.grass = grass;
    this.order = meadowOrder(flowers, grass);
    this.drawables = this.order.map((it) => ({
      y: it.y,
      draw: it.kind === 'flower'
        ? (r, env) => this.flowers.drawFlower(r, env.palette, it.index, env.dayPhase)
        : (r, env) => this.grass.drawTuft(r, env.palette, it.index),
    }));
    this.algorithms = [...flowers.algorithms, ...grass.algorithms, 'Thuật toán hoạ sĩ (sắp theo y gốc)'];
  }

  update(env: Env): void {
    this.flowers.update(env);
    this.grass.update(env);
  }

  groundDrawables(): readonly GroundDrawable[] {
    return this.drawables;
  }

  hitPolygons(env: Env): Vec2[][] {
    return [...this.flowers.hitPolygons(env), ...this.grass.hitPolygons(env)];
  }

  /** Trả về Hoa hoặc Cỏ theo đúng thứ tự hoạ sĩ, để panel hiện đúng mô tả. */
  hitTargetAt(point: Vec2, env: Env): SceneObject | null {
    const flowerPolygons = this.flowers.hitPolygons(env);
    const grassPolygons = this.grass.hitPolygons(env);
    for (let i = this.order.length - 1; i >= 0; i--) {
      const item = this.order[i];
      const polygons = item.kind === 'flower' ? flowerPolygons : grassPolygons;
      const polygon = polygons[item.index];
      if (polygon && pointInPolygon(point, polygon)) {
        return item.kind === 'flower' ? this.flowers : this.grass;
      }
    }
    return null;
  }

  draw(r: Renderer, env: Env): void {
    this.update(env);
    for (const it of this.order) {
      if (it.kind === 'flower') this.flowers.drawFlower(r, env.palette, it.index, env.dayPhase);
      else this.grass.drawTuft(r, env.palette, it.index);
    }
  }
}
