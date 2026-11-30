import type { Camera } from '../core/camera.ts';
import { withAlpha } from '../core/color.ts';
import { FB_H, FB_W, RENDER_SCALE, WORLD_W } from '../core/config.ts';
import type { Scene } from '../core/engine.ts';
import { measureText } from '../core/font.ts';
import { boundsContain, boundsOf, pointInPolygon } from '../core/hit-test.ts';
import type { Renderer } from '../core/renderer-types.ts';
import type { Vec2 } from '../core/vec2.ts';
import {
  HINT_TEXT_SCALE,
  HOVER_WIDTH_SCREEN,
  LABEL_PIXEL_SCALE,
  LABEL_TEXT_SCALE,
  SELECTION_OFFSET_SCREEN,
  SELECTION_WIDTH_SCREEN,
  TITLE_PIXEL_SCALE,
  TITLE_TEXT_SCALE,
  clampLabelPosition,
  offsetPolygon,
  screenToOverlay,
  selectionAlpha,
  topCenterAnchor,
  worldToOverlay,
} from './overlay.ts';
import type { Theme } from './theme.ts';
import type { Env, SceneObject, UiActions, WorldCallbacks } from './types.ts';

const TITLE_TEXT = 'Thế giới cổ tích';
const HINT_TEXT = 'Bấm vào vật · N ngày/đêm · Cuộn để zoom';
/** Vị trí tiêu đề theo pixel screen (vùng trời trống dưới tán, trái mặt trời). */
const TITLE_Y_SCREEN = 300;
/** Dịch sang phải để tránh mái nhà nấm ở giữa cảnh. */
const HEADER_CENTER_X = WORLD_W * 0.65;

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
  private currentEnv: Env;
  private selected: SceneObject | null = null;
  private hovered: SceneObject | null = null;
  private hoverScreen: Vec2 | null = null;

  constructor(
    camera: Camera,
    objects: readonly SceneObject[],
    theme: Theme,
    callbacks: WorldCallbacks = {},
  ) {
    this.camera = camera;
    this.theme = theme;
    this.callbacks = callbacks;
    // Sort ổn định: cùng layer giữ nguyên thứ tự đăng ký.
    this.objects = [...objects].sort((a, b) => a.layer - b.layer);
    this.currentEnv = this.makeEnv(0, 1 / 60);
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
    for (const obj of this.objects) obj.draw(renderer, this.currentEnv);
  }

  /**
   * Overlay sau cảnh: viền chọn có pulse, viền hover mảnh, nhãn tên gần con trỏ
   * và tiêu đề + gợi ý phím. Viền/label tính theo pixel screen nên không lệch
   * khi zoom; tên đặt bằng font bitmap (không dùng `ctx.fillText`).
   */
  drawOverlay(renderer: Renderer): void {
    const env = this.currentEnv;
    const p = env.palette;
    const selected = this.selected;
    const hovered = this.hovered;
    const selectedPolygons = selected?.hitPolygons?.(env) ?? [];
    const hoveredPolygons = hovered?.hitPolygons?.(env) ?? [];

    if (hovered && hovered !== selected && hoveredPolygons.length > 0) {
      this.outlinePolygons(
        renderer,
        hoveredPolygons,
        withAlpha(p.selection, 0.55),
        HOVER_WIDTH_SCREEN,
        0,
      );
    }

    if (selected && selectedPolygons.length > 0) {
      this.outlinePolygons(
        renderer,
        selectedPolygons,
        withAlpha(p.selection, selectionAlpha(env.time)),
        SELECTION_WIDTH_SCREEN,
        SELECTION_OFFSET_SCREEN,
      );
    }

    if (hovered) this.drawHoverLabel(renderer, hovered, hoveredPolygons, env);
    this.drawHeader(renderer, env);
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

  /** Nhãn tên vật đang hover: lệch con trỏ 12 px, kẹp trong màn hình, có bóng. */
  private drawHoverLabel(
    renderer: Renderer,
    obj: SceneObject,
    polygons: readonly (readonly Vec2[])[],
    env: Env,
  ): void {
    const size = measureText(obj.name, LABEL_PIXEL_SCALE);
    const anchor = this.hoverScreen ?? topCenterAnchor(polygons, this.camera);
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

  /** Tiêu đề truyện + gợi ý thao tác, vẽ trong vùng trời phía trên. */
  private drawHeader(renderer: Renderer, env: Env): void {
    const p = env.palette;
    const titleHeight = measureText(TITLE_TEXT, TITLE_PIXEL_SCALE).height;

    renderer.text(
      TITLE_TEXT,
      HEADER_CENTER_X,
      TITLE_Y_SCREEN / RENDER_SCALE,
      withAlpha(p.selection, 0.96),
      TITLE_TEXT_SCALE,
      'center',
      withAlpha(p.ink, 0.85),
    );
    renderer.text(
      HINT_TEXT,
      HEADER_CENTER_X,
      (TITLE_Y_SCREEN + titleHeight + 6) / RENDER_SCALE,
      withAlpha(p.star, 0.95),
      HINT_TEXT_SCALE,
      'center',
      withAlpha(p.ink, 0.7),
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

  /** Vật đang hover (do input cập nhật), hoặc `null`. */
  getHovered(): SceneObject | null {
    return this.hovered;
  }

  /** Cập nhật hover; chỉ gọi callback khi trạng thái đổi. */
  setHover(obj: SceneObject | null): void {
    if (obj === this.hovered) return;
    this.hovered = obj;
    if (!obj) this.hoverScreen = null;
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
        if (pointInPolygon(worldPoint, poly)) return obj;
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
    this.hoverScreen = hit ? { x: screenPoint.x, y: screenPoint.y } : null;
    return hit;
  }

  /**
   * Xử lý một cú click trái tại toạ độ screen: chọn vật trên cùng, gọi
   * `onClick` của nó; click vào nền thì bỏ chọn.
   */
  clickFromScreen(screenPoint: Vec2): SceneObject | null {
    const hit = this.pickFromScreen(screenPoint);
    this.select(hit);
    hit?.onClick?.({ env: this.currentEnv, ui: this });
    return hit;
  }

  private makeEnv(time: number, dt: number): Env {
    return {
      time,
      dt,
      dayPhase: this.theme.phase,
      palette: this.theme.palette(),
      camera: this.camera,
    };
  }
}
