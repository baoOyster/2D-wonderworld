# Thuật toán & cách cài đặt

Tài liệu này ghi lại thuật toán thật sự dùng trong code, chi phí và các quy ước
chung. Mỗi issue cập nhật phần tương ứng ngay trong PR của mình.

- [#2 — Framebuffer, màu, RNG](#2--framebuffer-màu-rng)
- [#32 — Presenter & trang demo](#32--presenter--trang-demo)
- [#3 — Raster đường, tròn, ellipse](#3--raster-đường-tròn-ellipse)
- [#4 — Tô vùng & mask](#4--tô-vùng--mask)
- [#6 — Biến đổi 2D](#6--biến-đổi-2d)
- [#7 — Font bitmap tiếng Việt](#7--font-bitmap-tiếng-việt)
- [#33 — Scene types & layers](#33--scene-types--layers)
- [#8 — Camera & vòng lặp engine](#8--camera--vòng-lặp-engine)
- [#34 — Renderer hoàn chỉnh](#34--renderer-hoàn-chỉnh)
- [#9 — Input, hit-test & World](#9--input-hit-test--world)
- [#5 — Palette ngày/đêm](#5--palette-ngàyđêm)
- [#26 — Tích hợp toàn cảnh và cache raster](#26--tích-hợp-toàn-cảnh-và-cache-raster)
- [Thuật toán bắt buộc](#thuật-toán-bắt-buộc)

---

## Thuật toán bắt buộc

Mục này là bản tóm tắt theo checklist issue #27: mỗi thuật toán có ý tưởng,
pseudo-code, file/hàm, vật thể dùng, độ phức tạp và giới hạn thực tế. Các mục
`#2`–`#26` bên dưới đi sâu vào từng issue; đây là chỗ tra nhanh khi bảo vệ.

### Ảnh minh hoạ

| Nội dung | Ảnh |
|---|---|
| DDA, Bresenham, nét dày, Midpoint circle/ellipse | [![Raster](assets/algorithms/raster.png)](assets/algorithms/raster.png) |
| Scanline fill, đa giác tự cắt, flood fill, viền mask | [![Fill](assets/algorithms/fill.png)](assets/algorithms/fill.png) |
| Lưới toạ độ, chữ bitmap, camera 1×/2× | [![Primitives](assets/algorithms/primitives.png)](assets/algorithms/primitives.png) |
| Cây, nhà nấm, hoa cỏ, hàng rào, lối đi | [![Midground](assets/algorithms/midground.png)](assets/algorithms/midground.png) |
| Bướm Bézier, cánh ellipse, Node | [![Butterflies](assets/algorithms/butterflies.png)](assets/algorithms/butterflies.png) |
| Toàn cảnh ngày/đêm | [Ngày](evidence/issue-26-day.png) · [Đêm](evidence/issue-26-night.png) |

### DDA

**Ý tưởng.** Chọn trục dài làm trục bước, mỗi bước tiến đúng 1 pixel; trục còn
lại cộng một gia số thực rồi làm tròn khi vẽ.

```text
steps = max(|round(x1)-round(x0)|, |round(y1)-round(y0)|)
x = x0; y = y0
xi = (x1-x0)/steps; yi = (y1-y0)/steps
for i = 0..steps:
    plot(round(x), round(y))
    x += xi; y += yi
```

| Mục | Nội dung |
|---|---|
| Cài đặt | `src/core/raster.ts` — `lineDDA`; `Renderer.line` chọn DDA khi được yêu cầu |
| Vật thể | Ván cầu, gợn sóng hồ, cọng cỏ, một số nét trang trí: [ảnh](assets/algorithms/raster.png) · [toàn cảnh](evidence/issue-26-day.png) |
| Độ phức tạp | `O(max(|dx|, |dy|))`, mỗi bước một phép cộng thực + làm tròn |
| Giới hạn | Không khử răng cưa; toạ độ lẻ được làm tròn về pixel gần nhất; đường rất dài có thể lệch tích luỹ nhỏ. Trong cảnh chỉ dùng cho nét ngắn nên không đáng kể. |
| Chi tiết | [#3 — Raster đường, tròn, ellipse](#3--raster-đường-tròn-ellipse) |

### Bresenham

**Ý tưởng.** Chỉ dùng số nguyên: sai số `p` quyết định bước sang ngang hay chéo,
nhờ vậy không cần chia số thực.

```text
dx = |x1-x0|; dy = |y1-y0|; sx = sign(x1-x0); sy = sign(y1-y0)
p = 2dy - dx
for i = 0..dx:
    plot(x, y)
    if p < 0: p += 2dy
    else: y += sy; p += 2(dy - dx)
    x += sx
```

| Mục | Nội dung |
|---|---|
| Cài đặt | `src/core/raster.ts` — `lineBresenham`, `bresenhamPoints`, `thickLine`; `Renderer.line`/`polyline` |
| Vật thể | Hàng rào, cành cây, râu bướm, đường đá, viền lá cỏ/lau sậy: [ảnh](assets/algorithms/raster.png) · [toàn cảnh](assets/algorithms/midground.png) |
| Độ phức tạp | `O(max(|dx|, |dy|))`; `thickLine` là `O(L·w²)` với `L` độ dài, `w` độ dày (w nhỏ) |
| Giới hạn | Không khử răng cưa; nét dày dùng stamp tròn nên hai đoạn nối có thể chồng pixel — `strokePolygon` có `Set` chống blend lặp ở đỉnh. |
| Chi tiết | [#3 — Raster đường, tròn, ellipse](#3--raster-đường-tròn-ellipse) |

### Midpoint Circle

**Ý tưởng.** Duyệt 1/8 cung, dùng biến quyết định số nguyên để chọn điểm E/SE;
8 điểm đối xứng được vẽ cùng lúc. Bản đặc dùng bề rộng từng dòng quét.

```text
x = 0; y = r; d = 1 - r
while x <= y:
    plot8(cx, cy, x, y)
    if d < 0: d += 2x + 3
    else: d += 2(x - y) + 5; y -= 1
    x += 1
```

| Mục | Nội dung |
|---|---|
| Cài đặt | `src/core/raster.ts` — `circleMidpoint`, `circleSpans`; `Renderer.circle` |
| Vật thể | Mặt trời/trăng, đốm nấm, nhụy hoa, đom đóm: [ảnh](assets/algorithms/raster.png) · [đêm](evidence/issue-26-night.png) |
| Độ phức tạp | Viền `O(r)`; đặc `O(r²)` vì tô từng dòng quét |
| Giới hạn | Chỉ hình tròn; bán kính làm tròn về số nguyên pixel; không khử răng cưa. Hình elip phải dùng Midpoint ellipse. |
| Chi tiết | [#3 — Raster đường, tròn, ellipse](#3--raster-đường-tròn-ellipse) |

### Midpoint Ellipse

**Ý tưởng.** Chia elip thành hai vùng theo độ dốc; mỗi vùng cập nhật một biến
quyết định số nguyên. Hệ số được nhân 4 để tránh phân số.

```text
vùng 1 (2·ry²·x < 2·rx²·y): x += 1; cập nhật p1
vùng 2: y -= 1; cập nhật p2
mỗi bước plot4(cx, cy, x, y)
```

| Mục | Nội dung |
|---|---|
| Cài đặt | `src/core/raster.ts` — `ellipseMidpoint`, `ellipseSpans`; `Renderer.ellipse` |
| Vật thể | Mây, tán cây, hồ, mũ nấm, thân cá, cánh bướm, sỏi: [ảnh](assets/algorithms/raster.png) · [toàn cảnh](evidence/issue-26-day.png) |
| Độ phức tạp | Viền `O(rx + ry)`; đặc `O(rx·ry)` |
| Giới hạn | Elip trục song song; `rx`/`ry` bằng 0 được xử lý thành đoạn thẳng, âm thì bỏ qua. Không xoay elip; vật cần xoay dùng đa giác/`Node`. |
| Chi tiết | [#3 — Raster đường, tròn, ellipse](#3--raster-đường-tròn-ellipse) |

### Scanline Polygon Fill

**Ý tưởng.** Với mỗi dòng quét `y + 0.5`, tìm giao điểm với các cạnh, sắp xếp,
rồi tô từng cặp theo quy tắc even-odd. Khoảng half-open và bỏ cạnh ngang xử lý
đỉnh/trùng khớp.

```text
for y in [minY..maxY]:
    intersections = []
    for mỗi cạnh không ngang:
        nếu scanY nằm trong [low, high): thêm x giao
    sort(intersections)
    for từng cặp (i, i+1): fillSpan(y, left, right)
```

| Mục | Nội dung |
|---|---|
| Cài đặt | `src/core/fill.ts` — `polygonFill`, `strokePolygon`; `Renderer.polygon` |
| Vật thể | Núi, thân cây, nhà nấm, đá, lá lau sậy, mặt cầu, thân/đuôi cá: [ảnh](assets/algorithms/fill.png) · [toàn cảnh](evidence/issue-26-day.png) |
| Độ phức tạp | `O(H·E log E)` với `H` số dòng, `E` số cạnh; hiện `E` nhỏ (vài chục) nên nhanh |
| Giới hạn | Tô đặc một màu, không khử răng cưa; đa giác tự cắt dùng even-odd nên vùng "trong" xen kẽ — đúng cho ngôi sao demo. |
| Chi tiết | [#4 — Tô vùng & mask](#4--tô-vùng--mask) |

### Flood Fill

**Ý tưởng.** Lan từ pixel bắt đầu sang 4 hàng xóm, dừng khi gặp màu đích khác
(`target`) hoặc màu biên (`boundary`). `visited` một byte/pixel và stack tường
minh tránh đệ quy sâu.

```text
push(start)
while stack not empty:
    p = pop; paint(p)
    for 4 hướng: nếu hợp lệ và chưa thăm: visited, push
```

| Mục | Nội dung |
|---|---|
| Cài đặt | `src/core/fill.ts` — `floodFill`; `Renderer.floodFill` |
| Vật thể | Hốc cây phát sáng (viền ink dày, tô màu ấm bên trong): [ảnh](assets/algorithms/fill.png) · [toàn cảnh](evidence/issue-26-day.png) |
| Độ phức tạp | `O(N)` pixel được tô; bộ nhớ `O(W·H)` cho `visited` + stack |
| Giới hạn | 4 hướng (không 8 hướng); biên phải là màu đúng, không hỗ trợ biên mờ/khử răng cưa; `maxPixels` chặn vùng quá lớn. |
| Chi tiết | [#4 — Tô vùng & mask](#4--tô-vùng--mask) |

### Xử lý ký tự (font bitmap)

**Ý tưởng.** Mỗi ký tự là bitmap 8×22 (cell) trong `font-data.ts`; chữ tiếng Việt
được tách thành chữ cơ sở + dấu thanh + dấu mũ, ghép theo hàng. Chuỗi được
chuẩn hoá NFC trước khi tra bảng.

```text
text = normalize('NFC')
for char in text:
    glyph = decompose(char) hoặc fallback '?'
    blit(base) ; blit(tone/modifier theo hàng)
    x += CELL_W * scale
```

| Mục | Nội dung |
|---|---|
| Cài đặt | `src/core/font.ts` — `drawText`, `measureText`, `decompose`; dữ liệu `src/core/font-data.ts` |
| Vật thể | Tiêu đề/zoom/nhãn trong demo, panel thông tin, toolbar, overlay debug: [ảnh](assets/algorithms/primitives.png) |
| Độ phức tạp | `O(số ký tự × số pixel glyph × scale²)`; scale là số nguyên |
| Giới hạn | Font bitmap thủ công, không kerning/shaping; hỗ trợ bảng tiếng Việt dựng sẵn, ký tự lạ rơi về `?`; scale lẻ bị làm tròn xuống. |
| Chi tiết | [#7 — Font bitmap tiếng Việt](#7--font-bitmap-tiếng-việt) |

### Biến đổi 2D

**Ý tưởng.** Ma trận 3×3 column-major biểu diễn tịnh tiến, quay, tỉ lệ; điểm
được biến đổi bằng `M · [x, y, 1]`. Camera dùng `scale(RENDER_SCALE) ·
translate(pan) · scale(zoom)`.

```text
local = T(x,y) · R(θ) · S(sx,sy)
screen = RENDER_SCALE · pan · zoom · world
```

| Mục | Nội dung |
|---|---|
| Cài đặt | `src/core/mat3.ts` — `mat3Translate/Rotate/Scale/Multiply/Apply`; `src/core/camera.ts`; `src/core/node.ts` |
| Vật thể | Camera zoom/pan, mây, bướm, hoa, lá, đèn nhà: [ảnh](assets/algorithms/primitives.png) · [bướm](assets/algorithms/butterflies.png) |
| Độ phức tạp | `O(1)` mỗi điểm; `O(n)` cho `n` điểm; ma trận camera cache tới khi zoom/pan đổi |
| Giới hạn | Chỉ tịnh tiến/quay/tỉ lệ (không shear); camera không xoay, zoom đều nên tròn/elip không méo; pan bị kẹp trong world. |
| Chi tiết | [#6 — Biến đổi 2D](#6--biến-đổi-2d) |

### Biến đổi gộp

**Ý tưởng.** Mỗi bộ phận là một `Node` với transform local; ma trận world là
tích từ gốc xuống `parent.worldMatrix() · localMatrix()`. Nhờ vậy xoay cây chỉ
cần đổi góc ở một node, các lá/cành con đi theo.

```text
local(node)  = T · R · S
world(node)  = parent ? parent.world · local : local
p_world      = world(node) · p_local
```

| Mục | Nội dung |
|---|---|
| Cài đặt | `src/core/node.ts` — `Node.localMatrix`, `Node.worldMatrix`, `Node.add`; dùng ở `tree.ts`, `mushroom-house.ts`, `butterflies.ts`, `fence.ts` |
| Vật thể | Cây cổ thụ (cành/tán), nhà nấm (mũ/cửa/đèn), bướm (4 cánh), hàng rào (trụ), lau sậy: [ảnh](assets/algorithms/midground.png) · [bướm](assets/algorithms/butterflies.png) |
| Độ phức tạp | `O(depth)` mỗi lần lấy ma trận world; cây depth nhỏ (2–4), số node vài chục |
| Giới hạn | `worldMatrix` tính lại theo cây (không cache dirty); thứ tự local cố định `T·R·S`; `Node.add` chặn tự thêm/vòng lặp. |
| Chi tiết | [#6 — Biến đổi 2D](#6--biến-đổi-2d) · [#19 — Cầu gỗ...](#19--cầu-gỗ-dda-bresenham-polygon-fill-và-biến-đổi-2d) |

### Bézier (kiến thức mở rộng)

**Ý tưởng.** Bốn điểm neo tạo đường cong khép kín C¹ bằng control point kiểu
Catmull–Rom; điểm trên cong tính bằng de Casteljau, tiếp tuyến bằng đạo hàm giải
tích. Bướm bay theo tham số `u = frac(phase + speed·t)`.

```text
B(t) = (1-t)³P0 + 3(1-t)²tP1 + 3(1-t)t²P2 + t³P3
B'(t) = 3(1-t)²(P1-P0) + 6(1-t)t(P2-P1) + 3t²(P3-P2)
```

| Mục | Nội dung |
|---|---|
| Cài đặt | `src/scene/effects/butterflies.ts` — `buildClosedCubicPath`, `bezierPoint`, `bezierTangent`, `pathPoint`, `pathTangent` |
| Vật thể | 10 con bướm quanh cụm hoa trái/mép tán: [ảnh](assets/algorithms/butterflies.png) · [toàn cảnh](evidence/issue-26-day.png) |
| Độ phức tạp | `O(1)` mỗi điểm/tiếp tuyến cho một đoạn bậc 3; 4 đoạn, 10 bướm mỗi khung |
| Giới hạn | Tham số hoá theo `t`, không theo độ dài cung nên tốc độ thay đổi theo độ cong; là phần mở rộng, không nằm trong 7 chương bắt buộc. |
| Chi tiết | [#22 — Bướm: cánh ellipse, gập cánh và quỹ đạo Bézier](#22--bướm-cánh-ellipse-gập-cánh-và-quỹ-đạo-bézier) |

---

## #2 — Framebuffer, màu, RNG

### Màu packed `0xRRGGBBAA`

Mỗi màu là một số nguyên 32 bit không dấu:

```
0xRRGGBBAA
  ││││││││
  │││└┴┴┴┴─ alpha (00 = trong suốt, ff = đục)
  └┴┴────── đỏ, lục, lam
```

Ví dụ: `0xff0000ff` = đỏ đục, `0xff000080` = đỏ alpha 50%.

Ưu điểm so với `Uint32Array`:

- Không phụ thuộc endian của CPU.
- Dễ so sánh, test và log bằng hex.
- Alpha nằm ở byte thấp nên `withAlpha` chỉ cần sửa 8 bit cuối.

API trong `src/core/color.ts`:

| Hàm | Việc |
|---|---|
| `pack(r, g, b, a)` | Ghép 4 kênh 0…255, kẹp và làm tròn |
| `unpack(c)` | Tách thành `{ r, g, b, a }` |
| `rgb(hex)` | `#rgb`, `#rrggbb`, `#rrggbbaa` → màu đục |
| `rgba(hex, alpha)` | Như `rgb` với alpha 0…1 |
| `withAlpha(c, alpha)` | Giữ RGB, thay alpha |
| `lerpColor(a, b, t)` | Nội suy từng kênh, kể cả alpha |

Các phép bitwise trong JavaScript trả về số có dấu, nên mọi kết quả đều được
`>>> 0` để giữ dạng không dấu.

### Cấu trúc framebuffer

`Framebuffer` giữ một `Uint8ClampedArray` dài `width × height × 4` byte theo
thứ tự R, G, B, A. `ImageData` được tạo **một lần** và dùng chung vùng nhớ:

```ts
this.data = new Uint8ClampedArray(width * height * 4);
this.image = new ImageData(this.data, width, height);
```

Nhờ vậy mỗi frame chỉ cần vẽ vào `fb.data` rồi gọi
`ctx.putImageData(fb.image, 0, 0)`, không cấp phát lại `ImageData`.

Chi phí bộ nhớ (một framebuffer):

| `RENDER_SCALE` | Kích thước | Byte | MiB |
|---|---|---|---|
| `1` | 1280×720 | 3.686.400 | 3,52 |
| `1.5` (mặc định) | 1920×1080 | 8.294.400 | 7,91 |
| `2` | 2560×1440 | 14.745.600 | 14,06 |

`clear()` là một lượt quét toàn bộ 8,3 triệu byte ở Full HD. Các lớp tĩnh đã
được cache ở #26 để không phải tô lại mỗi frame.

Mọi thao tác pixel đều kiểm tra biên và bỏ qua pixel ngoài framebuffer, không
throw. `getPixel()` ngoài biên trả `0` (trong suốt).

### Alpha blending source-over

`blendPixel()` cài đặt công thức source-over với alpha thường (không
premultiplied):

```
outA = srcA + dstA · (1 − srcA)

        srcC · srcA + dstC · dstA · (1 − srcA)
outC = ─────────────────────────────────────────
                      outA
```

Trong đó `srcA`, `dstA`, `outA` là alpha chuẩn hoá 0…1; `srcC`, `dstC` là kênh
màu 0…255. Kết quả được làm tròn về byte.

Các trường hợp nhanh:

- `srcA = 0` → không làm gì.
- `srcA = 255` → ghi đè thẳng, không chia.
- `dstA = 0` → chép nguyên màu nguồn (kể cả alpha).

Ví dụ: đỏ 50% (`#ff000080`) trộn lên xanh đục (`#0000ffff`) cho
`rgb(128, 0, 127)` — đúng phần đóng góp 50/50 của hai màu.

### RNG có seed

`createRng(seed)` dùng **mulberry32**:

```ts
state = (state + 0x6d2b79f5) | 0;
let t = state;
t = Math.imul(t ^ (t >>> 15), t | 1);
t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
```

- Trạng thái 32 bit, cùng seed → cùng dãy số.
- Kết quả luôn nằm trong `[0, 1)`.
- Không dùng `Math.random()` trong `draw`/`update`; mọi vị trí ngẫu nhiên
  (sao, đom đóm, hoa, sỏi…) lấy từ RNG đã seed để cảnh tái lập được.

### Kiểm thử

`npm test` chạy Vitest với `tests/setup.ts` polyfill `ImageData` cho Node.
Các test hiện có:

- `tests/color.test.ts` — pack/unpack, parse hex, alpha, nội suy màu.
- `tests/framebuffer.test.ts` — clear, set/get, clip biên, source-over.
- `tests/rng.test.ts` — cùng seed, khác seed, khoảng giá trị, snapshot.
- `tests/vec2.test.ts` — `vec2`, `clamp`, `lerp`.

---

## #32 — Presenter & trang demo

Mã nguồn: `src/core/presenter.ts`, `src/demo/index.ts`, `src/demo/gradient.ts`
Trang chạy: `?demo=<tên>`, `?debug=1`

### Presenter

`Presenter` gắn với một canvas, đặt backing store đúng `FB_W × FB_H` (1920×1080
ở `RENDER_SCALE = 1.5`) và chỉ dùng **một** lệnh:

```ts
ctx.putImageData(fb.image, 0, 0);
```

`ImageData` do `Framebuffer` tạo một lần, dùng chung vùng nhớ với `fb.data`, nên
mỗi frame không cấp phát thêm. Không dùng `ctx.drawImage`, `fillRect`, `arc`…

CSS trong `style.css` giữ tỉ lệ 16:9:

```css
width: min(100vw, calc(100vh * 16 / 9));
height: min(100vh, calc(100vw * 9 / 16));
aspect-ratio: 16 / 9;
object-fit: contain;
```

Phần dư hai bên/dưới là letterbox. Không bật `image-rendering: pixelated`.

### Trang demo

`src/demo/index.ts` dùng `import.meta.glob(['./*.ts', '!./index.ts'])` để tự nạp
mọi file demo. Mỗi file export default:

```ts
(fb: Framebuffer, t: number) => void
```

`t` là thời gian mô phỏng (giây) do engine truyền. Thêm demo mới chỉ cần tạo
`src/demo/<tên>.ts`; không sửa `index.ts`. Tên file chính là `?demo=<tên>`.
Tên không tồn tại rơi về demo `gradient`.

`gradient.ts` vẽ nền bằng `fb.setPixel` theo từng dòng (mỗi dòng một màu, không
gọi `lerpColor` 2 triệu lần mỗi frame) và một ô vuông nhấp nháy theo `t`.

---

## #3 — Raster đường, tròn, ellipse

Người viết: Nguyệt · File `src/core/raster.ts` · Test `tests/raster.test.ts` · Demo `?demo=raster`

Mọi hàm nhận một bề mặt tối thiểu `RasterTarget` (`width`, `height`, `setPixel`, `blendPixel`); `Framebuffer` khớp interface này. Pixel ngoài biên bị bỏ qua (clip), bán kính âm không vẽ gì, không hàm nào throw.

Với màu trong suốt (alpha < 255), mỗi pixel chỉ được trộn **một lần**: hình đặc tô theo dòng quét (mỗi dòng đúng một lần); viền và nét dày có điểm trùng nên được lọc trùng trước khi trộn.

### DDA — `lineDDA`

Bước 1 pixel theo trục dài; trục còn lại cộng dần một số thực rồi làm tròn.

```
steps = max(|x1 - x0|, |y1 - y0|)
xi = (x1 - x0) / steps,  yi = (y1 - y0) / steps
x = x0, y = y0
lặp steps + 1 lần: plot(round(x), round(y)); x += xi; y += yi
```

- Độ phức tạp O(max(|dx|, |dy|)); mỗi bước có phép cộng và làm tròn số thực.
- Dùng cho: ván cầu, gợn sóng hồ, cọng cỏ.

### Bresenham — `lineBresenham`, `bresenhamPoints`

Chỉ dùng số nguyên. Khi |dy| ≤ |dx| (trục x là trục dài), tham số quyết định p cho biết điểm giữa hai ứng viên nằm trên hay dưới đường thẳng thật:

```
p0 = 2dy - dx
mỗi bước x += sx:
  p < 0  → giữ y,        p += 2dy
  p ≥ 0  → y += sy,      p += 2(dy - dx)
```

- |dy| > |dx|: đổi vai trò x và y. sx, sy = ±1 cho phép đi theo mọi hướng, nên phủ đủ 8 octant mà không phải đổi chỗ hai đầu mút.
- Vì sao số nguyên: p là sai số đã nhân 2dx, nên mọi phép tính là cộng/trừ số nguyên, không có làm tròn và không tích luỹ sai số như DDA.
- Độ phức tạp O(max(|dx|, |dy|)).
- Test kiểm tra: luôn tô hai đầu mút; đúng max(|dx|,|dy|)+1 pixel; liền mạch; trùng với DDA trên các đoạn không có điểm "đúng nửa pixel"; đảo chiều cho cùng kết quả.
- Dùng cho: hàng rào, cành cây, râu bướm, viền phiến đá lối đi, chế độ khung dây.

### Nét dày — `thickLine`

Đặt (stamp) một hình tròn đặc đường kính `width` tại mỗi điểm Bresenham. Đầu nét tròn, bề dày đều theo mọi hướng. Độ phức tạp O(L·w²), chấp nhận được vì w nhỏ (cành, cọc, lan can).

### Midpoint đường tròn — `circleMidpoint`, `circleSpans`

Chỉ tính 1/8 cung (0 ≤ x ≤ y), suy ra 7 phần còn lại nhờ đối xứng. d là giá trị hàm f(x, y) = x² + y² − r² tại điểm giữa hai ứng viên E (x+1, y) và SE (x+1, y−1):

```
x = 0, y = r, d = 1 - r
while x ≤ y:
  plot 8 điểm (±x, ±y), (±y, ±x)
  d < 0  → chọn E:   d += 2x + 3
  d ≥ 0  → chọn SE:  d += 2(x - y) + 5; y -= 1
  x += 1
```

- Hình đặc: từ 8 octant lấy nửa bề rộng lớn nhất ở mỗi độ lệch dọc, rồi tô mỗi dòng quét đúng một lần.
- Độ phức tạp: viền O(r), đặc O(r²).
- Dùng cho: mặt trời, mặt trăng, đốm nấm, nhụy hoa, đom đóm, quầng sáng (nhiều vòng đặc trong suốt).

### Midpoint elip — `ellipseMidpoint`, `ellipseSpans`

Tính 1/4 elip, suy ra 3 phần còn lại. Chia hai vùng theo độ dốc: vùng 1 bước theo x (độ dốc > −1, tức 2ry²x < 2rx²y), vùng 2 bước theo y. Tham số được nhân 4 để chỉ dùng số nguyên.

```
Vùng 1: x = 0, y = ry
  p1 = ry² - rx²·ry + rx²/4
  x += 1;  p1 < 0 → p1 += 2ry²x + ry²
           p1 ≥ 0 → y -= 1; p1 += 2ry²x - 2rx²y + ry²
Vùng 2:
  p2 = ry²(x + ½)² + rx²(y - 1)² - rx²ry²
  y -= 1;  p2 > 0 → p2 += rx² - 2rx²y
           p2 ≤ 0 → x += 1; p2 += 2ry²x - 2rx²y + rx²
```

- rx hoặc ry bằng 0 thì elip suy biến thành đoạn thẳng; bán kính rất nhỏ (rx = 1, ry = 60) vẫn kết thúc vì mỗi vòng lặp luôn tiến một bước theo x hoặc y.
- Hình đặc: tô mỗi dòng quét một lần theo nửa bề rộng lớn nhất của dòng đó.
- Độ phức tạp: viền O(rx + ry), đặc O(rx·ry).
- Dùng cho: mây, tán cây, hồ nước, mũ nấm, thân cá, cánh bướm.

### Dùng chung với người khác

- `circleSpans`, `ellipseSpans` trả về từng dòng quét của hình đặc. Thụ dùng để ghi hình tròn/elip vào `Mask` (#4) mà không phải viết lại thuật toán.
- `bresenhamPoints` trả về từng điểm của đoạn thẳng, dùng cho `strokePolygon` (#4).

## #4 — Tô vùng & mask

### Tổng quan

Mã nguồn: `src/core/mask.ts`, `src/core/fill.ts`
Kiểm thử: `tests/mask.test.ts`, `tests/fill.test.ts`
Demo: `src/demo/fill.ts`

Module cung cấp các thuật toán tô vùng và xử lý
Mask cho các vật thể 2D trong thế giới cổ tích.

### 1. Scanline Even-Odd – polygonFill

Thuật toán tô đa giác theo từng dòng quét ngang.

Các bước:
1. Xác định khoảng y của đa giác.
2. Bỏ qua các cạnh nằm ngang.
3. Tính giao điểm với từng cạnh còn lại.
4. Sử dụng khoảng half-open để tránh đếm
   trùng giao điểm tại đỉnh.
5. Sắp xếp giao điểm theo tọa độ x.
6. Ghép từng cặp giao điểm và tô các pixel.

Công thức giao điểm:

x = x1 + (ys - y1) * (x2 - x1) / (y2 - y1)

Trong đó ys = y + 0.5 là tọa độ dòng quét
đi qua tâm pixel.

Hỗ trợ đa giác lồi, lõm và tự cắt theo
quy tắc Even-Odd.

Độ phức tạp của cách quét trực tiếp:
O(H * E * log E + P)

H: số dòng quét.
E: số cạnh.
P: số pixel được tô.

### 2. Stroke Polygon

Sử dụng lineBresenham cho nét mảnh và
thickLine cho nét dày.

Các đỉnh được nối lần lượt và đỉnh cuối
được nối về đỉnh đầu để khép kín đa giác.

Đường viền không tô phần bên trong hình.

### 3. Flood Fill

Sử dụng Stack thay cho đệ quy để tránh
tràn ngăn xếp lời gọi hàm.

Mỗi pixel được xét theo 4 hướng:
trái, phải, trên và dưới.

Hai chế độ:
- target: tô các pixel có cùng màu gốc.
- boundary: tô đến khi gặp màu biên.

Sử dụng visited để tránh xử lý lặp.

maxPixels giới hạn số pixel được tô,
ngăn việc tô toàn bộ vùng hở ngoài ý muốn.

Độ phức tạp: O(W * H) trong trường hợp
xét toàn bộ framebuffer.

### 4. Mask

Mask lưu dữ liệu pixel bằng Uint8Array.

Mỗi phần tử biểu diễn:
- 0: pixel không thuộc vùng.
- 1: pixel thuộc vùng.

Các chức năng:
- maskPolygon: tạo vùng đa giác.
- maskEllipse: tạo vùng elip bằng Midpoint.
- maskUnion: hợp hai vùng.
- maskIntersect: giao hai vùng.
- maskSubtract: hiệu hai vùng.
- maskShift: dịch chuyển vùng.
- maskOutline: tạo đường viền bên trong.

### 5. Fill Mask và Outline Mask

fillMask:
- Duyệt vùng giới hạn bởi bounds().
- Chỉ tô các pixel thuộc Mask.
- Hỗ trợ clip bằng Mask cha.
- Ghi trực tiếp màu đục hoặc blend alpha.

outlineMask:
- Tạo đường viền bằng maskOutline.
- Hỗ trợ độ dày lớn hơn 1 pixel.
- Không tạo viền giả tại mép ảnh.

Hợp các Mask trước khi tạo viền giúp tránh
đường viền bên trong vùng chồng nhau.

### 6. So sánh Scanline và Flood Fill

| Tiêu chí | Scanline | Flood Fill |
|---|---|---|
| Đầu vào | Đỉnh đa giác | Pixel bắt đầu |
| Cách tô | Theo dòng ngang | Lan theo 4 hướng |
| Vùng thích hợp | Đa giác | Vùng liên thông |
| Dữ liệu hỗ trợ | Giao điểm | Stack, visited |
| Ứng dụng | Núi, nhà nấm | Hốc cây |

### 7. Kiểm thử

Sử dụng Vitest.

Các trường hợp:
- Hình vuông, tam giác.
- Đa giác lõm, ngôi sao tự cắt.
- Đa giác suy biến.
- Flood Fill trong vùng kín và vùng hở.
- Giới hạn maxPixels.
- Hợp, giao, hiệu và dịch Mask.
- Viền nhiều lớp, vùng chồng nhau.
- Clipping tại biên framebuffer.

Lệnh kiểm tra:

`npx vitest run tests/fill.test.ts`
`npx vitest run tests/mask.test.ts`
`npm test`
`npm run build`

### 8. Demo

`src/demo/fill.ts` minh họa:
- Núi được tô bằng Scanline.
- Ngôi sao theo quy tắc Even-Odd.
- Vùng tròn được tô bằng Flood Fill.
- So sánh viền riêng từng elip với
  viền chung của Mask hợp.

Demo được tích hợp vào `?demo=fill` qua trang demo của #32.


## #6 — Biến đổi 2D

### Ma trận column-major `Mat3`

9 phần tử, mỗi cột 3 số (đúng SPEC):

```
| m0 m3 m6 |   x' = m0*x + m3*y + m6
| m1 m4 m7 |   y' = m1*x + m4*y + m7
| m2 m5 m8 |   affine: m2 = m5 = 0, m8 = 1
```

- `mat3Translate(x, y)` → cột cuối `(x, y, 1)`.
- `mat3Rotate(rad)` → `[[cos, -sin], [sin, cos]]` theo cột; hệ world có `y`
  hướng xuống nên góc dương xoay theo chiều kim đồng hồ trên màn hình.
- `mat3Scale(sx, sy)` → nhân hai phần tử chéo.

### Thứ tự nhân

`mat3Multiply(a, b)` = `a * b` — **áp dụng `b` trước rồi `a`**.
Ví dụ: `multiply(translate, rotate)` = dịch-xoay-quanh-tâm-gốc;
`multiply(multiply(T, R), S)` chính là `localMatrix()` của `Node` (`T * R * S`).

Nhân không giao hoán (có test chứng minh), nên thứ tự trong SPEC phải giữ nguyên.

### Nghịch đảo

`mat3Invert` dùng adjugate (phụ thức cửu triệu / định thức) trên ma trận
đại số 3×3 đọc theo hàng từ bộ nhớ column-major. `|det| < 1e-12` → ném lỗi
(ma trận suy biến, ví dụ `scale(0, 1)`). Test kiểm tra `invert(m) * m ≈ identity`
với translate/rotate/scale đồng nhất, không đồng nhất và `T*R*S` ghép; plus
round-trip điểm qua `m` rồi `invert(m)`.

### Cây `Node`

- `localMatrix()` = `T * R * S` (dịch → xoay → tỉ lệ quay tâm gốc cục bộ).
- `worldMatrix()` = `parent.worldMatrix() * localMatrix()`; đệ quy lên gốc.
- `add()` giữ `parent` trỏ sẵn nên không cần quét cây; có chặn vòng lặp
  (thử thêm ông vào con → lỗi) và tự gỡ khỏi cha cũ nếu `add` lại.

### Elip xoay

Không viết lại thuật toán midpoint cho elip xoay: `ellipsePolygon(cx, cy, rx,
ry, segments)` sample thành đa giác đều (mặc định 32 điểm) → `transformPoints`
bằng ma trận xoay/dịch → đưa vào `polygonFill`. Test quay elip 60° rồi kiểm
tra mọi điểm vẫn thỏa `(x/rx)² + (y/ry)² = 1` khi áp nghịch đảo ma trận.

### File

`src/core/mat3.ts`, `src/core/node.ts`; test `tests/mat3.test.ts`,
`tests/node.test.ts` (theo mẫu `tests/` hiện có — vitest config chỉ include
`tests/**/*.test.ts`).

## #7 — Font bitmap tiếng Việt

### Nguồn & giấy phép

Glyph cơ sở trích từ **Terminus Bold 8×16** — Copyright (C) 2020
Dimitar Toshkov Zhekov, phát hành theo **SIL Open Font License 1.1**
(ghi rõ trong header `font-data.ts`). Nhóm chỉ lấy glyph **không dấu**
(ASCII + `Đ`/`đ`) và hình các dấu sắc/huyền/ngã/mũ/breve; dấu hỏi, dấu nặng,
móc `ơ`/`ư` và **toàn bộ thuật toán ghép dấu** là của nhóm.

### Cấu trúc ô ký tự

- Ô (cell) **8×22**: glyph gốc **8×16** đặt ở hàng 4…19 (`BASE_TOP = 4`).
- Vùng trên (hàng 0…3) cho dấu; vùng dưới (hàng 20…21) cho dấu nặng của
  chữ có đuôi.
- Dấu được xếp theo **hàng nội dung thực** của chữ cơ sở (quét bitmap tìm
  `top`/`bottom`), không dùng hằng số cố định:
  - dấu phụ (mũ/breve) đặt trên `top`, cách 1 hàng trống; móc horn sát `top`;
  - dấu thanh đặt trên dấu phụ **cách 1 hàng trống**, hoặc trên `top` − 1 hàng
    trống nếu không có dấu phụ;
  - dấu nặng đặt dưới `bottom` + 1 hàng, độc lập với dấu phụ nên `ặ ậ ộ …`
    vừa có dấu trên vừa có dấu dưới.
- Khi `i` mang dấu thanh, dùng glyph **`ı` (i không chấm)** để dấu không chạm
  chấm.

Glyph gốc lưu dạng **16 byte** (mỗi hàng 1 byte, bit cao là cột trái) trong
`GLYPH_HEX`, giải mã một lần thành `Uint8Array`; test kiểm tra đúng 16 hàng,
dấu rộng 8 cột.

### Ghép dấu tiếng Việt

- `normalizeText` chuẩn hoá **NFC** để `e + ̂ + ́` → `ế`, khớp bảng dựng sẵn.
- 24 họ nguyên âm (12 thường + 12 hoa) × 6 biến thể (không dấu, sắc, huyền,
  hỏi, ngã, nặng) khai báo một lần trong `VOWEL_GROUPS`, duyệt để dựng
  `COMPOSED` (`Map<char, {base, tone, modifier}>`).
- `decompose(char)` tra `COMPOSED` trước, rồi tới `GLYPHS` (ASCII + `đ/Đ`).
  Không có → trả `null` để nơi vẽ dùng fallback `?`.
- Nhờ tách lớp, chỉ cần **glyph nguyên âm + dấu rời** là vẽ được cả chữ
  thường lẫn chữ hoa có dấu, thay vì vẽ tay từng ký tự dựng sẵn.

### Vẽ & đo

- `drawText(fb, text, x, y, color, opts)` vẽ từng pixel bằng `fb.blendPixel`
  (tôn trọng alpha), không dùng API Canvas. `x, y` là góc trên-trái ô đầu.
- `scale` nguyên ≥ 1: mỗi điểm ảnh font phóng thành khối `scale×scale`.
- `align`: `left | center | right` dịch `startX` theo bề rộng cả chuỗi;
  `spacing` cộng thêm pixel giữa các ô; `shadow` vẽ một lượt màu bóng lệch
  `1` pixel font (× scale) xuống phải **trước** lượt chữ chính.
- `measureText(text, scale, spacing)` = `{ width: (n·8 + (n−1)·spacing)·scale,
  height: 22·scale }` — **tính cả `spacing`**, nên căn giữa/phải khớp với
  `drawText` (đã sửa lỗi cũ bỏ qua `spacing`).

### Độ phức tạp

Tra glyph và ghép dấu `O(1)` mỗi ký tự (hash map). Vẽ `O(bật · scale²)` trên
mỗi ký tự, `bật` ≈ số pixel bật của glyph (khoảng 20–45 với 8×16). Đo `O(n)`.

### Thêm ký tự mới

- Ký tự thường: thêm một entry hex 32 ký tự (8×16) vào `GLYPH_HEX`.
- Nguyên âm có dấu: thêm vào họ tương ứng trong `VOWEL_GROUPS` (đúng thứ tự
  không dấu → sắc → huyền → hỏi → ngã → nặng) hoặc vào `GLYPH_HEX` nếu là
  glyph đặc biệt như `đ`/`Đ`.

### File

`src/core/font.ts`, `src/core/font-data.ts`; test `tests/font.test.ts`.

## #33 — Scene types & layers

Mã nguồn: `src/scene/types.ts`, `src/scene/layers.ts`.
Test: `tests/scene-types.test.ts`.

### Hợp đồng dùng chung

- `Env` là ảnh chụp trạng thái một khung (`time`, `dt`, `dayPhase`, `palette`,
  `camera`); `World` tạo lại mỗi khung và không cho vật thể giữ tham chiếu.
- `UiActions` (`toggleDayNight`, `select`, `getSelected`) tách vật thể khỏi DOM;
  `ClickContext = { env, ui }` là tham số của `SceneObject.onClick`.
- `SceneObject` gồm metadata để hiện panel (`id`, `name`, `description`,
  `algorithms`), `layer`, cờ `interactive`, cùng `update?`/`draw`/
  `hitPolygons?`/`onClick?`. `hitPolygons` trả polygon **world-space** và bắt
  buộc khi `interactive: true`.
- `WorldCallbacks` cho UI nhận sự kiện `onSelectionChange` / `onHoverChange`.
- Mọi phụ thuộc đều là **type-only** (`Palette`, `Camera`, `Renderer`, `Vec2`),
  nên chỉ cần `core/renderer-types.ts` (#8) mà không kéo class renderer thật,
  và không tạo vòng import với `scene/*`.

### Layer (z-order)

- `Layer` là object `as const` đúng SPEC #1; `World` sort tăng dần theo giá trị,
  cùng layer giữ thứ tự đăng ký.
- Thứ tự chính: nền trời (0–7) → đất/hồ/cá/đá/cầu (8–13) → cây/nhà/rào/lối
  (20–23) → hoa/cỏ/trang trí/thỏ/lá tiền cảnh (30–34) → bướm/đom đóm/chim
  (40–42) → overlay UI (100). Cá (10) nằm trên mặt hồ (9) nhưng dưới cầu (13).
- `LayerName` / `LayerValue` suy ra từ chính hằng, tránh gõ lại số.

### Kiểm chứng

- Test so khớp toàn bộ giá trị với SPEC, kiểm tra dãy tăng dần, không trùng và
  quan hệ z-order giữa các nhóm.
- Test dựng một `SceneObject` mẫu (kèm `UiActions`, `Renderer` giả) để chắc
  hợp đồng dùng được: `update`, `draw`, `hitPolygons`, `onClick`, callbacks.

## #9 — Input, hit-test & World

Mã nguồn: `src/core/hit-test.ts`, `src/core/input.ts`, `src/scene/world.ts`.
Test: `tests/hit-test.test.ts`, `tests/input.test.ts`, `tests/world.test.ts`.
Demo thử tay: `?demo=world`.

### Point-in-polygon & broad phase

- `pointInPolygon(p, poly)` dùng **ray casting even-odd**: bắn tia ngang sang
  phải, đếm số cạnh cắt; số lẻ là trong. Không dùng API hit-test của canvas.
- Kiểm tra **điểm trên biên trước** bằng tích chéo có chuẩn hoá sai số theo độ
  dài cạnh; nhờ vậy điểm trên cạnh/đỉnh luôn được coi là trong, tránh lỗi khi
  tia đi đúng qua đỉnh.
- `boundsOf(polygons)` gộp AABB mọi đỉnh; `boundsContain` kiểm tra nhanh. Khi
  pick: sort layer tăng dần, duyệt **ngược** (vật vẽ sau nằm trên), bỏ vật
  không `interactive`, thử AABB trước rồi mới ray cast từng polygon.

### Quy đổi toạ độ & camera

- `canvasPointToLogical(point, rect, canvasW, canvasH)` bù CSS scale/letterbox:
  `x = (clientX − rect.left) / rect.width · canvasWidth` (tương tự y), cho ra
  pixel canvas (backing store) mà `Camera.screenToWorld` chờ đợi.
- Camera đã gồm `RENDER_SCALE`; world → screen = `RS · (zoom·world + pan)`.
- Zoom quanh con trỏ: giữ nguyên điểm world dưới chuột bằng
  `pan' = screen/RS − zoom' · worldUnderCursor`, rồi clamp pan trong world.
- Pan: kéo chuột giữa/phải hoặc `Space` + kéo trái;
  `camera.pan += Δscreen / RENDER_SCALE` (camera tự clamp), không lộ ngoài world.

### Input (`attachInput`)

- `pointerdown/up`: nhấn-thả trái trong bán kính 4 px là click → pick + `onClick`;
  click nền → `select(null)`.
- `pointermove`: hover + đổi cursor `pointer`/`default`; khi pan thì cộng delta.
- `wheel` (`passive: false`): `factor = exp(−deltaY · 0.0015)`, zoom quanh con trỏ.
- Phím: `N` ngày/đêm, `+`/`-` zoom quanh tâm, `0` reset, `Esc` bỏ chọn; bỏ qua
  khi focus ở `input`/`textarea`/`contenteditable`.
- Trả hàm cleanup gỡ toàn bộ listener.

### World

- `World(camera, objects, theme, callbacks?)` sort theo `layer` **một lần**, giữ
  ổn định thứ tự cùng layer.
- `update`: `theme.update` → tạo `Env` mới (`time`, `dt`, `dayPhase`, `palette`,
  `camera`) → gọi `update` từng vật. `draw` vẽ theo đúng thứ tự đã sort.
- `pickAt/pickFromScreen`: point-in-polygon như trên; `hoverFromScreen` cập nhật
  hover; `clickFromScreen` chọn + gọi `onClick`.
- Implement `UiActions` (`toggleDayNight`, `select`, `getSelected`) và gọi
  `WorldCallbacks.onSelectionChange/onHoverChange` **chỉ khi trạng thái đổi**.
- `drawOverlay`: tạm vẽ viền polygon vật đang chọn bằng `palette.selection`
  (hiệu ứng đầy đủ ở #25).

## #24 — Info panel & toolbar

Mã nguồn: `src/ui/panel.ts`, `src/ui/toolbar.ts`, `src/ui/index.ts`,
`src/ui/labels.ts`, `src/ui/ui.css`.
Test: `tests/ui-labels.test.ts`, `tests/ui-dom.test.ts` (nhãn/zoom, panel & toolbar
với DOM stub tối giản; vẫn nên xem trực tiếp `?demo=world`).
Demo thử tay: `?demo=world`.

### Panel thông tin

- `createInfoPanel(root, { onClose })` dựng nhãn giấy ở góc phải, có tên và mô tả
  được vẽ bằng font bitmap tiếng Việt tự cài; nội dung ngữ nghĩa dùng `textContent`.
- `setObject(obj | null)` cập nhật tên/mô tả; chỉ nháy đúp vật thể mới mở nhãn,
  còn `null` ẩn nhãn. Đóng bằng nút `×` hoặc `Esc` → `onClose`.
  Danh sách thuật toán
  vẫn có cho công nghệ hỗ trợ nhưng không hiện trong giao diện kể chuyện.
- `aria-live="polite"`, tiêu đề gắn `aria-labelledby`, nút đóng có `aria-label`.
  Panel `pointer-events: auto` còn shell `none`, nên click ngoài panel vẫn xuống
  canvas; nhãn vẫn ở góc phải trên cả màn hình hẹp.

### Toolbar

- Nút `+`/`−` gọi `camera.zoomAt(tâm framebuffer, 1.2)`; "Đặt lại" gọi
  `camera.reset()`; nút ngày/đêm gọi `world.toggleDayNight()`.
- `sync()` đọc lại `camera.zoom` và `world.environment.dayPhase` để nhãn zoom &
  Ngày/Đêm luôn khớp, kể cả khi đổi bằng chuột/phím tắt (`N`, `+`, `-`, `0`).
- Có `role="toolbar"`, `aria-label`, `aria-pressed` cho nút ngày/đêm, và dòng gợi
  ý phím tắt.

### Gắn UI

- `mountUi(container, engine, world)` tạo shell + toolbar + panel, chạy một vòng
  `requestAnimationFrame` đồng bộ vật thể đang xem mô tả; trả hàm cleanup huỷ vòng lặp và
  gỡ DOM/listener.
- `UiEngine` chỉ cần `{ camera, framebuffer }`; `main.ts` sẽ gọi một dòng ở #26.

## #25 — Click chọn, nháy đúp xem mô tả & camera polish

Mã nguồn: `src/scene/world.ts` (overlay), `src/scene/overlay.ts`,
`src/core/input.ts` (edge case), UI dùng lại #24.
Test: `tests/overlay.test.ts`, bổ sung `tests/world.test.ts`.
Demo thử tay: `?demo=world` (click chọn, nháy đúp xem mô tả, kéo/zoom/`N`).

### Outline trong screen space

- Overlay renderer dùng camera `scale(RENDER_SCALE)` nên điểm world cần đổi
  `screen = camera.worldToScreen(p)` rồi `overlay = screen / RENDER_SCALE`; lúc
  vẽ overlay nhân lại `RENDER_SCALE`. Nhờ vậy viền **bám đúng vật khi zoom/pan**
  nhưng độ dày luôn tính bằng pixel màn hình (3 px cho chọn).
- Viền chọn vẽ `polyline` kín trên từng `hitPolygons`, đẩy ra ngoài 2 px bằng
  pháp tuyến trung bình hai cạnh kề mỗi đỉnh (`offsetPolygon`, dùng dấu diện
  tích để đúng cả hai chiều quay) → tách khỏi viền mực `ink`.
- Click đơn ghim viền chọn màu `palette.selection`, alpha pulse
  `0.65 + 0.35·(0.5 + 0.5·sin(2π·0.8·t))` theo `env.time`; click lại vật đó
  bỏ chọn và tắt viền.
- Nhãn tên dùng font bitmap và được neo phía trên vật đang chọn. Hover không vẽ
  viền hay nhãn; chỉ cập nhật cursor và phản ứng chuyển động của cảnh.
- Thứ tự vẽ: viền chọn → nhãn tên. Không phủ tiêu đề hay hướng dẫn lên vùng trời.

### Nhãn tên và mô tả

- Click đơn chọn vật ở trên cùng theo `hitPolygons`; click lại cùng vật sẽ bỏ chọn.
- Nháy đúp cùng vật mở thẻ giấy tên và mô tả ở góc trên phải. Nếu vật đang di
  chuyển né con trỏ, mục tiêu click đơn gần nhất được giữ để nhận nháy đúp.
- Nhãn dùng font bitmap qua `Renderer.text` (overlay scale 1 ⇒ 2 px font),
  màu `selection`, bóng `ink`, được clamp trong khung nhìn.

### Camera & edge cases

- `zoomAt` giữ nguyên điểm world dưới con trỏ; pan bị clamp trong world (không
  lộ ngoài), reset về 1×/pan 0. Zoom hiện tức thời theo bước cuộn (animate là
  tuỳ chọn, chưa bật để không đổi hợp đồng `Camera` đã test).
- Rời canvas (kể cả đang pan) luôn `setHover(null)`; click sau zoom/pan vẫn đúng
  vì input đổi screen → world qua camera hiện tại.
- Panel #24 chỉ bắt `Esc` khi đang mở; `N`/phím khác vẫn nổi lên `window` nên
  không bị chặn. Vật ẩn (ví dụ đom đóm ban ngày) trả `hitPolygons` rỗng nên
  `pickAt` tự bỏ qua.

## #8 — Camera & vòng lặp engine

Mã nguồn: `src/core/camera.ts`, `src/core/engine.ts`, `src/core/presenter.ts`
Test: `tests/camera.test.ts`, `tests/engine.test.ts` (renderer giả vẽ bằng
`setPixel`, đồng hồ giả điều khiển rAF + `performance.now` nên tất định)

### Ma trận camera

Camera chỉ tịnh tiến + phóng đều, **không xoay**:

```
screen = scale(RENDER_SCALE) · translate(panX, panY) · scale(zoom) · world
```

Với `RENDER_SCALE = 1.5`, một điểm world `(x, y)` thành:

```
screenX = 1.5 · (zoom · x + panX)
screenY = 1.5 · (zoom · y + panY)
```

Vì không có thành phần xoay, đường thẳng vẫn là đường thẳng và hình tròn/elip
chỉ cần nhân bán kính với `RENDER_SCALE · zoom`; không phải viết lại thuật toán
raster cho hệ toạ độ màn hình.

Ma trận được cache và chỉ tính lại khi `zoom`, `panX` hoặc `panY` đổi. Các
setter đều kẹp giá trị:

- `zoom ∈ [1, 3]`.
- `panX ∈ [WORLD_W · (1 − zoom), 0]`, `panY ∈ [WORLD_H · (1 − zoom), 0]`.

Suy từ điều kiện khung nhìn không lộ ngoài world: mép trái màn hình ứng với
world `−panX / zoom ≥ 0`, mép phải `(WORLD_W − panX) / zoom ≤ WORLD_W`.

### `zoomAt(screenPoint, factor)`

1. Lưu điểm world dưới con trỏ: `p = screenToWorld(screenPoint)`.
2. Tính `zoom' = clamp(zoom · factor, 1, 3)`.
3. Giải pan để `p` vẫn nằm dưới con trỏ:

```
pan' = screenPoint / RENDER_SCALE − zoom' · p
```

4. Kẹp pan. Nhờ bước 1–3, zoom quanh con trỏ không bị trượt; ở sát biên pan bị
   kẹp nên điểm có thể xê dịch một chút, đúng quy ước không lộ ngoài world.

`screenToWorld` tính trực tiếp `(screen / RENDER_SCALE − pan) / zoom`;
test kiểm tra nó trùng với nghịch đảo ma trận và round-trip qua `worldToScreen`.

### Vòng lặp engine

- `requestAnimationFrame`, bước cập nhật cố định `1/60` giây.
- Accumulator nhận `min(frameDt, 250ms)`; tối đa **5 update/frame**. Nếu chạm
  giới hạn (tab vừa quay lại) thì bỏ phần dư để không dồn vô hạn.
- FPS đo bằng EMA hệ số 0.1; `renderTime` (ms) cũng làm mượt tương tự.
- Mỗi frame: `world.begin(clearColor)` → `scene.draw(world)` →
  `scene.drawOverlay?.(overlay)` → `Presenter.present(fb)`.
- `overlay` là renderer thứ hai dùng camera `scale(RENDER_SCALE)` (zoom 1, pan
  0), nên chữ/viền UI không bị phóng theo camera thế giới.
- Engine không import bản cài đặt `renderer.ts`; nhận `makeRenderer(fb, camera,
  overlay)` từ ngoài, nhờ vậy test có thể dùng renderer giả.

Chi phí mỗi frame chủ yếu là `putImageData` (1920×1080) và các lượt tô toàn
màn hình; #26 đã cache lớp tĩnh và bỏ clear trùng với lớp trời.

---

## #34 — Renderer hoàn chỉnh

Mã nguồn: `src/core/renderer.ts`, `src/core/renderer-types.ts`
Demo: `?demo=primitives`

`Renderer` cài đặt `interface Renderer` của SPEC #1 mục 3.6. Mọi tham số là toạ
độ/bán kính/độ dày **world**; renderer biến đổi qua `camera` rồi gọi:

| Phương thức | Cài đặt bên dưới |
|---|---|
| `line` / `polyline` | Bresenham hoặc DDA; nét dày dùng `thickLine` |
| `circle` | Midpoint circle, bán kính `r · RENDER_SCALE · zoom` |
| `ellipse` | Midpoint ellipse |
| `polygon` | Scanline fill, hoặc `strokePolygon` khi `filled = false` |
| `floodFill` | Flood fill 4 hướng, toạ độ điểm gieo đổi qua camera |
| `text` | Font bitmap; scale pixel = `max(2, round(scale · RENDER_SCALE · zoom))` |
| `mask` | Cấp `WorldMask` từ pool, xoá sạch |
| `shape` | Tô 3 tông + viền + clip trên một mask |

### Mask theo toạ độ world

`WorldMask` bọc một `Mask` kích thước framebuffer và giữ camera:

- `polygon(pts)`: biến đổi đỉnh rồi `maskPolygon`.
- `ellipse(cx, cy, rx, ry)` / `circle`: đổi tâm và nhân bán kính với
  `RENDER_SCALE · zoom` rồi `maskEllipse`.
- `union` / `intersect` / `subtract`: OR / AND / AND-NOT trực tiếp trên
  `Uint8Array`.
- `clear`, `isEmpty`.

`Renderer.mask()` lấy mask từ pool theo thứ tự, `begin()` đặt lại con trỏ pool.
Mỗi mask chỉ dùng trong khung hiện tại; khung sau bộ đệm được xoá và tái sử
dụng nên không cấp phát `Uint8Array` mới mỗi frame.

### `shape()` — 3 tông, viền, clipping

Giả sử mask `m`:

- **Nền + tối + sáng**: một lượt quét hộp bao, mỗi pixel thuộc `m` chọn đúng
  một màu. Tối nếu pixel lệch `(+s, −s)` không thuộc `m`, tức
  `m − shift(m, +s, −s)`; ngược lại sáng nếu pixel lệch `(−h, +h)` không thuộc
  `m`; ngược lại màu nền. Renderer kiểm tra trực tiếp `m.data`, không tạo mask
  phụ và không quét ba lần.
- **Viền**: BFS từ biên vào trong. Pixel thuộc `m` có hàng xóm 4 hướng nằm ngoài
  `m` là lớp 1; hàng xóm kề nó là lớp 2… Dừng ở
  `outlineWidth · RENDER_SCALE · zoom` lớp (tối thiểu 1px, tối đa 255). Hai mảng
  đệm `Uint8Array` (độ sâu) và `Int32Array` (hàng đợi) được dùng lại, không cấp
  phát mask và không phụ thuộc diện tích hộp bao. Mép framebuffer được coi là
  "trong mask" nên vật bị khung cắt không có viền giả dọc mép ảnh. Cả lượt tìm
  lớp biên lẫn lượt mở rộng BFS đều **viết thẳng 4 hàng xóm** (không duyệt mảng
  cặp `[dx, dy]`), nhờ vậy mỗi pixel không cấp phát iterator — đo trên cảnh demo
  `?demo=primitives` (tán cây 5 elip, 1920×1080) lượt `shape()` có viền nhanh
  khoảng 3,7 lần so với bản duyệt mảng (13,1 ms → 3,5 ms).
- **Clip**: mọi lượt tô kiểm tra trực tiếp `clip.data` tại cùng chỉ số pixel.

Viền được vẽ **sau** tông tối/sáng nên đường bao luôn sạch. Vì viền tính trên
mask đã hợp, tán cây ghép nhiều elip chỉ có một viền ngoài, không lộ viền ở mối
nối (test `tests/renderer.test.ts`).

### Demo `?demo=primitives`

Vẽ cùng một cảnh hai lần: toàn cảnh camera 1× và khung 960×540 pixel (vùng
320×180 world) qua camera 2×, đặt cạnh nhau. Demo dùng lưới toạ độ, line
DDA/Bresenham, nét dày, tròn, elip, đa giác, chữ tiếng Việt, và `mask()` +
`shape()` cho tán cây, mũ nấm có đốm bị clip. Khung 2× chứng minh camera/renderer
biến đổi đúng mà không cần API Canvas.

Phần cảnh tĩnh (lưới, núi, đất, lối đi, mây, cây, nhà nấm, hoa, nhãn) vẽ **một
lần** vào một framebuffer riêng rồi mỗi frame chép sang; chỉ tia nắng quay theo
`t` được vẽ lại — cùng cơ chế cache lớp tĩnh của #26. Nhờ vậy frame ổn định ở
1920×1080 (đo trên Chrome headless / Apple M4: 0,65 ms cho phần vẽ lại, 79–90
FPS; chép lớp tĩnh 8 MB chỉ tốn ~0,6 ms vì là một lệnh `data.set`). Vẽ lại toàn
bộ cảnh mỗi frame tốn ~21 ms nên không đạt 60 FPS — con số này là lý do #26 bắt
buộc cache lớp tĩnh.

### Chi phí

- Line/circle/ellipse/polygon: như thuật toán gốc (#3, #4), chỉ thêm phép biến
  đổi toạ độ O(1) mỗi đỉnh/điểm.
- Mask: O(số pixel của hộp bao) cho mỗi hình; pool giữ bộ nhớ ổn định.
- Viền: quét hộp bao một lượt để tìm lớp biên + BFS tối đa `width` lớp, chi phí
  O(area + số pixel viền); hai mảng tạm tái sử dụng.
- 3 tông: chung lượt quét với nền, không cấp phát.

Số đo `?demo=primitives` (1920×1080, Chrome headless, Apple M4): `clear` 2,7 ms;
sàn + núi + lối đi ~5 ms; tán cây 5 elip `mask()`+`shape()` 3,5 ms; mũ nấm
`shape()` 1,5 ms; `present` (`putImageData`) 0,7 ms.

Kiểm thử: `tests/renderer.test.ts` (biến đổi toạ độ, bán kính, một viền ngoài,
clip, 3 tông, chữ) và `tests/camera.test.ts`.

---

## #5 — Palette ngày/đêm

`src/core/palette.ts` định nghĩa đúng 63 key của SPEC #1 trong hai bảng `DAY`
và `NIGHT`. Màu dùng packed `RGBA` (`0xRRGGBBAA`); `mixPalette` nội suy từng
kênh qua `lerpColor`, với `t` được kẹp vào `[0, 1]`. Palette ngày dùng xanh trời,
xanh lá và nâu ấm. Palette đêm chuyển nền sang xanh lam/tím trầm, đồng thời giữ
cửa sổ, trăng, sao và đom đóm sáng để silhouette dễ đọc. Viền dùng `ink` và
`inkSoft` theo gợi ý SPEC.

`DayNightCycle` giữ progress tuyến tính 1,4 giây và chuyển phase qua smoothstep
`t²(3−2t)`. Gọi `toggle()` đảo hướng ngay tại phase hiện tại; `palette()` trả về
object cache do `update(dt)` cập nhật, không cấp phát trong `draw`.

Mọi object chỉ dùng màu từ `env.palette` (có thể biến đổi bằng `withAlpha` hoặc
`lerpColor`); không hardcode màu cảnh và không tự chọn màu bằng nhánh ngày/đêm.

| Vai trò | Ngày | Đêm |
|---|---|---|
| Trời (`skyTop`) | `#86bff8` | `#03245b` |
| Núi xa (`mountainFar`) | `#77b3db` | `#0d2e69` |
| Nấm (`mushroomCap`) | `#c3574b` | `#5b2034` |
| Cửa sổ (`window`) | `#c48f5d` | `#f6be61` |
| Nước (`waterShallow`) | `#7eb5c2` | `#26426c` |
| Viền (`ink`) | `#34261f` | `#0a0a16` |

## #14 — Cây cổ thụ

File: `src/scene/midground/tree.ts`, demo `src/demo/midground.ts` (`?demo=midground`), test `tests/tree.test.ts`.

### Bộ phận và thuật toán

| Bộ phận | Hình học | Thuật toán |
|---|---|---|
| Thân | 1 đa giác 18 đỉnh, loe dần xuống gốc, chẻ thành 2 nhánh ở trên | Scanline polygon fill (even-odd) |
| Rễ (8) và cành lớn (6) | Đa giác thuôn dọc theo đường gấp khúc (`taperedPolygon`); rễ đối xứng hai bên trục thân | Scanline polygon fill |
| Vân xoắn (6) | Dải đa giác thuôn chạy chéo trên thân và lưng rễ | Scanline polygon fill |
| Cành con | Đoạn thẳng rộng 3–5 px, đầu cành chui vào một cụm tán | Nét dày `thickLine` (đóng dấu hình tròn dọc Bresenham) |
| Vân gỗ | Đường gấp khúc 1 px | Bresenham |
| Tán (11 cụm) | Mỗi cụm là hợp của 9 hình tròn (1 tâm + 8 thuỳ quanh viền, lệch ngẫu nhiên theo seed) | Midpoint circle, hợp mask |
| Chùm lá sáng, bụi rêu (7) | Hợp vài hình tròn; mọi bụi rêu gộp một mask | Midpoint circle, hợp mask |
| Dây leo quấn thân | Đường xoắn ốc chiếu phẳng, lá giọt nước (xem dưới) | Nét dày, scanline polygon fill, hợp mask |
| Hốc cây | Đa giác 8 đỉnh cao ~62 | Vẽ viền rồi **flood fill** từ điểm gieo bên trong |
| Quầng sáng, tia phép bay ra từ hốc (đêm) | Hình tròn trong suốt; tia phép là chữ thập 2 đoạn | Midpoint circle + alpha blending, Bresenham |

### Gộp khối, 3 tông và viền

Theo `docs/style-guide.md`: thân, 8 rễ và 2 nhánh đứng yên được thêm vào **cùng một mask**, nên chỗ rễ và nhánh mọc ra khỏi thân không có đường viền thừa. Mask được tô một lần:

1. nền `trunk`;
2. tông tối `trunkDark` ở mép dưới-trái: `m − shift(m, +2k, −2k)`;
3. tông sáng `trunkLight` ở mép trên-phải (hướng mặt trời): `m − shift(m, −k, +k)`;
4. viền `ink` 2 px: biên trong của mask (`maskOutline`).

Bốn cành lay cùng tán là một khối riêng, vẽ ngay trước thân; chỗ nối nằm dưới tán phía trước nên không thấy viền.

Mỗi cụm tán là một mask riêng, tô 3 tông `canopyDark` / `canopy` / `canopyLight` rồi viền, sau đó thêm 3–4 chùm lá sáng lệch về phía nắng. 6 cụm phía sau vẽ trước thân, tối hơn một bậc; 5 cụm phía trước vẽ sau, chồng lên lớp sau nên tán liền một khối.

Ở `taperedPolygon`, pháp tuyến tại mỗi đỉnh là pháp tuyến của vectơ nối đỉnh trước và đỉnh sau. Nửa độ rộng giảm tuyến tính từ `w0/2` tới `w1/2`.

### Flood fill hốc cây

1. Vẽ một vành gỗ tối quanh miệng hốc, rồi vẽ viền hốc (đa giác, nét `ink`).
2. Gieo tại `HOLLOW_SEED = (250, 332)`: tô mọi pixel liền nhau (4 hướng) cùng màu với điểm gieo, dừng ở viền.
3. Màu tô đổi theo `dayPhase`: ban ngày gần như đen, ban đêm chuyển dần sang màu đèn `window` (hốc phát sáng phép thuật).
4. Ban đêm vẽ thêm 4 vòng tròn đồng tâm alpha 0,06–0,14; các vòng chồng lên nhau nên càng gần tâm càng sáng.

### Ánh sáng ban đêm

- **Tia phép bay ra từ hốc (10 tia):** tia `i` có pha `φ = (t/4 + i/10) mod 1`, bay theo hướng chếch lên, dịch ngang theo sin, độ sáng `sin(πφ)`. Hết vòng thì quay lại miệng hốc. Vị trí chỉ phụ thuộc thời gian nên không cần lưu trạng thái. Mỗi tia là ngôi sao 4 cánh (2 đoạn Bresenham) kèm quầng tròn mờ.
- Cây không vẽ đom đóm: bầy đom đóm là vật thể riêng của #23.

### Biến đổi gộp

```
root    T(275, 470)                    thân, rễ, nhánh trái: đứng yên
└─ crown  T(25, −360) · R(θ)           điểm gắn cành (300, 110)
   └─ cluster[i]  T(cxᵢ − 300, cyᵢ − 110) · R(θᵢ)
```

- `θ = 0,01 · sin(0,6 t)`, `θᵢ = 0,005 · sin(0,96 t + 0,7 i)`, làm tròn theo bước `0,0005 rad` (đầu cành xa nhất dời dưới 0,5 px mỗi bước).
- Hình học local tính một lần trong constructor; mỗi frame chỉ đổi góc xoay rồi nhân ma trận `world = parent · local`.
- Tâm mỗi cụm lấy từ ma trận world của Node cụm. Thuỳ là hình tròn và góc lay rất nhỏ, nên thuỳ chỉ tịnh tiến theo tâm cụm.
- `hitPolygons()` trả thân, rễ, cành (đã biến đổi) và một elip bao mỗi cụm tán, nên nhấn vào thân hay tán đều chọn được cây.

### Dây leo quấn thân

Vẽ theo ảnh mẫu `B11_day_leo.jpg`: một dây mềm màu lá quấn xoắn ốc quanh thân, lá hình giọt nước mọc so le.

- **Đường trục (helix chiếu phẳng).** Góc quay tăng đều theo chiều cao: `φ(y) = π + 2π(332 − y)/pitch`. Tại độ cao `y`, với `mid`, `half` là tâm và nửa bề rộng thân:
  `x = mid + (half + 4)·sin φ`, `y' = y + 0,28·half·cos φ` (cung trước võng xuống như nhìn từ trên).
- **Mặt trước/sau.** Dây ở mặt trước khi `cos φ > −0,25`; chỉ các cung này được vẽ, cung sau bị thân che. Ngưỡng hơi âm để ở hai mép, dây còn lộ ra một chút như đang vòng ra sau.
- **Chọn bước xoắn.** Hai điều kiện: `φ(486) = −π/2` (dây mọc từ đất ở mép trái thân) và `φ(332) = π` (đoạn ngang hốc cây nằm giữa mặt sau). Khoảng 154 px ứng với ¾ vòng nên `pitch ≈ 205`. Nhờ vậy dây tự tránh hốc mà vẫn cong đều, không phải bẻ dây.
- **Chân dây.** Một móc Bézier bậc 2 nối từ mặt đất vào đầu cung dưới cùng.
- **Lá.** Cách đều 38 px dọc cung, so le hai bên, chĩa chéo lên; thêm một lá ở chỗ dây vòng ra sau mép thân. Lá nào chĩa vào hốc thì bỏ. Mọi lá gộp một mask, tô 3 tông `leaf`/`canopyLight` rồi viền; cuống là nét dày, gân là Bresenham.
- **Thứ tự vẽ.** Sau vân gỗ, trước bụi rêu và hốc cây.

### Hiệu năng

Renderer thật (#34) cấp mask full-frame cho mỗi khối, nên số mask quyết định tốc độ. Cây gộp còn 27 mask mỗi khung (vân xoắn, rêu, chùm lá sáng, lá dây leo mỗi loại một mask; trước là 64). Góc lay được làm tròn theo bước `0,0005 rad` để nhiều khung liên tiếp có hình y hệt nhau. Cả cảnh giữa (cây, nhà, rào, lối đi, hoa cỏ) vẽ khoảng 95–120 ms một khung ở 1920×1080 khi chạy Node. Ở #26, cây/nhà được cache raster theo khoá animate (6/8 Hz) và nhóm ground (hoa, cỏ, nấm, thỏ, đá, cầu) cache 15 Hz, nhờ vậy cả cảnh đạt 45–60 fps trong Chrome.

## #15 — Nhà nấm

File: `src/scene/midground/mushroom-house.ts`, test `tests/midground.test.ts`.

### Bộ phận và thuật toán

| Bộ phận | Hình học | Thuật toán |
|---|---|---|
| Mũ nấm | Elip `(430, 322, 158, 112)` trừ nửa dưới, hợp với vành elip dẹt | Mask: elip, trừ, hợp; tô 3 tông + viền |
| Đốm mũ (9) | Hình tròn, chỉ giữ phần nằm trong mũ | Midpoint circle, **clipping** bằng mask mũ |
| Phiến dưới mũ | Elip dẹt | Midpoint ellipse |
| Thân nhà | Đa giác loe chân; bóng mũ đổ lên đỉnh thân | Scanline polygon fill, clipping |
| Cửa vòm | Chữ nhật + nửa tròn; ván, bản lề, vòng gõ | Polygon fill, Bresenham, midpoint circle |
| Cửa sổ (2) | Tròn, khung chữ thập | Midpoint circle, nét dày |
| Ống khói, đèn treo | Đa giác; đèn đung đưa quanh móc | Polygon fill, biến đổi quay |
| Gò đất, bậc thềm (4), búi cỏ | Hình thang, chữ nhật bo góc, tam giác | Scanline polygon fill, gộp mask |
| Khói (ban ngày) | 7 cụm tròn mờ dần | Midpoint circle + alpha blending |
| Ánh đèn (ban đêm) | Vòng tròn đồng tâm alpha thấp; vệt sáng từ cửa | Alpha blending |

### Cây Node

```
root  T(448, 482)                 cả nhà (đã hạ 30 và dịch phải 18)
├─ cap  T(…)                      mũ, đốm, phiến
│  └─ capWindow
├─ doorHinge  T(465, 455) · S(sx, 1)   cánh cửa co ngang về bản lề khi mở
├─ stemWindow
└─ lantern  R(0,05·sin 1,3t)      đèn lay quanh móc
```

### Cửa mở

`onClick()` đổi đích mở/đóng. Mỗi khung, độ mở tiến về đích một bước `dt / 0,6`, nên cửa mở xong trong 0,6 giây dù khung dài hay ngắn. Độ mở qua smoothstep `e = t²(3 − 2t)` rồi đặt `scaleX = 1 − 0,82·e` cho Node bản lề: nhìn từ trước, cánh cửa quay quanh bản lề trông như co ngang. Phía sau cánh cửa là lòng nhà tối (ban ngày) hoặc sáng đèn (ban đêm).

### Khói

Cụm `i` có pha `φ = (t/4,2 + i/7) mod 1`: bay lên 96 px, trôi phải 34 px theo gió, lắc ngang theo sin, bán kính `5 + 13φ`, alpha `0,8·min(1, 6φ)·(1 − φ)`. Hết vòng thì quay lại miệng ống khói. Khói nhân thêm `(1 − dayPhase)` nên tắt dần khi về đêm.

### Khác `layout.md`

- Cả nhà **hạ 30 px** (`HOUSE_DROP`) để chân nhà chạm đất, và **dịch phải 18 px** (`HOUSE_SHIFT`) để không che hốc cây.
- Thêm gò đất hình thang dưới chân nhà, búi cỏ và 4 bậc thềm bằng nhau (rộng 66, lệch đều 11 px) xuống tới chân gò.
- Ống khói cao hơn (đỉnh `y = 184`).
- Kính cửa sổ ban ngày pha `windowGlow` với `window` để không trùng màu trời.

## #16 — Hàng rào và lối đi

File: `src/scene/midground/fence.ts`, `src/scene/midground/path.ts`, test `tests/midground.test.ts`.

### Hàng rào

- Hai đoạn đứng trên gò đất, chân rào ở `y = 510` (giữa mặt trên và chân gò): đoạn trái 6 trụ trước thân nhà, dừng trước cửa; đoạn phải 2 trụ giữa bậc thềm cuối và mép phải gò.
- **Biến đổi lặp:** mọi trụ dùng chung một hình mẫu (đa giác 5 đỉnh, đầu vát nhọn, cao 1). Mỗi trụ là một Node `T(xᵢ, yᵢ) · S(1, hᵢ)`, `hᵢ = 38·(0,94 + 0,06·sin(2,3i + x₀))`, nên trụ cao thấp khác nhau một chút mà không cần random.
- Thanh ngang (2 thanh): nét dày rộng 5, mép trên/dưới kẻ bằng Bresenham; vẽ trước trụ để trụ che mối nối.
- Mọi trụ một đoạn gộp một mask, tô `fence`/`fenceDark` + viền; chân trụ có bóng elip alpha.
- **Khác `layout.md`:** đoạn phải còn 2 trụ (layout ghi `x = 556…636`) để không lòi ra ngoài gò; hai đoạn cùng độ cao.

### Lối đi

- **Đường giữa** là Bézier bậc 3 từ `PATH_START` (chân gò) qua `C1`, `C2` tới `PATH_END = (820, 860)`. Điểm cuối nằm hẳn dưới khung hình nên cả mép cuối bị khung cắt.
- **Chỗ nối** tính từ hằng số của nhà và rào, không gõ tay: mép trái ở giữa đầu rào trái và bậc thềm cuối, mép phải ở giữa bậc thềm cuối và đầu rào phải. Lối đi rộng hơn bậc thềm nhưng không lấn qua rào; dời nhà hay rào thì lối đi tự canh lại.
- **Đa giác:** 28 mẫu dọc đường giữa, mỗi mẫu dịch theo pháp tuyến `±w(t)/2`, `w(t)` tăng tuyến tính 107 → 290. Mẫu đầu dùng pháp tuyến nằm ngang nên mép trên nằm đúng trên chân gò. Mép trái gợn nhẹ `±7%` theo sin. Mép phải là một đoạn thẳng từ đầu rào phải tới điểm mép cuối, để không cong gắt ở cuối.
- Tô một mask 3 tông `pathStone`/`pathStoneDark` + viền; 6 phiến đá elip đặt dọc đường giữa theo RNG seed cố định, gộp một mask.

## #17 — Hoa và cỏ

File: `src/scene/foreground/flowers.ts`, `grass.ts`, `ground.ts`, `meadow.ts`, test `tests/foreground.test.ts`.

### Hoa (29 bông)

- Cụm trái 9 bông trong vùng `x = 165…275, y = 570…605` của layout (chia ô theo x rồi lệch ngẫu nhiên trong ô), 4 bông ven mép trái lối đi, 16 bông rải trên cỏ trống (cách nhau ≥ 34 px).
- Mỗi bông: thân là Bézier bậc 2 lấy mẫu thành polyline (viền `ink` 4, lõi `stem` 2); 1–2 lá là elip xoay (polygon fill); 5–6 cánh là **midpoint circle** xếp đều quanh nhụy, mép cánh chạm bán kính bông (8–18 px); nhụy tròn.
- **8 màu cánh**, đều suy ra từ palette: 4 màu hoa, cam (đỏ + vàng), hồng (đỏ + `mushroomSpot`), hồng tím (đỏ + tím), trắng kem (`mushroomSpot`). Màu (trừ trắng) được tăng bão hoà: mỗi kênh `l + (c − l)·k`, `l` là trung bình 3 kênh, `k = 1,45` ban ngày, giảm còn 1,15 ban đêm.
- **Lay:** mỗi bông là một Node đặt tại gốc, `R(aᵢ·sin(1,2t + φᵢ))` với `aᵢ ∈ [0,02; 0,04]` và pha riêng, nên không có cảnh "cả vườn gật đầu".

### Cỏ (340 lá)

- Lưới 10 × 14 ô trên phần đất trái (`x = 0…700, y = 480…715`), thử ô theo thứ tự ngẫu nhiên, mỗi ô một khóm lệch ngẫu nhiên trong ô (jittered grid): cỏ rải khắp mà không thẳng hàng. Bỏ ô rơi vào lối đi, gò đất, vùng rễ, phần đất chừa, và ô ngay trước một bông mà cao tới đầu hoa. Thêm 4 bụi ở chân rễ cây.
- Mỗi khóm 6 lá xoè hình quạt. Lá là đa giác thon nhọn dọc Bézier bậc 2 (polygon fill + viền).
- **Chiều sâu:** hệ số `0,55 → 1,2` theo `y` (xa nhỏ, gần to); màu pha từ tối sang `canopyLight` theo cùng hệ số.
- **Lay theo khóm:** mỗi khóm một Node, quay quanh gốc như hoa, pha riêng.

### Vẽ theo độ sâu

`Meadow` gộp hoa và cỏ thành một vật thể (layer `FLOWER`) và vẽ theo **thuật toán hoạ sĩ**: sắp mọi bông và khóm theo `y` gốc tăng dần, vật xa (gốc cao hơn trong hình) vẽ trước. Nhờ vậy vật mọc phía trên không che vật mọc phía dưới, và cỏ có thể mọc xen giữa các bông.

### Vùng đất trống (`ground.ts`)

`isFreeGround(x, y, margin)` kiểm tra 5 điểm (tâm và 4 góc hình vuông cạnh `2·margin`) bằng point-in-polygon (even-odd) với lối đi và gò đất, cộng các vùng chữ nhật: trên chân trời, vùng rễ, và phần đất từ `x = 700` sang phải.

### Khác `layout.md` và issue

- **Chừa đất bên phải** (`x ≥ 700`) cho hồ/suối (#13), cầu (#19) và lá to tiền cảnh (#18): bỏ cụm hoa phải (`x = 815…870`); có thể thêm lại ven bờ khi hồ xong.
- Cỏ mọc thành khóm rải rác thay cho dải cỏ ở mép dưới (`y = 690…720`).
- Hoa và cỏ là một vật thể `Meadow` để vẽ theo độ sâu; lớp `Flowers`, `Grass` vẫn dùng riêng được.


---

## #19 — Cầu gỗ: DDA, Bresenham, Polygon Fill và biến đổi 2D

**Người thực hiện:** Trần Viết Thụ
**Issue:** #19
**Nhánh:** `feat/bridge`
**Mã nguồn:** `src/scene/lakeside/bridge.ts`
**Kiểm thử:** `tests/bridge.test.ts`

### 1. Mục tiêu

Xây dựng cây cầu gỗ hình vòm bắc qua hồ nước, sử dụng các thuật toán đồ họa 2D đã triển khai trong dự án:

- DDA để vẽ các đường phân chia ván cầu.
- Bresenham để vẽ trụ, thanh lan can và giằng chéo.
- Scanline Polygon Fill để tô mặt cầu.
- Vector tiếp tuyến và pháp tuyến để xác định vị trí ván.
- Phép tịnh tiến 2D để tạo hiệu ứng nhún khi click.
- Mask và Alpha Blending để tạo bóng cầu trên mặt nước.

Cầu được xây dựng dưới dạng một SceneObject, có khả năng hiển thị, nhận tương tác và cập nhật trạng thái theo thời gian.

### 2. Hình học cung vòm

Cầu được biểu diễn bằng một cung hình sin với hai chân cầu nằm tại:

- Chân trái: (860, 520).
- Chân phải: (1120, 520).
- Đỉnh vòm: (990, 462).

Phương trình tham số:

```text
x(t) = 860 + 260t
y(t) = 520 - 58sin(πt)

0 <= t <= 1
```

Trong đó:

- `t`: tham số xác định vị trí trên cung.
- `260`: khoảng cách ngang giữa hai chân cầu.
- `58`: độ cao của vòm so với hai chân cầu.
- `sin(πt)`: tạo đường cong đối xứng qua tâm cầu.

Các giá trị đặc biệt:

| t | x | y | Vị trí |
|---|---|---|---|
| 0 | 860 | 520 | Chân trái |
| 0.25 | 925 | ≈479 | Sườn trái |
| 0.5 | 990 | 462 | Đỉnh vòm |
| 0.75 | 1055 | ≈479 | Sườn phải |
| 1 | 1120 | 520 | Chân phải |

Hàm `bridgePoint(t)` trả về tọa độ tương ứng trên cung.

Cung được lấy mẫu thành 24 đoạn. Các điểm liên tiếp được nối bằng đoạn thẳng để tạo đường cong xấp xỉ.

Phương pháp này không sử dụng Bézier và phù hợp với yêu cầu dựng hình của Issue #19.

### 3. Xây dựng mặt cầu bằng Polygon Fill

Mặt cầu có độ dày khoảng 12 đơn vị world.

Đường biên phía trên được tạo từ các điểm của cung vòm.

Đường biên phía dưới được xác định bằng cách dịch các điểm trên cung theo hướng pháp tuyến.

Hai đường biên được ghép thành một đa giác khép kín.

Hàm `bridgeDeckPolygon()` thực hiện:

1. Lấy mẫu các điểm trên cung.
2. Tính vector pháp tuyến tại mỗi điểm.
3. Dịch điểm theo pháp tuyến để tạo cạnh dưới.
4. Đảo chiều danh sách điểm cạnh dưới.
5. Ghép hai danh sách thành đa giác mặt cầu.

Đa giác được tô bằng Scanline Polygon Fill thông qua Renderer.

Màu sắc sử dụng từ Palette:

- `wood`: màu gỗ chính.
- `woodDark`: vùng tối.
- `trunkLight`: vùng sáng.
- `ink`: đường viền.

Cách triển khai này cho phép mặt cầu giữ được độ cong và độ dày tương đối đồng đều.

### 4. Vector tiếp tuyến và pháp tuyến

Để xác định hướng của ván gỗ, sử dụng đạo hàm của cung vòm.

Với:

```text
x(t) = 860 + 260t
y(t) = 520 - 58sin(πt)
```

Vector tiếp tuyến:

```text
T(t) = (260, -58πcos(πt))
```

Độ dài vector tiếp tuyến:

```text
L = sqrt(Tx² + Ty²)
```

Vector pháp tuyến đơn vị hướng xuống:

```text
N(t) = (-Ty/L, Tx/L)
```

Tích vô hướng giữa tiếp tuyến và pháp tuyến bằng 0:

```text
T(t) · N(t) = 0
```

Do đó, hai vector vuông góc với nhau.

Hàm `bridgeNormal(t)` tính pháp tuyến tại từng vị trí trên cung.

Vector pháp tuyến được sử dụng để:

- Xác định cạnh dưới mặt cầu.
- Xác định hướng các khe ván gỗ.
- Giữ các đoạn ván vuông góc với cung.
- Tránh phải hardcode tọa độ từng ván.

### 5. Thuật toán DDA – Ván cầu

Cầu được chia thành 20 vị trí phân cách ván, nằm trong yêu cầu 18–22 đoạn của Issue #19.

Vị trí ván thứ i được xác định bởi:

```text
t = (i + 0.5) / plankCount
```

Với:

```text
plankCount = 20
```

Tại mỗi vị trí:

1. Tính điểm P trên cung bằng `bridgePoint(t)`.
2. Tính pháp tuyến N bằng `bridgeNormal(t)`.
3. Xác định hai đầu mút của khe ván theo hướng N.
4. Vẽ đoạn thẳng bằng thuật toán DDA.

Công thức hai đầu mút:

```text
A = P + N
B = P + 11N
```

Độ dài đoạn ván xấp xỉ 10 đơn vị world.

Thuật toán DDA sử dụng:

```text
dx = x2 - x1
dy = y2 - y1

steps = max(|dx|, |dy|)

xIncrement = dx / steps
yIncrement = dy / steps
```

Tọa độ pixel được xác định bằng cách cộng gia số và làm tròn qua từng bước.

DDA được lựa chọn vì:

- Phù hợp với các đoạn thẳng ngắn.
- Dễ tính toán từ tọa độ thực.
- Thuận tiện khi hai đầu mút được xác định theo pháp tuyến.
- Có thể điều chỉnh vị trí ván theo độ cong mặt cầu.

Các khe ván sử dụng màu `inkSoft` hoặc `woodDark` từ Palette để tạo sự phân biệt giữa các thanh gỗ.

Độ phức tạp của một đoạn DDA:

```text
O(max(|dx|, |dy|))
```

### 6. Thuật toán Bresenham – Lan can

Lan can gồm 7 trụ được phân bố đều theo tham số của cung vòm.

Vị trí trụ thứ i:

```text
t = i / (postCount - 1)

postCount = 7
```

Mỗi trụ có chiều cao khoảng 40 đơn vị world.

Các trụ được biểu diễn bằng những đoạn thẳng từ điểm trên mặt cầu đến điểm phía trên.

Hàm `bridgePosts()` tạo dữ liệu hình học cho các trụ.

Các thành phần lan can:

- Trụ đứng: vẽ bằng Bresenham hoặc thickLine.
- Thanh lan can cong: nối các điểm liên tiếp bằng Bresenham.
- Giằng chéo: nối giữa các trụ bằng đoạn thẳng mảnh.
- Đầu trụ: tạo đa giác và tô bằng Polygon Fill.

Bresenham sử dụng biến quyết định để xác định pixel gần đường thẳng lý tưởng.

Đối với đoạn thẳng có:

```text
dx = |x2 - x1|
dy = |y2 - y1|
```

Thuật toán cập nhật sai số qua từng bước, sử dụng phép cộng và trừ để chọn pixel tiếp theo.

Ưu điểm:

- Hạn chế phép toán số thực trong quá trình raster hóa.
- Đường thẳng liên tục.
- Phù hợp với các chi tiết lan can và giằng.
- Có thể kết hợp thickLine để tăng độ dày.

Độ phức tạp mỗi đoạn:

```text
O(max(|dx|, |dy|))
```

Mặt cầu, trụ và lan can sử dụng viền `ink` nhằm phân biệt vật thể với nền cảnh.

### 7. Bóng đổ trên mặt hồ

Bóng cầu được biểu diễn bằng một Mask hình elip.

Các thông số hình học:

```text
Tâm bóng: (990, 540)
Bán kính ngang: 125
Bán kính dọc: 15
```

Quy trình:

1. Tạo một Mask.
2. Ghi hình elip vào Mask.
3. Lấy màu bóng từ Palette.
4. Tô bóng thông qua Renderer.
5. Đặt bóng phía dưới cầu để tạo cảm giác chiều sâu.

Bóng sử dụng màu tối có alpha để pha trộn với màu mặt nước.

Mục đích của Alpha Blending là tạo bóng mềm về mặt màu sắc, không che hoàn toàn các chi tiết nền.

### 8. Phân lớp và tổ chức SceneObject

Cầu được xây dựng dưới dạng lớp `Bridge` triển khai interface `SceneObject`.

Thông tin vật thể:

```text
id          = "bridge"
name        = "Cầu gỗ"
layer       = BRIDGE (13)
interactive = true
```

Các thành phần chính:

- `root`: Node gốc của cầu.
- `deckNode`: Node quản lý trạng thái tịnh tiến mặt cầu.
- `update(env)`: cập nhật animation.
- `draw(renderer, env)`: vẽ cầu.
- `hitPolygons(env)`: trả về các vùng nhận click.
- `onClick(ctx)`: xử lý tương tác.

Layer `BRIDGE = 13` được sử dụng để bảo đảm thứ tự hiển thị:

- Cầu nằm trên nước, cá và đá.
- Cầu nằm dưới các vật thể thuộc lớp cây và nhà.

### 9. Hit-test và tương tác

Cầu hỗ trợ tương tác bằng chuột.

Các vùng nhận click được xây dựng từ đa giác:

- Đa giác mặt cầu.
- Các trụ lan can.
- Thanh lan can.
- Giằng chéo.

Hàm `segmentHitPolygon()` tạo một vùng hình chữ nhật bao quanh đoạn thẳng.

Phương pháp:

1. Xác định vector hướng của đoạn.
2. Tính độ dài đoạn.
3. Tính pháp tuyến đơn vị.
4. Nhân pháp tuyến với độ rộng vùng nhận click.
5. Tạo bốn đỉnh bao quanh đoạn.

Các vùng được trả về thông qua `hitPolygons()`.

Khi người dùng click vào cầu:

- Hệ thống xác định vật thể được chọn.
- Gọi `onClick()`.
- Hiển thị thông tin đối tượng.
- Khởi động hiệu ứng nhún mặt cầu.

### 10. Animation – Hiệu ứng nhún cầu

Khi người dùng click vào cầu, mặt cầu thực hiện chuyển động nhún nhẹ theo phương thẳng đứng.

Yêu cầu:

- Biên độ khoảng 2–3 pixel.
- Thời gian khoảng 0,5 giây.
- Dao động tắt dần.
- Kết thúc tại vị trí ban đầu.

Hàm dịch chuyển được sử dụng:

```text
offsetY(t) = 2.8 * e^(-3t) * sin(10πt)
```

Trong đó:

- `t`: thời gian tính từ lúc click.
- `2.8`: hệ số biên độ ban đầu.
- `e^(-3t)`: thành phần làm giảm biên độ.
- `sin(10πt)`: thành phần dao động.

Giá trị offset được cập nhật trong `update(env)` và áp dụng cho mặt cầu thông qua `deckNode`.

Khi thời gian đạt 0,5 giây:

```text
offsetY = 0
animating = false
```

Điều này bảo đảm mặt cầu trở về vị trí ban đầu sau animation.

### 11. Kiểm thử

File kiểm thử:

`tests/bridge.test.ts`

Các nhóm kiểm thử:

**Hình học:**
- Hai chân cầu có tọa độ chính xác.
- Đỉnh vòm nằm gần (990, 462).
- Có 20 đoạn phân cách ván.
- Các ván vuông góc với tiếp tuyến.
- Có 7 trụ lan can.
- Đa giác mặt cầu có tọa độ hữu hạn.

**SceneObject:**
- ID và tên vật thể.
- Layer BRIDGE.
- Trạng thái interactive.
- Quan hệ giữa root và deckNode.

**Hit-test:**
- Đa giác bao quanh đoạn thẳng.
- Đoạn thẳng có độ dài bằng 0.
- Vùng nhận click mặt cầu.
- Vùng nhận click trụ và lan can.

**Animation:**
- Click chọn đúng vật thể.
- Mặt cầu dịch chuyển sau click.
- Độ dịch chuyển không vượt quá 3 đơn vị.
- Mặt cầu trở về vị trí ban đầu.
- Click lần nữa khởi động lại hiệu ứng.

Các lệnh kiểm tra:

```bash
npx vitest run tests/bridge.test.ts
npm test
npm run build
```

### 12. Tích hợp toàn cảnh

Khi tích hợp vào hệ thống World và Renderer, cần xác minh:

- Hai chân cầu tiếp xúc đúng với bờ sau hồ nước.
- Mặt cầu nằm đúng vị trí trong hệ tọa độ world.
- Ván gỗ nằm trong vùng mặt cầu.
- Lan can không bị lệch.
- Bóng cầu nằm đúng vị trí trên mặt nước.
- Màu sắc sử dụng Palette ngày/đêm.
- Viền cầu đủ rõ trong cả hai chế độ.
- Click mặt cầu và lan can chọn đúng vật thể.
- Animation hoạt động mượt.
- Build không có lỗi.
- Tốc độ hiển thị đạt mục tiêu 60 FPS.

Phần kiểm tra trực quan, ảnh ngày/đêm và đo FPS được thực hiện khi cầu đã tích hợp vào cảnh chung.

### 13. Kết luận

Cầu gỗ kết hợp nhiều thuật toán đồ họa trong một vật thể:

- DDA để tạo các đường phân chia ván.
- Bresenham để dựng lan can và giằng.
- Polygon Fill để tô mặt cầu.
- Vector tiếp tuyến và pháp tuyến để xây dựng hình học.
- Mask và Alpha Blending để tạo bóng.
- Node và phép tịnh tiến để thực hiện animation.
- Hit-test đa giác để xử lý tương tác.

Việc tính toán tọa độ bằng công thức thay vì hardcode từng chi tiết giúp cấu trúc cầu nhất quán, dễ điều chỉnh và thuận tiện khi tích hợp vào cảnh 2D.


## #10 — Bầu trời, sao và thiên thể

`Sky` phủ world 1280×720 bằng 32 dải đa giác tô scanline. Màu mỗi dải được nội suy tuyến tính qua ba điểm `skyTop → skyMid → skyBottom` của palette đang hoạt động, nên nền chuyển sắc cùng Theme ngày/đêm.

`Stars` tạo cố định 70 vị trí bằng RNG seed `0x51a7` khi nạp module; vùng quanh tâm trăng được loại khỏi danh sách. Trong mỗi khung, alpha được điều chế bởi `sin(time × speed + phase)` và tăng tuyến tính khi `dayPhase > 0.35`. Một số sao dùng ô vuông 2×2, các sao còn lại là chấm midpoint circle.

`Celestial` đặt mặt trời tại `(1188, 85)`, bán kính 34 và trăng tại `(1188, 150)`, bán kính 30. Các vòng glow dùng alpha source-over; đĩa có viền màu pha từ màu thiên thể và `inkSoft`, crater trăng dùng midpoint circle. Crossfade lấy smoothstep của `dayPhase`; hit polygon 32 đỉnh chỉ được trả về khi opacity thiên thể vượt 0,2. Click gọi `toggleDayNight()` qua `UiActions`, không phụ thuộc DOM.

Factory `createBackground()` trả các object theo thứ tự layer: `Sky`, `Stars`, `Celestial`.
# #11 — Mây ellipse và biến đổi

`CloudLayer` dựng năm cụm mây bằng geometry sinh một lần từ RNG seed cố định. Mỗi cụm có 4–7 midpoint ellipse chồng lấp; một khối ellipse lệch nhẹ xuống tạo bóng đáy bằng `cloudShade`. Ban đêm bóng pha alpha từ `moonGlow`, còn khối mây giữ `palette.cloud` để không chìm thành silhouette tối.

Mỗi cụm có một `Node` gốc đặt tại tâm và scale đều 0,7–1,3. `mat3Apply(root.worldMatrix(), puffCenter)` biến đổi tâm puff local sang world; bán kính ellipse được scale cùng hệ số. Tọa độ ngang tiến theo thời gian ở tốc độ 4–12 world px/s rồi wrap trong chu kỳ world width cộng hai margin; bobbing dọc nhỏ dùng sin. Scale và vận tốc được cố định theo seed để tạo khác biệt parallax nhẹ.

Object nằm ở `CLOUD = 3`, dưới núi layer 4; không tương tác. Factory `createBackground()` đăng ký lớp này cùng trời, sao và thiên thể.

## #12 — Núi, rừng silhouette và nền đất

`Mountains` dựng dãy xa bằng đa giác nhiều đỉnh từ đỉnh `(1188, 282)` xuống đế `y = 430`, sau đó thêm các mặt sáng/tối bằng polygon phụ. Sườn gần và đồi phải vẽ tiếp phía trước. Hai dải sương alpha thấp nằm ở chân núi. `Forest` sinh trước 30 cây xa và 18 cây gần bằng RNG seed cố định; thân và tán là đa giác silhouette, có thông cao phía trái sau vị trí thân cây cổ thụ. `Ground` phủ kín đáy, mép trên gợn quanh `y = 460`, kèm hai dải địa hình tối/sáng.

Thứ tự layer tạo chiều sâu bằng painter's algorithm: núi xa/gần (4–5), rừng xa/gần (6–7), đất (8), hồ (9). Mọi đa giác dùng scanline polygon fill qua `Renderer`; geometry được tạo một lần, màu lấy từ palette ngày/đêm.

## #13 — Hồ, gợn DDA và phản chiếu

`Lake` tạo bờ ellipse, mặt nước nông, lòng hồ sâu lệch nhẹ và highlight bằng midpoint ellipse. Mười hai gợn sóng có tham số vị trí cố định từ RNG seed; `sin(time × speed + phase)` dịch chúng theo chiều dọc. Mỗi đoạn tính nửa bề rộng ellipse tại hàng y hiện tại, kẹp hai đầu vào biên và xác nhận điểm nằm trong hồ trước khi gọi DDA. Alpha theo từng gợn giảm độ gắt.

Năm ellipse phản chiếu ánh trăng xếp dọc gần `x = 1188`, tăng/giảm alpha theo `dayPhase`; các glint ban ngày lấy màu `waterHighlight`. Viền hồ vẽ bằng ellipse midpoint màu `ink`. Hit-test dùng đa giác world-space 40 đỉnh trên cùng hình ellipse; `onClick` chọn object qua `UiActions`. Layer `LAKE = 9` đặt hồ trên nền đất và dưới cầu/cá/đá.

Hồ theo layout issue #13 có tâm `(1010, 590)`, bán kính `300 × 66`; hit area, bờ và vùng ripple dùng chung kích thước. Phản chiếu trăng xếp quanh `x ≈ 1188` như vị trí thiên thể đã quy định.

Tương tác bổ sung: click trên hồ lưu world position vào `lastClickPosition` và thời gian vào `lastClickTime` để cá có thể đọc và tản ra. Ba vòng ellipse mở rộng, trễ nhẹ nhau, rồi fade trong 1,5 giây. Khi `env.pointer` nằm trong ellipse nước, một gợn nhỏ pulse theo con trỏ; ngoài hồ thì không vẽ.

## #18 — Nấm, bụi cây và lá tiền cảnh

`createDecor()` đăng ký bụi cây trước nấm nhỏ ở layer `SMALL_DECOR`, rồi lá ở `LEAF_FG`. Bụi ghép 4–7 ellipse vào một mask và tô ba tông để che các chân cây/nhà mà không che cửa. Nấm lớn vẽ thân polygon và mũ vòm; các đốm midpoint circle được cắt theo mask mũ. Nấm nhỏ sinh theo seed cố định thành hai cụm và nghiêng nhẹ bằng ma trận tịnh tiến/rotation. Lá được xấp xỉ từ ellipse polygon, xoay quanh tâm bằng `mat3`, rồi tô và viền bằng polygon fill.

Các màu lấy từ palette hiện tại; nấm lớn có halo alpha nhẹ ban đêm. Hình học được lưu tĩnh, không dùng random trong draw. Lá lớn tập trung ở góc phải dưới để tạo khung tiền cảnh; dương xỉ nhỏ nằm sát mép trái.

Đốm trên ba nấm lớn có halo alpha dao động theo `sin(time × 1.15 + phase)`; phase riêng giúp mỗi cây lên/xuống sáng lệch nhịp. Bụi và lá dò con trỏ với ellipse hit vùng; lúc con trỏ vừa đi vào, Node quay quanh gốc theo dao động `sin(ωt)·exp(−kt)`, rồi tự tắt sau khoảng 1,5 giây.

## #29 — Thỏ và chim

Thỏ tại `(346, 585)` ghép thân, đầu, tai và đuôi vào một mask có outline; chân trước/sau là mask viền riêng vẽ phía trên. Tai là Node con, vểnh theo `env.pointer`. Click gọi `select` và khởi động bước nhảy parabol 0,6 giây với squash nhẹ khi tiếp đất; hit polygons bao thân và đầu.

Hai chim dùng midpoint ellipse cho thân, polygon cho cánh và mỏ. Cánh là Node riêng vỗ theo sin; tọa độ bay ngang wrap trong vùng trời phía phải. Alpha giảm dần khi `dayPhase` tiến tới 0,4 để chim chỉ hiện ban ngày. Khi pointer đến gần, nhịp vỗ tăng nhanh và chim bật lên rồi hạ về quỹ đạo theo hàm suy giảm.

## #23 — Đom đóm phát sáng, Alpha Blending & tương tác bầy

**Issue:** #23
**Nhánh:** `feat/fireflies`
**Mã nguồn:** `src/scene/effects/fireflies.ts`, `src/scene/effects/index.ts`
**Kiểm thử:** `tests/fireflies.test.ts`
**Demo:** `/?phase=night`

### 1. Mục tiêu

Xây dựng bầy đom đóm phát sáng trong khung cảnh rừng cổ tích 2D, xuất hiện chủ yếu vào ban đêm quanh cây cổ thụ, hốc cây, tán cây và nhà nấm.

Các thuật toán và kỹ thuật được sử dụng:

- **Midpoint Circle:** Vẽ lõi và các vòng sáng của đom đóm.
- **Alpha Blending:** Tạo hiệu ứng quầng sáng bán trong suốt.
- **Sin/Cos Animation:** Mô phỏng chuyển động bay tự nhiên.
- **Pulse Animation:** Điều chỉnh độ sáng theo thời gian.
- **Smoothstep:** Chuyển đổi độ hiển thị giữa ngày và đêm.
- **Pointer Interaction:** Mô phỏng một số đom đóm bay nhẹ về phía con trỏ chuột.
- **Burst Animation:** Tạo hiệu ứng tản bầy và hội tụ trở lại khi click.
- **Polygon Hit-test:** Xác định vùng tương tác với bầy đom đóm.

Bầy đom đóm được xây dựng thành một `SceneObject` độc lập, sử dụng `Node` để quản lý vị trí và `Renderer` để hiển thị.

### 2. Dữ liệu và phân bố đom đóm

Bầy được khởi tạo gồm **72 con đom đóm**, với vị trí đích, độ trễ bay ra, bán kính lõi và pha chuyển động riêng biệt.

Thông tin mỗi con được biểu diễn bằng `FireflyData`:

| Thuộc tính | Ý nghĩa |
|---|---|
| `anchor` | Vùng đích trong world-space sau khi bay khỏi hốc |
| `phase` | Pha chuyển động và nhấp nháy |
| `radius` | Bán kính lõi sáng |
| `group` | Nhóm phân bố trong khung cảnh |
| `emergeDelay` | Độ trễ để từng con bay ra khỏi hốc cây |

Tất cả đom đóm xuất hiện ở miệng hốc `(250, 332)`, lần lượt bay tới vùng đích rồi tiếp tục lượn quanh đó. Phân bố gồm:

- 40 con quanh tán cây.
- 35 con lơ lửng trên các luống hoa.
- 25 con rải trên toàn cảnh, gồm nhà, lối đi, hồ và bầu trời.

Bán kính lõi nằm trong khoảng 2–2,64 đơn vị world.

Mỗi đom đóm sử dụng một `Node` riêng để quản lý tọa độ. Các Node được tạo một lần trong constructor, không cấp phát lại trong mỗi khung hình.

Các vị trí được sinh xác định bằng các dãy lệch pha thay vì lưới đều. Hốc cây chỉ là điểm xuất phát; bầy phân tán rộng khắp cảnh với mật độ cao hơn quanh tán cây và luống hoa.

### 3. Thuật toán Midpoint Circle

Hình dạng đom đóm được tạo bằng các hình tròn đặc thông qua `Renderer.circle()`.

Renderer sử dụng thuật toán Midpoint Circle của module Raster.

Thuật toán tận dụng tính đối xứng 8 phần của đường tròn, chỉ cần tính toán các điểm trên 1/8 cung và suy ra những điểm đối xứng còn lại.

Tham số quyết định ban đầu:

`d = 1 - r`

Trong đó `r` là bán kính đường tròn.

Quá trình cập nhật:

- Nếu `d < 0`: chọn pixel theo hướng Đông (E).
- Nếu `d >= 0`: chọn pixel theo hướng Đông Nam (SE).
- Các điểm đối xứng được suy ra để hoàn thiện đường tròn.

Đối với hình tròn đặc, các pixel bên trong được tô theo từng dòng quét.

Độ phức tạp:

- Đường tròn dạng viền: `O(r)`.
- Đường tròn đặc: `O(r²)`.

Mỗi đom đóm được thể hiện bằng:

1. Một lõi hình tròn nhỏ.
2. Một lớp viền mảnh quanh lõi.
3. Ba hình tròn bán trong suốt có bán kính tăng dần.

Các vòng sáng không sử dụng `CanvasRenderingContext2D.shadowBlur`, bảo đảm tuân thủ cách vẽ raster của dự án.

### 4. Alpha Blending và hiệu ứng phát sáng

Hiệu ứng quầng sáng được tạo bằng cách chồng nhiều hình tròn có độ trong suốt khác nhau.

Các bán kính quầng sáng:

| Lớp | Bán kính | Alpha cơ sở |
|---|---:|---:|
| Ngoài | 14 | 0.07 |
| Giữa | 9 | 0.13 |
| Trong | 5 | 0.22 |

Các lớp được vẽ theo thứ tự từ ngoài vào trong.

Màu được lấy từ Palette:

- `firefly`: màu lõi sáng.
- `fireflyGlow`: màu quầng sáng.

Hàm `withAlpha()` được sử dụng để thay đổi độ trong suốt theo từng khung hình.

Công thức Alpha Blending theo phương pháp Source-over:

`Aout = As + Ad × (1 - As)`

Với mỗi kênh màu:

`Cout = (Cs × As + Cd × Ad × (1 - As)) / Aout`

Trong đó:

- `Cs`: màu nguồn.
- `Cd`: màu nền.
- `As`: alpha của nguồn.
- `Ad`: alpha của nền.
- `Aout`: alpha kết quả.

Nhờ Alpha Blending, các vòng sáng chồng lên nhau tạo vùng sáng mạnh hơn gần lõi và mờ dần ra ngoài.

Lõi có viền mảnh khoảng 1 px, sử dụng tông màu cùng họ xanh-vàng đậm. Các vòng quầng sáng không có viền.

### 5. Chuyển động đom đóm bằng Sin/Cos

Mỗi đom đóm chuyển động xung quanh vị trí neo bằng tổng của nhiều sóng lượng giác.

Tọa độ theo thời gian:

`x(t) = x0 + 13sin(0.73t + φ) + 6sin(1.41t + 1.7φ)`

`y(t) = y0 + 12cos(0.57t + φ) + 5sin(1.12t + 2.1φ)`

Trong đó:

- `(x0, y0)`: vị trí neo.
- `t`: thời gian tính bằng giây.
- `φ`: pha riêng của từng con.
- Các hệ số trước sin/cos quyết định biên độ dao động.
- Các hệ số nhân với `t` quyết định tần số dao động.

Việc kết hợp các sóng có tần số khác nhau giúp đom đóm bay theo quỹ đạo uốn lượn, thay vì đường thẳng hoặc một đường tròn cố định.

Hàm `fireflyPosition()` tính tọa độ dựa trên thời gian và dữ liệu từng con.

Chuyển động có tính xác định: cùng dữ liệu đầu vào và cùng thời gian sẽ tạo ra cùng vị trí.

Không sử dụng `Math.random()` trong `update()` hoặc `draw()`.

### 6. Hiệu ứng nhấp nháy – Pulse Animation

Mỗi con có một chu kỳ nhấp nháy riêng.

Giá trị nhấp nháy được tính theo:

`pulse(t) = max(0, sin((1.6 + 0.11φ)t + φ))^1.5`

Trong đó:

- `t`: thời gian.
- `φ`: pha riêng.
- `pulse`: giá trị trong khoảng `[0, 1]`.

Khi `pulse` gần 1, đom đóm phát sáng mạnh.

Khi `pulse` bằng 0, đom đóm bước vào khoảng tối.

Độ sáng thực tế được kết hợp với trạng thái ngày/đêm và hiệu ứng Burst:

`strength = visibility × min(1, pulse + 0.65 × burst)`

Bán kính lõi cũng thay đổi nhẹ theo `pulse`, giúp tạo cảm giác ánh sáng sống động.

Do mỗi con có pha và tần số khác nhau, cả bầy không nhấp nháy đồng thời.

### 7. Chuyển đổi ngày/đêm bằng Smoothstep

Đom đóm chỉ hiển thị khi trời chuyển sang tối.

Độ hiển thị được tính bằng:

`visibility = smoothstep(0.45, 0.8, dayPhase)`

Trong đó:

- `dayPhase = 0`: ban ngày.
- `dayPhase = 1`: ban đêm.
- `0.45`: ngưỡng bắt đầu xuất hiện.
- `0.8`: ngưỡng đạt độ hiển thị đầy đủ.

Công thức Smoothstep:

`s = clamp((x - edge0) / (edge1 - edge0), 0, 1)`

`result = s²(3 - 2s)`

Kết quả:

- `dayPhase <= 0.45`: không hiển thị.
- `0.45 < dayPhase < 0.8`: tăng dần độ sáng.
- `dayPhase >= 0.8`: hiển thị đầy đủ.

Khi `visibility <= 0`, hàm `draw()` kết thúc ngay, không thực hiện các lệnh vẽ đom đóm.

Đồng thời, `hitPolygons()` trả về danh sách rỗng để đom đóm không nhận tương tác trong chế độ ban ngày.

### 8. Tương tác với con trỏ chuột

Khi người dùng di chuyển chuột tới gần bầy đom đóm, một số con sẽ dịch chuyển nhẹ về phía con trỏ.

Tọa độ chuột được lấy từ hệ thống Input và chuyển sang world-space.

Trong demo cảnh chung, tọa độ được truyền qua `env.pointer` và kết nối với:

`Fireflies.setPointer(point)`

Hàm `setPointer()` lưu tọa độ con trỏ hiện tại. Khi chuột rời vùng hiển thị, con trỏ được đặt thành `null`.

Khoảng cách từ đom đóm đến con trỏ:

`distance = sqrt((mouseX - x)² + (mouseY - y)²)`

Hệ số hút được điều chỉnh theo khoảng cách:

`attraction = pointerInfluence × smoothstep(180, 0, distance) × 0.25`

Trong đó:

- `pointerInfluence`: mức ảnh hưởng hiện tại của chuột.
- `distance`: khoảng cách đến con trỏ.
- `180`: phạm vi ảnh hưởng.
- `0.25`: hệ số hút.

Vị trí được điều chỉnh:

`xNew = x + (mouseX - x) × attraction`

`yNew = y + (mouseY - y) × attraction`

Chỉ một phần bầy, cụ thể các phần tử thỏa mãn `i % 3 === 0`, chịu ảnh hưởng trực tiếp của con trỏ.

Khi chuột rời xa, `pointerInfluence` giảm dần và các con trở lại chuyển động sin/cos bình thường.

Việc thay đổi mức ảnh hưởng theo thời gian giúp hạn chế dịch chuyển đột ngột.

### 9. Hiệu ứng Burst khi click

Khi click vào bầy đom đóm ban đêm, hiệu ứng Burst được kích hoạt.

Các con tạm thời tản ra khỏi vị trí hiện tại, đồng thời tăng độ sáng, sau đó hội tụ trở lại trong khoảng 1 giây.

Hàm điều chỉnh mức tản bầy:

`burst(t) = sin(πt) × (1 - 0.35t)`

Áp dụng khi:

`0 <= t < 1`

Ngoài khoảng này:

`burst(t) = 0`

Trong đó `t` là thời gian tính từ lúc click.

Mỗi con có một hướng tản riêng:

`angle = phase + i × 2.399963`

Độ dịch chuyển:

`offsetX = 25 × burst(t) × cos(angle)`

`offsetY = 25 × burst(t) × sin(angle)`

Vị trí mới:

`xNew = xBase + offsetX`

`yNew = yBase + offsetY`

Khi hiệu ứng bắt đầu:

1. Gọi `onClick()`.
2. Gọi `ctx.ui.select(this)` để chọn bầy đom đóm.
3. Lưu thời gian bắt đầu Burst.
4. Tăng mức sáng và dịch chuyển các con theo hướng riêng.
5. Giảm dần mức tản và đưa bầy trở lại quỹ đạo ban đầu.

Hiệu ứng không thay đổi vị trí neo cố định, chỉ cộng thêm độ dịch chuyển tạm thời.

Sau khoảng 1 giây, `burst = 0`, bầy tiếp tục chuyển động tự nhiên.

### 10. Hit-test và SceneObject

Bầy đom đóm được quản lý bởi lớp `Fireflies`, triển khai interface `SceneObject`.

Thông tin vật thể:

| Thuộc tính | Giá trị |
|---|---|
| `id` | `fireflies` |
| `name` | Đom đóm |
| `layer` | `Layer.FIREFLY = 41` |
| `interactive` | `true` |

Các phương thức chính:

| Phương thức | Chức năng |
|---|---|
| `update(env)` | Cập nhật vị trí và ảnh hưởng của con trỏ |
| `draw(renderer, env)` | Vẽ lõi và quầng sáng |
| `hitPolygons(env)` | Trả về vùng nhận click |
| `onClick(ctx)` | Kích hoạt lựa chọn và Burst |
| `setPointer(point)` | Cập nhật vị trí con trỏ |

Hit-test được xây dựng bằng:

- Tối đa 100 đa giác 12 đỉnh xấp xỉ hình tròn, mỗi vùng bám theo một đom đóm đã bay ra.
- Không dùng vùng bao lớn quanh hốc cây để tránh bắt nhầm click lên cây và các vật thể phía dưới.

Tọa độ hit-test sử dụng hệ tọa độ world-space.

Trong chế độ ban ngày, `hitPolygons()` trả về danh sách rỗng.

Nhờ đó, đom đóm không bị chọn khi đang ẩn.

Layer `FIREFLY = 41` bảo đảm bầy được hiển thị phía trên các đối tượng chính của cảnh như cây, nhà nấm, hồ nước và cầu.

### 11. Tổ chức dữ liệu và hiệu năng

Bầy được quản lý bằng một `Node` gốc và 100 Node con.

Cấu trúc:

```text
Fireflies
└── root: Node
    ├── fireflyNodes[0]
    ├── fireflyNodes[1]
    ├── ...
    └── fireflyNodes[15]
```

Các đối tượng Node được khởi tạo một lần.

Trong mỗi khung hình:

1. Đọc thời gian và trạng thái ngày/đêm.
2. Cập nhật ảnh hưởng của con trỏ.
3. Tính vị trí từng con bằng sin/cos.
4. Áp dụng dịch chuyển Burst nếu đang hoạt động.
5. Tính độ sáng Pulse.
6. Vẽ các vòng quầng sáng và lõi.

Với `N` đom đóm và bán kính quầng sáng giới hạn nhỏ, số đối tượng cần xử lý trong mỗi khung là cố định.

Phần cập nhật vị trí có độ phức tạp:

`O(N)`

Chi phí vẽ phụ thuộc số vòng sáng và số pixel của các hình tròn đặc.

Không dùng `shadowBlur` hoặc tạo lại Node trong mỗi frame, giúp hạn chế chi phí xử lý không cần thiết.

### 12. Kiểm thử

Sử dụng Vitest với file:

`tests/fireflies.test.ts`

**Kiểm thử dữ liệu và hình học:**

- Khởi tạo đúng 72 đom đóm: 30 quanh tán, 25 trên luống hoa, 17 rải khắp thế giới.
- Cả 72 con đều xuất phát ở miệng hốc, bay tới vùng đích theo độ trễ riêng rồi lượn trong vùng đó.
- Các Node con được tạo đầy đủ.
- Tọa độ luôn là giá trị hữu hạn.
- Vị trí thay đổi theo thời gian.
- Layer được thiết lập đúng.

**Kiểm thử hiển thị:**

- Ban ngày không vẽ đom đóm.
- Ban đêm thực hiện các lệnh vẽ hình tròn.
- Giá trị Pulse nằm trong khoảng `[0, 1]`.
- Độ hiển thị tăng theo `dayPhase`.

**Kiểm thử tương tác:**

- Ban ngày không tạo vùng nhận click.
- Ban đêm có vùng hit-test.
- Click chọn đúng đối tượng.
- Click ban ngày không kích hoạt hiệu ứng.
- Khi con trỏ đến gần, các đom đóm được chọn dịch chuyển về phía chuột.
- Khi con trỏ rời xa, chúng trở lại quỹ đạo ban đầu.

**Kiểm thử trực quan:**

- Đom đóm xuất hiện trong cảnh ban đêm.
- Bầy chuyển động tự nhiên.
- Click khiến bầy tản ra.
- Các con hội tụ trở lại sau hiệu ứng.
- Một số con phản ứng với con trỏ chuột.

Các lệnh kiểm tra:

```bash
npx vitest run tests/fireflies.test.ts
npm test
npm run build
```

### 13. Demo

**Chế độ ban ngày:**

`http://localhost:5173/?phase=day`

Kết quả mong đợi:

- Không thấy đom đóm.
- Không thể click chọn bầy.
- Không thực hiện lệnh vẽ đom đóm.

**Chế độ ban đêm:**

`http://localhost:5173/?phase=night`

Kết quả đã quan sát:

- Đom đóm xuất hiện quanh cây cổ thụ và nhà nấm.
- Các con chuyển động theo quỹ đạo riêng.
- Click vào bầy kích hoạt hiệu ứng tản ra.
- Bầy hội tụ trở lại sau hiệu ứng.
- Một số đom đóm dịch chuyển theo con trỏ.

Các minh họa dự kiến:

- `docs/images/fireflies/fireflies-night.gif`
- `docs/images/fireflies/fireflies-day.png`

### 14. Kết luận

Issue #23 kết hợp các thuật toán raster, pha trộn màu và animation để tạo bầy đom đóm phát sáng có khả năng tương tác.

Các điểm chính:

- Midpoint Circle tạo hình lõi và quầng sáng.
- Alpha Blending tạo hiệu ứng ánh sáng nhiều lớp.
- Sin/Cos tạo chuyển động bay liên tục và khác pha.
- Pulse tạo hiệu ứng nhấp nháy.
- Smoothstep điều khiển độ hiển thị theo ngày/đêm.
- Pointer Interaction tạo phản ứng nhẹ với con trỏ chuột.
- Burst Animation tạo hiệu ứng tản bầy rồi hội tụ.
- Polygon Hit-test hỗ trợ tương tác.
- Node và SceneObject giúp tổ chức thành phần độc lập trong cảnh.

Giải pháp sử dụng các phép toán đồ họa 2D đã triển khai sẵn trong dự án, không phụ thuộc vào hiệu ứng Canvas dựng sẵn, đồng thời đáp ứng mục tiêu minh họa thuật toán của 2D-Wonderworld.

## #20 — Đá ven hồ, sỏi & lau sậy

File: `src/scene/rocks/rocks.ts` (đá, sỏi), `src/scene/rocks/reeds.ts` (lau sậy), `src/scene/rocks/index.ts` (`createRocks()`).
Demo: `?demo=rocks` (nền hồ tạm) và `/` (`?phase=day` / `?phase=night`). Test: `tests/rocks.test.ts`.

`createRocks()` trả ba vật thể cùng layer `ROCK` (12), đăng ký theo thứ tự **sỏi → đá → sậy**. Sỏi vẽ dưới; từng viên đá, bóng gốc lau và từng lá lau được sắp chung với cỏ/hoa/cầu theo tọa độ chân tăng dần. Cả ba `interactive: false` (không nhấn chọn, không nhãn), nhưng sậy vẫn phản ứng theo con trỏ (§Ngả theo con trỏ).

**Đồng bộ với hồ và cầu sau merge `origin/main`:** `LAKE` cập nhật khớp `src/scene/background/lake.ts` — tâm `(1040, 586)`, bán trục `rx 175`, `ry 50`; bỏ các tảng đá lớn (44–80 px) và bốn tảng tiền cảnh tách rời khỏi hồ; thay bằng **5 viên đá nhỏ bo tròn mượt** đồng phong cách với `SHORE_ROCKS` (`lake.ts`) và đá neo cầu (`bridge.ts`), dời hai bụi lau sậy và 16 viên sỏi về đúng mép hồ hiện tại, tránh trùng đá có sẵn, lối đi (#16), hoa (#17) và lá tiền cảnh (#18).

### Đá ven hồ (5 viên nhỏ)

| Bộ phận | Hình học | Thuật toán |
|---|---|---|
| Thân đá | Đa giác `ROCK_VERTICES` = 18 đỉnh bo tròn mượt trên elip nửa rộng `size` × nửa cao `size·ROCK_ASPECT` (0,6), `ROCK_WOBBLE` = 0, không kẹp đáy phẳng | Scanline polygon fill qua `mask()` + `shape()` |
| Ba tông + viền | Dùng trực tiếp `stone`, `stoneDark`, `mushroomSpot` và viền `ink` 1,5 px từ palette — đồng bộ với `SHORE_ROCKS` và đá neo cầu | `shape()` với `shade`/`highlight`/`outline` (#4, #8) |
| Vệt phản chiếu (2 viên bờ sau) | Lật thân qua **đường đáy** (`lakeEdgeY(x)`), ép dọc `REFLECT_SQUASH` = 0,45 và thu hẹp ngang `REFLECT_WIDTH` = 0,8; tô hai lớp (`REFLECT_ALPHA` = 0,18 + nửa trên `REFLECT_NEAR_ALPHA` = 0,16) | Cắt đa giác (`clipHorizontal`) + polygon fill |
| Bóng chân | Elip `shadow` mảnh dưới đáy viên bờ sau; viên bờ trước dùng bóng đổ elip lệch nhẹ như `SHORE_ROCKS` | Midpoint ellipse + alpha blending |
| Cỡ & vị trí | Nửa bề ngang 9–14 px: 2 viên bờ sau dưới vòm cầu `x = 1014, 1036` (`shore: true`), 3 viên bờ trước `(944, 631)`, `(1158, 625)`, `(1176, 619)` (`shore: false`) | RNG seed 2001–2005, sinh một lần trong constructor |

**Vì sao phản chiếu phải tối.** `stoneTones().reflection` pha `lerp(desaturate(stoneDark, 0,5), ink, 0,5)` — tối hơn `waterShallow` và `ground`, nên đọc là bóng/phản chiếu dưới mép nước chứ không phải tảng đá nổi.

**Đá ngồi đúng bờ hồ.** Hai viên bờ sau lấy tung độ từ `lakeEdgeY(x)` của hồ `(1040, 586; rx 175, ry 50)` nên nằm gọn dưới vòm cầu (`y 505..555`); ba viên bờ trước nằm trên mép cỏ ven hồ, cách xa `SHORE_ROCKS` `(882, 620)` / `(899, 626)`, đá neo cầu `(862..877, 566..569)` / `(1203..1218, 566..569)`, lối đi (#16), hoa (#17) và lá tiền cảnh (#18).

**Vì sao cắt đa giác mà không dùng phép toán vùng.** `WorldMask.intersect`/`subtract` quét **cả** framebuffer (~2,0 ms mỗi phép ở 1920×1080), còn `mask().polygon()` chỉ ~0,16 ms; cắt đa giác bằng `clipHorizontal` giữ chi phí hình học gần bằng 0.

### Sỏi (16 viên)

- 16 viên chia cho 5 cụm dọc **cung trên** của elip hồ `(1040, 586; rx 175, ry 50)`: hệ số bán kính elip 0,78–1,04 nên nằm gọn trong nước nông hoặc ngay trên viền bờ, kích thước `rx` 2,2–4,6 px.
- Bỏ vị trí chồng lên `BOULDERS`, `SHORE_ROCKS` và đá neo cầu và thử lại trong cùng ô nên luôn đủ 16 viên không theo lưới.
- Vẽ bằng **midpoint ellipse** đặc, pha từ `stoneDark` đến `stone` với alpha 0,42–0,72.

### Lau sậy (2 bụi lá, 19 lá)

- Hai bụi bám sát bờ trái `(866, 594)` (10 lá) và bờ phải `(1194, 604)` (9 lá) của hồ `(1040, 586; rx 175, ry 50)`, tránh `SHORE_ROCKS`, đá neo cầu và lá tiền cảnh.
- **Lá:** đa giác thon nhọn dọc Bézier bậc 2, 5 mẫu, **dùng chung `bladePolygon` của `grass.ts`** (lớp cỏ #17): chân lá rộng 5–7,5 px, thon dần tới **một điểm** ở ngọn, tô `lerp(stem, leaf)` → `lerp(leaf, canopyLight)` và viền `ink` (Bresenham).
- **Quạt:** lá thứ `i` có hệ số `s ∈ [−1, 1]`; lá ngoài cùng nghiêng `|bend|` 12–19 px và ngắn hơn 30% (`height · (1 − 0,3|s|)`), cao 40–68 px cho cân đối với hồ nhỏ và trụ cầu 40 px.
- **Lay:** mỗi lá một `Node` đặt tại gốc lá, góc `θ = biên độ·sin(1,15·t + pha)`, biên độ 0,02–0,055 rad, pha riêng. Gốc lá đứng yên, chỉ ngọn đung đưa.
- Bóng gốc: một elip `shadow` (`rx = 13, ry = 3,5`) cho mỗi bụi.

### Ngả theo con trỏ (SPEC #1, cập nhật 25/11: `env.pointer`)

Vật không `interactive` phản ứng theo `env.pointer` và phản ứng phải **tắt dần, trở về trạng thái cũ**. Mỗi lá là một **lò xo–cản bậc hai**:

```
θ* = biên độ·sin(ωt + φ) + k_hướng·0,5·(1 − d/R)²
ω' = k·(θ* − θ) − c·ω            k = 42, c = 4,2  ⇒  ζ = c/(2√k) ≈ 0,32
```

- `d` là khoảng cách con trỏ tới gốc lá, `R = 170` px (bán kính ảnh hưởng); `k_hướng = clamp(atan2(Δx, max(1, −Δy)), −1, 1)` là hướng từ gốc lá tới con trỏ, nên bụi sậy **ngả về phía chuột**, gần gốc thì ngả nhiều hơn (`(1 − d/R)²`).
- Tích phân 2 bước nhỏ mỗi khung, `dt` kẹp vào `[0; 1/30]` nên ổn định với mọi khung hình.
- Vì `c < 2√k` (thiếu cản), lá vượt qua vị trí cân bằng rồi **dao động tắt dần**; con trỏ ra khỏi bán kính thì `θ*` trở lại đúng lay theo gió.
- Chi phí: 19 lá × 2 bước lặp = 38 phép nhân–cộng mỗi khung, không cấp phát.

### Kiểm thử (`tests/rocks.test.ts`)

- **Hình học:** 5 viên đá nhỏ (2 bờ sau `1014, 1036`, 3 bờ trước `(944, 631)`, `(1158, 625)`, `(1176, 619)`), cỡ 8–18 px; mỗi viên 18 đỉnh bo tròn mượt trên elip `size × size·0,6`, không góc cạnh, không kẹp đáy phẳng.
- **Mép nước & cắt đa giác:** 2 viên bờ sau có `baseY = lakeEdgeY(x)` đúng 1e-9; `clipHorizontal` giữ đúng nửa trên/nửa dưới.
- **Tông đá:** `stoneTones` dùng trực tiếp `stone`/`stoneDark`/`mushroomSpot`/`ink` từ palette (ngày và đêm khác nhau); `reflection` tối hơn `fill`, `waterShallow` và `ground`.
- **Sỏi & sậy:** 16 viên sỏi nằm trong dải bán kính 0,7–1,1 của elip hồ `(1040, 586; rx 175, ry 50)`, không đè đá lớn; 2 bụi sậy (9–10 lá/bụi, cao 40–70 px) bám sát bờ hồ, lay theo gió và ngả tắt dần theo con trỏ.
- **Ràng buộc bố cục & pixel thật:** không chồng lên quỹ đạo bơi trong hồ `(1040, 586; rx 130, ry 30)`, không trùng `SHORE_ROCKS` hay đá neo cầu, không lấn lối đi (#16) và `RESERVED_RIGHT_X` (#17), layer `ROCK` (12) < `BRIDGE` (13).

---

## #21 — Cá bơi trong hồ

**Người thực hiện:** Trần Viết Thụ
**Issue:** #21
**Nhánh:** `feat/fish`
**Mã nguồn:** `src/scene/lakeside/fish.ts`
**Kiểm thử:** `tests/fish.test.ts`

### Hình học

Năm con cá kích thước 26…46 px, hai tông `palette.fish` và `palette.fishDark`. Mỗi con gồm:

- thân là ellipse, lấy mẫu thành đa giác 24 đỉnh rồi biến đổi theo `Node` (nhờ vậy xoay được theo hướng bơi);
- đuôi là đa giác 4 đỉnh hình quạt sau thân;
- vây trên và vây dưới là tam giác nhỏ;
- mắt là midpoint circle màu `ink`, thêm chấm sáng `mushroomSpot` lệch lên trên-phải;
- một nét gill mảnh màu `inkSoft`.

Thân, đuôi và hai vây được hợp vào **một** `Mask` rồi tô 3 tông (`fish`/`fishDark`/màu pha `mushroomSpot`) và viền `ink` một lần. Nhờ đó không lộ mép giữa các hình con.

### Quỹ đạo ellipse tham số

Quỹ đạo tâm `(1040, 586)`, bán kính ngoài `rx = 173`, `ry = 49,5`. Bán kính co giãn theo `r(t) ∈ [0,2; 1]`, nên cá lượn từ vùng giữa ra gần bờ thay vì chỉ chạy vòng quanh viền. Dải di chuyển chiếm trên **90% diện tích hồ** sau khi tính hệ số bán kính riêng của mỗi con. Khi tới gần bờ, sprite thu nhỏ theo khoảng hở tới mép nước để không bị cắt; mask elip hồ là lớp bảo vệ cuối.

```
θ(t) = φ + ω · dir · t
r(t) = 0.2 + 0.8 · (0.5 + 0.5 · sin(0.37t + 0.9φ))
x(t) = 1040 + 173 · sx · r(t) · cos θ(t)
y(t) = 586 + 49.5 · sy · r(t) · sin θ(t) + A · (1 − r(t)) · sin(1.35t + 2φ)
```

Vị trí và vector tiếp tuyến được tính giải tích:

```
dx/dt = 173 · sx · (r′ cos θ − r · ω · dir · sin θ)
dy/dt = 49.5 · sy · (r′ sin θ + r · ω · dir · cos θ) + đạo hàm phần bob
```

Cá hướng theo tiếp tuyến nhưng **không bị lật ngược**: nếu `dx/dt < 0` thì `rotation = atan2(−dy, −dx)` và `scaleX = −1`; ngược lại giữ `rotation = atan2(dy, dx)`, `scaleX = 1`. Cách này tương đương xoay đủ hướng nhưng luôn giữ bụng cá ở dưới.

Tâm mỗi cá luôn ở trong ellipse hồ `((x−1040)/175)² + ((y−586)/50)² ≤ 1`; thân, đuôi và vây được cắt theo mask mặt hồ để không tràn lên bờ.

### Bong bóng

Mỗi con có 2 bong bóng. Chu kỳ `u ∈ [0,1)`:

```
u = frac(t · bubbleSpeed + bubblePhase + index · 0.43)
y = y_cá − 2 − u · (20 + 0.45 · size)
r = 1 + 1.5u
alpha = 0.62 · (1 − u)
```

Bong bóng nổi lên, mờ dần rồi tự trở lại đáy chu kỳ; không cần kiểm tra va chạm.

Cá ở layer `FISH = 10`: sau mặt hồ (`LAKE = 9`), trước đá và cầu nên vẫn nhìn thấy dưới nước nhưng bị cầu che đúng lớp.

---

## #22 — Bướm: cánh ellipse, gập cánh và quỹ đạo Bézier

**Người thực hiện:** Trần Viết Thụ<br>
**Issue:** #22<br>
**Nhánh:** `feat/butterflies`<br>
**Mã nguồn:** `src/scene/effects/butterflies.ts`<br>
**Kiểm thử:** `tests/butterflies.test.ts`

> **Bézier là kiến thức mở rộng**, không thuộc 7 chương bắt buộc. Cảnh vẫn có thể vẽ quỹ đạo bằng các đoạn thẳng; Bézier được dùng để minh hoạ đường cong bậc 3, de Casteljau và tiếp tuyến.

### Quỹ đạo khép kín

Bốn điểm neo quanh cụm hoa trái và mép dưới tán cây:

```
(150, 552) → (242, 582) → (292, 450) → (196, 322) → quay lại
```

Từ 4 điểm neo, mỗi đoạn được chuyển thành một Bézier bậc 3 theo công thức Catmull–Rom:

```
C1 = Pi + (Pi+1 − Pi−1) / 6
C2 = Pi+1 − (Pi+2 − Pi) / 6
```

Nhờ vậy điểm cuối đoạn trước trùng điểm đầu đoạn sau và đạo hàm hai bên bằng nhau, quỹ đạo **C¹ liên tục** — bướm không bị giật khi qua mối nối.

Điểm trên Bézier được tính bằng **de Casteljau** (nội suy lặp, không dùng `ctx.bezierCurveTo`):

```
B(t) = (1−t)³P0 + 3(1−t)²tP1 + 3(1−t)t²P2 + t³P3
```

Tiếp tuyến lấy đạo hàm giải tích:

```
B'(t) = 3(1−t)²(P1−P0) + 6(1−t)t(P2−P1) + 3t²(P3−P2)
```

Mỗi con có pha, tốc độ, tỉ lệ quỹ đạo và độ lệch riêng; tham số vòng `u = frac(phase + speed·t)`. Con trỏ hướng theo `atan2(B'y, B'x)` cộng `π/2` vì thân bướm cục bộ hướng lên `−y`.

### Gập cánh bằng Node

Mỗi con là một `Node` gốc; 4 cánh là 4 `Node` con đặt tại gốc cánh. Hình cánh chỉ được sinh **một lần** (ellipse 24 đỉnh), sau đó mỗi khung chỉ đổi `scaleX`:

```
flap(t) = 0.25 + 0.75 · |sin(10t + phase)|
```

Mười con bướm có pha, tốc độ, kích thước và màu riêng. Màu cánh lấy từ `butterflyA/B/C` cùng các màu hoa trong palette; cánh tô 3 tông và viền `ink`. Cánh trái và phải dùng cùng `flap` nên đối xứng; cánh sau vẽ trước, cánh trước vẽ sau, thân và đầu phủ lên gốc cánh. Các đốm `mushroomSpot` được cắt theo mask của cánh và phát quầng sáng nhấp nháy ban đêm giống đốm nấm.

Bướm ở layer `BUTTERFLY = 40`, nằm trên hoa/cỏ nhưng dưới đom đóm và chim.

---

## #26 — Tích hợp toàn cảnh và cache raster

**Issue:** #26<br>
**Mã nguồn:** `src/main.ts`, `src/scene/index.ts`, `src/scene/world.ts`, `src/scene/raster-cache.ts`, `src/scene/ground-sort.ts`, `src/core/framebuffer.ts`<br>
**Kiểm thử:** `tests/raster-cache.test.ts`, `tests/scene.test.ts`, `tests/world.test.ts`, `tests/framebuffer.test.ts`

### 1. Kiến trúc một khung

```
main.ts
  Engine (fixed 1/60, tối đa 5 update/frame)
    world.begin(clearColor | null)     ← null khi scene.opaqueBackground
    World.update(dt, time)
      DayNightCycle.update → Env mới (palette, camera, pointer)
      từng SceneObject.update
    World.draw(renderer)
      drawSceneObjects(objects, renderer, env, hooks)
        cache tĩnh → cache vật animate chậm → nhóm ground → ...
    World.drawOverlay(overlayRenderer)
    Presenter.present(framebuffer)     ← đúng một putImageData
```

`main.ts` là nguồn duy nhất dựng cảnh: `createSceneObjects()` trong
`src/scene/index.ts` tự gọi mọi `create…()` của các vùng và sắp theo `layer`.
Không còn danh sách vật thể thứ hai trong demo.

Thứ tự layer đã kiểm tra trên cảnh thật:

`sky 0 → stars 1 → celestial 2 → cloud 3 → mountains 4 → forest 6 → ground 8 →
lake 9 → fish 10 → rocks 12 → bridge 13 → bushes 19 → tree 20 → house 21 →
fence 22 → path 23 → meadow 30 → mushrooms 32 → rabbit 33 → leaves 34 →
butterflies 40 → fireflies 41 → birds 42`.

Các vật `groundDrawables` (đá, cầu, sậy, hoa/cỏ, nấm, thỏ) được gom và sắp
theo `y` tiếp đất trong `drawSceneObjects`; cache nhóm ground giữ nguyên thứ tự
đó.

### 2. Cache raster

`SceneRasterCache` giữ các framebuffer phụ full-frame (RGBA 1920×1080, 7,91 MiB
mỗi lớp). Bộ nhớ cấp một lần lúc `World` khởi tạo.

| Lớp cache | Nội dung | Khoá / nhịp vẽ lại |
|---|---|---|
| tĩnh | `sky` | `cacheOpaque`: chép `data.set` toàn khung; palette/camera |
| tĩnh | `mountains + forest + ground` | alpha composite theo hộp bao; palette/camera |
| tĩnh | `fence + path` | palette/camera |
| vật chậm | `cloud-layer` | `rasterKey` 10 Hz + palette |
| vật chậm | `tree` | `rasterKey` 6 Hz, con trỏ lượng tử 8 px |
| vật chậm | `house` | `rasterKey` 8 Hz + độ mở cửa |
| nhóm ground | hoa/cỏ/nấm/thỏ/đá/cầu/sậy | hook `drawGround`, khoá 15 Hz + con trỏ |

Cơ chế:

- `cacheStatic` trên `SceneObject` gộp các vật **kề nhau** thành một lớp; cùng
  layer thì giữ thứ tự đăng ký.
- `cacheOpaque` cho phép `Framebuffer.copyFrom` (một `data.set`) thay vì trộn
  từng pixel. Các lớp trong suốt chỉ trộn trong hộp bao alpha tìm được sau lần
  vẽ lại, không quét toàn màn hình mỗi khung.
- Cache dựng lại khi `palette` đổi, `camera.zoom/panX/panY` đổi, hoặc
  `rasterKey(env)` đổi. Trong 1,4 giây chuyển ngày/đêm, palette được lượng tử
  15 Hz để lớp tĩnh không tô lại 60 lần/giây; vật động vẫn vẽ bằng palette đúng.
- Khi camera đang zoom/pan, `World` **vẽ thẳng** danh sách gốc thay vì dựng lại
  toàn bộ cache mỗi khung; dừng một khung là cache tự dựng lại.
- `Renderer.begin(null)` chỉ trả mask pool về đầu, không tô nền. Toàn cảnh đặt
  `opaqueBackground = true` vì lớp trời cache luôn phủ kín framebuffer.

Đổi lại, một số vật animate chậm được cập nhật 6–15 Hz thay vì 60 Hz: cây lay
rất chậm, mây trôi 4–12 px/s, đèn nhà đung đưa ±3° nên mắt không thấy khác.
Đom đóm giảm từ 100 → 72 con để giữ ngân sách khung ban đêm.

### 3. Số đo thật

Môi trường: Apple M4, Chrome headless `--headless=new --disable-gpu`,
`RENDER_SCALE = 1.5` (framebuffer 1920×1080), cảnh đầy đủ. Benchmark dùng
20 khung warm-up + 60 khung `update + draw` (không tính `putImageData`); FPS
live đo bằng `requestAnimationFrame` 5 giây trên trang thật có UI.

| Cấu hình | Trước (không cache) | Sau (cache) | Live sau |
|---|---|---|---|
| Ngày 1920×1080 | 58,19 ms · 17,2 fps | 16,85 ms · 59,4 fps | 52,9 fps |
| Đêm 1920×1080 | 60,18 ms · 16,6 fps | 19,16 ms · 52,2 fps | 47,9 fps |
| Ngày 1280×720 (`RENDER_SCALE = 1`) | 27,69 ms · 36,1 fps | 7,86 ms · 127 fps* | 60 fps* |
| Đêm 1280×720 (`RENDER_SCALE = 1`) | 28,44 ms · 35,2 fps | 8,99 ms · 111 fps* | 60 fps* |

`*` rAF bị chặn ở 60 fps; số ms mới là chi phí thật.

Trong 1,4 giây chuyển ngày/đêm, trung bình 2 giây quanh mốc toggle là
**30,97 ms/khung** (khoảng 32 fps) do phải dựng lại các lớp theo palette; sau
khi palette ổn định, cảnh trở lại mức trong bảng.

Kiểm tra bộ nhớ: chạy trang thật 5 phút, đổi ngày/đêm tự động, lấy mẫu mỗi
30 giây (`Performance.getMetrics`): JS heap dao động 4,6–17,2 MB theo GC, không
tăng dần; DOM node ~55–56 và listener 24 ổn định (một mốc nhảy tạm 211 node/26
listener rồi trở lại). Bảy framebuffer cache (7 × 7,91 MiB) và mask pool cấp
một lần lúc khởi tạo, không cấp thêm theo khung.

### 4. Kiểm thử hồi quy

- `tests/raster-cache.test.ts`: cùng khoá không vẽ lại; đổi `rasterKey`,
  palette hoặc camera thì dựng lại; gộp run tĩnh; lớp đục chép đè; nhóm ground
  giữ thứ tự và chỉ vẽ lại theo khoá.
- `tests/framebuffer.test.ts`: `copyFrom`/`blendFrom` (vùng, alpha, khác kích
  thước).
- `tests/scene.test.ts`: gom đủ vùng, sắp layer, layer đầu/cuối.
- `tests/world.test.ts`: pick/select/overlay không đổi khi bật cache (cache chỉ
  thay danh sách vẽ, không thay danh sách pick).

### 5. Ảnh kiểm tra

Ảnh ngày/đêm của trang thật: `docs/evidence/issue-26-day.png`,
`docs/evidence/issue-26-night.png`. Ảnh zoom 3× dùng để kiểm tra không mất vật
thể: `docs/evidence/issue-26-zoom3.png`.
