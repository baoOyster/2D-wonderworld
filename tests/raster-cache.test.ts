import { describe, expect, it } from 'vitest';
import { Camera } from '../src/core/camera.ts';
import { Framebuffer } from '../src/core/framebuffer.ts';
import { DAY, NIGHT, type Palette } from '../src/core/palette.ts';
import { Renderer } from '../src/core/renderer.ts';
import type { Theme } from '../src/scene/theme.ts';
import type { Env, GroundDrawable, SceneObject } from '../src/scene/types.ts';
import { World } from '../src/scene/world.ts';

class TestTheme implements Theme {
  phase = 0;
  isNight = false;
  current: Palette = DAY;
  palette(): Palette { return this.current; }
  toggle(): void { this.current = NIGHT; this.phase = 1; this.isNight = true; }
  update(): void {}
}

interface ObjectOptions {
  layer?: number;
  cacheStatic?: boolean;
  cacheOpaque?: boolean;
  rasterKey?: (env: Env) => number | string;
  draw?: SceneObject['draw'];
  groundDrawables?: (env: Env) => readonly GroundDrawable[];
}

function makeObject(id: string, options: ObjectOptions = {}): SceneObject {
  return {
    id,
    name: id,
    description: '',
    algorithms: [],
    layer: options.layer ?? 1,
    interactive: false,
    cacheStatic: options.cacheStatic,
    cacheOpaque: options.cacheOpaque,
    rasterKey: options.rasterKey,
    groundDrawables: options.groundDrawables,
    draw: options.draw ?? (() => {}),
  };
}

function harness(objects: readonly SceneObject[]): {
  camera: Camera;
  framebuffer: Framebuffer;
  renderer: Renderer;
  theme: TestTheme;
  world: World;
} {
  const framebuffer = new Framebuffer(64, 64);
  const camera = new Camera();
  const renderer = new Renderer(framebuffer, camera);
  const theme = new TestTheme();
  const world = new World(camera, objects, theme, {}, {
    framebuffer,
    makeRenderer: (fb) => new Renderer(fb, camera),
  });
  return { camera, framebuffer, renderer, theme, world };
}

/** Khung đầu vẽ thẳng (camera mới), khung sau dựng cache. */
function frame(world: World, renderer: Renderer, time: number): void {
  world.update(1 / 60, time);
  world.draw(renderer);
}

describe('SceneRasterCache', () => {
  it('cache vật có rasterKey; cùng khoá không vẽ lại, khoá mới thì vẽ lại', () => {
    let draws = 0;
    const object = makeObject('animated', {
      rasterKey: (env) => Math.floor(env.time * 10),
      draw: (r) => {
        draws++;
        r.line(0, 0, 0, 0, 0xff0000ff, 1);
      },
    });
    const { framebuffer, renderer, world } = harness([object]);

    frame(world, renderer, 0); // camera mới → vẽ thẳng
    frame(world, renderer, 0.01); // dựng cache
    expect(draws).toBe(2);
    expect(framebuffer.getPixel(0, 0)).toBe(0xff0000ff);
    expect(world.cacheLayers).toBe(1);

    frame(world, renderer, 0.02);
    expect(draws).toBe(2);

    frame(world, renderer, 0.2);
    expect(draws).toBe(3);
  });

  it('camera đổi thì vẽ thẳng một khung rồi dựng lại cache', () => {
    let draws = 0;
    const object = makeObject('object', {
      rasterKey: () => 0,
      draw: () => { draws++; },
    });
    const { camera, renderer, world } = harness([object]);

    frame(world, renderer, 0);
    frame(world, renderer, 0);
    expect(draws).toBe(2);

    camera.zoom = 2;
    frame(world, renderer, 0); // bypass cache
    expect(draws).toBe(3);
    frame(world, renderer, 0); // dựng lại cache ở zoom mới
    expect(draws).toBe(4);
    frame(world, renderer, 0);
    expect(draws).toBe(4);
  });

  it('palette đổi thì lớp cache vẽ lại', () => {
    let draws = 0;
    const object = makeObject('object', {
      rasterKey: () => 0,
      draw: () => { draws++; },
    });
    const { renderer, world } = harness([object]);

    frame(world, renderer, 0);
    frame(world, renderer, 0);
    expect(draws).toBe(2);

    world.toggleDayNight();
    frame(world, renderer, 1);
    expect(draws).toBe(3);
  });

  it('gộp các vật cacheStatic kề nhau thành một lớp, không vẽ lại khi tĩnh', () => {
    let a = 0;
    let b = 0;
    const objects = [
      makeObject('a', { layer: 0, cacheStatic: true, draw: () => { a++; } }),
      makeObject('b', { layer: 4, cacheStatic: true, draw: () => { b++; } }),
    ];
    const { renderer, world } = harness(objects);

    frame(world, renderer, 0);
    frame(world, renderer, 0);
    expect([a, b]).toEqual([2, 2]);
    expect(world.cacheLayers).toBe(1);

    frame(world, renderer, 0);
    expect([a, b]).toEqual([2, 2]);
  });

  it('lớp cache đục chép đè toàn khung', () => {
    const object = makeObject('sky', {
      layer: 0,
      cacheStatic: true,
      cacheOpaque: true,
      draw: (r) => { r.polygon([{ x: 0, y: 0 }, { x: 64, y: 0 }, { x: 64, y: 64 }, { x: 0, y: 64 }], 0x123456ff); },
    });
    const { framebuffer, renderer, world } = harness([object]);

    frame(world, renderer, 0);
    frame(world, renderer, 0);
    // RENDER_SCALE = 1.5: world 64 → pixel 96 nằm ngoài framebuffer 64.
    expect(framebuffer.getPixel(0, 0)).toBe(0x123456ff);
  });

  it('cache nhóm ground giữ thứ tự và chỉ vẽ lại theo khoá thời gian', () => {
    const order: string[] = [];
    const ground = makeObject('ground-items', {
      layer: 30,
      groundDrawables: () => [
        { y: 2, draw: () => { order.push('second'); } },
        { y: 1, draw: () => { order.push('first'); } },
      ],
    });
    const { renderer, world } = harness([ground]);

    frame(world, renderer, 0);
    frame(world, renderer, 0);
    expect(order).toEqual(['first', 'second', 'first', 'second']);
    expect(world.cacheLayers).toBe(1);

    frame(world, renderer, 0);
    expect(order).toHaveLength(4);

    frame(world, renderer, 1);
    expect(order).toEqual(['first', 'second', 'first', 'second', 'first', 'second']);
  });

  it('không cache vật có groundDrawables bằng rasterKey để giữ thứ tự hoạ sĩ', () => {
    let draws = 0;
    const object = makeObject('deferred', {
      layer: 30,
      rasterKey: () => 0,
      draw: () => { draws++; },
      groundDrawables: () => [{ y: 1, draw: () => { draws++; } }],
    });
    const { renderer, world } = harness([object]);

    frame(world, renderer, 0);
    frame(world, renderer, 0);

    // Mỗi khung chỉ vẽ qua groundDrawables, không qua draw trực tiếp.
    expect(draws).toBe(2);
  });
});
