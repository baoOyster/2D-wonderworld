# Dàn ý thuyết trình & demo — Thế giới cổ tích 2D

**Thời lượng gợi ý:** 10–12 phút thuyết trình + 3–5 phút demo + 5 phút Q&A.<br>
**Bộ slide:** 12 slide, mỗi slide một ý.<br>
**Ảnh dùng trong slide:** `docs/assets/algorithms/`, `docs/evidence/`.

## 12 slide

### Slide 1 — Mở đầu

- Đề tài: một góc rừng cổ tích 2D, toàn bộ pixel do nhóm vẽ.
- 5 thành viên; repo `baoOyster/2D-wonderworld`; chạy `npm ci && npm run dev`.
- Mục tiêu: đủ thuật toán bắt buộc, cảnh hoàn chỉnh, có tương tác, có số đo thật.
- Ảnh: `docs/evidence/issue-26-day.png`.

### Slide 2 — Ràng buộc & cách tiếp cận

- Không dùng API vẽ của Canvas cho thế giới; chỉ `putImageData`.
- Mọi hình là pixel trong `Framebuffer`; toạ độ world 1280×720, framebuffer 1920×1080.
- Ưu tiên thuật toán raster cơ bản, giải thích được từng bước.
- Hệ quả: phải tự lo clip, alpha, viền, font và hiệu năng CPU.

### Slide 3 — Kiến trúc một khung

- `Engine` fixed 1/60 → `World.update` → `World.draw` → `Presenter.present`.
- `Env` gồm palette, camera, pointer; vật thể không giữ trạng thái khung.
- `Renderer` nhận toạ độ world, tự nhân `RENDER_SCALE · zoom`.
- Hình: sơ đồ trong `docs/report.md` §4.1.

### Slide 4 — DDA và Bresenham

- DDA: bước theo trục dài, cộng gia số thực; đơn giản, dùng cho nét ngắn.
- Bresenham: chỉ số nguyên, sai số quyết định bước; nét dày dùng stamp tròn.
- Ứng dụng: ván cầu, gợn hồ, hàng rào, cành cây, đường đá.
- Ảnh: `docs/assets/algorithms/raster.png`; demo `/?demo=raster`.

### Slide 5 — Midpoint circle & ellipse

- Circle: 1/8 cung, 8 điểm đối xứng, biến quyết định số nguyên.
- Ellipse: chia 2 vùng theo độ dốc, nhân hệ số 4 để tránh phân số.
- Ứng dụng: mặt trời/trăng, đốm nấm, mây, hồ, mũ nấm, thân cá.
- Ảnh: `docs/assets/algorithms/raster.png`; đêm: `docs/evidence/issue-26-night.png`.

### Slide 6 — Scanline fill & flood fill

- Scanline: cắt đa giác bằng dòng quét, sort giao điểm, tô cặp even-odd.
- Flood fill: stack + `visited`, 4 hướng, chế độ target/boundary.
- Ứng dụng: núi, thân cây, nhà, đá, cầu; hốc cây phát sáng.
- Ảnh: `docs/assets/algorithms/fill.png`; demo `/?demo=fill`.

### Slide 7 — Biến đổi 2D

- Ma trận 3×3 column-major: tịnh tiến, quay, tỉ lệ; `M · [x,y,1]`.
- Camera: `scale(RENDER_SCALE) · pan · zoom`; zoom đều nên tròn/elip không méo.
- Áp dụng cho mây, hoa, lá, đèn nhà, camera.
- Ảnh: `docs/assets/algorithms/primitives.png` (1× và 2× cạnh nhau).

### Slide 8 — Biến đổi gộp

- `Node.local = T · R · S`; `Node.world = parent.world · local`.
- Cây: xoay tán → cành/lá con đi theo; nhà: đèn, cửa là node con; bướm: 4 cánh.
- Lợi ích: hình học local tính một lần, mỗi khung chỉ đổi transform.
- Ảnh: `docs/assets/algorithms/midground.png`; sơ đồ cây nhà nấm trong report §5.4.

### Slide 9 — Font bitmap & tiếng Việt

- Glyph 8×22 trong `font-data.ts`; chuẩn hoá NFC trước khi tra bảng.
- Tách chữ cơ sở + dấu thanh + dấu mũ; ghép theo hàng; `i` mất chấm khi có thanh.
- Dùng cho panel, toolbar, nhãn demo, overlay FPS.
- Ảnh: `docs/assets/algorithms/primitives.png`; demo `/?demo=primitives`.

### Slide 10 — Bézier (phần mở rộng)

- 4 điểm neo → 4 đoạn bậc 3 nối C¹ bằng control point Catmull–Rom.
- Điểm bằng de Casteljau; tiếp tuyến bằng đạo hàm giải tích.
- 10 bướm bay theo `u = frac(phase + speed·t)`, cánh gập bằng `scaleX`.
- Ảnh: `docs/assets/algorithms/butterflies.png`; demo `/`.

### Slide 11 — Hiệu năng

- Vấn đề: vẽ lại toàn cảnh 1920×1080 mỗi khung rất tốn.
- Cache lớp tĩnh + nhóm ground + vật animate chậm; invalidate theo palette/camera/khoá.
- Kết quả đo: ngày 17,2 → 59,4 fps; đêm 16,6 → 52,2 fps (bench 1920×1080);
  live rAF 52,9/47,9 fps. `RENDER_SCALE = 1` đạt 60 fps.
- Hạn chế: transition 1,4 s tụt còn ~32 fps; cache animate 6–15 Hz.

### Slide 12 — Kết quả, hạn chế, hướng phát triển

- Đủ 7 nhóm thuật toán + Bézier mở rộng; 6+ vật tương tác; ngày/đêm; zoom 3×.
- Hạn chế: không khử răng cưa, font bitmap giới hạn, số đo trên Apple M4 headless.
- Hướng phát triển: supersampling, dirty-rectangle, Web Worker/GPU, CI đo FPS.
- Kết thúc bằng ảnh ngày/đêm và mời Q&A.

## Demo script 3–5 phút

| Thời gian | Thao tác | URL / phím | Điều cần nói |
|---|---|---|---|
| 0:00–0:20 | Mở trang chính | `/` | Đây là cảnh thật, mọi pixel do thuật toán vẽ |
| 0:20–0:50 | Rê chuột, click cây/nhà/hồ/cầu | `/` | Chọn vật, viền + nhãn; nhà mở cửa; hồ gợn; cầu nhún |
| 0:50–1:15 | Nháy đúp nhà nấm | `/` | Panel mô tả + thuật toán; `Esc` đóng |
| 1:15–1:40 | Đổi ngày/đêm | `N` hoặc nút toolbar | Sao, trăng, đom đóm, cửa sổ sáng |
| 1:40–2:00 | Bấm mặt trời/trăng, thỏ | `/` | Tương tác trực tiếp trên vật |
| 2:00–2:30 | Zoom 3× và pan | lăn chuột, kéo phải/`Space` | Không mất vật thể, viền không dày theo zoom |
| 2:30–3:00 | Debug + resize | `/?debug=1` | FPS, zoom, render time, số lớp cache; resize 16:9 |
| 3:00–3:30 | Demo raster/fill | `/?demo=raster`, `/?demo=fill` | DDA/Bresenham/Midpoint; scanline/flood |
| 3:30–4:00 | Demo chữ & camera | `/?demo=primitives` | Font tiếng Việt, camera 1×/2× |
| 4:00–4:30 | Chốt | `/?phase=night` | Ảnh đêm, tổng kết hiệu năng |

## Câu hỏi dự kiến & trả lời ngắn

| Câu hỏi | Trả lời ngắn |
|---|---|
| Vì sao không dùng Canvas/WebGL? | Đề tài yêu cầu tự cài thuật toán raster; Canvas chỉ dùng `putImageData`. |
| DDA khác Bresenham ở đâu? | DDA dùng gia số thực + làm tròn; Bresenham chỉ số nguyên, tránh chia. |
| Vì sao Midpoint circle nhanh? | Chỉ duyệt 1/8 cung, 8 điểm đối xứng, biến quyết định số nguyên. |
| Ellipse có bị méo khi zoom? | Camera zoom đều, renderer nhân cả `rx` và `ry` cùng hệ số. |
| Scanline xử lý đa giác tự cắt thế nào? | Even-odd: sort giao điểm, tô từng cặp; half-open xử lý đỉnh. |
| Flood fill có tràn ra ngoài không? | Chế độ boundary dừng ở màu biên; `maxPixels` chặn vùng quá lớn. |
| Font tiếng Việt ghép dấu ra sao? | NFC, tách base + tone + modifier, ghép theo hàng; glyph lạ fallback `?`. |
| Thứ tự biến đổi của Node? | Local = `T · R · S`; world = parent · local. |
| Vì sao cache cây chỉ 6 Hz? | Cây lay rất chậm; 6 Hz đủ mượt, giảm mạnh số lần tô mask. |
| Vì sao zoom 3× không mất vật? | Renderer nhân toạ độ/bán kính theo camera; cache invalidate khi camera đổi. |
| FPS đo trên máy nào? | Apple M4, Chrome headless, 1920×1080; live rAF 52,9/47,9 fps. |
| Hạn chế lớn nhất? | Không khử răng cưa; transition ngày/đêm tụt ~32 fps; font bitmap giới hạn. |

## Kiểm tra chéo (mỗi người giải thích 3 thuật toán không phải của mình)

Bảng gợi ý; mỗi thành viên tự xác nhận trước buổi bảo vệ.

| Thành viên | Thuật toán nên giải thích | Gợi ý chứng minh |
|---|---|---|
| Bảo | Midpoint circle, scanline fill, Bézier | `raster.ts`, `fill.ts`, `butterflies.ts` |
| Quang Anh | DDA, Bresenham, flood fill | `raster.ts`, `fill.ts` |
| Hồng Phúc | Bresenham, scanline fill, biến đổi gộp | `raster.ts`, `fill.ts`, `node.ts` |
| Nguyệt | DDA, Midpoint ellipse, font bitmap | `raster.ts`, `font.ts` |
| Thụ | Midpoint circle, Midpoint ellipse, biến đổi 2D | `raster.ts`, `mat3.ts`, `camera.ts` |
