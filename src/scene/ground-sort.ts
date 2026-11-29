import type { Renderer } from '../core/renderer-types.ts';
import { Layer } from './layers.ts';
import type { Env, GroundDrawable, SceneObject } from './types.ts';

interface SortEntry {
  readonly item: GroundDrawable;
  readonly order: number;
}

function inGroundPlane(obj: SceneObject): boolean {
  return obj.layer >= Layer.FLOWER && obj.layer <= Layer.RABBIT && typeof obj.groundDrawables === 'function';
}

/**
 * Vẽ danh sách `SceneObject` đã sắp theo `layer`.
 *
 * Giữ thứ tự cố định cho các layer kiến trúc (nền, hồ/cầu, cây/nhà/rào/lối đi,
 * lá tiền cảnh, vật bay); riêng các vật thể cắm/đứng trên mặt phẳng đất
 * (`Layer.FLOWER..Layer.RABBIT`) được gom lại và sắp xếp theo điểm neo `y`
 * tiếp đất (painter's algorithm: `y` nhỏ hơn vẽ trước, `y` lớn hơn vẽ sau).
 */
export function drawSceneObjects(
  objects: readonly SceneObject[],
  renderer: Renderer,
  env: Env,
): void {
  let groundEntries: SortEntry[] = [];

  const flushGround = (): void => {
    if (groundEntries.length === 0) return;
    groundEntries.sort((a, b) => a.item.y - b.item.y || a.order - b.order);
    for (const entry of groundEntries) {
      entry.item.draw(renderer, env);
    }
    groundEntries = [];
  };

  for (const obj of objects) {
    if (inGroundPlane(obj)) {
      for (const item of obj.groundDrawables!(env)) {
        groundEntries.push({ item, order: groundEntries.length });
      }
      continue;
    }
    flushGround();
    obj.draw(renderer, env);
  }
  flushGround();
}
