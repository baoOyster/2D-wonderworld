
import { withAlpha } from '../../core/color.ts';
import { Node } from '../../core/node.ts';
import type { Renderer } from '../../core/renderer-types.ts';
import type { Vec2 } from '../../core/vec2.ts';
import { HOLLOW_SEED } from '../midground/tree.ts';
import { Layer } from '../layers.ts';
import type {
  SceneObject,
  Env,
  ClickContext
} from '../types.ts';

export interface FireflyData {
  anchor: Vec2;
  phase: number;
  radius: number;
  group: number;
  emergeDelay?: number;
}

const FIREFLY_COUNT = 100;
const CANOPY_COUNT = 40;
const FLOWER_COUNT = 35;
const WORLD_COUNT = FIREFLY_COUNT - CANOPY_COUNT - FLOWER_COUNT;
const EMERGE_DURATION = 1.7;
const EMERGE_STAGGER = 0.01;

function fraction(value: number): number {
  return value - Math.floor(value);
}

function createFireflyData(): FireflyData[] {
  const data: FireflyData[] = [];
  const regions = [
    { count: CANOPY_COUNT, group: 0 },
    { count: FLOWER_COUNT, group: 1 },
    { count: WORLD_COUNT, group: 2 }
  ];

  for (const region of regions) {
    for (let i = 0; i < region.count; i++) {
      const index = data.length;
      let anchor: Vec2;

      if (region.group === 0) {
        // Dày quanh tán cây, nhưng trải trên cả chiều ngang tán.
        anchor = {
          x: 35 + fraction((i + 1) * 0.61803398875) * 650,
          y: 55 + fraction((i + 1) * 0.75487766625) * 250
        };
      } else if (region.group === 1) {
        // Đốm sáng lơ lửng ngay trên các luống hoa phía trước.
        anchor = {
          x: 25 + fraction((i + 1) * 0.56984029099) * 680,
          y: 485 + fraction((i + 1) * 0.438579021) * 205
        };
      } else {
        // Một nhóm nhỏ bay qua nhà, lối đi, hồ và bầu trời.
        anchor = {
          x: 25 + fraction((i + 1) * 0.41421356237) * 1230,
          y: 110 + fraction((i + 1) * 0.73205080757) * 520
        };
      }

      data.push({
        anchor,
        phase: 0.3 + index * 1.71,
        radius: 2 + (index % 5) * 0.16,
        group: region.group,
        emergeDelay: index * EMERGE_STAGGER
      });
    }
  }

  return data;
}

export const FIREFLY_DATA: readonly FireflyData[] = createFireflyData();

const clamp01 = (v: number) =>
  Math.max(0, Math.min(1, v));

export function smoothstep(
  edge0: number,
  edge1: number,
  x: number
): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function fireflyVisibility(dayPhase: number): number {
  return smoothstep(0.45, 0.8, dayPhase);
}

export function fireflyPosition(
  data: FireflyData,
  time: number
): Vec2 {
  const p = data.phase;
  const elapsed = time - (data.emergeDelay ?? 0);
  const emergence = smoothstep(0, EMERGE_DURATION, elapsed);
  const roamX = data.group === 2 ? 46 : 32;
  const roamY = data.group === 1 ? 24 : 34;
  const driftX = roamX * Math.sin(time * 0.73 + p)
    + roamX * 0.45 * Math.sin(time * 1.41 + p * 1.7);
  const driftY = roamY * Math.cos(time * 0.57 + p)
    + roamY * 0.42 * Math.sin(time * 1.12 + p * 2.1);

  return {
    x: HOLLOW_SEED.x
      + (data.anchor.x - HOLLOW_SEED.x) * emergence
      + driftX * emergence,
    y: HOLLOW_SEED.y
      + (data.anchor.y - HOLLOW_SEED.y) * emergence
      + driftY * emergence
  };
}

export function fireflyEmergence(
  data: FireflyData,
  time: number
): number {
  return smoothstep(data.emergeDelay ?? 0, (data.emergeDelay ?? 0) + 0.28, time);
}

export function fireflyPulse(
  phase: number,
  time: number
): number {
  const s = Math.sin(time * (1.6 + phase * 0.11) + phase);

  // Có khoảng tối rõ ràng giữa các lần sáng
  return Math.pow(Math.max(0, s), 1.5);
}

function circleHitPolygon(
  center: Vec2,
  radius: number
): Vec2[] {
  return Array.from({ length: 12 }, (_, i) => {
    const angle = i * Math.PI / 6;

    return {
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle)
    };
  });
}

export class Fireflies implements SceneObject {
  readonly id = 'fireflies';
  readonly name = 'Đom đóm';
  readonly description =
    '100 đom đóm bay khắp thế giới, tập trung quanh tán cây và luống hoa.';
  readonly algorithms = [
    'Midpoint Circle',
    'Alpha Blending',
    'Smoothstep',
    'Sin/Cos Animation'
  ];
  readonly layer = Layer.FIREFLY;
  readonly interactive = true;

  readonly root = new Node();
  readonly fireflyNodes: Node[];

  private burstStart = -Infinity;
  private pointer: Vec2 | null = null;
  private pointerInfluence = 0;

  constructor() {
    this.fireflyNodes = FIREFLY_DATA.map((data) => {
      const node = new Node();

      node.transform.x = data.anchor.x;
      node.transform.y = data.anchor.y;

      this.root.add(node);
      return node;
    });
  }

  // Gọi từ Input khi chuột di chuyển.
  setPointer(point: Vec2 | null): void {
    this.pointer = point;
  }

  private burstAmount(time: number): number {
    const t = time - this.burstStart;

    if (t < 0 || t >= 1) return 0;

    return Math.sin(Math.PI * t) * (1 - 0.35 * t);
  }

  private currentPosition(
    i: number,
    time: number
  ): Vec2 {
    const data = FIREFLY_DATA[i];
    const node = this.fireflyNodes[i];

    // Vị trí do update() tính toán
    const base = {
      x: node.transform.x,
      y: node.transform.y
    };

    // Tản ra khi click rồi tự tụ lại
    const burst = this.burstAmount(time);
    const angle = data.phase + i * 2.399963;

    return {
      x: base.x + 25 * burst * Math.cos(angle),
      y: base.y + 25 * burst * Math.sin(angle)
    };
  }

  update(env: Env): void {

    // Nhận tọa độ chuột từ scene demo (world-space).
    // Giữ tương thích với Env chưa khai báo pointer.
    if ('pointer' in env) {
      const sceneEnv = env as Env & {
        pointer?: Vec2 | null;
      };

      this.setPointer(sceneEnv.pointer ?? null);
    }

    const t = env.time;
    const visible = fireflyVisibility(env.dayPhase);

    // Tiến dần tới trạng thái đi theo chuột hoặc trở lại
    const targetInfluence =
      visible > 0 && this.pointer ? 1 : 0;

    const speed = Math.min(1, env.dt * 2.5);

    this.pointerInfluence +=
      (targetInfluence - this.pointerInfluence) * speed;

    FIREFLY_DATA.forEach((data, i) => {
      const p = fireflyPosition(data, t);

      // Chỉ một số con gần chuột bị hút theo chuột
      if (this.pointer && i % 3 === 0) {
        const dx = this.pointer.x - p.x;
        const dy = this.pointer.y - p.y;
        const distance = Math.hypot(dx, dy);

        const attraction =
          this.pointerInfluence *
          smoothstep(180, 0, distance) * 0.7;

        p.x += dx * attraction;
        p.y += dy * attraction;
      }

      this.fireflyNodes[i].transform.x = p.x;
      this.fireflyNodes[i].transform.y = p.y;
    });
  }

  draw(r: Renderer, env: Env): void {
    const visible = fireflyVisibility(env.dayPhase);

    // Ban ngày không thực hiện bất kỳ lệnh vẽ nào
    if (visible <= 0) return;

    const burst = this.burstAmount(env.time);
    const palette = env.palette;

    FIREFLY_DATA.forEach((data, i) => {
      const pos = this.currentPosition(i, env.time);
      const pulse = fireflyPulse(data.phase, env.time);
      const emergence = fireflyEmergence(data, env.time);

      const strength = visible * emergence * Math.min(
        1,
        0.32 + pulse * 0.68 + burst * 0.65
      );

      if (strength < 0.015) return;

      const size = data.radius * (0.85 + pulse * 0.25);
      const glowScale = 1 + burst * 0.75;

      // Ba vòng glow: ngoài -> trong
      const rings = [
        { radius: 14, alpha: 0.07 },
        { radius: 9, alpha: 0.13 },
        { radius: 5, alpha: 0.22 }
      ];

      for (const ring of rings) {
        r.circle(
          pos.x,
          pos.y,
          ring.radius * glowScale,
          withAlpha(
            palette.fireflyGlow,
            ring.alpha * strength
          ),
          true
        );
      }

      // Viền lõi bằng màu cùng họ nhưng tối hơn
      r.circle(
        pos.x,
        pos.y,
        size + 0.7,
        withAlpha(palette.fireflyGlow, strength),
        true
      );

      // Lõi sáng
      r.circle(
        pos.x,
        pos.y,
        size,
        withAlpha(palette.firefly, strength),
        true
      );
    });
  }

  hitPolygons(env: Env): Vec2[][] {
    if (fireflyVisibility(env.dayPhase) <= 0) {
      return [];
    }

    const points = FIREFLY_DATA.flatMap((data, i) =>
      fireflyEmergence(data, env.time) > 0.2
        ? [this.currentPosition(i, env.time)]
        : []
    );

    // Chỉ bắt click quanh từng đom đóm đang bay; vùng chữ nhật lớn trước đây
    // che cả hốc cây và các vật thể tương tác khác phía dưới.
    return points.map((point) => circleHitPolygon(point, 11));
  }

  onClick(ctx: ClickContext): void {
    if (fireflyVisibility(ctx.env.dayPhase) <= 0) {
      return;
    }

    ctx.ui.select(this);
    this.burstStart = ctx.env.time;
  }
}
