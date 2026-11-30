import { FB_H, FB_W } from './config.ts';
import type { RGBA } from './color.ts';

/**
 * Mặt giấy RGBA của toàn bộ cảnh.
 *
 * `data` và `image` dùng chung một vùng nhớ: vẽ vào `data` rồi đưa `image`
 * lên canvas bằng `putImageData`, không cấp phát lại mỗi frame.
 *
 * Mọi thao tác pixel đều clip theo biên và không throw.
 */
export class Framebuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray<ArrayBuffer>;
  readonly image: ImageData;

  constructor(width: number = FB_W, height: number = FB_H) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
      throw new RangeError(`Kích thước framebuffer không hợp lệ: ${width}×${height}`);
    }

    this.width = width;
    this.height = height;
    this.data = new Uint8ClampedArray(width * height * 4);
    this.image = new ImageData(this.data, width, height);
  }

  /** Tô toàn bộ framebuffer bằng một màu (không trộn alpha). */
  clear(color: RGBA): void {
    const value = color >>> 0;
    const data = this.data;
    if (value === 0) {
      data.fill(0);
      return;
    }
    const r = (value >>> 24) & 0xff;
    const g = (value >>> 16) & 0xff;
    const b = (value >>> 8) & 0xff;
    const a = value & 0xff;

    for (let i = 0; i < data.length; i += 4) {
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }
  }

  /** Chép nguyên pixel từ framebuffer cùng kích thước (lớp cache đục). */
  copyFrom(source: Framebuffer): void {
    if (source.width !== this.width || source.height !== this.height) {
      throw new RangeError('Framebuffer: copyFrom cần cùng kích thước');
    }
    this.data.set(source.data);
  }

  /**
   * Trộn vùng `[x0..x1] × [y0..y1]` của `source` lên framebuffer theo
   * source-over, dùng cho lớp raster cache trong suốt.
   *
   * Vùng mặc định là toàn bộ framebuffer; toạ độ được kẹp theo biên.
   */
  blendFrom(
    source: Framebuffer,
    x0 = 0,
    y0 = 0,
    x1 = this.width - 1,
    y1 = this.height - 1,
  ): void {
    if (source.width !== this.width || source.height !== this.height) {
      throw new RangeError('Framebuffer: blendFrom cần cùng kích thước');
    }
    const left = Math.max(0, x0);
    const top = Math.max(0, y0);
    const right = Math.min(this.width - 1, x1);
    const bottom = Math.min(this.height - 1, y1);
    if (left > right || top > bottom) return;

    const src = source.data;
    const dst = this.data;
    const width = this.width;
    for (let y = top; y <= bottom; y++) {
      let i = (y * width + left) * 4;
      for (let x = left; x <= right; x++, i += 4) {
        const sa = src[i + 3];
        if (sa === 0) continue;
        if (sa === 255) {
          dst[i] = src[i];
          dst[i + 1] = src[i + 1];
          dst[i + 2] = src[i + 2];
          dst[i + 3] = 255;
          continue;
        }

        const da = dst[i + 3];
        if (da === 0) {
          dst[i] = src[i];
          dst[i + 1] = src[i + 1];
          dst[i + 2] = src[i + 2];
          dst[i + 3] = sa;
          continue;
        }

        const srcA = sa / 255;
        const dstA = da / 255;
        const outA = srcA + dstA * (1 - srcA);
        const invOutA = 1 / outA;
        const srcWeight = srcA * invOutA;
        const dstWeight = dstA * (1 - srcA) * invOutA;
        dst[i] = Math.round(src[i] * srcWeight + dst[i] * dstWeight);
        dst[i + 1] = Math.round(src[i + 1] * srcWeight + dst[i + 1] * dstWeight);
        dst[i + 2] = Math.round(src[i + 2] * srcWeight + dst[i + 2] * dstWeight);
        dst[i + 3] = Math.round(outA * 255);
      }
    }
  }

  /** Ghi đè một pixel; bỏ qua nếu toạ độ nằm ngoài framebuffer. */
  setPixel(x: number, y: number, color: RGBA): void {
    const i = this.index(x, y);
    if (i < 0) return;

    const value = color >>> 0;
    const data = this.data;
    data[i] = (value >>> 24) & 0xff;
    data[i + 1] = (value >>> 16) & 0xff;
    data[i + 2] = (value >>> 8) & 0xff;
    data[i + 3] = value & 0xff;
  }

  /**
   * Trộn một pixel lên framebuffer theo công thức source-over (alpha thường,
   * không premultiplied):
   *
   * `outA = srcA + dstA·(1 − srcA)`
   *
   * `outC = (srcC·srcA + dstC·dstA·(1 − srcA)) / outA`
   *
   * Bỏ qua nếu toạ độ nằm ngoài framebuffer.
   */
  blendPixel(x: number, y: number, color: RGBA): void {
    const i = this.index(x, y);
    if (i < 0) return;

    const value = color >>> 0;
    const sr = (value >>> 24) & 0xff;
    const sg = (value >>> 16) & 0xff;
    const sb = (value >>> 8) & 0xff;
    const sa = value & 0xff;

    if (sa === 0) return;

    const data = this.data;
    if (sa === 255) {
      data[i] = sr;
      data[i + 1] = sg;
      data[i + 2] = sb;
      data[i + 3] = 255;
      return;
    }

    const da = data[i + 3];
    if (da === 0) {
      data[i] = sr;
      data[i + 1] = sg;
      data[i + 2] = sb;
      data[i + 3] = sa;
      return;
    }

    const srcA = sa / 255;
    const dstA = da / 255;
    const outA = srcA + dstA * (1 - srcA);
    const invOutA = 1 / outA;
    const srcWeight = srcA * invOutA;
    const dstWeight = dstA * (1 - srcA) * invOutA;

    data[i] = Math.round(sr * srcWeight + data[i] * dstWeight);
    data[i + 1] = Math.round(sg * srcWeight + data[i + 1] * dstWeight);
    data[i + 2] = Math.round(sb * srcWeight + data[i + 2] * dstWeight);
    data[i + 3] = Math.round(outA * 255);
  }

  /** Đọc một pixel; trả `0` (trong suốt) nếu toạ độ nằm ngoài framebuffer. */
  getPixel(x: number, y: number): RGBA {
    const i = this.index(x, y);
    if (i < 0) return 0;

    const data = this.data;
    return (
      ((data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3]) >>> 0
    );
  }

  /** Offset byte của pixel, hoặc -1 nếu ngoài biên. */
  private index(x: number, y: number): number {
    if (!(x >= 0 && y >= 0 && x < this.width && y < this.height)) return -1;
    return ((y | 0) * this.width + (x | 0)) * 4;
  }
}
