/**
 * Đá ven hồ và sỏi (#20).
 *
 * Thuật toán dùng:
 * - **Scanline polygon fill**: mỗi viên đá là đa giác 18 đỉnh bo tròn mượt theo
 *   elip nửa rộng `size` × nửa cao `size·ROCK_ASPECT`, không cắt đáy phẳng và
 *   không góc cạnh, đồng bộ với `SHORE_ROCKS` (`lake.ts`) và đá neo cầu (`bridge.ts`).
 * - **Gộp khối + tô 3 tông + viền `ink`**: cả viên vào một `Mask`, tô `stone`,
 *   tông tối `stoneDark`, tông sáng `mushroomSpot`, viền `ink` 1.5 px.
 * - **Đá ở mép nước**: mép dưới viên bờ sau đặt đúng mực nước tại hoành độ
 *   của nó (`lakeEdgeY`); viên bờ trước ngồi trên cỏ ven bờ.
 * - **Phản chiếu**: lật thân qua đường đáy rồi ép dọc, tô tối hơn nền và mờ
 *   dần theo chiều sâu dưới chân đá bờ sau.
 * - **Midpoint ellipse + alpha blending**: bóng đổ dưới chân đá và 16 viên sỏi
 *   nhỏ dọc cung hồ.
 *
 * Toạ độ world 1280×720, đồng bộ với `LAKE` trong `src/scene/background/lake.ts`
 * (tâm 1040, 586; rx 175, ry 50).
 */
import { lerpColor, pack, unpack, withAlpha, type RGBA } from '../../core/color.ts';
import type { Palette } from '../../core/palette.ts';
import type { Renderer, ShapeStyle } from '../../core/renderer-types.ts';
import { createRng } from '../../core/rng.ts';
import { vec2, type Vec2 } from '../../core/vec2.ts';
import { Layer } from '../layers.ts';
import type { Env, GroundDrawable, SceneObject } from '../types.ts';

/** Hồ nước khớp `src/scene/background/lake.ts` (CX 1040, CY 586, RX 175, RY 50). */
export const LAKE = { cx: 1040, cy: 586, rx: 175, ry: 50 } as const;

/** Nửa cao / nửa rộng của viên đá: bo tròn tự nhiên như đá neo cầu và `SHORE_ROCKS`. */
export const ROCK_ASPECT = 0.6;

/** Số đỉnh của đường biên elip bo tròn mượt (không góc cạnh). */
export const ROCK_VERTICES = 18;

/** Độ lệch đỉnh quanh elip (0 = elip bo mềm tuyệt đối, không lồi lõm góc cạnh). */
export const ROCK_WOBBLE = 0;

/** Vệt phản chiếu: hệ số ép dọc, hệ số thu hẹp ngang so với thân, alpha. */
export const REFLECT_SQUASH = 0.45;
export const REFLECT_WIDTH = 0.8;
export const REFLECT_ALPHA = 0.18;
export const REFLECT_NEAR_ALPHA = 0.16;
/** Phần trên của vệt phản chiếu (tính theo chiều sâu vệt) được tô đậm hơn. */
export const REFLECT_FADE = 0.5;

/** Điểm trên mép elip hồ theo góc (rad), `y` hướng xuống như toạ độ world. */
export function lakePoint(angle: number): Vec2 {
  return vec2(LAKE.cx + Math.cos(angle) * LAKE.rx, LAKE.cy + Math.sin(angle) * LAKE.ry);
}

/** Mực nước cục bộ: mép **trên** của elip hồ tại hoành độ `x`. */
export function lakeEdgeY(x: number): number {
  const t = Math.max(-1, Math.min(1, (x - LAKE.cx) / LAKE.rx));
  return LAKE.cy - LAKE.ry * Math.sqrt(1 - t * t);
}

/** Một tảng đá: tâm thân, cỡ (nửa bề ngang lớn nhất) và seed hình dạng. */
export interface BoulderSpec {
  readonly at: Vec2;
  /** Nửa bề ngang, 14–85 world px. */
  readonly size: number;
  readonly seed: number;
  /** `true` nếu chân đá nằm ở mép nước (tảng ven hồ). */
  readonly shore: boolean;
}

/**
 * Tảng ven hồ: giữ hoành độ, hạ tâm xuống sao cho **mép dưới nằm đúng mực nước**
 * tại `x` — đá kê trên bờ, mặt nước chạm chân đá. Không cắt tảng ở mực nước nữa
 * (bản trước để 25% chìm dưới nước nên nhìn như đang lơ lửng — góp ý 25/11).
 */
function shoreRock(x: number, size: number, seed: number): BoulderSpec {
  return { at: vec2(x, lakeEdgeY(x) - size * ROCK_ASPECT), size, seed, shore: true };
}

/**
 * 5 viên đá nhỏ ven hồ (#20), đặt đúng dọc bờ hồ `(1040, 586; rx 175, ry 50)`:
 * - 2 viên bờ sau dưới vòm cầu (`shore: true`, có phản chiếu nhẹ dưới mép nước).
 * - 3 viên bờ trước ở mép cỏ ven hồ (`shore: false`), tránh `SHORE_ROCKS` của
 *   `lake.ts`, đá neo cầu của `bridge.ts`, lá tiền cảnh, lối đi và vùng hoa.
 */
export const BOULDERS: readonly BoulderSpec[] = [
  shoreRock(1014, 13, 2001),
  shoreRock(1036, 9, 2002),
  { at: vec2(944, 631), size: 14, seed: 2003, shore: false },
  { at: vec2(1158, 625), size: 14, seed: 2004, shore: false },
  { at: vec2(1176, 619), size: 10, seed: 2005, shore: false },
];

/** Vị trí đá đã có sẵn từ `lake.ts` (`SHORE_ROCKS`) và `bridge.ts` (`anchorStones`) để sỏi không đè lên. */
const EXISTING_LAKE_STONES: readonly { readonly x: number; readonly y: number; readonly r: number }[] = [
  { x: 882, y: 620, r: 16 },
  { x: 899, y: 626, r: 12 },
  { x: 862, y: 566, r: 16 },
  { x: 877, y: 569, r: 12 },
  { x: 1218, y: 566, r: 16 },
  { x: 1203, y: 569, r: 12 },
];

/** Hình một tảng: biên ngoài bo tròn và đường đáy. */
export interface BoulderShape {
  readonly outline: readonly Vec2[];
  /** Nửa bề ngang (cỡ khai báo của tảng). */
  readonly size: number;
  /** Đường đáy của thân: khi ở mép hồ thì đây cũng là mực nước cục bộ. */
  readonly baseY: number;
  readonly shore: boolean;
}

/**
 * Bỏ bớt độ bão hoà: kéo từng kênh về mức xám trung bình theo hệ số `keep`
 * (`keep = 1` giữ nguyên, `0` là xám hoàn toàn). Palette chỉ có `stone`/`stoneDark`
 * ngả hồng-be, mà góp ý 25/11 xin đá **xám trung tính**; đây là cách duy nhất suy
 * ra xám từ palette, cùng cách `flowers.ts` tăng bão hoà cho cánh hoa.
 */
export function desaturate(c: RGBA, keep: number): RGBA {
  const { r, g, b, a } = unpack(c);
  const l = (r + g + b) / 3;
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(l + (v - l) * keep)));
  return pack(f(r), f(g), f(b), a);
}

/** Bốn tông đá + màu viền suy ra từ palette; đồng bộ với `SHORE_ROCKS` và đá neo cầu. */
export interface StoneTones {
  /** Màu nền thân đá. */
  readonly fill: RGBA;
  /** Tông tối ở mép dưới-trái. */
  readonly shade: RGBA;
  /** Tông sáng ở mép trên-phải. */
  readonly highlight: RGBA;
  /** Viền mảnh quanh viên đá. */
  readonly outline: RGBA;
  /** Màu vệt phản chiếu, **tối hơn** mặt nước (vẽ với `REFLECT_ALPHA`). */
  readonly reflection: RGBA;
}

/** Tông đá suy ra từ palette; khớp trực tiếp với `SHORE_ROCKS` (`lake.ts`) và đá neo cầu (`bridge.ts`). */
export function stoneTones(p: Palette): StoneTones {
  return {
    fill: p.stone,
    shade: p.stoneDark,
    highlight: p.mushroomSpot,
    outline: p.ink,
    reflection: lerpColor(desaturate(p.stoneDark, 0.5), p.ink, 0.5),
  };
}

/**
 * Hình một viên đá: đa giác `ROCK_VERTICES` đỉnh bo tròn mượt trên elip nửa rộng
 * `size` × nửa cao `size·ROCK_ASPECT`, không cắt đáy phẳng và không góc cạnh.
 */
export function boulderShape(spec: BoulderSpec): BoulderShape {
  const rnd = createRng(spec.seed);
  const halfWidth = spec.size;
  const halfHeight = spec.size * ROCK_ASPECT;
  const spin = rnd() * Math.PI * 2;
  const outline: Vec2[] = [];
  for (let i = 0; i < ROCK_VERTICES; i++) {
    const angle = spin + (i / ROCK_VERTICES) * Math.PI * 2;
    const wobble = 1 + (rnd() - 0.5) * 2 * ROCK_WOBBLE;
    outline.push(vec2(
      spec.at.x + Math.cos(angle) * halfWidth * wobble,
      spec.at.y + Math.sin(angle) * halfHeight * wobble,
    ));
  }
  const baseY = spec.at.y + halfHeight;
  return { outline, size: spec.size, baseY, shore: spec.shore };
}

/**
 * Cắt đa giác bằng đường ngang `y = line` (Sutherland–Hodgman với một nửa mặt
 * phẳng): giữ phần `y ≤ line` (`keepAbove`) hoặc `y ≥ line`. Dùng để tách tảng ven
 * hồ theo mực nước mà không phải quét mask toàn framebuffer.
 */
export function clipHorizontal(points: readonly Vec2[], line: number, keepAbove: boolean): Vec2[] {
  const out: Vec2[] = [];
  const inside = (p: Vec2): boolean => (keepAbove ? p.y <= line : p.y >= line);
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const aIn = inside(a);
    const bIn = inside(b);
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = (line - a.y) / (b.y - a.y);
      out.push(vec2(a.x + (b.x - a.x) * t, line));
    }
  }
  return out;
}

/** Kiểu tô một viên đá: 3 tông mềm + viền `ink` 1.5 px đồng bộ với đá neo cầu và `SHORE_ROCKS`. */
export function stoneStyle(tone: StoneTones): ShapeStyle {
  return {
    fill: tone.fill,
    shade: tone.shade,
    highlight: tone.highlight,
    outline: tone.outline,
    outlineWidth: 1.5,
  };
}

/** Một viên sỏi: tâm, bán kính, tông màu (0 = `stoneDark` ... 1 = `stone`) và alpha. */
export interface Pebble {
  readonly at: Vec2;
  readonly rx: number;
  readonly ry: number;
  readonly tone: number;
  readonly alpha: number;
}

/** Số viên sỏi (issue #20: 12–18) và số cụm rải dọc mép hồ. */
export const PEBBLE_COUNT = 16;
const PEBBLE_CLUSTERS = 5;

/**
 * 16 viên sỏi thành 5 cụm dọc cung trên của mép hồ `(1040, 586; rx 175, ry 50)`:
 * hệ số bán kính elip 0,78–1,04 nên mọi viên nằm gọn trong nước nông hoặc
 * ngay trên viền bờ, tránh đè lên đá bờ hồ và đá neo cầu.
 */
export function generatePebbles(seed = 2017): Pebble[] {
  const rnd = createRng(seed);
  const range = (a: number, b: number): number => a + (b - a) * rnd();
  const pebbles: Pebble[] = [];
  for (let i = 0; i < PEBBLE_COUNT; i++) {
    const cluster = i % PEBBLE_CLUSTERS;
    for (let attempt = 0; attempt < 300; attempt++) {
      const rawAngle = Math.PI + ((cluster + range(0.05, 0.95)) / PEBBLE_CLUSTERS) * Math.PI + range(-0.08, 0.08);
      const angle = Math.max(Math.PI + 0.04, Math.min(Math.PI * 2 - 0.04, rawAngle));
      const factor = range(0.78, 1.04);
      const at = vec2(
        LAKE.cx + Math.cos(angle) * LAKE.rx * factor,
        LAKE.cy + Math.sin(angle) * LAKE.ry * factor,
      );
      if (BOULDERS.some((b) => Math.hypot(b.at.x - at.x, b.at.y - at.y) < Math.max(b.size * 1.15, 16))) continue;
      if (EXISTING_LAKE_STONES.some((s) => Math.hypot(s.x - at.x, s.y - at.y) < s.r)) continue;
      const rx = range(2.2, 4.6);
      pebbles.push({ at, rx, ry: rx * range(0.5, 0.85), tone: rnd(), alpha: range(0.42, 0.72) });
      break;
    }
  }
  return pebbles;
}

/** 5 viên đá nhỏ ven bờ hồ (layer `ROCK`). */
export class Boulders implements SceneObject {
  readonly id = 'boulders';
  readonly name = 'Đá ven hồ';
  readonly description = 'Các viên đá nhỏ bo tròn ven bờ hồ, đồng bộ với đá neo cầu và bờ nước.';
  readonly algorithms: readonly string[] = [
    'Scanline polygon fill (đa giác elip bo tròn mượt)',
    'Gộp khối bằng mask, tô 3 tông + viền ink theo hướng sáng trên-phải',
    'Phép toán vùng: cắt đa giác phản chiếu dưới mực nước (tảng bờ sau)',
    'Phản chiếu: lật thân qua mực nước, ép dọc, cắt theo chiều sâu',
    'Midpoint ellipse + alpha blending (bóng chân đá)',
  ];
  readonly layer = Layer.ROCK;
  readonly interactive = false;

  readonly specs: readonly BoulderSpec[];
  readonly shapes: readonly BoulderShape[];
  private readonly drawables: readonly GroundDrawable[];

  constructor(specs: readonly BoulderSpec[] = BOULDERS) {
    this.specs = specs;
    this.shapes = specs.map(boulderShape);
    this.drawables = this.shapes.map((shape, i) => ({
      y: shape.baseY,
      draw: (r, env) => this.drawBoulder(r, env, i, stoneTones(env.palette)),
    }));
  }

  /** Mỗi viên đá là một mục riêng với điểm neo `y = baseY` để sort chung mặt phẳng đất. */
  groundDrawables(): readonly GroundDrawable[] {
    return this.drawables;
  }

  draw(r: Renderer, env: Env): void {
    const tone = stoneTones(env.palette);
    for (let i = 0; i < this.shapes.length; i++) {
      this.drawBoulder(r, env, i, tone);
    }
  }

  private drawBoulder(r: Renderer, env: Env, index: number, tone: StoneTones): void {
    const p = env.palette;
    const spec = this.specs[index];
    const shape = this.shapes[index];

    if (shape.shore) {
      const topY = Math.min(...shape.outline.map((v) => v.y));
      const depth = (shape.baseY - topY) * REFLECT_SQUASH;
      const mirrored = shape.outline.map((v) => vec2(
        spec.at.x + (v.x - spec.at.x) * REFLECT_WIDTH,
        shape.baseY + (shape.baseY - v.y) * REFLECT_SQUASH,
      ));
      r.shape(r.mask().polygon(mirrored), { fill: withAlpha(tone.reflection, REFLECT_ALPHA) });
      const near = clipHorizontal(mirrored, shape.baseY + depth * REFLECT_FADE, true);
      if (near.length >= 3) {
        r.shape(r.mask().polygon(near), { fill: withAlpha(tone.reflection, REFLECT_NEAR_ALPHA) });
      }
      r.ellipse(
        spec.at.x,
        shape.baseY + spec.size * 0.08,
        spec.size * 0.85,
        spec.size * ROCK_ASPECT * 0.35,
        withAlpha(p.shadow, 0.6),
        true,
      );
    } else {
      r.ellipse(
        spec.at.x + 2,
        spec.at.y + spec.size * ROCK_ASPECT * 0.7,
        spec.size + 1,
        spec.size * ROCK_ASPECT * 0.5,
        p.shadow,
        true,
      );
    }

    r.shape(r.mask().polygon(shape.outline), stoneStyle(tone));
  }
}

/** 16 viên sỏi ven bờ và trong nước nông (layer `ROCK`). */
export class Pebbles implements SceneObject {
  readonly id = 'pebbles';
  readonly name = 'Sỏi ven hồ';
  readonly description = 'Sỏi nhỏ rải thành cụm dọc mép hồ, có viên chìm trong nước nông.';
  readonly algorithms: readonly string[] = [
    'Midpoint ellipse (viên sỏi)',
    'Alpha blending (sỏi chìm trong nước)',
    'RNG có seed: rải theo cụm dọc cung elip, không theo lưới',
  ];
  readonly layer = Layer.ROCK;
  readonly interactive = false;

  readonly pebbles: readonly Pebble[];

  constructor(seed = 2017) {
    this.pebbles = generatePebbles(seed);
  }

  draw(r: Renderer, env: Env): void {
    const p = env.palette;
    for (const pebble of this.pebbles) {
      const color = withAlpha(
        lerpColor(p.stoneDark, p.stone, 0.2 + 0.7 * pebble.tone),
        pebble.alpha,
      );
      r.ellipse(pebble.at.x, pebble.at.y, pebble.rx, pebble.ry, color, true);
    }
  }
}
