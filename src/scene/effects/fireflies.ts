
import { withAlpha } from '../../core/color.ts';
import { Node } from '../../core/node.ts';
import type { Renderer } from '../../core/renderer-types.ts';
import type { Vec2 } from '../../core/vec2.ts';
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
}

export const FIREFLY_DATA: readonly FireflyData[] = [
  // 8 con quanh hốc cây cổ thụ
  { anchor: { x: 205, y: 295 }, phase: 0.3, radius: 2.0, group: 0 },
  { anchor: { x: 250, y: 330 }, phase: 1.1, radius: 2.2, group: 0 },
  { anchor: { x: 298, y: 305 }, phase: 2.4, radius: 1.8, group: 0 },
  { anchor: { x: 175, y: 352 }, phase: 3.5, radius: 2.1, group: 0 },
  { anchor: { x: 320, y: 370 }, phase: 4.7, radius: 1.7, group: 0 },
  { anchor: { x: 235, y: 405 }, phase: 5.8, radius: 2.3, group: 0 },
  { anchor: { x: 365, y: 285 }, phase: 1.8, radius: 1.9, group: 0 },
  { anchor: { x: 145, y: 270 }, phase: 4.1, radius: 2.0, group: 0 },

  // 4 con quanh tán cây
  { anchor: { x: 110, y: 160 }, phase: 0.8, radius: 1.7, group: 1 },
  { anchor: { x: 390, y: 140 }, phase: 2.0, radius: 2.1, group: 1 },
  { anchor: { x: 650, y: 175 }, phase: 3.2, radius: 2.0, group: 1 },
  { anchor: { x: 920, y: 160 }, phase: 5.0, radius: 1.8, group: 1 },

  // 4 con quanh nhà nấm và lối đi
  { anchor: { x: 445, y: 330 }, phase: 0.5, radius: 2.2, group: 2 },
  { anchor: { x: 560, y: 390 }, phase: 2.7, radius: 1.9, group: 2 },
  { anchor: { x: 590, y: 490 }, phase: 4.2, radius: 2.0, group: 2 },
  { anchor: { x: 690, y: 555 }, phase: 5.6, radius: 2.1, group: 2 }
];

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

  return {
    x: data.anchor.x
      + 13 * Math.sin(time * 0.73 + p)
      + 6 * Math.sin(time * 1.41 + p * 1.7),

    y: data.anchor.y
      + 12 * Math.cos(time * 0.57 + p)
      + 5 * Math.sin(time * 1.12 + p * 2.1)
  };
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
    'Bầy đom đóm phát sáng quanh cây cổ thụ và nhà nấm.';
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

      const strength =
        visible * Math.min(1, pulse + burst * 0.65);

      if (strength < 0.015) return;

      const size = data.radius * (0.85 + pulse * 0.25);
      const glowScale = 1 + burst * 0.75;

      // Ba vòng glow: ngoài -> trong
      const rings = [
        { radius: 10, alpha: 0.045 },
        { radius: 7, alpha: 0.09 },
        { radius: 4, alpha: 0.16 }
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

    const points = FIREFLY_DATA.map((_, i) =>
      this.currentPosition(i, env.time)
    );

    // Các vùng hit của những con nổi bật
    const areas = points.slice(0, 8).map(p =>
      circleHitPolygon(p, 11)
    );

    // Vùng bao cụm quanh hốc cây
    areas.push([
      { x: 135, y: 255 },
      { x: 385, y: 255 },
      { x: 385, y: 425 },
      { x: 135, y: 425 }
    ]);

    return areas;
  }

  onClick(ctx: ClickContext): void {
    if (fireflyVisibility(ctx.env.dayPhase) <= 0) {
      return;
    }

    ctx.ui.select(this);
    this.burstStart = ctx.env.time;
  }
}
