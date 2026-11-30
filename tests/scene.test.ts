import { describe, expect, it } from 'vitest';
import { createSceneObjects } from '../src/scene/index.ts';
import type { SceneObject } from '../src/scene/types.ts';

const obj = (id: string, layer: number): SceneObject => ({
  id, name: id, description: '', algorithms: [], layer, interactive: false,
  draw: () => {},
});

describe('toàn cảnh (scene/index.ts)', () => {
  it('gom mọi hàm create… của các vùng, bỏ export khác, sắp theo layer', () => {
    const objs = createSceneObjects({
      './b/index.ts': { createB: () => [obj('b1', 30), obj('b2', 5)], B: 1 },
      './a/index.ts': { createA: () => [obj('a1', 30)], helper: () => [obj('x', 0)] },
    });
    // a nạp trước b; cùng layer 30 giữ thứ tự nạp
    expect(objs.map((o) => o.id)).toEqual(['b2', 'a1', 'b1']);
  });

  it('nạp được các vùng đã merge trong repo', () => {
    const ids = createSceneObjects().map((o) => o.id);
    expect(ids).toEqual(expect.arrayContaining([
      'sky', 'stars', 'celestial', 'cloud-layer', 'mountains', 'forest', 'ground',
      'lake', 'fish', 'pebbles', 'boulders', 'reeds', 'bridge',
      'tree', 'house', 'fence', 'path', 'meadow', 'mushrooms', 'rabbit',
      'foreground-leaves', 'butterflies', 'fireflies', 'birds',
    ]));
  });

  it('xếp đúng thứ tự layer từ trời tới chim', () => {
    const ids = createSceneObjects().map((o) => o.id);
    expect(ids).toEqual([
      'sky', 'stars', 'celestial', 'cloud-layer', 'mountains', 'forest', 'ground',
      'lake', 'fish', 'pebbles', 'boulders', 'reeds', 'bridge',
      'foreground-bushes', 'tree', 'house', 'fence', 'path',
      'meadow', 'mushrooms', 'rabbit', 'foreground-leaves',
      'butterflies', 'fireflies', 'birds',
    ]);
  });
});
