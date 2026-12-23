# Hardware Studio AI: tiến độ

Phạm vi: Mạch Lab (`apps/machlab`), tín hiệu đèn cho CAD3D và MCP. Cập nhật 23/12/2026. Chỉ ghi "đạt" khi có lệnh chạy lại được.

| Mốc | Nhánh | PR | Trạng thái |
|---|---|---|---|
| Lát cắt dọc đầu tiên, QC vòng 1 | `claude/great-turing-bk45cm` | [PR 1](https://github.com/vansyson1308/labwired-core/pull/1) | Đạt, CI xanh, chờ người gộp |
| A. Hỏi lại khi mơ hồ, báo giới hạn thời gian | `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | Đạt trên máy, CI xem thẻ Checks |
| B. Xuất tín hiệu PB5 | `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | Đạt trên máy, CI xem thẻ Checks |
| C. MCP qua STDIO | `claude/machlab-mcp` | PR nháp nhắm vào nhánh A và B | Đạt trên máy, CI xem thẻ Checks |
| Thử hai MCP với nhau | `claude/machlab-mcp` | cùng PR với C | Kịch bản xong. CAD3D thật: `skipped` |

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

## Nối hai repo

Kết quả thật ngày 23/12/2026, chạy với `cad3d-mcp` dựng từ `cad3d` nhánh `claude/cad3d-mcp-plate-studio`, commit `db9f72d`: **`skipped`**, lí do "cad_capabilities chưa khai hsa.light-trace". Hai máy chủ cùng kết nối; `lab_run_light` và `lab_export_trace` đạt. Tài liệu bên CAD ghi phần light-trace chưa bắt đầu.

Khi CAD có công cụ nhập, điền `cad.steps` trong cấu hình rồi chạy lại:

```bash
cd apps/machlab/mcp && npm run integration -- --config cau-hinh.json --report bao-cao.json
```

## Chưa có bằng chứng

- Bo Arduino Nano thật, người dùng thật, Firefox và Safari.
- Phía CAD3D: chưa nhập tệp thật nào.
- Codex nối vào MCP; Claude Code hoặc Codex trên Windows; trợ lý tự gọi công cụ.
