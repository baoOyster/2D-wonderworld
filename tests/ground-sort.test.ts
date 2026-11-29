import { describe, expect, it } from 'vitest';
import { Camera } from '../src/core/camera.ts';
import { DAY } from '../src/core/palette.ts';
import type { Renderer } from '../src/core/renderer-types.ts';
import { Meadow } from '../src/scene/foreground/meadow.ts';
import { drawSceneObjects } from '../src/scene/ground-sort.ts';
import { Layer } from '../src/scene/layers.ts';
import { Bridge } from '../src/scene/lakeside/bridge.ts';
import { Boulders } from '../src/scene/rocks/rocks.ts';
import { Reeds } from '../src/scene/rocks/reeds.ts';
import type { Env, GroundDrawable, SceneObject } from '../src/scene/types.ts';

function makeEnv(): Env {
  return {
    time: 0,
    dt: 1 / 60,
    dayPhase: 0,
    palette: DAY,
    camera: new Camera(),
  };
}

function noopRenderer(): Renderer {
  const mask = {
    polygon: () => mask,
    ellipse: () => mask,
    circle: () => mask,
    union: () => mask,
    intersect: () => mask,
    subtract: () => mask,
    clear: () => mask,
    isEmpty: () => false,
  };
  return {
    mask: () => mask,
    shape: () => {},
    ellipse: () => {},
    polygon: () => {},
    polyline: () => {},
    circle: () => {},
    line: () => {},
  } as unknown as Renderer;
}

function staticObj(id: string, layer: number, log: string[]): SceneObject {
  return {
    id,
    name: id,
    description: '',
    algorithms: [],
    layer,
    interactive: false,
    draw: () => {
      log.push(id);
    },
  };
}

function wrapGround(
  obj: SceneObject,
  tag: string,
  log: Array<{ tag: string; y: number }>,
): SceneObject {
  return {
    id: obj.id,
    name: obj.name,
    description: obj.description,
    algorithms: obj.algorithms,
    layer: obj.layer,
    interactive: obj.interactive,
    draw: (r, env) => obj.draw(r, env),
    groundDrawables: (env) =>
      (obj.groundDrawables?.(env) ?? []).map((item): GroundDrawable => ({
        y: item.y,
        draw: (r, e) => {
          log.push({ tag, y: item.y });
          item.draw(r, e);
        },
      })),
  };
}

describe('drawSceneObjects ground sorting', () => {
  it('sắp chung Boulders và Bridge với cỏ/hoa/nấm/bụi/thỏ theo y tăng dần, giữ kiến trúc tĩnh và overlay đúng chỗ', () => {
    const log: string[] = [];
    const env = makeEnv();
    const renderer = noopRenderer();

    const objects: SceneObject[] = [
      staticObj('lake', Layer.LAKE, log),
      {
        id: 'boulders',
        name: 'boulders',
        description: '',
        algorithms: [],
        layer: Layer.ROCK,
        interactive: false,
        draw: () => log.push('boulders:fallback'),
        groundDrawables: () => [
          { y: 536, draw: () => log.push('boulder:536') },
          { y: 631, draw: () => log.push('boulder:631') },
        ],
      },
      {
        id: 'bridge',
        name: 'bridge',
        description: '',
        algorithms: [],
        layer: Layer.BRIDGE,
        interactive: true,
        draw: () => log.push('bridge:fallback'),
        groundDrawables: () => [{ y: 575, draw: () => log.push('bridge:575') }],
      },
      staticObj('bushes', 19, log),
      staticObj('tree', Layer.TREE, log),
      staticObj('house', Layer.HOUSE, log),
      staticObj('fence', Layer.FENCE, log),
      staticObj('path', Layer.PATH, log),
      {
        id: 'meadow',
        name: 'meadow',
        description: '',
        algorithms: [],
        layer: Layer.FLOWER,
        interactive: false,
        draw: () => log.push('meadow:fallback'),
        groundDrawables: () => [
          { y: 500, draw: () => log.push('grass:500') },
          { y: 555, draw: () => log.push('grass:555') },
          { y: 600, draw: () => log.push('grass:600') },
          { y: 660, draw: () => log.push('grass:660') },
        ],
      },
      {
        id: 'mushrooms',
        name: 'mushrooms',
        description: '',
        algorithms: [],
        layer: Layer.SMALL_DECOR,
        interactive: false,
        draw: () => log.push('mushrooms:fallback'),
        groundDrawables: () => [{ y: 510, draw: () => log.push('mushroom:510') }],
      },
      {
        id: 'rabbit',
        name: 'rabbit',
        description: '',
        algorithms: [],
        layer: Layer.RABBIT,
        interactive: true,
        draw: () => log.push('rabbit:fallback'),
        groundDrawables: () => [{ y: 588, draw: () => log.push('rabbit:588') }],
      },
      staticObj('leaf-fg', Layer.LEAF_FG, log),
      staticObj('bird', Layer.BIRD, log),
    ];

    drawSceneObjects(objects, renderer, env);

    expect(log).toEqual([
      'lake',
      'bushes',
      'tree',
      'house',
      'fence',
      'path',
      'grass:500',
      'mushroom:510',
      'boulder:536',
      'grass:555',
      'bridge:575',
      'rabbit:588',
      'grass:600',
      'boulder:631',
      'grass:660',
      'leaf-fg',
      'bird',
    ]);
  });

  it('sắp xen kẽ Meadow, Boulders và Bridge thật theo y tăng dần', () => {
    const env = makeEnv();
    const renderer = noopRenderer();
    const staticLog: string[] = [];
    const groundLog: Array<{ tag: string; y: number }> = [];

    const boulders = new Boulders();
    const bridge = new Bridge();
    const meadow = new Meadow();
    const reeds = new Reeds();

    const objects: SceneObject[] = [
      wrapGround(boulders, 'boulder', groundLog),
      wrapGround(bridge, 'bridge', groundLog),
      wrapGround(reeds, 'reed', groundLog),
      staticObj('tree', Layer.TREE, staticLog),
      staticObj('path', Layer.PATH, staticLog),
      wrapGround(meadow, 'meadow', groundLog),
      staticObj('leaf-fg', Layer.LEAF_FG, staticLog),
    ];

    drawSceneObjects(objects, renderer, env);

    expect(staticLog).toEqual(['tree', 'path', 'leaf-fg']);
    for (let i = 1; i < groundLog.length; i++) {
      expect(groundLog[i].y).toBeGreaterThanOrEqual(groundLog[i - 1].y);
    }

    const firstBoulderIdx = groundLog.findIndex((e) => e.tag === 'boulder');
    const lastBoulderIdx = groundLog.map((e) => e.tag).lastIndexOf('boulder');
    const bridgeIdx = groundLog.findIndex((e) => e.tag === 'bridge');
    const firstReedIdx = groundLog.findIndex((e) => e.tag === 'reed');
    const lastReedIdx = groundLog.map((e) => e.tag).lastIndexOf('reed');

    const earlyGrassIdx = groundLog.findIndex((e) => e.tag === 'meadow' && e.y < 530);
    const midGrassIdx = groundLog.findIndex((e) => e.tag === 'meadow' && e.y > 540 && e.y < 570);
    const lateGrassIdx = groundLog.findIndex((e) => e.tag === 'meadow' && e.y > 650);

    expect(earlyGrassIdx).toBeGreaterThanOrEqual(0);
    expect(midGrassIdx).toBeGreaterThanOrEqual(0);
    expect(lateGrassIdx).toBeGreaterThanOrEqual(0);

    // Cỏ y nhỏ vẽ trước đá bờ sau và trước cầu; cỏ giữa vẽ sau đá bờ sau và trước cầu; cỏ y lớn vẽ sau cả cầu lẫn đá bờ trước.
    expect(earlyGrassIdx).toBeLessThan(firstBoulderIdx);
    expect(earlyGrassIdx).toBeLessThan(bridgeIdx);
    expect(midGrassIdx).toBeGreaterThan(firstBoulderIdx);
    expect(midGrassIdx).toBeLessThan(bridgeIdx);
    expect(lateGrassIdx).toBeGreaterThan(bridgeIdx);
    expect(lateGrassIdx).toBeGreaterThan(lastBoulderIdx);
    expect(firstReedIdx).toBeGreaterThan(bridgeIdx);
    expect(groundLog.slice(firstReedIdx, lastReedIdx + 1).every((e) => e.y > 575)).toBe(true);
  });
});
