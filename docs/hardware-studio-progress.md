# Hardware Studio AI: tiến độ

Phạm vi: Mạch Lab (`apps/machlab`), tín hiệu đèn cho CAD3D và MCP. Cập nhật 24/12/2026. Chỉ ghi "đạt" khi có lệnh chạy lại được.

| Mốc | Nhánh | PR | Trạng thái |
|---|---|---|---|
| Lát cắt dọc đầu tiên, QC vòng 1 | `claude/great-turing-bk45cm` | [PR 1](https://github.com/vansyson1308/labwired-core/pull/1) | Đạt, CI xanh, chờ người gộp |
| A. Hỏi lại khi mơ hồ, báo giới hạn thời gian | `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | Đạt trên máy, CI xem thẻ Checks |
| B. Xuất tín hiệu PB5 | `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | Đạt trên máy, CI xem thẻ Checks |
| C. MCP qua STDIO | `claude/machlab-mcp` | [PR 3](https://github.com/vansyson1308/labwired-core/pull/3) | Đạt, CI xem thẻ Checks |
| D. Hai MCP thật với nhau | `claude/machlab-mcp` | [PR 3](https://github.com/vansyson1308/labwired-core/pull/3) | **Đạt với CAD3D thật**, Linux; CI xem thẻ Checks |
| E. MORPH ONE, một chữ số bảy đoạn | `claude/machlab-morph-one` | [PR 4](https://github.com/vansyson1308/labwired-core/pull/4), nháp | Đạt với CAD3D thật `162f58f4`; CI xem thẻ Checks |
| F. Bản xem thử Windows x64 | `claude/hardware-studio-demo`, từ nhánh E | Chưa mở PR, theo đặc tả vòng 5 | Đạt trên Linux; kết quả Windows xem workflow `hardware-studio-demo` |

PR của A và B nhắm vào nhánh của PR 1; PR của C và D nhắm vào nhánh A và B; PR của E nhắm vào nhánh C và D. Thứ tự gộp: A/B, C/D, E, sau PR 1. Không gộp tự động.

## A. Trải nghiệm giáo viên

| Câu | Trước (`ccbe880d`) | Sau |
|---|---|---|
| Công nghệ 8 đèn tự bật khi trời tối | Lớp trống, không báo, dựng được | Hỏi "lớp 8 hay 8 đèn?", chặn tới khi trả lời |
| Lớp 8 đèn tự bật khi trời tối sau 5 giây | Không báo, dựng được | Báo chưa mô phỏng thời gian, chặn tới khi xác nhận |
| lớp 8 máy bơm chạy khi đất khô | Lớp trống, không báo | Lớp 8 |
| lớp 7 lắp 8 đèn | Không báo | Báo bài chỉ có một thiết bị |

Hai dòng cuối là lỗi cùng loại, tìm thấy khi sửa.

```bash
cd apps/machlab && node --test test/pham-vi.test.mjs test/interpret.test.mjs
```

```bash
cd apps/machlab && node --test browser-test/pham-vi.test.mjs
```

## B. Tín hiệu PB5

```bash
cd apps/machlab && npm run export:light-trace
```

```bash
cd apps/machlab && node --test test/light-trace.test.mjs browser-test/tin-hieu.test.mjs
```

- Tệp trình duyệt lưu giống từng byte với tệp dòng lệnh.
- Đổi bất kỳ đầu ra nào trong 11 mẫu, lệnh kiểm đều chỉ đúng mẫu bị đổi.
- Hợp đồng: [`apps/machlab/tests/contracts/light-trace-v1`](https://github.com/vansyson1308/labwired-core/tree/claude/machlab-light-trace/apps/machlab/tests/contracts/light-trace-v1).

## C. MCP

```bash
cd apps/machlab/mcp && npm ci && npm test
```

- Sáu công cụ `lab_*`. Kết quả và mã băm giống dòng lệnh, kiểm bằng client viết tay qua tiến trình thật.
- Đã thử thêm: SDK MCP của Python 2.3.0 gọi được công cụ; Claude Code 2.1.357 báo Connected. Codex 0.180.0 mới nhận cấu hình.
- Lí do không dùng `@labwired/mcp`: [`apps/machlab/mcp/README.md`](https://github.com/vansyson1308/labwired-core/blob/claude/machlab-mcp/apps/machlab/mcp/README.md).

## D. Hai MCP thật

Hai tiến trình STDIO trong cùng một lần: `server.mjs` của repo này và `cad3d-mcp` dựng bằng cargo từ checkout của `cad3d`. Đèn đọc từ `led.on` của `cad_light_frame`, 11 mẫu × 2 cấu hình.

| Ngày | LabWired | CAD3D | Phép kiểm | Kết quả |
|---|---|---|---|---|
| 23/12/2026 | `7b3390f5` | `db9f72d` | Kịch bản cũ | `skipped`: `cad_capabilities` chưa khai `hsa.light-trace` |
| 23/12/2026 | `e56552c5` | `17d37d3f` | `lightdock-qc.mjs` của QC, nguyên bản | `passed`, 22 khung |
| 23/12/2026 | `f7dc6979` | `17d37d3f` | `two-servers.mjs --require-real` và `lightdock-qc.mjs` | `passed`, 22 khung, 10 ảnh, 44 ca bị từ chối |
| 23/12/2026 | `e4c4eb3e` | `17d37d3f` | Như trên, CI [Linux và Windows](https://github.com/vansyson1308/labwired-core/actions/runs/51372579204) | `passed` cả hai hệ |
| 23/12/2026 | `e4c4eb3e` | `8967f047` | Như trên, và `labwired.mjs` của repo CAD3D; Linux, chạy trên máy | `passed` cả ba phép kiểm |
| 24/12/2026 | `f8b7b280` | `162f58f4` | Như trên; Linux, chạy trên máy | `passed` cả ba phép kiểm |

| Mẫu | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Mức sáng | 80 | 49 | 51 | 48 | 52 | 20 | **51** | 49 | 52 | 48 | 80 |
| LED ở CAD, 50/50 | 0 | 1 | 0 | 1 | 0 | 1 | **0** | 1 | 0 | 1 | 0 |
| LED ở CAD, 40/60 | 0 | 0 | 0 | 0 | 0 | 1 | **1** | 1 | 1 | 1 | 0 |

```bash
cd apps/machlab/mcp && npm run integration:real -- --cad-checkout /duong/dan/cad3d --out out/hai-mcp
```

Lỗi đã sửa trong vòng này:

- **Đạt giả.** Kịch bản cũ tìm `outputs` ở bất kỳ đâu trong câu trả lời, nên CAD chỉ cần dội lại tệp nhập là đạt. Nay một máy chủ như vậy bị `failed`.
- **Hai bên đọc khác nhau.** Mạch Lab nhận `80.0`, `8e1`, `-0`, khóa lặp và BOM; CAD3D từ chối. Nay cùng từ chối. Hợp đồng v1 không đổi.
- Kịch bản cũ chuyển nguyên `process.env` cho hai tiến trình. Nay chỉ chuyển biến hệ thống cần thiết.

CAD nhận tệp bị sửa nếu SHA cũng được tính lại, vì tệp đó nguyên vẹn. Chỉ `lab_verify_trace` phát hiện, do chạy lại firmware.

## E. MORPH ONE, một chữ số bảy đoạn

Thử nghiệm, ngoài danh mục bài học và ngoài bản web. Chi tiết: [`apps/machlab/morph-one`](../apps/machlab/morph-one/README.md). Hợp đồng: [`segment-trace-v1`](../apps/machlab/tests/contracts/segment-trace-v1/README.md).

```bash
cd apps/machlab && npm run export:segment-trace && node --test test/segment-trace.test.mjs
```

- Firmware thật cho đúng vector của đặc tả: `63 6 91 79 102 109 125 7 127 111 63`. Thêm chuỗi ngược, hai số 8 liền nhau và mọi cặp chữ số.
- Bảy đoạn nằm trên hai cổng, nên đoạn g đổi muộn một chu kỳ. Mạch Lab chỉ chụp sau khi firmware xác nhận.
- Đảo từng đoạn trong firmware: tín hiệu ghi đúng cái sai, chứng tỏ mã JavaScript không thay mức chân bằng bảng.
- Engine hỗ trợ đủ `PD2`..`PD7` và `PB0`; không cần đổi chân trong hợp đồng.

| Ngày | LabWired | CAD3D | Phép kiểm | Kết quả |
|---|---|---|---|---|
| 23/12/2026 | `e4c4eb3e` | `17d37d3f`, `8967f047` | `npm run integration:digit` | `skipped`: CAD chưa có `cad_create_digit`, `cad_import_segment_trace`, `cad_digit_frame` |
| 24/12/2026 | `f8b7b280` | `162f58f4` | `npm run integration:digit`, bản cũ, chưa đọc điểm ảnh | `passed`, 26 khung |
| 24/12/2026 | `f8b7b280` | `162f58f4` | `morph.mjs` của CAD3D, rồi `verify_morph.py --full` | `passed`: 26 ảnh MCP và 26 ảnh trang, 52/52 mã băm ảnh đúng |

Kịch bản sau các lần trên: đọc từng thanh bằng điểm ảnh, thêm chuỗi `8 0 8 6 1 9`, sửa một bit ở mẫu 7 với SHA tính lại, và 77 tệp trái hợp đồng (45 của CAD3D, 32 của Mạch Lab). Kết quả ở commit mới xem mô tả của PR 4, vì tệp này không thể ghi SHA của chính nó.

Mã SHA-256 của tín hiệu do CAD3D lưu khác tín hiệu do CI của Mạch Lab tạo, vì `engineSha256` ghi trong tệp khác nhau: hai bản dựng WebAssembly không giống nhau từng byte. `digits` và `masks` giống nhau. Không sửa tệp nào cho khớp.

## F. Bản xem thử Windows x64

Một ZIP: giải nén, bấm đúp, gõ dãy số, xem bảy thanh lật theo firmware. Chi tiết: [`apps/hardware-demo`](../apps/hardware-demo/README.md).

Kết quả chạy trên Linux ngày 24/12/2026, mã nguồn trên nền `4903caa9`, CAD3D `162f58f4`:

| Phép kiểm | Kết quả |
|---|---|
| `npm test` trong `apps/hardware-demo` | 36/36, gồm 100 cặp chữ số bằng firmware thật và khung bị xé giữa hai cổng |
| `e2e/driver.mjs` trên gói dựng bằng `package/build.mjs`, thư mục có dấu và khoảng trắng | Đạt: 32 mẫu chữ số và 22 khung đèn, đều đọc bằng điểm ảnh; tệp sửa mẫu 7; mất CAD3D; tắt ngang; mở hai lần; thiếu và sai ELF |

Thời gian máy tính ở lần đó, mili giây, không phải thời gian vật lý:

| Bước | p50 | p95 |
|---|---|---|
| Mở tới khi sẵn sàng (3 lần) | 1.045 | 1.353 |
| Firmware chữ số (5 lần) | 22 | 423 |
| Chạy lại để kiểm (5 lần) | 10 | 23 |
| Một khung chữ số có ảnh (38 khung) | 323 | 355 |
| Một khung đèn có ảnh (22 khung) | 372 | 414 |

Với 3 hoặc 5 lần đo, p95 chính là lần chậm nhất.

Bản Linux chỉ dùng để thử kịch bản, không chứng minh gói Windows. Bằng chứng Windows là lượt chạy của workflow, vì tệp này không thể ghi SHA của chính nó.

Engine WebAssembly có 1.484 byte trích từ boot ROM của ESP32. Bản xem thử không dùng đoạn đó, nhưng phải giải quyết quyền phân phối trước khi phát hành công khai: [`CAN-XEM-LAI.txt`](../apps/hardware-demo/package/CAN-XEM-LAI.txt).

## Chưa có bằng chứng

- Bo Arduino Nano thật, người dùng thật, Firefox và Safari.
- Vỏ LightDock gia công thật; ánh sáng thật qua cửa sổ nắp. Ảnh CAD chỉ tô màu đèn theo tín hiệu.
- Cơ cấu MORPH ONE thật: động cơ, trục, lực, thời gian lật. CAD chỉ xoay bảy khối theo mặt nạ.
- Codex nối vào MCP; Claude Code hoặc Codex trên Windows; trợ lý tự gọi công cụ.
