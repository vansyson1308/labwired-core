# Hardware Studio AI: tiến độ

Phạm vi: Mạch Lab (`apps/machlab`), tín hiệu đèn cho CAD3D và MCP. Cập nhật 23/12/2026. Chỉ ghi "đạt" khi có lệnh chạy lại được.

| Mốc | Nhánh | PR | Trạng thái |
|---|---|---|---|
| Lát cắt dọc đầu tiên, QC vòng 1 | `claude/great-turing-bk45cm` | [PR 1](https://github.com/vansyson1308/labwired-core/pull/1) | Đạt, CI xanh, chờ người gộp |
| A. Hỏi lại khi mơ hồ, báo giới hạn thời gian | `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | Đạt trên máy, CI xem thẻ Checks |
| B. Xuất tín hiệu PB5 | `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | Đạt trên máy, CI xem thẻ Checks |
| C. MCP qua STDIO | `claude/machlab-mcp` | [PR 3](https://github.com/vansyson1308/labwired-core/pull/3) | Đạt, CI xem thẻ Checks |
| D. Hai MCP thật với nhau | `claude/machlab-mcp` | [PR 3](https://github.com/vansyson1308/labwired-core/pull/3) | **Đạt với CAD3D thật**, Linux; CI xem thẻ Checks |

PR của A và B nhắm vào nhánh của PR 1; PR của C nhắm vào nhánh A và B. Không gộp tự động.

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

## Chưa có bằng chứng

- Bo Arduino Nano thật, người dùng thật, Firefox và Safari.
- Vỏ LightDock gia công thật; ánh sáng thật qua cửa sổ nắp. Ảnh CAD chỉ tô màu đèn theo tín hiệu.
- Codex nối vào MCP; Claude Code hoặc Codex trên Windows; trợ lý tự gọi công cụ.
