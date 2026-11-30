import type { SceneObject } from './types.ts';

type RegionModule = Record<string, unknown>;

/**
 * Mọi vùng cảnh: `src/scene/<vùng>/index.ts`.
 *
 * Vùng mới merge chỉ cần export hàm `create…()`; không ai phải sửa file này
 * hay `main.ts`. Vật thể vẽ theo `layer` tăng dần; cùng layer giữ thứ tự nạp.
 */
const regions = import.meta.glob<RegionModule>('./*/index.ts', { eager: true });

/**
 * Gom toàn cảnh từ mọi hàm `create…()` của các vùng, sắp theo layer.
 *
 * Tham số `mods` chỉ dùng cho test (thay bảng module do Vite nạp).
 */
export function createSceneObjects(mods: Record<string, RegionModule> = regions): SceneObject[] {
  const objects: SceneObject[] = [];
  for (const path of Object.keys(mods).sort()) {
    for (const [name, value] of Object.entries(mods[path])) {
      if (!name.startsWith('create') || typeof value !== 'function') continue;
      const made = (value as () => unknown)();
      if (Array.isArray(made)) objects.push(...(made as SceneObject[]));
    }
  }
  // Array.prototype.sort ổn định: cùng layer giữ thứ tự nạp
  return objects.sort((a, b) => a.layer - b.layer);
}
