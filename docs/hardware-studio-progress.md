# Hardware Studio AI: tiến độ

Phạm vi: Mạch Lab (`apps/machlab`), tín hiệu đèn cho CAD3D và MCP. Cập nhật 23/12/2026. Chỉ ghi "đạt" khi có lệnh chạy lại được.

| Mốc | Nhánh | PR | Trạng thái |
|---|---|---|---|
| Lát cắt dọc đầu tiên, QC vòng 1 | `claude/great-turing-bk45cm` | [PR 1](https://github.com/vansyson1308/labwired-core/pull/1) | Đạt, CI xanh, chờ người gộp |
| A. Hỏi lại khi mơ hồ, báo giới hạn thời gian | `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | Đạt trên máy, CI xem thẻ Checks |
| B. Xuất tín hiệu PB5 | `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | Đạt trên máy, CI xem thẻ Checks |
| C. MCP qua STDIO | `claude/machlab-mcp` | [PR 3](https://github.com/vansyson1308/labwired-core/pull/3) | Đạt, CI xem thẻ Checks |
| D. Hai MCP thật với nhau | `claude/machlab-mcp` | [PR 3](https://github.com/vansyson1308/labwired-core/pull/3) | **Đạt với CAD3D thật**, Linux; CI xem thẻ Checks |
| E. MORPH ONE, một chữ số bảy đoạn | `claude/machlab-morph-one` | PR nháp nhắm vào nhánh C và D | Mạch Lab đạt. CAD3D: `skipped`, chưa có công cụ |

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
- Với CAD3D `17d37d3f` và `8967f047`, `npm run integration:digit` trả `skipped` và thoát mã 1: CAD chưa có `cad_create_digit`, `cad_import_segment_trace`, `cad_digit_frame`.

## Chưa có bằng chứng

- Bo Arduino Nano thật, người dùng thật, Firefox và Safari.
- Vỏ LightDock gia công thật; ánh sáng thật qua cửa sổ nắp. Ảnh CAD chỉ tô màu đèn theo tín hiệu.
- Chữ số MORPH ONE trên CAD, và kiểm từng đoạn bằng điểm ảnh.
- Codex nối vào MCP; Claude Code hoặc Codex trên Windows; trợ lý tự gọi công cụ.
