# Điều kiện để đưa cho người khác

Kiểm ngày 2026-12-29, cặp ghim trong `release.json`.

Bản **Personal** là chủ máy tự dựng trên máy mình; nó không qua cổng nào. Đưa một gói dựng sẵn cho người khác là việc khác: phải qua cổng TRIAL (dùng thử có người biết) hoặc PUBLIC, đọc bằng `node apps/hardware-demo/package/gate.mjs`. Hiện cả hai cổng đều BLOCKED; CONNECT-02 và CONNECT-03 không đổi điều đó.

## Bảng điều kiện

| Điều kiện | Mức | Ai giữ | Đã làm gì | Bằng chứng còn thiếu |
|---|---|---|---|---|
| Đối chiếu tĩnh, Defender, thử Windows Server, hợp đồng CAD3D | TRIAL | A | Không đổi. Bốn mục PASS đang khai là của ZIP `296c0c21…`, dựng từ cặp cũ hơn | Phải chạy lại trên đúng gói CONNECT-02 |
| Tải bằng Chrome trên Windows 10 và 11 | TRIAL | Chủ dự án | Chuẩn bị bộ thử ngoại tuyến | Máy thật, theo `docs/round7-chrome-checklist.md` |
| Người duyệt đúng tệp ZIP | TRIAL | Chủ dự án | Không làm thay | `approval` trong `phan-phoi.json` |
| Chữ ký số | PUBLIC | Chủ dự án | Có đường ký Authenticode cho .exe và Ed25519 cho gói; cả hai mặc định tắt | Danh tính nhà phát hành và chứng thư ký mã |
| Giấy phép | PUBLIC | Chủ dự án, cần người có thẩm quyền xem | Danh sách giấy phép đi trong gói; bảng quyền sinh thẳng từ gói bằng `phat-hanh/quyen.mjs`, tệp không rõ nguồn là lỗi | Người xem lại; `CAN-XEM-LAI.txt` không phải ý kiến pháp lý |
| Claude và Codex đã đăng nhập làm trọn bài | PUBLIC | Người có tài khoản | Bài thử và câu nhắc cố định | `KIEM-TREN-WINDOWS.md` chưa ai chạy |
| Trang HTTPS và nơi để gói | PUBLIC | Chủ dự án | Trang dựng sẵn; bản công khai tự từ chối khi thiếu | Tên miền, nơi lưu gói, sự cho phép đăng |

## Tài sản và quyền phân phối

| Tài sản | Tình trạng |
|---|---|
| Artifact `cach-ly-chua-duyet` của CI và ZIP vòng 6, 7 | Cách ly. Không dùng ở bất kỳ bước nào. Vì vậy vòng này **không có gói Windows dựng sẵn**, chỉ có công thức dựng |
| ROM trong engine | Engine dịch với `--no-default-features`, không có đoạn boot ROM của ESP32; bước dựng engine dò lại tệp `.wasm` và dừng nếu còn thấy |
| Firmware `.elf` trong gói | Tự viết, dịch từ mã C đi kèm; dùng avr-libc, giấy phép có trong gói |
| Node.js 22.24.0 | Tệp chính thức, so SHA-256 trước khi dùng, giữ nguyên chữ ký của OpenJS |
| smol-toml 1.9.1 (bộ cài đọc `config.toml`) | BSD-3-Clause, giấy phép và nguồn nằm cạnh mã |
| Phông chữ, hình ảnh | Không có phông chữ nào trong gói; hình đều do dự án tự tạo |
| Phụ thuộc bắc cầu của Rust và npm | Liệt kê khi đóng gói; `CAN-XEM-LAI.txt` ghi không còn crate nào thiếu nguyên văn |

## Người ngoài có lấy được nguồn không

Hai repo đang `public`. Các địa chỉ sau trả 200 khi lệnh thử không gửi tài khoản nào: hai commit đã ghim qua `raw.githubusercontent.com`, bộ cài rustup đã ghim, ZIP Node 22.24.0, npm và crates.io. Phép thử đi qua proxy của môi trường này, nơi có thể tự gắn quyền GitHub, nên cần thử lại một lần từ mạng nhà, cửa sổ ẩn danh. Đường dựng từ mã nguồn không dùng artifact CI, đường dẫn máy phát triển hay khóa của người bảo trì.

## Môi trường của từng ứng dụng

| Nơi chạy | Thấy ứng dụng Windows không | R1 |
|---|---|---|
| Codex trên Windows, Local | Có. Lệnh chạy trong sandbox: cài cần mạng và cần ghi vào `%LOCALAPPDATA%`, nên người dùng phải duyệt | Chọn |
| Codex trong WSL | Không cùng hồ sơ, cấu hình nằm ở Linux | Không hỗ trợ, trang chỉ cách chuyển sang Local |
| Codex Cloud | Không | Không hỗ trợ |
| Claude Desktop, tab Code, Local | Có. Nạp MCP từ `claude_desktop_config.json`, `~/.claude.json` và `.mcp.json` | Chọn |
| Claude Desktop, tab Chat | Có, qua tiện ích hoặc `claude_desktop_config.json`. Không có dòng lệnh để cài | Chọn, phải cài Studio trước |
| Claude Desktop bản `.msix` | Chương trình chạy từ bên trong gói mà tạo thư mục gốc mới trong AppData thì Windows giấu thư mục đó khỏi chương trình khác | Bộ cài nhận ra, dừng, bảo người dùng tự mở `Cai-dat.cmd` từ File Explorer |

## Ký số, khi chủ dự án có danh tính

1. Lấy chứng thư ký mã từ một nhà cung cấp được tin cậy, đứng tên đúng người hoặc tổ chức phát hành. Khóa ở lại trong thiết bị hoặc dịch vụ của người ký, không đưa vào repo hay CI.
2. Ký `cad3d-mcp.exe`, `plate-studio.exe`, `hardware-ai-studio-mcp.exe`, rồi chương trình gỡ và tệp cài, đúng thứ tự trong `../phat-hanh/KY-SO.md`. Không ký đè `node.exe`.
3. Ký bản mô tả gói bằng `node apps/connect/installer/dung.mjs --out … --key KHÓA.pem`. Lệnh in ra mã khóa. **Công bố mã khóa ở một nơi khác với nơi tải gói**: mã SHA-256 đặt cạnh gói trên cùng trang không phải là chữ ký.
4. Ký `Hardware-AI-Studio.mcpb` bằng `mcpb sign` với chứng thư đó, rồi `mcpb verify`.
5. Ghi `signature: { "verified": true, "subject": "…" }` vào `release.json` chỉ sau khi kiểm chữ ký trên một máy khác.

Bộ cài từ chối gói không chữ ký ở mọi kênh trừ `internal-qa`, và từ chối gói ký bằng khóa khác khi được cho biết mã khóa.

## Trước khi đưa dùng thử

- [x] Chủ dự án cho phép push hai nhánh CONNECT để chạy CI Windows
- [x] Kiểm chéo với ZIP của agent CAD trên gói Linux; Windows chưa chạy
- [ ] Dựng gói bằng công thức trên Windows, ghi `da-dung.json`
- [ ] Defender và đối chiếu tĩnh trên đúng ZIP đó
- [ ] `KIEM-TREN-WINDOWS.md` chạy xong trên Windows 10 và 11, có Chrome và Edge
- [ ] Người duyệt ghi `approval` cho đúng mã SHA-256
- [ ] Gửi mã SHA-256 cho người dùng thử qua kênh khác với nơi gửi gói

## Trước khi công khai

- [ ] Mọi mục ở trên
- [ ] Chữ ký số cho .exe, gói và tiện ích
- [ ] Người có thẩm quyền xem giấy phép
- [ ] CLIENT_VERIFIED cho từng client còn hiện trên trang; client chưa đạt thì bỏ khỏi trang
- [ ] Tên miền HTTPS thật, nơi lưu gói cố định theo mã bản
- [ ] `node apps/connect/site/dung.mjs --cong-khai --goc https://…` thoát 0
- [ ] Danh mục của Anthropic không còn nhận `.mcpb`; plugin đã có dạng nháp, xem `CONNECT-03.md`. Ứng dụng hiện **chưa** có mặt ở danh mục nào
