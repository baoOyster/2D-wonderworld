# Thế giới cổ tích 2D (Fairy Tale World)

Dự án đồ họa 2D của nhóm: dựng một cảnh cổ tích bằng các thuật toán raster tự cài đặt.

Một góc rừng cổ tích 2D, hiển thị Full HD 1920×1080: cây cổ thụ, nhà nấm, hồ nước, cầu gỗ, hoa cỏ, bướm, cá và đom đóm. Người xem có thể chuyển ngày ↔ đêm, nhấn vào vật thể để xem thông tin và thuật toán đã dùng, phóng to/thu nhỏ và kéo khung nhìn.

> **Mọi hình ảnh trong cảnh đều do thuật toán của nhóm vẽ ra từng pixel** lên `Framebuffer`. Canvas chỉ dùng `putImageData` để hiển thị. Không dùng `ctx.arc`, `ctx.fillRect`, `ctx.lineTo`, `ctx.fillText`, `ctx.drawImage`… cho thế giới.

## Cảnh thật trong chương trình

| Ngày | Đêm |
|---|---|
| ![Cảnh ngày](docs/evidence/issue-26-day.png) | ![Cảnh đêm](docs/evidence/issue-26-night.png) |

Ảnh chụp từ bản build production, backing store 1920×1080. Ảnh minh hoạ từng
thuật toán nằm trong [docs/assets/algorithms](docs/assets/algorithms); ảnh
ngày/đêm và zoom 3× nằm trong [docs/evidence](docs/evidence).

## Định hướng hình ảnh

Ảnh dưới đây là **ảnh mẫu do AI tạo** để thống nhất bố cục, bảng màu và không khí. Đây **không phải** ảnh chụp chương trình và **không được** đưa vào chương trình. Cảnh thật sẽ được dựng lại ở mức giản lược bằng DDA, Bresenham, Midpoint, tô scanline, flood fill và biến đổi 2D.

| Ngày | Hoàng hôn | Đêm |
|---|---|---|
| ![Ngày](docs/reference/images/A2_ngay.jpg) | ![Hoàng hôn](docs/reference/images/A1_hoang_hon.jpg) | ![Đêm](docs/reference/images/A3_dem.jpg) |

Bố cục chính thức (toạ độ từng vật thể): [docs/reference/layout.md](docs/reference/layout.md). Ảnh mẫu từng vật thể gắn với issue: [docs/reference](docs/reference/README.md).

| Ảnh phác bố cục (ngày) | Ảnh phác bố cục (đêm) |
|---|---|
| ![](docs/reference/layout/layout_day.png) | ![](docs/reference/layout/layout_night.png) |

Ảnh phác được dựng chỉ bằng elip, đa giác, gradient và trộn alpha, đúng những gì thuật toán của nhóm vẽ được. Phong cách vẽ (gộp khối, tô 3 tông, **viền bắt buộc cho vật thể tương tác**): [docs/style-guide.md](docs/style-guide.md).

## Chạy dự án

```bash
npm ci            # cài đúng lockfile (máy sạch)
npm run dev       # chạy dev server
npm run build     # kiểm tra TypeScript + build
npm run preview   # chạy bản build
npm test          # Vitest
```

Đã thử `npm ci && npm run dev` trên Node 25.1.0 / macOS. Ở Node 25, `npm ci`
cảnh báo `EBADENGINE` cho Vitest (dải hỗ trợ là 22.12+ LTS, 24 hoặc ≥26) nhưng
cài đặt, dev server, build và test vẫn chạy; nên dùng Node LTS nếu muốn hết
cảnh báo. Nếu chỉ muốn cài nhanh trong lúc phát triển, `npm install` cũng dùng
cùng lockfile.

### Trang chính và trang demo

`npm run dev` rồi mở `http://localhost:5173/`. Không cần file hay trang nào khác: mọi demo chạy qua `index.html` mặc định.

| URL | Nội dung |
|---|---|
| `/` | **toàn cảnh**: mọi vật thể đã merge, ngày ↔ đêm tự đổi mỗi 20 giây; phím `N` đổi tay; bấm vào vật để thử tương tác (ví dụ nhà nấm mở cửa) |
| `/?phase=day` · `/?phase=night` | toàn cảnh, đứng yên ban ngày hoặc ban đêm (tiện chụp ảnh) |
| `/?debug=1` | chồng FPS, mức zoom, thời gian vẽ và số lớp cache |
| `/?ui=0` | ẩn toolbar/panel (dùng khi chụp ảnh hoặc đo hiệu năng) |
| `/?demo=midground` | cây cổ thụ, nhà nấm, hàng rào, lối đi, hoa cỏ (#14–#17) |
| `/?demo=primitives` | lưới toạ độ, đường/tròn/elip/đa giác, chữ, tán cây `mask()` + `shape()`, camera 1× và 2× cạnh nhau (#34) |
| `/?demo=rocks` | đá ven hồ, sỏi, lau sậy trên nền hồ tạm (nước trong, sáng dần vào giữa, bờ mềm, có phản chiếu — theo ảnh mẫu `B5_ho_da.jpg`); rê chuột qua bụi sậy để thấy sậy ngả theo con trỏ rồi lay tắt dần (#20) |
| `/?demo=raster` | DDA so với Bresenham, nét dày, Midpoint tròn/elip (#3) |
| `/?demo=fill` | tô scanline, đa giác tự cắt, flood fill, viền mask (#4) |

Các demo tạm `?demo=scene` và `?demo=world` đã bỏ sau #26; toàn cảnh thật nằm ở `/`.

Canvas giữ backing store `FB_W × FB_H` (1920×1080) và CSS letterbox đúng 16:9.

**Thêm demo cho vật thể của mình:** tạo `src/demo/<tên>.ts` export default
`(fb: Framebuffer, t: number) => void`; `src/demo/index.ts` tự nạp mọi file
trong `src/demo/`, không cần sửa `index.ts`. Mọi file demo được nạp ngay khi trang
mở, nên một file demo lỗi lúc nạp sẽ làm hỏng mọi trang demo: mở thử vài trang khác trước khi push.

**Đưa vật thể vào toàn cảnh:** `src/scene/index.ts` tự gọi mọi hàm `create…()` trong
`src/scene/<vùng>/index.ts` (`createMidground`, `createRocks`…). Vật thể chỉ cần
có mặt trong hàm `create…()` của vùng mình là tự hiện trong toàn cảnh.

## Điều khiển

| Thao tác | Chức năng |
|---|---|
| Nhấn chuột | Chọn vật thể (viền + nhãn tên); bấm nhà nấm đúng cửa để mở/đóng |
| Nháy đúp | Mở bảng thông tin + thuật toán của vật thể |
| Rê chuột | Đổi con trỏ và cho vật thể phản ứng (cỏ, sậy, thiên thể…) |
| Cuộn chuột | Phóng to/thu nhỏ quanh con trỏ (1×–3×) |
| Kéo chuột phải/giữa, hoặc `Space` + kéo | Di chuyển khung nhìn |
| `N` | Chuyển ngày ↔ đêm |
| `+` / `-` / `0` | Phóng to / thu nhỏ / đặt lại |
| `Esc` | Đóng bảng thông tin, bỏ chọn |

## Kiến trúc và quy ước

**Nguồn sự thật duy nhất là issue [#1 – SPEC](https://github.com/baoOyster/2D-wonderworld/issues/1)**: hợp đồng API, bố cục, layer, phân vùng file và Definition of Done. Đọc trước khi code; muốn đổi interface thì comment vào #1.

Toạ độ thế giới 1280×720; framebuffer 1920×1080 qua hằng `RENDER_SCALE` (xem #1).

```
src/
├─ main.ts        Engine + World + UI + input; ?phase/?debug/?ui/?demo
├─ core/          config, framebuffer, color, rng, raster, fill, mat3, node, font, camera, renderer, engine, input, hit-test, palette
├─ scene/
│  ├─ index.ts    gom mọi vùng thành một danh sách vật thể sắp theo layer
│  ├─ types.ts, layers.ts, world.ts, theme.ts, ground-sort.ts, raster-cache.ts, overlay.ts
│  ├─ background/  bầu trời, sao, mặt trời/trăng, mây, núi, rừng, đất, hồ, thỏ, chim
│  ├─ decor/       bụi cây, nấm nhỏ, lá tiền cảnh
│  ├─ midground/   cây cổ thụ, nhà nấm, hàng rào, lối đi
│  ├─ foreground/  hoa, cỏ
│  ├─ rocks/       đá ven hồ, sỏi, lau sậy
│  ├─ lakeside/    cầu gỗ, cá
│  └─ effects/     bướm, đom đóm
└─ ui/            bảng thông tin, thanh công cụ
```

Hiệu năng: `World` cache raster các lớp tĩnh (trời/núi/rừng/đất/hàng rào/lối đi),
nhóm ground (hoa/cỏ/nấm/thỏ/đá/cầu) và vật animate chậm (cây, nhà, mây) vào
framebuffer phụ; invalidate theo palette, camera và khoá animate. Số đo thật và
cách đo ở [docs/algorithms.md § #26](docs/algorithms.md#26--tích-hợp-toàn-cảnh-và-cache-raster).

## Thuật toán → ứng dụng

Mỗi dòng có link file/hàm và ảnh thật của chương trình. Ảnh chi tiết + pseudo-code
nằm ở [docs/algorithms.md § Thuật toán bắt buộc](docs/algorithms.md#thuật-toán-bắt-buộc).

| Thuật toán | File/hàm chính | Vật thể dùng + ảnh thật | Chi tiết |
|---|---|---|---|
| DDA | `src/core/raster.ts` — `lineDDA`; `src/core/renderer.ts` — `line` | Ván cầu, gợn sóng hồ, cọng cỏ — [ảnh](docs/assets/algorithms/raster.png) · [toàn cảnh](docs/evidence/issue-26-day.png) | [DDA](docs/algorithms.md#dda) |
| Bresenham | `src/core/raster.ts` — `lineBresenham`, `thickLine`, `bresenhamPoints` | Hàng rào, cành cây, râu bướm, đường đá, viền lá cỏ/lau sậy — [ảnh](docs/assets/algorithms/raster.png) · [midground](docs/assets/algorithms/midground.png) | [Bresenham](docs/algorithms.md#bresenham) |
| Midpoint đường tròn | `src/core/raster.ts` — `circleMidpoint`; `src/core/renderer.ts` — `circle` | Mặt trời/trăng, đốm nấm, nhụy hoa, đom đóm — [ảnh](docs/assets/algorithms/raster.png) · [đêm](docs/evidence/issue-26-night.png) | [Midpoint Circle](docs/algorithms.md#midpoint-circle) |
| Midpoint elip | `src/core/raster.ts` — `ellipseMidpoint`; `src/core/renderer.ts` — `ellipse` | Mây, tán cây, hồ, mũ nấm, thân cá, cánh bướm, sỏi — [ảnh](docs/assets/algorithms/raster.png) · [toàn cảnh](docs/evidence/issue-26-day.png) | [Midpoint Ellipse](docs/algorithms.md#midpoint-ellipse) |
| Tô scanline | `src/core/fill.ts` — `polygonFill`, `strokePolygon` | Núi, thân cây, nhà nấm, đá, lá lau sậy, mặt cầu, thân/đuôi cá — [ảnh](docs/assets/algorithms/fill.png) | [Scanline Fill](docs/algorithms.md#scanline-polygon-fill) |
| Flood fill | `src/core/fill.ts` — `floodFill` | Hốc cây phát sáng — [ảnh](docs/assets/algorithms/fill.png) · [toàn cảnh](docs/evidence/issue-26-day.png) | [Flood Fill](docs/algorithms.md#flood-fill) |
| Xử lý ký tự | `src/core/font.ts` — `drawText`, `measureText`, `decompose`; `src/core/font-data.ts` | Font bitmap tự cài đặt, ghép dấu tiếng Việt, panel/toolbar — [ảnh](docs/assets/algorithms/primitives.png) | [Font bitmap](docs/algorithms.md#xử-lý-ký-tự-font-bitmap) |
| Biến đổi 2D | `src/core/mat3.ts`; `src/core/camera.ts`; `src/core/node.ts` | Camera zoom/pan, mây, bướm, hoa, lá, đèn nhà — [ảnh](docs/assets/algorithms/primitives.png) · [bướm](docs/assets/algorithms/butterflies.png) | [Biến đổi 2D](docs/algorithms.md#biến-đổi-2d) |
| Biến đổi gộp | `src/core/node.ts` — `Node.localMatrix`, `Node.worldMatrix`; `src/core/mat3.ts` — `mat3Multiply` | Cây, nhà nấm, bướm, hàng rào, lau sậy (quay quanh gốc) — [ảnh](docs/assets/algorithms/midground.png) · [bướm](docs/assets/algorithms/butterflies.png) | [Biến đổi gộp](docs/algorithms.md#biến-đổi-gộp) |
| Bézier *(kiến thức mở rộng)* | `src/scene/effects/butterflies.ts` — `buildClosedCubicPath`, `bezierPoint`, `pathPoint` | Quỹ đạo bay của bướm (de Casteljau) — [ảnh](docs/assets/algorithms/butterflies.png) | [Bézier](docs/algorithms.md#bézier-kiến-thức-mở-rộng) |

Bézier là phần mở rộng, chỉ dùng cho quỹ đạo bay của bướm. Quỹ đạo khép kín gồm
4 đoạn bậc 3, nối C¹; điểm và tiếp tuyến được tính bằng de Casteljau và đạo hàm
giải tích (xem `docs/algorithms.md`, mục #22).

## Tài liệu

- [docs/algorithms.md](docs/algorithms.md) — ý tưởng, pseudo-code, file/hàm, độ
  phức tạp, giới hạn và số đo hiệu năng thật.
- [docs/report.md](docs/report.md) — báo cáo tổng hợp: thiết kế, cài đặt, kết
  quả, hạn chế, hướng phát triển, phân công.
- [docs/slides-outline.md](docs/slides-outline.md) — 12 slide, demo script 3–5
  phút và bộ câu hỏi dự kiến.
- [docs/assets/algorithms](docs/assets/algorithms) — ảnh minh hoạ từng thuật
  toán; [docs/evidence](docs/evidence) — ảnh toàn cảnh ngày/đêm/zoom 3×.

## Thành viên và phân công

Mỗi người có một label `owner:<tên>`, tự gán issue cho mình khi bắt đầu làm. Lọc việc của mình:

```bash
gh issue list --label "owner:nguyet" --state open
```

| Thành viên | Label | Mảng phụ trách | Issue |
|---|---|---|---|
| Bảo (trưởng nhóm) | `owner:bao` | Framebuffer, màu, presenter, camera, engine, renderer, đá ven hồ, tích hợp | #2 #32 #8 #34 #20 #26 |
| Quang Anh | `owner:quang-anh` | Mat3/Node, font, scene types, input/chọn vật thể, World, panel | #6 #7 #33 #9 #24 #25 |
| Hồng Phúc | `owner:hong-phuc` | Palette/ngày đêm, trời, mây, núi/rừng, hồ, nấm/bụi/lá tiền cảnh, thỏ/chim (tuỳ chọn) | #5 #10 #11 #12 #13 #18 #29 |
| Nguyệt | `owner:nguyet` | Raster đường/tròn/elip, cây cổ thụ, nhà nấm, hàng rào/lối đi, hoa/cỏ | #3 #14 #15 #16 #17 |
| Thụ | `owner:thu` | Tô vùng, mask/viền, cầu, cá, bướm (Bézier), đom đóm | #4 #19 #21 #22 #23 |
| Cả nhóm | `owner:all` | SPEC, tài liệu, QA | #1 #27 #28 |

Thứ tự làm và phụ thuộc: xem [issue #1](https://github.com/baoOyster/2D-wonderworld/issues/1) và dòng **Bắt đầu được khi / Merge được khi** trong từng issue.

## Quy trình làm việc

1. Nhánh đặt theo nội dung, không ghi tên người: `feat/<ten-ngan>`. PR vào `main`; issue có chia phần thì PR phần A ghi `Refs #<issue>`, PR cuối ghi `Closes #<issue>`.
2. PR cần 1 người khác review, kèm ảnh/GIF và mô tả thuật toán đã dùng.
3. Không sửa file ngoài vùng của mình (bảng phân vùng ở #1).
4. Chạy `npm run build` và `npm test` trước khi mở PR.
5. Cập nhật `docs/algorithms.md` ngay trong PR của mình.

Kiểm tra nhanh quy tắc "không dùng API vẽ của canvas" trước khi mở PR:

```bash
grep -rnE "ctx\.(arc|ellipse|fill|fillRect|fillText|stroke|strokeText|lineTo|drawImage|bezierCurveTo)" src/scene src/ui
```

## Ghi chú về AI

Ảnh mẫu trong `docs/reference/` được tạo bằng công cụ AI tạo ảnh và chỉ dùng làm tham khảo thiết kế. Bảng màu gợi ý được đo tự động từ các ảnh này. Toàn bộ quá trình vẽ ra pixel do thuật toán của nhóm cài đặt.
