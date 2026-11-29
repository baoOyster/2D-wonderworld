
import { describe, it, expect, vi } from 'vitest';

import {
  Fireflies,
  FIREFLY_DATA,
  fireflyVisibility,
  fireflyPosition,
  fireflyPulse,
  fireflyEmergence
} from '../src/scene/effects/fireflies.ts';

import { Layer } from '../src/scene/layers.ts';
import { HOLLOW_SEED } from '../src/scene/midground/tree.ts';
import { NIGHT } from '../src/core/palette.ts';

import type {
  Env,
  ClickContext
} from '../src/scene/types.ts';

import type {
  Renderer
} from '../src/core/renderer-types.ts';

function makeEnv(
  time: number,
  dayPhase: number
): Env {
  return {
    time,
    dayPhase,
    dt: 1 / 60,
    palette: NIGHT,
    camera: {} as Env['camera']
  };
}

describe('Fireflies geometry', () => {
  it('creates 100 fireflies, concentrated around the canopy and flowers', () => {
    expect(FIREFLY_DATA).toHaveLength(100);
    expect(FIREFLY_DATA.filter((data) => data.group === 0)).toHaveLength(40);
    expect(FIREFLY_DATA.filter((data) => data.group === 1)).toHaveLength(35);
    expect(FIREFLY_DATA.filter((data) => data.group === 2)).toHaveLength(25);
  });

  it('uses the correct scene layer', () => {
    const fireflies = new Fireflies();

    expect(fireflies.id).toBe('fireflies');
    expect(fireflies.layer).toBe(Layer.FIREFLY);
    expect(fireflies.interactive).toBe(true);
  });

  it('creates a node for each firefly', () => {
    const fireflies = new Fireflies();

    expect(fireflies.root.children).toHaveLength(100);
  });

  it('uses finite coordinates', () => {
    FIREFLY_DATA.forEach(data => {
      const p = fireflyPosition(data, 10);

      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.y)).toBe(true);
    });
  });

  it('moves fireflies over time', () => {
    const data = FIREFLY_DATA[0];

    const a = fireflyPosition(data, 0);
    const b = fireflyPosition(data, 2);

    expect(a).not.toEqual(b);
  });

  it('stagger-emerges the whole swarm from the hollow', () => {
    const first = FIREFLY_DATA[0];
    const start = first.emergeDelay ?? 0;
    const atHollow = fireflyPosition(first, start);
    const afterFlight = fireflyPosition(first, start + 2.5);
    const lastDelay = FIREFLY_DATA[99].emergeDelay ?? 0;

    expect(atHollow).toEqual(HOLLOW_SEED);
    expect(fireflyEmergence(first, start)).toBe(0);
    expect(fireflyEmergence(first, start + 0.28)).toBeCloseTo(1);
    expect(afterFlight).not.toEqual(HOLLOW_SEED);
    expect(lastDelay).toBeGreaterThan(start);
    expect(fireflyPosition(FIREFLY_DATA[99], lastDelay)).toEqual(HOLLOW_SEED);
  });
});

describe('Day and night visibility', () => {
  it('is invisible during daytime', () => {
    expect(fireflyVisibility(0)).toBe(0);
    expect(fireflyVisibility(0.4)).toBe(0);
  });

  it('is fully visible at night', () => {
    expect(fireflyVisibility(0.8)).toBeCloseTo(1);
    expect(fireflyVisibility(1)).toBe(1);
  });

  it('does not allow picking during daytime', () => {
    const fireflies = new Fireflies();

    expect(
      fireflies.hitPolygons(makeEnv(1, 0))
    ).toHaveLength(0);
  });

  it('provides hit polygons at night', () => {
    const fireflies = new Fireflies();
    const env = makeEnv(5, 1);

    fireflies.update(env);

    const areas = fireflies.hitPolygons(env);
    expect(areas).toHaveLength(100);

    // Mỗi vùng hit bám sát một đom đóm; không có vùng chữ nhật lớn
    // bắt nhầm click lên thân cây hoặc vật thể tương tác bên dưới.
    areas.forEach((polygon, i) => {
      const xs = polygon.map((point) => point.x);
      const ys = polygon.map((point) => point.y);
      const center = fireflies.fireflyNodes[i].transform;

      expect(Math.min(...xs)).toBeGreaterThan(center.x - 12);
      expect(Math.max(...xs)).toBeLessThan(center.x + 12);
      expect(Math.min(...ys)).toBeGreaterThan(center.y - 12);
      expect(Math.max(...ys)).toBeLessThan(center.y + 12);
    });
  });
});

describe('Firefly animation', () => {
  it('has a pulse between 0 and 1', () => {
    for (let t = 0; t < 10; t += 0.2) {
      const pulse = fireflyPulse(1.2, t);

      expect(pulse).toBeGreaterThanOrEqual(0);
      expect(pulse).toBeLessThanOrEqual(1);
    }
  });

  it('updates node positions', () => {
    const fireflies = new Fireflies();

    const before = fireflies.fireflyNodes[0].transform.x;

    fireflies.update(makeEnv(2, 1));

    const after = fireflies.fireflyNodes[0].transform.x;

    expect(after).not.toBe(before);
  });
});

describe('Firefly interaction', () => {
  it('selects the swarm when clicked at night', () => {
    const fireflies = new Fireflies();
    const select = vi.fn();

    const ctx = {
      env: makeEnv(1, 1),
      ui: { select }
    } as unknown as ClickContext;

    fireflies.onClick(ctx);

    expect(select).toHaveBeenCalledWith(fireflies);
  });

  it('does not activate during daytime', () => {
    const fireflies = new Fireflies();
    const select = vi.fn();

    fireflies.onClick({
      env: makeEnv(1, 0),
      ui: { select }
    } as unknown as ClickContext);

    expect(select).not.toHaveBeenCalled();
  });

  it('does not draw fireflies during daytime', () => {
    const fireflies = new Fireflies();
    const circle = vi.fn();

    fireflies.draw({
      circle
    } as unknown as Renderer, makeEnv(1, 0));

    expect(circle).not.toHaveBeenCalled();
  });

  it('renders glowing circles at night', () => {
    const fireflies = new Fireflies();
    const circle = vi.fn();

    const env = makeEnv(2, 1);
    fireflies.update(env);

    fireflies.draw({
      circle
    } as unknown as Renderer, env);

    expect(circle).toHaveBeenCalled();
  });
});


describe('Fireflies pointer interaction', () => {
  it('moves nearby fireflies toward the pointer', () => {
    const fireflies = new Fireflies();

    const normalEnv = makeEnv(2, 1);

    fireflies.update(normalEnv);

    const normalX =
      fireflies.fireflyNodes[0].transform.x;
    const normalY =
      fireflies.fireflyNodes[0].transform.y;

    const pointerEnv = {
      ...makeEnv(2, 1),
      pointer: {
        x: normalX + 30,
        y: normalY
      }
    };

    // Cập nhật nhiều frame để lực hút tăng dần
    for (let i = 0; i < 60; i++) {
      fireflies.update(pointerEnv);
    }

    const attractedX =
      fireflies.fireflyNodes[0].transform.x;

    expect(attractedX).toBeGreaterThan(normalX);

    // Khi chuột rời khỏi Canvas
    const leaveEnv = {
      ...makeEnv(2, 1),
      pointer: null
    };

    for (let i = 0; i < 180; i++) {
      fireflies.update(leaveEnv);
    }

    const returnedX =
      fireflies.fireflyNodes[0].transform.x;

    const returnedY =
      fireflies.fireflyNodes[0].transform.y;

    expect(returnedX).toBeCloseTo(normalX, 1);
    expect(returnedY).toBeCloseTo(normalY, 1);
  });
});
