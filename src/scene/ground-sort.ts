import type { Renderer } from '../core/renderer-types.ts';
import { Layer } from './layers.ts';
import type { Env, GroundDrawable, SceneObject } from './types.ts';

interface SortEntry {
  readonly item: GroundDrawable;
  readonly order: number;
}

/** Hook cho `World` chèn cache raster vào giữa thứ tự vẽ. */
export interface DrawHooks {
  /**
   * Vẽ cả nhóm ground đã sắp theo y. Trả `true` nếu đã vẽ (cache), `false` để
   * `drawSceneObjects` vẽ từng mục như thường.
   */
  drawGround?(items: readonly GroundDrawable[], renderer: Renderer, env: Env): boolean;
}

function isDeferredGroundObject(obj: SceneObject): boolean {
  const isGroundLayer = obj.layer >= Layer.FLOWER && obj.layer <= Layer.RABBIT;
  const isLakesideDepthLayer = obj.layer === Layer.ROCK || obj.layer === Layer.BRIDGE;
  return (isGroundLayer || isLakesideDepthLayer) && typeof obj.groundDrawables === 'function';
}

/**
 * Vẽ danh sách `SceneObject` đã sắp theo `layer`.
 *
 * Giữ thứ tự cố định cho các lớp nền, kiến trúc tĩnh (`tree`/`house`/`fence`/`path`),
 * lá tiền cảnh và vật bay/overlay; các vật thể triển khai `groundDrawables` từ
 * (`Boulders`, `Bridge`, `Reeds`, `Meadow`, `Mushrooms`, `Bushes`, `Rabbit`)
 * được hoãn lại để gom chung và sắp xếp theo điểm neo `y`
 * tiếp đất tăng dần (painter's algorithm: `y` nhỏ vẽ trước, `y` lớn vẽ sau).
 */
export function drawSceneObjects(
  objects: readonly SceneObject[],
  renderer: Renderer,
  env: Env,
  hooks?: DrawHooks,
): void {
  let groundEntries: SortEntry[] = [];

  const flushGround = (): void => {
    if (groundEntries.length === 0) return;
    groundEntries.sort((a, b) => a.item.y - b.item.y || a.order - b.order);
    const items = groundEntries.map((entry) => entry.item);
    const cached = hooks?.drawGround?.(items, renderer, env) === true;
    if (!cached) {
      for (const item of items) item.draw(renderer, env);
    }
    groundEntries = [];
  };

  for (const obj of objects) {
    if (isDeferredGroundObject(obj)) {
      for (const item of obj.groundDrawables!(env)) {
        groundEntries.push({ item, order: groundEntries.length });
      }
      continue;
    }
    if (obj.layer > Layer.RABBIT) {
      flushGround();
    }
    obj.draw(renderer, env);
  }
  flushGround();
}
