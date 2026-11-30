import type { Palette } from '../core/palette.ts';
import { Framebuffer } from '../core/framebuffer.ts';
import type { Renderer } from '../core/renderer-types.ts';
import type { Env, GroundDrawable, SceneObject } from './types.ts';

/** Cấu hình cache; `framebuffer` là đích thật của engine. */
export interface RasterCacheOptions {
  readonly framebuffer: Framebuffer;
  /** Tạo renderer cùng camera cho framebuffer phụ. */
  makeRenderer(framebuffer: Framebuffer): Renderer;
}

type RenderEntry = (renderer: Renderer, env: Env) => void;
type KeyOf = (env: Env) => number | string | undefined;

interface Bounds {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

interface CacheEntry {
  readonly framebuffer: Framebuffer;
  readonly renderer: Renderer;
  readonly render: RenderEntry;
  readonly keyOf: KeyOf;
  readonly opaque: boolean;
  palette: Palette | null;
  paletteTick: number;
  zoom: number;
  panX: number;
  panY: number;
  extra: number | string | undefined;
  bounds: Bounds | null;
}

function alphaBounds(fb: Framebuffer): Bounds | null {
  const { data, width, height } = fb;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    let rowHasPixel = false;
    let i = y * width * 4 + 3;
    for (let x = 0; x < width; x++, i += 4) {
      if (data[i] === 0) continue;
      rowHasPixel = true;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
    if (rowHasPixel) {
      if (y < minY) minY = y;
      maxY = y;
    }
  }

  return maxX < minX ? null : { x0: minX, y0: minY, x1: maxX, y1: maxY };
}

/** Nhóm ground (hoa/cỏ/nấm/thỏ/đá/cầu) cần mượt hơn: 15 Hz. */
function groundKey(env: Env): number {
  const pointer = env.pointer ?? null;
  const frame = Math.floor(env.time * 15);
  const px = pointer ? Math.round(pointer.x / 8) : -1;
  const py = pointer ? Math.round(pointer.y / 8) : -1;
  return ((frame * 1024 + px + 1) * 1024 + py + 1) * 16 + Math.round(env.dayPhase * 15);
}

/**
 * Cache raster theo lớp.
 *
 * - Lớp tĩnh: các vật kề nhau khai báo `cacheStatic` được vẽ chung vào một
 *   framebuffer phụ, chỉ vẽ lại khi palette hoặc camera (zoom/pan) đổi.
 * - Vật có `rasterKey`: cache riêng (cây, nhà, mây).
 * - Nhóm ground đã sắp theo y: cache một lần cả nhóm (hoa/cỏ/nấm/thỏ), giữ
 *   nguyên thứ tự hoạ sĩ.
 *
 * Mỗi lớp giữ một framebuffer RGBA full-frame; bộ nhớ cấp một lần, không đổi
 * theo thời gian.
 */
export class SceneRasterCache {
  private readonly target: Framebuffer;
  private readonly makeRenderer: RasterCacheOptions['makeRenderer'];
  private readonly entries: CacheEntry[] = [];
  private groundEntry: CacheEntry | null = null;
  private groundItems: readonly GroundDrawable[] = [];

  constructor(options: RasterCacheOptions) {
    this.target = options.framebuffer;
    this.makeRenderer = options.makeRenderer;
  }

  /** Số lớp raster đang giữ (dùng cho debug). */
  get size(): number {
    return this.entries.length;
  }

  /** Bọc một run vật tĩnh thành vật vẽ cache. */
  staticRun(objects: readonly SceneObject[]): SceneObject {
    const entry = this.createEntry(
      (renderer, env) => {
        for (const object of objects) object.draw(renderer, env);
      },
      objects[0]?.cacheOpaque === true,
      () => undefined,
    );
    return {
      id: `cache:${objects[0].id}`,
      name: objects[0].name,
      description: '',
      algorithms: [],
      layer: objects[0].layer,
      interactive: false,
      draw: (_renderer, env) => this.drawEntry(entry, env),
    };
  }

  /** Bọc một vật có `rasterKey` thành vật vẽ cache. */
  object(object: SceneObject): SceneObject {
    const entry = this.createEntry(
      (renderer, env) => object.draw(renderer, env),
      false,
      (env) => object.rasterKey!(env),
    );
    return {
      id: `cache:${object.id}`,
      name: object.name,
      description: object.description,
      algorithms: object.algorithms,
      layer: object.layer,
      interactive: false,
      draw: (_renderer, env) => this.drawEntry(entry, env),
    };
  }

  /**
   * Vẽ cả nhóm ground đã sắp theo y (hoa, cỏ, nấm, thỏ) vào một lớp cache.
   * Nhóm nằm liền nhau trong thứ tự vẽ nên thay bằng một lớp không đổi thứ tự.
   */
  drawGround(items: readonly GroundDrawable[], env: Env): void {
    this.groundItems = items;
    if (!this.groundEntry) {
      this.groundEntry = this.createEntry(
        (renderer, e) => {
          for (const item of this.groundItems) item.draw(renderer, e);
        },
        false,
        groundKey,
      );
    }
    this.drawEntry(this.groundEntry, env);
  }

  private createEntry(render: RenderEntry, opaque: boolean, keyOf: KeyOf): CacheEntry {
    const framebuffer = new Framebuffer(this.target.width, this.target.height);
    const entry: CacheEntry = {
      framebuffer,
      renderer: this.makeRenderer(framebuffer),
      render,
      keyOf,
      opaque,
      palette: null,
      paletteTick: -1,
      zoom: Number.NaN,
      panX: Number.NaN,
      panY: Number.NaN,
      extra: undefined,
      bounds: null,
    };
    this.entries.push(entry);
    return entry;
  }

  private drawEntry(entry: CacheEntry, env: Env): void {
    const extra = entry.keyOf(env);
    const camera = env.camera;
    // Palette đổi mỗi khung trong 1,4 s chuyển ngày/đêm; cắt theo 15 Hz để
    // lớp tĩnh không phải tô lại toàn màn hình 60 lần/giây. Các vật động vẫn
    // vẽ trực tiếp bằng palette chính xác của khung.
    const paletteTick = Math.floor(env.time * 15);
    const paletteDue = entry.palette !== env.palette && entry.paletteTick !== paletteTick;
    const stale =
      paletteDue ||
      entry.zoom !== camera.zoom ||
      entry.panX !== camera.panX ||
      entry.panY !== camera.panY ||
      entry.extra !== extra;

    if (stale) {
      entry.palette = env.palette;
      entry.paletteTick = paletteTick;
      entry.zoom = camera.zoom;
      entry.panX = camera.panX;
      entry.panY = camera.panY;
      entry.extra = extra;
      // `begin` xoá framebuffer phụ và trả con trỏ mask về đầu pool; nếu chỉ
      // xoá pixel thì mỗi lần vẽ lại sẽ cấp thêm mask full-frame.
      entry.renderer.begin(0x00000000);
      entry.render(entry.renderer, env);
      entry.bounds = entry.opaque ? null : alphaBounds(entry.framebuffer);
    }

    if (entry.opaque) {
      this.target.copyFrom(entry.framebuffer);
    } else if (entry.bounds) {
      const { x0, y0, x1, y1 } = entry.bounds;
      this.target.blendFrom(entry.framebuffer, x0, y0, x1, y1);
    }
  }
}
