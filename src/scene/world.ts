import type { Camera } from '../core/camera.ts';
import { withAlpha } from '../core/color.ts';
import { FB_H, FB_W, RENDER_SCALE } from '../core/config.ts';
import type { Scene } from '../core/engine.ts';
import { measureText } from '../core/font.ts';
import { boundsContain, boundsOf, pointInPolygon } from '../core/hit-test.ts';
import type { Renderer } from '../core/renderer-types.ts';
import type { Vec2 } from '../core/vec2.ts';
import {
  LABEL_PIXEL_SCALE,
  LABEL_TEXT_SCALE,
  SELECTION_OFFSET_SCREEN,
  SELECTION_WIDTH_SCREEN,
  clampLabelPosition,
  offsetPolygon,
  screenToOverlay,
  selectionAlpha,
  topCenterAnchor,
  worldToOverlay,
} from './overlay.ts';
import { drawSceneObjects, type DrawHooks } from './ground-sort.ts';
import { SceneRasterCache, type RasterCacheOptions } from './raster-cache.ts';
import type { Theme } from './theme.ts';
import type { Env, SceneObject, UiActions, WorldCallbacks } from './types.ts';


/**
 * Điều phối toàn bộ cảnh: giữ danh sách vật thể, tạo `Env` mỗi khung, vẽ theo
 * `layer`, và xử lý chọn/hover bằng point-in-polygon.
 *
 * `World` là nơi duy nhất quyết định thứ tự update/draw/pick; input và UI chỉ
 * gọi API công khai ở đây.
 */
export class World implements Scene, UiActions {
  private readonly camera: Camera;
  private readonly theme: Theme;
  private readonly callbacks: WorldCallbacks;
  private readonly objects: readonly SceneObject[];
  private readonly drawObjects: readonly SceneObject[];
  private readonly drawHooks: DrawHooks | undefined;
  private readonly rasterCache: SceneRasterCache | null;
  private currentEnv: Env;
  private selected: SceneObject | null = null;
  private described: SceneObject | null = null;
  private hovered: SceneObject | null = null;
  private pointer: Vec2 | null = null;
  private lastClick: { object: SceneObject | null; point: Vec2; time: number } | null = null;
  private doubleClickCandidate: SceneObject | null = null;
  private lastCameraZoom = Number.NaN;
  private lastCameraPanX = Number.NaN;
  private lastCameraPanY = Number.NaN;

  constructor(
    camera: Camera,
    objects: readonly SceneObject[],
    theme: Theme,
    callbacks: WorldCallbacks = {},
    cache: RasterCacheOptions | null = null,
  ) {
    this.camera = camera;
    this.theme = theme;
    this.callbacks = callbacks;
    // Sort ổn định: cùng layer giữ nguyên thứ tự đăng ký.
    this.objects = [...objects].sort((a, b) => a.layer - b.layer);
    this.rasterCache = cache ? new SceneRasterCache(cache) : null;
    this.drawObjects = this.buildDrawObjects();
    this.drawHooks = this.rasterCache
      ? {
        drawGround: (items, _renderer, env) => {
          this.rasterCache!.drawGround(items, env);
          return true;
        },
      }
      : undefined;
    this.currentEnv = this.makeEnv(0, 1 / 60);
  }

  /**
   * Thay danh sách vẽ bằng lớp cache: run tĩnh gộp một lần, vật có `rasterKey`
   * bọc thành một lớp riêng. Danh sách gốc vẫn dùng cho pick/overlay.
   */
  private buildDrawObjects(): readonly SceneObject[] {
    const cache = this.rasterCache;
    if (!cache) return this.objects;

    const drawObjects: SceneObject[] = [];
    let run: SceneObject[] = [];
    const flushRun = (): void => {
      if (run.length === 0) return;
      drawObjects.push(cache.staticRun(run));
      run = [];
    };

    for (const object of this.objects) {
      if (object.cacheStatic) {
        run.push(object);
        continue;
      }
      flushRun();
      // Vật có groundDrawables phải giữ nguyên thứ tự hoạ sĩ theo y.
      drawObjects.push(
        object.rasterKey && !object.groundDrawables ? cache.object(object) : object,
      );
    }
    flushRun();
    return drawObjects;
  }

  /** Số lớp raster đang cache (debug/đo hiệu năng). */
  get cacheLayers(): number {
    return this.rasterCache?.size ?? 0;
  }

  /** Ảnh chụp môi trường của khung gần nhất (dùng cho demo/UI đọc palette). */
  get environment(): Env {
    return this.currentEnv;
  }

  /** Danh sách vật thể đã sắp theo layer (chỉ đọc). */
  get sceneObjects(): readonly SceneObject[] {
    return this.objects;
  }

  update(dt: number, time: number): void {
    this.theme.update(dt);
    this.currentEnv = this.makeEnv(time, dt);
    for (const obj of this.objects) obj.update?.(this.currentEnv);
  }

  draw(renderer: Renderer): void {
    const camera = this.currentEnv.camera;
    // Camera đổi: cache nào cũng phải vẽ lại, cộng thêm chi phí composite.
    // Vẽ thẳng danh sách gốc trong lúc kéo/zoom; đứng yên một khung là cache
    // tự dựng lại rồi tái sử dụng.
    const cameraMoved =
      this.lastCameraZoom !== camera.zoom ||
      this.lastCameraPanX !== camera.panX ||
      this.lastCameraPanY !== camera.panY;
    if (cameraMoved) {
      this.lastCameraZoom = camera.zoom;
      this.lastCameraPanX = camera.panX;
      this.lastCameraPanY = camera.panY;
      drawSceneObjects(this.objects, renderer, this.currentEnv);
      return;
    }
    drawSceneObjects(this.drawObjects, renderer, this.currentEnv, this.drawHooks);
  }

  /**
   * Overlay sau cảnh: click đơn ghim viền chọn và nhãn tên; nhãn dùng font
   * bitmap và không lệch theo zoom.
   */
  drawOverlay(renderer: Renderer): void {
    const env = this.currentEnv;
    const p = env.palette;
    const selected = this.selected;
    const selectedPolygons = selected?.hitPolygons?.(env) ?? [];

    if (selected && selectedPolygons.length > 0) {
      this.outlinePolygons(
        renderer,
        selectedPolygons,
        withAlpha(p.selection, selectionAlpha(env.time)),
        SELECTION_WIDTH_SCREEN,
        SELECTION_OFFSET_SCREEN,
      );
      this.drawSelectedLabel(renderer, selected, selectedPolygons, env);
    }
  }

  /** Vẽ viền kín cho từng polygon, giữ độ dày cố định trên màn hình. */
  private outlinePolygons(
    renderer: Renderer,
    polygons: readonly (readonly Vec2[])[],
    color: number,
    widthScreen: number,
    offsetScreen: number,
  ): void {
    const widthWorld = widthScreen / RENDER_SCALE;
    const offsetOverlay = offsetScreen / RENDER_SCALE;

    for (const polygon of polygons) {
      if (polygon.length < 2) continue;
      const points = polygon.map((point) => worldToOverlay(this.camera, point));
      const outline = offsetOverlay === 0 ? points : offsetPolygon(points, offsetOverlay);
      if (outline.length < 2) continue;
      outline.push(outline[0]);
      renderer.polyline(outline, color, widthWorld);
    }
  }

  /** Nhãn tên vật đang chọn, đặt phía trên hình và kẹp trong khung nhìn. */
  private drawSelectedLabel(
    renderer: Renderer,
    obj: SceneObject,
    polygons: readonly (readonly Vec2[])[],
    env: Env,
  ): void {
    const size = measureText(obj.name, LABEL_PIXEL_SCALE);
    const anchor = topCenterAnchor(polygons, this.camera);
    if (!anchor) return;

    const position = screenToOverlay(
      clampLabelPosition(anchor, size, { width: FB_W, height: FB_H }),
    );
    renderer.text(
      obj.name,
      position.x,
      position.y,
      withAlpha(env.palette.selection, 0.98),
      LABEL_TEXT_SCALE,
      'left',
      withAlpha(env.palette.ink, 0.85),
    );
  }

  toggleDayNight(): void {
    this.theme.toggle();
  }

  select(obj: SceneObject | null): void {
    if (obj === this.selected) return;
    this.selected = obj;
    this.callbacks.onSelectionChange?.(obj);
  }

  getSelected(): SceneObject | null {
    return this.selected;
  }

  getDescribedObject(): SceneObject | null {
    return this.described;
  }

  closeDescription(): void {
    this.setDescription(null);
  }

  private setDescription(obj: SceneObject | null): void {
    if (obj === this.described) return;
    this.described = obj;
    this.callbacks.onDescriptionChange?.(obj);
  }

  /** Vật đang hover (do input cập nhật), hoặc `null`. */
  getHovered(): SceneObject | null {
    return this.hovered;
  }

  /** Cập nhật hover; chỉ gọi callback khi trạng thái đổi. */
  setHover(obj: SceneObject | null): void {
    if (!obj) {
      this.pointer = null;
    }
    if (obj === this.hovered) return;
    this.hovered = obj;
    this.callbacks.onHoverChange?.(obj);
  }

  /** Pick theo toạ độ **screen** (pixel framebuffer, trước `screenToWorld`). */
  pickFromScreen(screenPoint: Vec2): SceneObject | null {
    return this.pickAt(this.camera.screenToWorld(screenPoint));
  }

  /** Pick theo toạ độ world. */
  pickAt(worldPoint: Vec2): SceneObject | null {
    // Duyệt từ layer cao xuống: vật vẽ sau nằm trên, được ưu tiên.
    for (let i = this.objects.length - 1; i >= 0; i--) {
      const obj = this.objects[i];
      if (!obj.interactive || !obj.hitPolygons) continue;

      const polygons = obj.hitPolygons(this.currentEnv);
      const bounds = boundsOf(polygons);
      if (!bounds || !boundsContain(bounds, worldPoint)) continue;

      for (const poly of polygons) {
        if (pointInPolygon(worldPoint, poly)) {
          return obj.hitTargetAt?.(worldPoint, this.currentEnv) ?? obj;
        }
      }
    }
    return null;
  }

  /**
   * Pick theo screen rồi cập nhật hover; trả vật dưới con trỏ. Lưu luôn vị trí
   * con trỏ để overlay đặt nhãn tên gần đó.
   */
  hoverFromScreen(screenPoint: Vec2): SceneObject | null {
    const hit = this.pickFromScreen(screenPoint);
    this.setHover(hit);
    this.pointer = this.camera.screenToWorld(screenPoint);
    return hit;
  }

  /**
   * Xử lý một cú click trái tại toạ độ screen: chọn vật trên cùng, gọi
   * `onClick` của nó; click vào nền thì bỏ chọn.
   */
  clickFromScreen(screenPoint: Vec2): SceneObject | null {
    const hit = this.pickFromScreen(screenPoint);
    this.pointer = this.camera.screenToWorld(screenPoint);
    this.currentEnv.pointer = this.pointer;
    const now = Date.now();
    const previous = this.lastClick;
    const closeInTime = !!previous && now - previous.time <= 450;
    const closeInSpace = !!previous && Math.hypot(
      screenPoint.x - previous.point.x,
      screenPoint.y - previous.point.y,
    ) <= 24;
    this.doubleClickCandidate = closeInTime && closeInSpace && previous?.object
      && (!hit || hit === previous.object)
      ? previous.object
      : null;
    this.lastClick = { object: hit, point: screenPoint, time: now };
    this.setDescription(null);
    const target = hit ?? this.doubleClickCandidate;
    this.select(target === this.selected ? null : target);
    if (hit && !this.doubleClickCandidate) hit.onClick?.({ env: this.currentEnv, ui: this });
    return target;
  }

  /** Mở mô tả khi nhận nháy đúp; nếu vật thể động né chuột, dùng mục tiêu click đơn gần nhất. */
  describeFromScreen(screenPoint: Vec2): SceneObject | null {
    const lastPoint = this.lastClick?.point;
    const nearLastClick = !!lastPoint && Math.hypot(
      screenPoint.x - lastPoint.x,
      screenPoint.y - lastPoint.y,
    ) <= 24;
    const target = nearLastClick ? this.doubleClickCandidate : null;
    this.doubleClickCandidate = null;
    this.select(target);
    this.setDescription(target);
    return target;
  }

  private makeEnv(time: number, dt: number): Env {
    return {
      time,
      dt,
      dayPhase: this.theme.phase,
      palette: this.theme.palette(),
      camera: this.camera,
      pointer: this.pointer,
    };
  }
}
