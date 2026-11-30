/**
 * Panel thông tin vật thể: nhãn giấy với tên và mô tả vẽ bằng font bitmap.
 *
 * Panel chỉ hiển thị dữ liệu do `World` mở sau nháy đúp; đóng panel (nút × hoặc
 * Esc) gọi `onClose`. Nội dung đặt bằng `textContent` nên an toàn với
 * ký tự đặc biệt, không dùng `innerHTML`; danh sách thuật toán vẫn có cho công
 * nghệ hỗ trợ nhưng không chiếm chỗ trong giao diện kể chuyện.
 */
import type { SceneObject } from '../scene/types.ts';
import { Framebuffer } from '../core/framebuffer.ts';
import { drawText, measureText } from '../core/font.ts';
import { unpack } from '../core/color.ts';
import type { Palette } from '../core/palette.ts';

export interface InfoPanelOptions {
  /** Gọi khi người dùng đóng panel (nút × hoặc Esc). */
  onClose?: () => void;
}

export interface InfoPanel {
  readonly element: HTMLElement;
  /** Cập nhật vật đang chọn; `null` sẽ ẩn panel. */
  setObject(obj: SceneObject | null, palette?: Palette): void;
  setPalette(palette: Palette): void;
  /** Ẩn panel ngay. */
  hide(): void;
  /** Gỡ listener và phần tử khỏi DOM. */
  destroy(): void;
}

let panelSeq = 0;

export function createInfoPanel(root: HTMLElement, options: InfoPanelOptions = {}): InfoPanel {
  const titleId = `ui-panel-title-${++panelSeq}`;

  const element = document.createElement('aside');
  element.className = 'ui-panel';
  element.hidden = true;
  element.setAttribute('aria-live', 'polite');
  element.setAttribute('aria-labelledby', titleId);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'ui-panel__close';
  close.textContent = '×';
  close.setAttribute('aria-label', 'Đóng bảng thông tin');
  close.title = 'Đóng (Esc)';

  const title = document.createElement('h2');
  title.className = 'ui-panel__semantic';
  title.id = titleId;

  const description = document.createElement('p');
  description.className = 'ui-panel__semantic';

  const bitmap = document.createElement('canvas');
  bitmap.className = 'ui-panel__bitmap';
  bitmap.setAttribute('aria-hidden', 'true');

  const algorithms = document.createElement('ul');
  algorithms.className = 'ui-panel__algorithms';
  algorithms.setAttribute('aria-label', 'Thuật toán sử dụng');
  algorithms.className = 'ui-panel__semantic';

  element.append(close, title, description, bitmap, algorithms);
  root.appendChild(element);

  let current: SceneObject | null = null;
  let currentPalette: Palette | undefined;

  function cssColor(color: number): string {
    const { r, g, b, a } = unpack(color);
    return `rgba(${r}, ${g}, ${b}, ${a / 255})`;
  }

  function wrap(text: string, maxWidth: number): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && measureText(next, 2).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawBitmap(): void {
    if (!current || !currentPalette || typeof ImageData === 'undefined') return;
    const cssWidth = Math.max(160, Math.floor(element.clientWidth - 44));
    const pixelScale = 2;
    const width = cssWidth * pixelScale;
    const titleLines = wrap(current.name, width);
    const descriptionLines = wrap(current.description, width);
    const lineHeight = 48;
    const gap = 12;
    const titleHeight = titleLines.length * lineHeight;
    const height = Math.max(1, titleHeight + gap + descriptionLines.length * lineHeight + 8);
    bitmap.width = width;
    bitmap.height = height;
    bitmap.style.width = `${cssWidth}px`;
    bitmap.style.height = `${height / pixelScale}px`;

    const fb = new Framebuffer(width, height);
    fb.clear(0x00000000);
    titleLines.forEach((line, i) => drawText(fb, line, 0, i * lineHeight, currentPalette!.ink, { scale: pixelScale }));
    descriptionLines.forEach((line, i) => drawText(
      fb,
      line,
      0,
      titleHeight + gap + i * lineHeight,
      currentPalette!.inkSoft,
      { scale: pixelScale },
    ));
    const context = bitmap.getContext('2d');
    if (!context) return;
    context.imageSmoothingEnabled = false;
    context.putImageData(fb.image, 0, 0);
  }

  function setPalette(palette: Palette): void {
    currentPalette = palette;
    const paper = cssColor(palette.mushroomStem);
    const ink = cssColor(palette.ink);
    const edge = cssColor(palette.trunkDark);
    const shadow = cssColor(palette.shadow);
    element.style.setProperty('--panel-paper', paper);
    element.style.setProperty('--panel-ink', ink);
    element.style.setProperty('--panel-edge', edge);
    element.style.setProperty('--panel-shadow', shadow);
    drawBitmap();
  }

  function render(obj: SceneObject | null, palette?: Palette): void {
    if (palette) setPalette(palette);
    if (obj === current) {
      if (obj) drawBitmap();
      return;
    }
    current = obj;

    if (!obj) {
      element.hidden = true;
      title.textContent = '';
      description.textContent = '';
      algorithms.replaceChildren();
      bitmap.width = 1;
      bitmap.height = 1;
      return;
    }

    title.textContent = obj.name;
    description.textContent = obj.description;
    algorithms.replaceChildren(
      ...obj.algorithms.map((name) => {
        const chip = document.createElement('li');
        chip.className = 'ui-panel__algorithm';
        chip.textContent = name;
        return chip;
      }),
    );
    element.hidden = false;
    drawBitmap();
  }

  function hide(): void {
    render(null);
  }

  function closePanel(): void {
    hide();
    options.onClose?.();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || element.hidden) return;
    event.preventDefault();
    closePanel();
  }

  close.addEventListener('click', closePanel);
  document.addEventListener('keydown', onKeydown);

  return {
    element,
    setObject: render,
    setPalette,
    hide,
    destroy() {
      close.removeEventListener('click', closePanel);
      document.removeEventListener('keydown', onKeydown);
      element.remove();
    },
  };
}
