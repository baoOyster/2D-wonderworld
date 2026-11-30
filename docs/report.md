# Báo cáo — Thế giới cổ tích 2D (Fairy Tale World)

**Môn:** Đồ họa máy tính 2D<br>
**Nhóm:** 5 thành viên<br>
**Repo:** https://github.com/baoOyster/2D-wonderworld<br>
**Issue tổng hợp:** [#26 — Tích hợp toàn cảnh](https://github.com/baoOyster/2D-wonderworld/issues/26) · [#27 — Tài liệu & thuyết trình](https://github.com/baoOyster/2D-wonderworld/issues/27)<br>
**Bản chạy:** `npm ci && npm run dev` → `http://localhost:5173/`

> Báo cáo này tổng hợp từ code và số đo thật trong repo. Ảnh minh hoạ là ảnh chụp
> bản build production, không dùng ảnh AI trong `docs/reference/` làm ảnh sản phẩm.

## 1. Mở đầu

Đề tài dựng một góc rừng cổ tích 2D ở độ phân giải 1920×1080 bằng các thuật toán
raster tự cài đặt. Toàn bộ pixel của thế giới được ghi vào `Framebuffer`; Canvas
chỉ nhận đúng một lệnh `putImageData`. Không dùng `ctx.arc`, `ctx.fillRect`,
`ctx.lineTo`, `ctx.fillText`, `ctx.drawImage`… để vẽ cảnh.

Cảnh gồm cây cổ thụ, nhà nấm, hồ nước, cầu gỗ, đá ven hồ, hoa cỏ, nấm, thỏ, chim,
bướm và đom đóm. Người xem chuyển ngày ↔ đêm, phóng to/thu nhỏ, kéo khung nhìn,
chọn vật thể, mở bảng thông tin và bấm vào một số vật để kích hoạt hiệu ứng.

| Ngày | Đêm |
|---|---|
| ![Ngày](evidence/issue-26-day.png) | ![Đêm](evidence/issue-26-night.png) |

## 2. Mục tiêu

1. Cài đặt đủ 7 nhóm thuật toán bắt buộc: DDA, Bresenham, Midpoint circle,
   Midpoint ellipse, scanline fill, flood fill, xử lý ký tự, cùng biến đổi 2D
   và biến đổi gộp. Bézier là phần mở rộng.
2. Mỗi thuật toán phải có ứng dụng thật trong cảnh, không chỉ nằm trong demo.
3. Cảnh chạy ổn định ở Full HD, có tương tác, ngày/đêm, zoom 1×–3×, resize
   không méo, không lỗi console.
4. Đo và tối ưu hiệu năng bằng cache raster; ghi lại số đo trước/sau trung thực.
5. Có báo cáo, bộ slide và demo script để bảo vệ.

## 3. Cơ sở lý thuyết

| Thuật toán | Ý tưởng cốt lõi | Vai trò trong cảnh |
|---|---|---|
| DDA | Bước theo trục dài, cộng gia số thực cho trục còn lại | Ván cầu, gợn hồ, cọng cỏ |
| Bresenham | Chỉ dùng số nguyên, sai số quyết định bước ngang/chéo | Hàng rào, cành cây, đường đá |
| Midpoint circle | Duyệt 1/8 cung, 8 điểm đối xứng, biến quyết định số nguyên | Mặt trời/trăng, đốm nấm, đom đóm |
| Midpoint ellipse | Chia 2 vùng theo độ dốc, cập nhật biến quyết định | Mây, hồ, mũ nấm, thân cá |
| Scanline fill | Cắt đa giác bằng dòng quét, tô từng cặp giao điểm even-odd | Núi, thân cây, nhà, đá, cầu |
| Flood fill | Lan 4 hướng từ seed, dừng ở màu đích/biên | Hốc cây phát sáng |
| Xử lý ký tự | Bitmap glyph + ghép dấu tiếng Việt | Panel, toolbar, nhãn demo |
| Biến đổi 2D | Ma trận 3×3 cho tịnh tiến/quay/tỉ lệ | Camera, mây, hoa, bướm |
| Biến đổi gộp | `world = parent · local`, cây Node | Cây, nhà nấm, bướm, rào |
| Bézier *(mở rộng)* | de Casteljau, Catmull–Rom, đạo hàm tiếp tuyến | Quỹ đạo bay của bướm |

Pseudo-code, file/hàm, độ phức tạp và giới hạn của từng thuật toán nằm ở
[`docs/algorithms.md`](algorithms.md#thuật-toán-bắt-buộc).

## 4. Thiết kế

### 4.1 Kiến trúc tổng thể

```mermaid
flowchart LR
  main[main.ts] --> engine[Engine<br/>fixed 1/60]
  engine --> world[World]
  world --> env[Env<br/>palette · camera · pointer]
  world --> objects[SceneObject<br/>sky … birds]
  objects --> renderer[Renderer]
  renderer --> fb[Framebuffer 1920×1080]
  fb --> presenter[Presenter<br/>putImageData]
  world --> cache[SceneRasterCache]
  cache --> layers[7 framebuffer phụ]
  ui[mountUi] --> world
  input[attachInput] --> world
```

- `Engine`: vòng lặp `requestAnimationFrame`, fixed timestep 1/60, tối đa 5
  update/frame; một `putImageData` mỗi khung.
- `World`: giữ danh sách vật thể, tạo `Env` mỗi khung, xử lý chọn/hover, vẽ theo
  layer và gọi cache.
- `Renderer`: API toạ độ world (`line`, `circle`, `ellipse`, `polygon`,
  `floodFill`, `text`, `mask`, `shape`); tự nhân `RENDER_SCALE · zoom`.
- `Framebuffer`: mảng RGBA + `ImageData` dùng chung vùng nhớ, không cấp phát lại
  mỗi khung.
- `SceneRasterCache`: cache lớp tĩnh, nhóm ground và vật animate chậm; chi tiết
  ở §5.3.

### 4.2 Hệ toạ độ và camera

- World: 1280×720. Framebuffer: 1920×1080 (`RENDER_SCALE = 1.5`).
- Camera chỉ tịnh tiến + phóng đều 1×–3×, không xoay, nên đường tròn/elip không
  méo. Pan bị kẹp trong world.
- Overlay dùng camera 1× scale `RENDER_SCALE` để viền/nhãn không phóng theo
  camera thế giới.

### 4.3 Layer

`World` sort ổn định theo `layer`; cùng layer giữ thứ tự đăng ký.

```text
sky 0 → stars 1 → celestial 2 → cloud 3 → mountains 4 → forest 6 →
ground 8 → lake 9 → fish 10 → rocks 12 → bridge 13 → bushes 19 →
tree 20 → house 21 → fence 22 → path 23 → flowers/grass 30 →
mushrooms 32 → rabbit 33 → leaves 34 → butterflies 40 →
fireflies 41 → birds 42
```

Các vật có `groundDrawables` (đá, cầu, sậy, hoa/cỏ, nấm, thỏ) được gom và sắp
theo `y` tiếp đất (painter's algorithm) trong `drawSceneObjects`. Cache nhóm
ground giữ nguyên thứ tự đã sắp.

### 4.4 Trạng thái một khung

`World` tạo `Env` mới mỗi khung, gồm:

| Trường | Ý nghĩa |
|---|---|
| `time`, `dt` | thời gian luỹ kế và bước cố định 1/60 |
| `dayPhase` | 0 = ngày, 1 = đêm (smoothstep trong 1,4 s) |
| `palette` | bảng màu ngày/đêm hiện tại |
| `camera` | camera dùng chung |
| `pointer` | toạ độ world của chuột, hoặc `null` |

Vật thể không giữ `Env` giữa các khung; mọi phản ứng theo thời gian/pointer được
tính lại từ ảnh chụp này.

## 5. Cài đặt

### 5.1 Bản đồ file

| Vùng | File chính | Nội dung |
|---|---|---|
| Core | `src/core/` | framebuffer, màu, RNG, raster, fill, mask, mat3, node, font, camera, renderer, engine, input, palette |
| Scene | `src/scene/` | types, layers, world, theme, ground-sort, raster-cache, overlay |
| Background | `src/scene/background/` | trời, sao, thiên thể, mây, núi, rừng, đất, hồ, thỏ, chim |
| Decor | `src/scene/decor/` | bụi cây, nấm nhỏ, lá tiền cảnh |
| Midground | `src/scene/midground/` | cây cổ thụ, nhà nấm, hàng rào, lối đi |
| Foreground | `src/scene/foreground/` | hoa, cỏ |
| Rocks | `src/scene/rocks/` | đá, sỏi, lau sậy |
| Lakeside | `src/scene/lakeside/` | cầu gỗ, cá |
| Effects | `src/scene/effects/` | bướm, đom đóm |
| UI | `src/ui/` | panel thông tin, toolbar |
| Demo | `src/demo/` | trang demo từng thuật toán |

### 5.2 Tương tác

- Click trái: chọn vật trên cùng theo layer; gọi `onClick` nếu có. Nhà nấm mở
  cửa khi bấm đúng vùng cửa; hồ tạo gợn; cầu nhún; thỏ nhảy; thiên thể đổi
  ngày/đêm; đom đóm tản ra.
- Nháy đúp: mở panel mô tả + thuật toán.
- Rê chuột: cập nhật `Env.pointer`; cỏ/sậy/hoa/thiên thể phản ứng.
- Cuộn: zoom quanh con trỏ 1×–3×.
- Kéo chuột phải/giữa hoặc `Space` + kéo: pan.
- `N`, `+`, `-`, `0`, `Esc`: ngày/đêm, zoom, reset, đóng.

### 5.3 Cache raster

| Lớp cache | Nội dung | Nhịp vẽ lại |
|---|---|---|
| Tĩnh đục | `sky` | palette/camera; chép bằng `data.set` |
| Tĩnh trong suốt | `mountains + forest + ground` | palette/camera |
| Tĩnh | `fence + path` | palette/camera |
| Chậm | `cloud-layer` | 10 Hz + palette |
| Chậm | `tree` | 6 Hz + con trỏ lượng tử 8 px |
| Chậm | `house` | 8 Hz + độ mở cửa |
| Nhóm ground | hoa/cỏ/nấm/thỏ/đá/cầu/sậy | 15 Hz + con trỏ |

Khi camera đang zoom/pan, `World` vẽ thẳng danh sách gốc; dừng một khung là cache
tự dựng lại. Toàn cảnh đặt `opaqueBackground = true` nên bỏ được lượt `clear`
trùng với lớp trời. Bảy framebuffer phụ (7 × 7,91 MiB) cấp một lần lúc khởi tạo.

### 5.4 Biến đổi gộp — cây nhà nấm

```mermaid
graph TD
  root[root: gò đất, thân, bậc thềm] --> cap[cap: mũ, đốm, ống khói]
  root --> door[doorHinge: cánh cửa]
  root --> stem[stemWindow: cửa sổ thân]
  root --> lantern[lantern: đèn treo]
  cap --> capWindow[capWindow: cửa sổ mũ]
```

Mỗi node có transform local `T · R · S`; ma trận world là tích từ gốc xuống.
Xoay đèn hoặc co cánh cửa chỉ cần đổi transform của node tương ứng, các bộ phận
con đi theo. Cây cổ thụ và bướm dùng cùng cơ chế.

## 6. Kết quả

### 6.1 Hình ảnh

| Ngày | Đêm | Zoom 3× |
|---|---|---|
| ![Ngày](evidence/issue-26-day.png) | ![Đêm](evidence/issue-26-night.png) | ![Zoom](evidence/issue-26-zoom3.png) |

Ảnh minh hoạ thuật toán: [raster](assets/algorithms/raster.png),
[fill](assets/algorithms/fill.png),
[primitives](assets/algorithms/primitives.png),
[midground](assets/algorithms/midground.png),
[butterflies](assets/algorithms/butterflies.png).

### 6.2 Hiệu năng

Đo trên Apple M4, Chrome headless (`--headless=new --disable-gpu`), cảnh đầy đủ.
Bench: 20 khung warm-up + 60 khung `update + draw`; live: rAF 5 giây trên trang
thật có UI.

| Cấu hình | Trước cache | Sau cache (bench) | Live rAF |
|---|---:|---:|---:|
| Ngày 1920×1080 (`RENDER_SCALE = 1.5`) | 17,2 fps | 59,4 fps | 52,9 fps |
| Đêm 1920×1080 | 16,6 fps | 52,2 fps | 47,9 fps |
| Ngày 1280×720 (`RENDER_SCALE = 1`) | 36,1 fps | 127 fps* | 60 fps* |
| Đêm 1280×720 | 35,2 fps | 111 fps* | 60 fps* |

`*` rAF chặn ở 60 fps. Trong 1,4 giây chuyển ngày/đêm, trung bình 2 giây quanh
mốc toggle là 30,97 ms/khung do phải dựng lại lớp theo palette; sau đó trở lại
mức trong bảng. Chi tiết cách đo ở
[`algorithms.md § #26`](algorithms.md#26--tích-hợp-toàn-cảnh-và-cache-raster).

### 6.3 Kiểm thử và build

- `npm test`: 33 file, 408 test pass.
- `npm run build`: TypeScript + Vite sạch; bundle chỉ còn JS/CSS/favicon.
- `npm run preview`: không lỗi console; canvas 1920×1080; resize giữ 16:9.
- Zoom 3×: không mất vật thể (ảnh ở §6.1).
- Bộ nhớ 5 phút: JS heap dao động 4,6–17,2 MB theo GC, không tăng dần; DOM
  node/listener ổn định.

## 7. Hạn chế

1. **Không khử răng cưa.** Các đường tròn/đường chéo có pixel răng cưa; dự án
   chọn đúng tinh thần "vẽ từng pixel" thay vì làm mượt bằng Canvas.
2. **Cache animate chậm.** Cây 6 Hz, nhà 8 Hz, mây 10 Hz, nhóm ground 15 Hz.
   Chuyển động rất chậm nên khó thấy, nhưng khi quay video tốc độ cao có thể
   nhận ra bước nhảy.
3. **Chuyển ngày/đêm có dip.** Trong 1,4 giây transition, palette đổi liên tục
   nên lớp tĩnh phải dựng lại; FPS tụt còn khoảng 32 fps.
4. **Số đo trên Apple M4 headless**, chưa phải laptop tầm trung. Mục tiêu ≥45 fps
   đạt trên máy đo; cần đo lại trên máy yếu nếu dùng để đánh giá cấu hình.
5. **Font bitmap giới hạn.** Chỉ có bảng glyph tiếng Việt dựng sẵn; không kerning,
   không shaping, không hỗ trợ toàn bộ Unicode.
6. **Flood fill cần biên màu đúng.** Biên mờ/khử răng cưa sẽ làm vùng lan không
   dừng đúng; cảnh chỉ dùng flood fill trong hốc cây có viền ink đục.

## 8. Hướng phát triển

- Khử răng cưa bằng supersampling hoặc coverage mask, vẫn giữ pipeline CPU.
- Dirty-rectangle: chỉ vẽ lại vùng thay đổi thay vì cả framebuffer.
- Tăng tốc bằng Web Worker/OffscreenCanvas hoặc chuyển các lớp tĩnh sang GPU.
- Thêm âm thanh môi trường, nhiều tương tác hơn (cá, bướm, thỏ).
- CI chụp ảnh ngày/đêm và đo FPS tự động để phát hiện hồi quy hiệu năng.

## 9. Phân công

| Thành viên | Mảng chính | Issue |
|---|---|---|
| Bảo (trưởng nhóm) | Framebuffer, màu, presenter, camera, engine, renderer, đá ven hồ, tích hợp, tài liệu tổng hợp | #2 #32 #8 #34 #20 #26 #27 |
| Quang Anh | Mat3/Node, font, scene types, input/chọn vật thể, World, panel | #6 #7 #33 #9 #24 #25 |
| Hồng Phúc | Palette/ngày đêm, trời, mây, núi/rừng, hồ, nấm/bụi/lá tiền cảnh, thỏ/chim | #5 #10 #11 #12 #13 #18 #29 |
| Nguyệt | Raster đường/tròn/elip, cây cổ thụ, nhà nấm, hàng rào/lối đi, hoa/cỏ | #3 #14 #15 #16 #17 |
| Thụ | Tô vùng, mask/viền, cầu, cá, bướm (Bézier), đom đóm | #4 #19 #21 #22 #23 |

## 10. Tài liệu tham khảo

- SPEC và phân vùng file: [issue #1](https://github.com/baoOyster/2D-wonderworld/issues/1).
- Thuật toán, pseudo-code, độ phức tạp, số đo: [`docs/algorithms.md`](algorithms.md).
- Dàn ý thuyết trình và demo script: [`docs/slides-outline.md`](slides-outline.md).
- Phong cách vẽ: [`docs/style-guide.md`](style-guide.md).
- Bố cục và ảnh mẫu AI (chỉ tham khảo, không phải ảnh sản phẩm):
  [`docs/reference/`](reference/README.md).
