# Ma trận kết quả

Chạy ngày 2026-12-29, bản `0.1.0-f8b01ab4-80f0cbc4`, Linux x64, từ ZIP đã giải nén, bằng Node 22.24.0 trong gói. Số liệu máy đọc được nằm ở `ket-qua/ket-qua.json` của bộ bàn giao. Không đăng nhập và không gọi AI ở bất kỳ phép nào.

Lệnh chạy lại cả bộ: `node apps/connect/test/nghiem-thu.mjs --goi GÓI --tien-ich THƯ_MỤC_mcpb --out THƯ_MỤC_MỚI`.

## Đã chạy trên Linux

| Phép thử | Mức | Kết quả | Nội dung |
|---|---|---|---|
| `goi-hong` | INSTALLED | PASS | Bảy gói hỏng và một gói ký bằng khóa khác bị từ chối, không để lại bản cài |
| `bo-cai` | CONFIGURED, rồi MCP_SMOKE ở bước kiểm | PASS | Cài, cài lại, nối, kiểm, ngắt, đổi bản, quay lại, gỡ; bản vẽ nguyên từng byte |
| `tien-ich` | MCP_SMOKE | PASS | 25 công cụ CAD, 13 công cụ Mạch Lab, giống hệt khi nối thẳng; gọi cùng lúc, hủy, một máy chủ chết |
| `lightdock` | MCP_SMOKE | PASS | Bài dưới đây, qua tiện ích và qua hai mục trong `config.toml` |
| `trang-chromium` | Trang | PASS | 40 màn, 26 liên kết giải mã đúng từng ký tự, bàn phím, 320 điểm, tắt JavaScript |
| `man-studio` | Trang | PASS với bản dựng thử từ `d4a14caa`; BLOCKED với gói đã ghim | Cặp R11 đóng băng chưa có màn Kết nối mới |
| Dựng gói từ cặp đã ghim | Công thức | PASS | 3 phút 40 giây ở lần dựng thử từ `d4a14caa`, với engine và bộ dịch Rust đã có sẵn; lần cho cặp ghim dùng lại phần đã dịch |
| `Cai-dat.cmd` bằng wine | | BLOCKED | wine tự hỏng trong môi trường này, chưa chạy tới tệp |

### LightDock

| Dãy | LED | Ghi chú |
|---|---|---|
| 80, 51, 20, 51, 80 | 0, 0, 1, 1, 0 | 51 lần đầu tắt, lần sau sáng: đúng độ trễ của mạch |
| 80, 40, 39, 40, 59, 60, 59 | 0, 0, 1, 1, 1, 0, 0 | **Khác prompt** |

Prompt ghi dãy thứ hai cho ra `[0,0,1,1,1,0]`: bảy mẫu mà chỉ sáu kết quả. Firmware thật trả bảy kết quả; sáu kết quả đầu trùng với prompt, kết quả cuối là 0 vì mẫu 59 không xuống dưới ngưỡng bật. Phép thử so với bảy kết quả này.

Ca hỏng cố ý: sửa một mẫu trong lần chạy thì bị bắt là lần chạy đã đổi. Câu kiểm chỉ đọc không làm đổi mã băm của kho.

## Đo từng đường

Đo được ở đây là phần trên trang và phần của bộ cài. Thời gian từ chọn client tới công cụ đầu tiên cần ứng dụng thật nên **chưa có số**.

| Đường | Bấm trên trang tới lúc rời trang | Dán | Lần duyệt trong ứng dụng | Tới công cụ đầu |
|---|---|---|---|---|
| Codex trên Windows | 2 | 0 nếu liên kết mở được, 1 nếu sao chép | NOT_RUN | NOT_RUN |
| Claude Desktop, tab Code | 3 | 1 | NOT_RUN | NOT_RUN |
| Claude Desktop, tab Chat | Phải cài Studio và thêm tiện ích trước | 1 cho câu kiểm | NOT_RUN | NOT_RUN |

Bộ cài trên Linux: cài lần đầu 8,7 giây, cài lại 1,4 giây, nối Codex 0,9 giây, kiểm Codex 1,6 giây, nối Claude Desktop 0,9 giây, kiểm 1,6 giây, nối Claude Code 2,2 giây. Một lần đo, không phải số của máy Windows.

## Ma trận Windows

| Ca trong hợp đồng | Đã thử tương đương ở Linux | Windows 10 | Windows 11 |
|---|---|---|---|
| Máy sạch, không Git, Node, Rust, CLI | Hồ sơ mới, không có `codex` | NOT_RUN | NOT_RUN |
| Đã có Personal cùng cặp | PASS | NOT_RUN | NOT_RUN |
| Đã có Personal khác cặp | PASS: đổi bản phải xin | NOT_RUN | NOT_RUN |
| Hai client cùng nối | PASS | NOT_RUN | NOT_RUN |
| Claude Desktop MSIX | Không có tương đương | NOT_RUN | NOT_RUN |
| Đường dẫn có dấu và dấu cách | PASS | NOT_RUN | NOT_RUN |
| Hồ sơ dữ liệu đổi chỗ | Phép thử mô đun, chưa thử qua cả bộ cài | NOT_RUN | NOT_RUN |
| Cấu hình xung đột | PASS: dừng, không ghi | NOT_RUN | NOT_RUN |
| Gói thiếu tệp hoặc sai mã băm | PASS | NOT_RUN | NOT_RUN |
| Mạng đứt giữa lúc tải | Tải do người dùng hoặc trợ lý làm; gói cụt bị từ chối | NOT_RUN | NOT_RUN |
| Quản trị viên cấm, thiếu quyền | Không giả lập | NOT_RUN | NOT_RUN |
| Kho đang mở ở bản cũ | PASS: chặn quay lại, bảo đóng client | NOT_RUN | NOT_RUN |
| Ngoại tuyến sau khi cài | PASS: cài và chạy trọn bài LightDock khi máy không có mạng nào ngoài `127.0.0.1` | NOT_RUN | NOT_RUN |
| Quay lại bản trước | PASS | NOT_RUN | NOT_RUN |
| Edge và Chrome, liên kết bị chặn, chờ Enter | Chromium: chỉ phần trên trang | NOT_RUN | NOT_RUN |
| CLIENT_VERIFIED, mọi client | | NOT_RUN | NOT_RUN |

`KIEM-TREN-WINDOWS.md` có đủ bước để điền. Workflow `connect-01.yml` sẽ điền phần máy tự làm trên Windows Server 2025 khi được phép push; Windows Server không thay cho Windows 10 và 11.

## CAD

Ngày 2026-12-29 agent CAD nhắn rằng vẫn dùng commit `80f0cbc41947a3d4a204a39887176e4aa74f66c0`, không đổi chương trình, và gói `connect-handoff-v1.zip` (SHA-256 `db535210cbd10976b30100a1df8d32b29d92aebf62a36f592df1d050453a3250`) đã gửi chủ dự án. **Phía Lab chưa nhận được gói đó**, nên kết quả trên vẫn là A tự kiểm. Agent CAD cũng báo dãy LightDock thứ hai ra `[0,0,1,1,1,0,0]`.

Một điểm agent CAD nêu đã được dựng lại ở đây bằng chương trình thật (`test/kho-trung-duong-dan.test.mjs`): hai kho khác nhau ở cùng đường dẫn trả cùng `dataFolder` và cùng `workspace.id`, chỉ khác `workbench.url`. Trang, Studio và hướng dẫn vì vậy bảo so cả địa chỉ. Chưa thử với MSIX thật.

Khi có gói, chạy:

```bash
node apps/connect/kiem-b.mjs ĐƯỜNG_DẪN/connect-handoff/v1 --goi GÓI_ĐÃ_GIẢI_NÉN --cad CLONE_CAD3D
```

Thoát 0 là khớp hết, 1 là có mục sai, 3 là còn mục chưa đủ để kết luận.

## Giới hạn

Không có Windows, tài khoản AI hay chứng thư trong môi trường này. Mọi kết quả đèn là mô phỏng firmware, không phải đo trên mạch thật.
