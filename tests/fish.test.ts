import { describe, expect, it } from 'vitest';
import { mat3Apply } from '../src/core/mat3.ts';
import { Node } from '../src/core/node.ts';
import { DAY, NIGHT } from '../src/core/palette.ts';
import type { Renderer } from '../src/core/renderer-types.ts';
import { vec2, type Vec2 } from '../src/core/vec2.ts';
import {
  BUBBLES_PER_FISH,
  FISH_COUNT,
  FISH_ORBIT,
  FISH_RADIAL_MIN,
  FISH_SPECS,
  Fish,
  fishBubble,
  fishOrbitPoint,
  fishPose,
  fishTangent,
  type FishSpec,
} from '../src/scene/lakeside/fish.ts';
import { createLakesideObjects } from '../src/scene/lakeside/index.ts';
import { Layer } from '../src/scene/layers.ts';

type Call = { op: string; args: unknown[] };

function mockRenderer(): { r: Renderer; calls: Call[] } {
  const calls: Call[] = [];
  const makeMask = () => {
    const m = {
      polygon(points: readonly Vec2[]) {
        calls.push({ op: 'mask.polygon', args: [points.length] });
        return m;
      },
      circle(cx: number, cy: number, radius: number) {
        calls.push({ op: 'mask.circle', args: [cx, cy, radius] });
        return m;
      },
      ellipse(cx: number, cy: number, rx: number, ry: number) {
        calls.push({ op: 'mask.ellipse', args: [cx, cy, rx, ry] });
        return m;
      },
    };
    return m;
  };
  const r = {
    line: (...args: unknown[]) => calls.push({ op: 'line', args }),
    polyline: (...args: unknown[]) => calls.push({ op: 'polyline', args }),
    circle: (...args: unknown[]) => calls.push({ op: 'circle', args }),
    ellipse: (...args: unknown[]) => calls.push({ op: 'ellipse', args }),
    polygon: (...args: unknown[]) => calls.push({ op: 'polygon', args }),
    mask: makeMask,
    shape: (mask: unknown, style: unknown) => calls.push({ op: 'shape', args: [mask, style] }),
  } as unknown as Renderer;
  return { r, calls };
}

function insideLake(point: Vec2): boolean {
  const dx = (point.x - 1040) / 175;
  const dy = (point.y - 586) / 50;
  return dx * dx + dy * dy <= 1;
}

function poseMatrix(spec: FishSpec, time: number): ReturnType<Node['worldMatrix']> {
  const pose = fishPose(spec, time);
  const node = new Node();
  node.transform.x = pose.x;
  node.transform.y = pose.y;
  node.transform.rotation = pose.rotation;
  node.transform.scaleX = pose.scaleX;
  node.transform.scaleY = 1;
  return node.worldMatrix();
}

describe('hình học cá', () => {
  it('có 5 con, kích thước 26…46 px và đủ hai tông màu', () => {
    expect(FISH_COUNT).toBe(5);
    expect(FISH_SPECS).toHaveLength(FISH_COUNT);
    for (const spec of FISH_SPECS) {
      expect(spec.size).toBeGreaterThanOrEqual(26);
      expect(spec.size).toBeLessThanOrEqual(46);
    }
    expect(new Set(FISH_SPECS.map((spec) => spec.tone))).toEqual(new Set([0, 1]));
  });

  it('mỗi quỹ đạo bao phủ ít nhất 90% diện tích hồ và tâm cá ở trong bờ', () => {
    for (const spec of FISH_SPECS) {
      const orbitAreaRatio = (FISH_ORBIT.rx * spec.orbitScaleX * FISH_ORBIT.ry * spec.orbitScaleY)
        / (175 * 50) * (1 - FISH_RADIAL_MIN ** 2);
      expect(orbitAreaRatio).toBeGreaterThanOrEqual(0.9);
      for (let time = 0; time <= 120; time += 0.17) {
        const pose = fishPose(spec, time);
        expect(insideLake(pose), `${spec.size}px @ ${time.toFixed(2)}s`).toBe(true);
      }
    }
  });

  it('hướng bơi theo tiếp tuyến, không lật ngược thân', () => {
    for (const spec of FISH_SPECS) {
      const smooth: FishSpec = { ...spec, bob: 0 };
      for (let time = 0; time <= 30; time += 0.23) {
        const tangent = fishTangent(smooth, time);
        const ahead = fishOrbitPoint(smooth, time + 0.001);
        const behind = fishOrbitPoint(smooth, time - 0.001);
        const finite = vec2(ahead.x - behind.x, ahead.y - behind.y);
        const length = Math.hypot(finite.x, finite.y);
        expect(tangent.x * finite.x / length + tangent.y * finite.y / length).toBeGreaterThan(0.9999);

        const pose = fishPose(spec, time);
        expect(Math.abs(pose.rotation)).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
        expect(Math.abs(pose.scaleX)).toBe(1);
        const matrix = poseMatrix(spec, time);
        const forward = mat3Apply(matrix, vec2(1, 0));
        const origin = mat3Apply(matrix, vec2(0, 0));
        const dx = forward.x - origin.x;
        const dy = forward.y - origin.y;
        const directionLength = Math.hypot(dx, dy);
        expect(dx * tangent.x / directionLength + dy * tangent.y / directionLength).toBeCloseTo(1, 6);
      }
    }
  });

  it('bong bóng nổi lên rồi trở lại đầu chu kỳ', () => {
    const spec = FISH_SPECS[0];
    const position = fishOrbitPoint(spec, 3);
    const a = fishBubble(spec, 0, 3, position);
    const b = fishBubble(spec, 0, 3.5, position);
    expect(b.y).toBeLessThan(a.y);
    expect(b.radius).toBeGreaterThan(a.radius);
    expect(b.alpha).toBeLessThan(a.alpha);
    const again = fishBubble(spec, 0, 3 + 1 / spec.bubbleSpeed, position);
    expect(again.y).toBeCloseTo(a.y, 6);
    expect(again.alpha).toBeCloseTo(a.alpha, 6);
    for (let time = 0; time < 20; time += 0.13) {
      const bubble = fishBubble(spec, 1, time, position);
      expect(bubble.alpha).toBeGreaterThanOrEqual(0);
      expect(bubble.alpha).toBeLessThanOrEqual(1);
    }
    expect(BUBBLES_PER_FISH).toBe(2);
  });

  it('là vật thể lớp FISH, không tương tác', () => {
    const fish = new Fish();
    expect(fish.id).toBe('fish');
    expect(fish.layer).toBe(Layer.FISH);
    expect(fish.interactive).toBe(false);
  });

  it('createLakesideObjects đăng ký cá cùng cầu', () => {
    const ids = createLakesideObjects().map((object) => object.id);
    expect(ids).toContain('fish');
    expect(ids).toContain('bridge');
  });
});

describe('vẽ cá', () => {
  it('vẽ 5 khối thân có viền ink, mắt và bong bóng bằng midpoint circle', () => {
    const fish = new Fish();
    const { r, calls } = mockRenderer();
    fish.update({ time: 2 } as never);
    fish.draw(r, { time: 2, dayPhase: 0, palette: DAY } as never);

    const shapes = calls.filter((call) => call.op === 'shape');
    expect(shapes).toHaveLength(FISH_COUNT);
    for (const shape of shapes) {
      const style = shape.args[1] as { fill: number; outline: number };
      expect([DAY.fish, DAY.fishDark]).toContain(style.fill);
      expect(style.outline).toBe(DAY.ink);
    }

    expect(calls.filter((call) => call.op === 'polyline')).toHaveLength(FISH_COUNT);
    expect(calls.filter((call) => call.op === 'circle').length)
      .toBeGreaterThanOrEqual(FISH_COUNT * (2 + BUBBLES_PER_FISH));
  });

  it('màu lấy từ palette đêm', () => {
    const fish = new Fish();
    const { r, calls } = mockRenderer();
    fish.draw(r, { time: 5, dayPhase: 1, palette: NIGHT } as never);
    const fills = calls
      .filter((call) => call.op === 'shape')
      .map((call) => (call.args[1] as { fill: number }).fill);
    expect(fills).toContain(NIGHT.fish);
    expect(fills).toContain(NIGHT.fishDark);
  });
});
