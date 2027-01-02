# Kết quả CONNECT-03

Đo ngày 2026-12-30. Không đăng nhập và không gọi AI ở bất kỳ phép nào. Bản cho máy đọc nằm trong `bang-chung` của bộ bàn giao.

**Kết luận: RC_INTERNAL, SELF_TESTED, CROSS_CHECKED trên Linux.** Không có CLIENT_VERIFIED. TRIAL và PUBLIC vẫn đóng.

## Bản đã đo

| Thứ | Giá trị |
|---|---|
| Chương trình | Lab `b303d156a2ff8147e71427092b07454d4c8dcb23`, CAD `de5f00f595e10316ffdb23b2a177d6b7601e3614`; không đổi so với CONNECT-02 |
| Bộ cài dựng từ commit | `35230713942cc81e5df151e5fdf48564fa9806bc`, cây mã sạch |
| Gói Linux, 75.879.962 byte | SHA-256 `d1fa50d60e1447cc0f2b2648b1273acbc758755823bc43dd9580a003ff1c48ad` |
| Tiện ích `.mcpb`, chưa ký | SHA-256 `e86ba8856d1f042602e179cdb44a7958e40ec35f294bc1e98538bd9a60b5ae02` |
| Tệp cài `.exe` thử dưới Wine, ghép chéo trên Linux, không giao | SHA-256 `3f285f34d9244b729351586b34bb013349e211581e66e86168071c3519c25b82`, `UNSIGNED` |
| ZIP kiểm chéo của agent CAD, 1.658.653 byte | SHA-256 `9b8501387970ffe979d65f87517d6b0dfb30dedcd0de532c8dc83443f070d11b`, đúng mã họ báo |

Các commit sau `35230713` chỉ đổi tài liệu, hồ sơ và phép thử. Chưa tệp nào được ký, nên chưa có mã băm sau ký. Kết quả Windows của CONNECT-02 (lượt 52568526021) thuộc về gói cũ và **không** chuyển sang gói này.

## Kiểm chéo với agent CAD

| Gói | Linux, tài khoản thường | Windows |
|---|---|---|
| CONNECT-02, `536cd610…` | CROSS_CHECKED: 90 ca đạt, bắt buộc 86/86, A01–A10 đạt 10/10 | NOT_RUN |
| CONNECT-03, `d1fa50d6…` | CROSS_CHECKED: 90 ca đạt, bắt buộc 86/86, A01–A10 đạt 10/10 | NOT_RUN |

Lượt tổng kiểm đầy đủ thiếu tham số Playwright nên hai ca trình duyệt T14, T15 của CAD là NOT_RUN (88 ca, 84/84). Chạy lại phần của CAD trên đúng gói này với Playwright thì đủ 90 ca; hai lượt nằm ở hai thư mục.

Phép kiểm của họ tự nêu bốn điều còn chặn: kiểm chéo với ZIP của phía Lab, CLIENT_VERIFIED cho Claude và Codex, Claude Desktop từ Microsoft Store, hai tài khoản Windows trên một máy (C22). Chỉ điều đầu được giải quyết ở đây.

## Tổng kiểm trên gói CONNECT-03, Linux

Chạy bằng tài khoản thường, xong lúc 10:20 UTC. Không ca nào FAIL.

| Kết quả | Ca |
|---|---|
| PASS (19) | `nguoi-dung-thuong`, `goi-ma-bam`, `goi-doc-lap`, `quyen-phan-phoi`, `tien-ich-mo`, `b-ma-bam`, `b-chuan-bi-adapter`, `b-probe`, `b-tien-ich-a01-a10`, `a-trang-chromium`, `a-goi-hong`, `a-khoi-dong`, `a-tien-ich`, `a-lightdock`, `a-noi-trong-studio`, `a-man-studio`, `a-tro-ngai`, `a-bo-cai`, `a-nang-cap` |
| BLOCKED (2) | `chu-ky`, `b-hop-dong` |
| NOT_RUN (5) | `a-codex-that`, `a-claude-code-that`, `a-claude-chat-that`, `a-codex-cli-that`, `a-claude-cli-that` |

Chữ ký BLOCKED vì chưa có chứng thư. `b-hop-dong` BLOCKED vì chương trình dựng ở hai máy khác nhau từng byte; hợp đồng cho phép và phần còn lại hỏi thẳng chương trình trong gói.

## Từng đường nối

Một đường đạt không nói gì về đường khác.

| Đường | Đã chứng minh | Chưa |
|---|---|---|
| Nối thẳng hai mục (Codex, Claude Desktop, Claude Code) | MCP_SMOKE | Ứng dụng thật, đăng nhập |
| `.mcpb` cho tab Chat | MCP_SMOKE | Cài trong ứng dụng thật |
| Plugin Claude | MCP_SMOKE; `claude` 2.1.358 thật: kiểm nghiêm theo khuôn danh mục 0 lỗi 0 cảnh báo, cài, Connected, cập nhật, tắt, bật, gỡ, cài lại | Đăng nhập, Windows, Cowork; PORTAL_VALIDATION_NOT_RUN |
| Plugin Antigravity | MCP_SMOKE qua client thử; `agy` 1.6.6 thật: kiểm nghiêm không cảnh báo, cài, liệt kê, tắt, bật, gỡ, cài lại | `agy` không mở máy chủ khi chưa đăng nhập; ứng dụng Antigravity |
| Plugin Codex, thử nội bộ | `codex` 0.180.0 thật tự mở máy chủ, thấy 39 công cụ, gỡ thì hết | ELIGIBILITY_BLOCKED, không nộp được |

## Bài trình diễn, cùng một lượt chạy

| Bước | Thấy |
|---|---|
| Ngưỡng 40/60, dãy 80, 51, 20, 51, 80 | 0, 0, 1, 1, 0 |
| Dãy 80, 40, 39, 40, 59, 60, 59 | 0, 0, 1, 1, 1, 0, 0 |
| Vỏ 80 xuống 70 mm | Đế và mạch chồng nhau 76,8 mm³, không đạt |
| Trên vỏ 70, dời `mount.x` 14 về 9 mm | Đạt, 0 chỗ vướng; trạng thái đèn không đổi |
| Hoàn tác hai bước | Đúng mã của bản đầu |

Mỗi dãy đi từ firmware qua `lab_verify_trace` tới từng khung CAD. Đây là mô phỏng danh nghĩa, không đo trên mạch thật.

## Cài, nâng cấp, gỡ

| Phép | Môi trường | Kết quả |
|---|---|---|
| Nâng cấp từ gói R11, client thứ hai, quay lại, gỡ | Linux | PASS |
| Cài đè lên CONNECT-02: có lệnh cho plugin, bản vẽ và cấu hình hai ứng dụng nguyên từng byte; ngắt một ứng dụng không hỏng ứng dụng kia; gỡ | Linux | PASS, 4/4 bước |
| 39 phép thử đơn vị, gồm năm phép cần gói thật | Linux | PASS, không bỏ qua ca nào |
| Cổng bận, mở hai lần, cấu hình bị khóa ghi, đường dẫn có dấu, gói hỏng | Linux | PASS |
| Tệp `.exe`: cài im lặng, Path của riêng tài khoản, 39 công cụ, cài lại, từ chối đổi bản khi chưa được nói rõ, gỡ | Wine | PASS, 6/6 bước |
| Ký chương trình khởi động, chương trình gỡ và bộ cài bằng chứng thư dùng một lần | Linux | Quy trình nối đúng; SignTool và dấu thời gian NOT_RUN |
| Cắt hẳn mạng, chỉ còn 127.0.0.1: cài, nối hai ứng dụng, ba dãy LightDock, gỡ | Linux | PASS |
| Windows 10, Windows 11, MSIX, Edge và Chrome lần đầu, SmartScreen | — | NOT_RUN |

## Lỗi tìm ra ở vòng này

| Lỗi | Tìm ra nhờ | Đã sửa |
|---|---|---|
| Antigravity bỏ bốn công cụ, gồm `studio_connection_status`: tên ghép dài 66 ký tự, tối đa 64 | Lệnh `agy` thật; kiểm theo lược đồ không thấy | Mục máy chủ đổi thành `studio`; phép thử giữ giới hạn |
| README và hồ sơ nói LightDock phải được duyệt mới lưu; phép thử đạt nhầm vì gọi sai tham số | Đối chiếu từng ca nộp với máy chủ | Sửa chữ, thay bằng ca tấm khoan bị từ chối thật |
| Gỡ từ gói để lại bộ công cụ nối mà không nói | Phép thử cài đè | Gỡ xóa luôn; gỡ từ chính bộ công cụ thì nói rõ chỗ còn lại |

## Lượt hỏng đã giữ lại

- Buổi kiểm một lần, 09:55 UTC, gói `06461bc4…`: FAIL ở `goi-doc-lap` vì gói dựng khi cây mã còn sửa dở. Đúng việc bộ kiểm phải làm.
- Tổng kiểm 10:06 UTC, gói `ab047187…`: `a-bo-cai`, `a-nang-cap` FAIL vì ổ đĩa của máy thử đầy (`ENOSPC`). Dọn chỗ, chạy lại từ đầu.
- Clip lần đầu dài 95 giây, quá mức 90. Quay lại, không cắt ghép.

## Chưa làm được ở đây

Windows CI của nhánh này chưa chạy vì chưa có phép push. Các trang chỉ đọc được nội dung công khai; câu hỏi trong đơn quan tâm của Google chưa biết vì trang đơn không mở được.
