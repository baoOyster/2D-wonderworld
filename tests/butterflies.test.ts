import { describe, expect, it } from 'vitest';
import { mat3Apply } from '../src/core/mat3.ts';
import { Node } from '../src/core/node.ts';
import { DAY } from '../src/core/palette.ts';
import type { Renderer } from '../src/core/renderer-types.ts';
import { vec2, type Vec2 } from '../src/core/vec2.ts';
import {
  BUTTERFLY_COUNT,
  BUTTERFLY_PATH,
  BUTTERFLY_PATH_POINTS,
  BUTTERFLY_SPECS,
  Butterflies,
  bezierPoint,
  bezierTangent,
  butterflyFlight,
  pathPoint,
  pathTangent,
  wingFlap,
  type BezierSegment,
  type ButterflySpec,
} from '../src/scene/effects/butterflies.ts';
import { createEffects } from '../src/scene/effects/index.ts';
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

function forwardVector(spec: ButterflySpec, time: number): Vec2 {
  const pose = butterflyFlight(spec, time);
  const node = new Node();
  node.transform.x = pose.x;
  node.transform.y = pose.y;
  node.transform.rotation = pose.rotation;
  const matrix = node.worldMatrix();
  const origin = mat3Apply(matrix, vec2(0, 0));
  const head = mat3Apply(matrix, vec2(0, -1));
  return vec2(head.x - origin.x, head.y - origin.y);
}

describe('đường bay Bézier khép kín', () => {
  it('có 4 đoạn nối tiếp, đầu cuối trùng nhau', () => {
    expect(BUTTERFLY_PATH_POINTS).toHaveLength(4);
    expect(BUTTERFLY_PATH).toHaveLength(4);
    for (let i = 0; i < BUTTERFLY_PATH.length; i++) {
      const current = BUTTERFLY_PATH[i];
      const next = BUTTERFLY_PATH[(i + 1) % BUTTERFLY_PATH.length];
      expect(current.p3.x).toBeCloseTo(next.p0.x, 9);
      expect(current.p3.y).toBeCloseTo(next.p0.y, 9);
    }
  });

  it('tiếp tuyến liên tục tại các điểm nối', () => {
    for (let i = 0; i < BUTTERFLY_PATH.length; i++) {
      const end = bezierTangent(BUTTERFLY_PATH[i], 1);
      const start = bezierTangent(BUTTERFLY_PATH[(i + 1) % BUTTERFLY_PATH.length], 0);
      const endLength = Math.hypot(end.x, end.y);
      const startLength = Math.hypot(start.x, start.y);
      expect(end.x * start.x / endLength / startLength + end.y * start.y / endLength / startLength)
        .toBeGreaterThan(0.999999);
    }
  });

  it('de Casteljau cho đúng điểm đầu, cuối và điểm giữa', () => {
    const segment: BezierSegment = {
      p0: vec2(0, 0),
      p1: vec2(0, 10),
      p2: vec2(10, 10),
      p3: vec2(10, 0),
    };
    expect(bezierPoint(segment, 0)).toEqual(vec2(0, 0));
    expect(bezierPoint(segment, 1)).toEqual(vec2(10, 0));
    const middle = bezierPoint(segment, 0.5);
    expect(middle.x).toBeCloseTo(5, 9);
    expect(middle.y).toBeCloseTo(7.5, 9);
  });

  it('quỹ đạo nằm quanh cụm hoa trái và mép dưới tán cây', () => {
    for (let i = 0; i <= 1000; i++) {
      const point = pathPoint(BUTTERFLY_PATH, i / 1000);
      expect(point.x).toBeGreaterThan(110);
      expect(point.x).toBeLessThan(340);
      expect(point.y).toBeGreaterThan(280);
      expect(point.y).toBeLessThan(620);
    }
  });

  it('pathPoint/pathTangent nhận tham số ngoài [0,1]', () => {
    const a = pathPoint(BUTTERFLY_PATH, 0.3);
    const b = pathPoint(BUTTERFLY_PATH, 1.3);
    expect(b.x).toBeCloseTo(a.x, 9);
    expect(b.y).toBeCloseTo(a.y, 9);
    const t = pathTangent(BUTTERFLY_PATH, -0.2);
    expect(Number.isFinite(t.x)).toBe(true);
    expect(Number.isFinite(t.y)).toBe(true);
  });
});

describe('bay và gập cánh', () => {
  it('10 con bướm lệch pha, bay kín vòng và hướng theo tiếp tuyến', () => {
    expect(BUTTERFLY_COUNT).toBe(10);
    for (const spec of BUTTERFLY_SPECS) {
      const smooth: ButterflySpec = { ...spec, bob: 0 };
      for (let time = 0; time <= 20; time += 0.31) {
        const pose = butterflyFlight(smooth, time);
        const forward = forwardVector(smooth, time);
        const tangent = pathTangent(BUTTERFLY_PATH, ((smooth.phase + time * smooth.speed) % 1 + 1) % 1);
        const forwardLength = Math.hypot(forward.x, forward.y);
        const tangentLength = Math.hypot(tangent.x, tangent.y);
        expect(forward.x * tangent.x / forwardLength / tangentLength
          + forward.y * tangent.y / forwardLength / tangentLength).toBeCloseTo(1, 6);
      }
      const start = butterflyFlight(smooth, 0);
      const looped = butterflyFlight(smooth, 1 / smooth.speed);
      expect(looped.x).toBeCloseTo(start.x, 6);
      expect(looped.y).toBeCloseTo(start.y, 6);
      expect(looped.rotation).toBeCloseTo(start.rotation, 6);
    }
    const positions = BUTTERFLY_SPECS.map((spec) => butterflyFlight(spec, 0));
    expect(new Set(positions.map((pose) => `${pose.x.toFixed(2)},${pose.y.toFixed(2)}`)).size)
      .toBe(BUTTERFLY_COUNT);
  });

  it('cánh gập trong khoảng 0.25…1, trái phải đối xứng cùng pha', () => {
    expect(wingFlap(0, 0)).toBeCloseTo(0.25, 9);
    expect(wingFlap(Math.PI / 20, 0)).toBeCloseTo(1, 9);
    for (let time = 0; time < 5; time += 0.01) {
      const flap = wingFlap(time, 0.7);
      expect(flap).toBeGreaterThanOrEqual(0.25);
      expect(flap).toBeLessThanOrEqual(1);
    }

    const butterflies = new Butterflies();
    butterflies.update({ time: 1.23 } as never);
    for (const wings of butterflies.wingNodes) {
      expect(wings.leftFront.transform.scaleX).toBeCloseTo(wings.rightFront.transform.scaleX, 12);
      expect(wings.leftBack.transform.scaleX).toBeCloseTo(wings.rightBack.transform.scaleX, 12);
    }
  });

  it('dùng Node cho gốc và 4 cánh mỗi con', () => {
    const butterflies = new Butterflies();
    expect(butterflies.roots).toHaveLength(BUTTERFLY_COUNT);
    expect(butterflies.wingNodes).toHaveLength(BUTTERFLY_COUNT);
    for (let i = 0; i < BUTTERFLY_COUNT; i++) {
      expect(butterflies.roots[i].children).toHaveLength(4);
    }
  });

  it('là vật thể lớp BUTTERFLY, không tương tác', () => {
    const butterflies = new Butterflies();
    expect(butterflies.id).toBe('butterflies');
    expect(butterflies.layer).toBe(Layer.BUTTERFLY);
    expect(butterflies.interactive).toBe(false);
  });

  it('createEffects đăng ký bướm', () => {
    expect(createEffects().map((object) => object.id)).toContain('butterflies');
  });
});

describe('vẽ bướm', () => {
  it('vẽ 4 cánh + đốm + thân có viền ink, râu bằng Bresenham', () => {
    const butterflies = new Butterflies();
    const { r, calls } = mockRenderer();
    butterflies.draw(r, { time: 2.4, dayPhase: 0, palette: DAY } as never);

    const shapes = calls.filter((call) => call.op === 'shape');
    expect(shapes.length).toBeGreaterThanOrEqual(BUTTERFLY_COUNT * 3);
    const styles = shapes.map((call) => call.args[1] as { fill: number; outline?: number; clip?: unknown });
    for (const style of styles) {
      expect(Number.isFinite(style.fill)).toBe(true);
      if (style.clip === undefined) expect(style.outline).toBe(DAY.ink);
    }

    const lines = calls.filter((call) => call.op === 'line');
    expect(lines).toHaveLength(BUTTERFLY_COUNT * 2);
    for (const line of lines) expect(line.args[6]).toBe('bresenham');

    const fills = styles.map((style) => style.fill);
    expect(fills).toContain(DAY.butterflyA);
    expect(fills).toContain(DAY.butterflyB);
    expect(fills).toContain(DAY.butterflyC);
    expect(fills).toContain(DAY.mushroomSpot);
  });
});
