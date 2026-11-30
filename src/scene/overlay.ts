/**
 * Tiện ích cho lớp overlay (HUD vẽ sau cảnh): quy đổi screen ↔ overlay, viền
 * polygon, nhãn hover và pulse chọn.
 *
 * Overlay renderer dùng camera `scale(RENDER_SCALE)` (zoom 1, pan 0), nên muốn
 * vẽ đúng theo vị trí đã qua camera thật ta đổi world → screen rồi chia
 * `RENDER_SCALE` để overlay nhân lại. Nhờ vậy **độ dày viền tính bằng pixel
 * màn hình**, không phình theo zoom.
 */
import type { Camera } from '../core/camera.ts';
import { RENDER_SCALE } from '../core/config.ts';
import { boundsOf } from '../core/hit-test.ts';
import { clamp, type Vec2 } from '../core/vec2.ts';

/** Toạ độ screen (pixel framebuffer) → toạ độ world của overlay renderer. */
export function screenToOverlay(screen: Vec2): Vec2 {
  return { x: screen.x / RENDER_SCALE, y: screen.y / RENDER_SCALE };
}

/** Toạ độ world cảnh → toạ độ overlay, đi qua camera thật (zoom/pan). */
export function worldToOverlay(camera: Camera, world: Vec2): Vec2 {
  return screenToOverlay(camera.worldToScreen(world));
}

/** Độ dày viền chọn / hover, tính bằng pixel màn hình. */
export const SELECTION_WIDTH_SCREEN = 3;
export const HOVER_WIDTH_SCREEN = 1;
/** Viền chọn đẩy ra ngoài hit polygon để tách khỏi viền mực. */
export const SELECTION_OFFSET_SCREEN = 2;

/** Nhãn hover cách con trỏ 12 px screen và luôn chừa lề 8 px. */
export const HOVER_LABEL_OFFSET_SCREEN = 12;
export const OVERLAY_MARGIN_SCREEN = 8;

/**
 * Scale truyền cho `Renderer.text` của overlay, cùng cấp pixel font tương ứng.
 *
 * `Renderer.text` tự nhân scale với `screenScale` của overlay (RENDER_SCALE) và
 * tối thiểu 2 pixel; giữ công thức ở đây để đo nhãn khớp đúng khi vẽ.
 */
export const LABEL_TEXT_SCALE = 1;
export const LABEL_PIXEL_SCALE = Math.max(2, Math.round(LABEL_TEXT_SCALE * RENDER_SCALE));
export const TITLE_TEXT_SCALE = 2;
export const TITLE_PIXEL_SCALE = Math.max(2, Math.round(TITLE_TEXT_SCALE * RENDER_SCALE));
export const HINT_TEXT_SCALE = 1;
export const HINT_PIXEL_SCALE = Math.max(2, Math.round(HINT_TEXT_SCALE * RENDER_SCALE));

export interface Size {
  width: number;
  height: number;
}

/** Tâm trên của hộp bao polygon, theo pixel screen. */
export function topCenterAnchor(
  polygons: readonly (readonly Vec2[])[],
  camera: Camera,
): Vec2 | null {
  const bounds = boundsOf(polygons);
  if (!bounds) return null;
  return camera.worldToScreen({
    x: (bounds.x0 + bounds.x1) / 2,
    y: bounds.y0,
  });
}

/**
 * Đặt nhãn lệch `offset` px khỏi con trỏ nhưng kẹp trong viewport (lề `margin`).
 * Trả toạ độ góc trên-trái theo pixel screen.
 */
export function clampLabelPosition(
  anchor: Vec2,
  size: Size,
  viewport: Size,
  offset = HOVER_LABEL_OFFSET_SCREEN,
  margin = OVERLAY_MARGIN_SCREEN,
): Vec2 {
  const maxX = Math.max(margin, viewport.width - size.width - margin);
  const maxY = Math.max(margin, viewport.height - size.height - margin);
  return {
    x: clamp(anchor.x + offset, margin, maxX),
    y: clamp(anchor.y + offset, margin, maxY),
  };
}

/**
 * Đẩy đa giác ra ngoài `distance` (cùng đơn vị với toạ độ điểm) theo pháp tuyến
 * trung bình của hai cạnh kề mỗi đỉnh.
 *
 * Đa giác kín, không cần lặp đỉnh đầu. Diện tích dùng để xác định chiều quay,
 * nhờ vậy hàm đúng với cả chiều kim đồng hồ và ngược lại.
 */
export function offsetPolygon(points: readonly Vec2[], distance: number): Vec2[] {
  const n = points.length;
  if (n < 3 || distance === 0) return points.slice();

  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    area2 += a.x * b.y - b.x * a.y;
  }
  const sign = area2 >= 0 ? 1 : -1;

  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const ax = curr.x - prev.x;
    const ay = curr.y - prev.y;
    const bx = next.x - curr.x;
    const by = next.y - curr.y;

    // Pháp tuyến ngoài cho chiều dương: (dy, −dx).
    let nx = (ay + by) * sign;
    let ny = (-ax - bx) * sign;
    const length = Math.hypot(nx, ny);

    if (length > 1e-9) {
      nx /= length;
      ny /= length;
    } else {
      // Cạnh suy biến (trùng điểm): dùng pháp tuyến cạnh trước, hoặc bỏ qua.
      const fallback = Math.hypot(ay, ax);
      if (fallback > 1e-9) {
        nx = (ay / fallback) * sign;
        ny = (-ax / fallback) * sign;
      } else {
        nx = 0;
        ny = 0;
      }
    }

    out.push({ x: curr.x + nx * distance, y: curr.y + ny * distance });
  }
  return out;
}

/**
 * Alpha pulse nhẹ cho viền chọn: dao động 0.65…1.0, khoảng 0.8 Hz.
 * Không dùng `Math.random` — chỉ phụ thuộc thời gian mô phỏng.
 */
export function selectionAlpha(time: number): number {
  if (!Number.isFinite(time)) return 1;
  const wave = 0.5 + 0.5 * Math.sin(time * Math.PI * 2 * 0.8);
  return 0.65 + 0.35 * wave;
}
