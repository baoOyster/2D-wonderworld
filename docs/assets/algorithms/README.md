# Ảnh minh hoạ thuật toán

Ảnh chụp từ bản build production (`npm run preview`) trên Chrome headless,
viewport 1920×1080. Không phải ảnh AI hay ảnh mẫu trong `docs/reference/`.

| File | Nguồn | Nội dung |
|---|---|---|
| `raster.png` | `/?demo=raster` | DDA (trái) vs Bresenham (phải), nét dày, Midpoint circle, Midpoint ellipse |
| `fill.png` | `/?demo=fill` | Scanline fill, đa giác tự cắt even-odd, flood fill trong viền mask |
| `primitives.png` | `/?demo=primitives` | Lưới toạ độ, chữ bitmap tiếng Việt, camera 1× và 2× |
| `midground.png` | `/?demo=midground` | Cây cổ thụ, nhà nấm, hàng rào, lối đi, hoa/cỏ |
| `butterflies.png` | `/` zoom quanh cụm hoa trái | Bướm Bézier, cánh ellipse, Node/Mat3 |

Ảnh toàn cảnh ngày/đêm/zoom 3× nằm ở `docs/evidence/issue-26-*.png`.
