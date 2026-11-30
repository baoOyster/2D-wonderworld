import { describe, expect, it } from 'vitest';
import { Camera } from '../src/core/camera.ts';
import { RENDER_SCALE } from '../src/core/config.ts';
import type { Renderer } from '../src/core/renderer-types.ts';
import { vec2, type Vec2 } from '../src/core/vec2.ts';
import {
  HOVER_WIDTH_SCREEN,
  LABEL_PIXEL_SCALE,
  SELECTION_WIDTH_SCREEN,
  clampLabelPosition,
  offsetPolygon,
  screenToOverlay,
  selectionAlpha,
  topCenterAnchor,
  worldToOverlay,
} from '../src/scene/overlay.ts';
import { DayNightCycle } from '../src/scene/theme.ts';
import type { SceneObject } from '../src/scene/types.ts';
import { World } from '../src/scene/world.ts';
import { measureText } from '../src/core/font.ts';

const square = (x0: number, y0: number, x1: number, y1: number): Vec2[] => [
  vec2(x0, y0),
  vec2(x1, y0),
  vec2(x1, y1),
  vec2(x0, y1),
];

function object(id: string, name: string, polygons: Vec2[][]): SceneObject {
  return {
    id,
    name,
    description: '',
    algorithms: [],
    layer: 1,
    interactive: true,
    draw: () => {},
    hitPolygons: () => polygons,
  };
}

interface PolylineCall {
  points: readonly Vec2[];
  color: number;
  width: number;
}

interface TextCall {
  text: string;
  x: number;
  y: number;
  color: number;
  scale: number;
  align: string;
  shadow?: number;
}

function recorder() {
  const polylines: PolylineCall[] = [];
  const texts: TextCall[] = [];
  const renderer = {
    polyline(points: readonly Vec2[], color: number, width = 1): void {
      polylines.push({ points: [...points], color, width });
    },
    text(
      text: string,
      x: number,
      y: number,
      color: number,
      scale = 1,
      align = 'left',
      shadow?: number,
    ): void {
      texts.push({ text, x, y, color, scale, align, shadow });
    },
  } as unknown as Renderer;
  return { renderer, polylines, texts };
}

function drawWorld(world: World) {
  const rec = recorder();
  world.drawOverlay(rec.renderer);
  return rec;
}

describe('overlay coordinate helpers', () => {
  it('screen → overlay chia RENDER_SCALE; world → overlay đi qua camera', () => {
    expect(screenToOverlay(vec2(1920, 1080))).toEqual(vec2(1280, 720));

    const camera = new Camera();
    camera.zoom = 2;
    camera.panX = -100;
    camera.panY = -50;
    expect(worldToOverlay(camera, vec2(100, 100))).toEqual(vec2(100, 150));
  });

  it('offsetPolygon đẩy ra ngoài đúng chiều quay xuôi và ngược', () => {
    const ccw = square(0, 0, 10, 10);
    const expanded = offsetPolygon(ccw, 2);
    expect(expanded[0].x).toBeCloseTo(-Math.SQRT2, 9);
    expect(expanded[0].y).toBeCloseTo(-Math.SQRT2, 9);
    expect(expanded[1].x).toBeCloseTo(10 + Math.SQRT2, 9);
    expect(expanded[1].y).toBeCloseTo(-Math.SQRT2, 9);

    const cw = [...ccw].reverse();
    const expandedCw = offsetPolygon(cw, 2);
    expect(expandedCw[0].x).toBeCloseTo(-Math.SQRT2, 9);
    expect(expandedCw[0].y).toBeCloseTo(10 + Math.SQRT2, 9);
  });

  it('clampLabelPosition giữ nhãn trong viewport, chừa lề', () => {
    expect(
      clampLabelPosition(vec2(100, 100), { width: 50, height: 20 }, { width: 200, height: 100 }),
    ).toEqual(vec2(112, 72));
    expect(
      clampLabelPosition(vec2(500, 500), { width: 100, height: 40 }, { width: 200, height: 100 }),
    ).toEqual(vec2(92, 52));
    expect(
      clampLabelPosition(vec2(0, 0), { width: 100, height: 40 }, { width: 50, height: 30 }),
    ).toEqual(vec2(8, 8));
  });

  it('topCenterAnchor trả tâm trên hộp bao theo screen', () => {
    const camera = new Camera();
    const anchor = topCenterAnchor([square(100, 50, 200, 150)], camera);
    expect(anchor).toEqual(vec2(225, 75));
  });

  it('selectionAlpha nằm trong 0.65…1.0', () => {
    for (const time of [0, 0.2, 0.7, 1.4, 3.1]) {
      const alpha = selectionAlpha(time);
      expect(alpha).toBeGreaterThanOrEqual(0.65);
      expect(alpha).toBeLessThanOrEqual(1);
    }
    expect(selectionAlpha(Number.NaN)).toBe(1);
  });
});

describe('World overlay', () => {
  it('viền chọn dày 3px screen, có offset và pulse màu selection', () => {
    const camera = new Camera();
    const obj = object('den', 'Đèn lồng', [square(100, 100, 200, 200)]);
    const world = new World(camera, [obj], new DayNightCycle());
    world.update(0, 0.5);
    world.select(obj);

    const { polylines, texts } = drawWorld(world);
    expect(polylines).toHaveLength(1);
    expect(polylines[0].width).toBeCloseTo(SELECTION_WIDTH_SCREEN / RENDER_SCALE, 9);
    expect(polylines[0].points).toHaveLength(5);
    expect(polylines[0].color >>> 8).toBe(world.environment.palette.selection >>> 8);

    // Viền đẩy ra ngoài hit polygon.
    expect(polylines[0].points[0].x).toBeLessThan(100);
    expect(polylines[0].points[0].y).toBeLessThan(100);

    expect(texts.some((call) => call.text === 'Thế giới cổ tích' && call.align === 'center')).toBe(true);
    expect(texts.some((call) => call.text.startsWith('Bấm vào vật'))).toBe(true);
  });

  it('hover ở camera zoom 2 vẫn khớp vị trí; nhãn gần con trỏ', () => {
    const camera = new Camera();
    camera.zoom = 2;
    camera.panX = -100;
    camera.panY = -50;
    const obj = object('den', 'Đèn lồng', [square(100, 100, 200, 200)]);
    const world = new World(camera, [obj], new DayNightCycle());
    world.update(0, 0.5);

    const pointer = vec2(300, 375);
    expect(world.hoverFromScreen(pointer)?.id).toBe('den');

    const { polylines, texts } = drawWorld(world);
    expect(polylines).toHaveLength(1);
    expect(polylines[0].width).toBeCloseTo(HOVER_WIDTH_SCREEN / RENDER_SCALE, 9);
    expect(polylines[0].points[0].x).toBeCloseTo(100, 9);
    expect(polylines[0].points[0].y).toBeCloseTo(150, 9);

    const label = texts.find((call) => call.text === 'Đèn lồng');
    expect(label).toBeDefined();
    expect(label!.x).toBeCloseTo((pointer.x + 12) / RENDER_SCALE, 9);
    expect(label!.y).toBeCloseTo((pointer.y + 12) / RENDER_SCALE, 9);
  });

  it('hover object đang chọn không thêm viền hover (không nhấp nháy)', () => {
    const camera = new Camera();
    const obj = object('den', 'Đèn lồng', [square(100, 100, 200, 200)]);
    const world = new World(camera, [obj], new DayNightCycle());
    world.update(0, 0.5);
    world.select(obj);
    world.hoverFromScreen(vec2(225, 225));

    const { polylines } = drawWorld(world);
    expect(polylines).toHaveLength(1);
  });

  it('nhãn được kẹp khi con trỏ sát mép phải/dưới', () => {
    const camera = new Camera();
    const obj = object('den', 'Đèn lồng', [square(1200, 650, 1270, 710)]);
    const world = new World(camera, [obj], new DayNightCycle());
    world.update(0, 0.5);
    world.hoverFromScreen(vec2(1900, 1060));

    const { texts } = drawWorld(world);
    const label = texts.find((call) => call.text === 'Đèn lồng');
    expect(label).toBeDefined();

    const size = measureText('Đèn lồng', LABEL_PIXEL_SCALE);
    expect(label!.x * RENDER_SCALE).toBeLessThanOrEqual(1920 - size.width - 8 + 1e-9);
    expect(label!.y * RENDER_SCALE).toBeLessThanOrEqual(1080 - size.height - 8 + 1e-9);
  });
});
