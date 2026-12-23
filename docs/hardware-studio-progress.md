# Hardware Studio AI: tiến độ

Phạm vi: Mạch Lab (`apps/machlab`), tín hiệu đèn cho CAD3D và MCP. Cập nhật 23/12/2026. Chỉ ghi "đạt" khi có lệnh chạy lại được.

| Mốc | Nhánh | PR | Trạng thái |
|---|---|---|---|
| Lát cắt dọc đầu tiên, QC vòng 1 | `claude/great-turing-bk45cm` | [PR 1](https://github.com/vansyson1308/labwired-core/pull/1) | Đạt, CI xanh, chờ người gộp |
| A. Hỏi lại khi mơ hồ, báo giới hạn thời gian | `claude/machlab-light-trace` | xem dưới | Đạt trên máy |
| B. Xuất tín hiệu PB5 | `claude/machlab-light-trace` | xem dưới | Đạt trên máy |
| C. MCP qua STDIO | `claude/machlab-mcp` | chưa mở | Đang làm |
| Thử hai MCP với nhau | | | Chưa làm |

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

## Chưa có bằng chứng

- Bo Arduino Nano thật, người dùng thật, Firefox và Safari.
- Phía CAD3D: chưa nhập tệp thật nào.
