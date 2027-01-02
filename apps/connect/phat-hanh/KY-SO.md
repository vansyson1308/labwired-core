# Ký và kiểm chữ ký

Trạng thái hiện tại: **SIGNING_BLOCKED**. Chưa có danh tính nhà phát hành và chứng thư ký mã, nên chưa tệp nào của dự án được ký và đường ký dưới đây chưa chạy với chứng thư thật. Gói nội bộ không ký luôn được ghi riêng là `UNSIGNED`, kênh `internal-qa`.

## Hai đường dựng, không trộn

| | `ban-qa.mjs` | `ban-phat-hanh.mjs` |
|---|---|---|
| Ra gì | Bản nội bộ, tên tệp cài có `UNSIGNED`, `ban.json` ghi `distribute: false` | Bản đã ký, tên không có `UNSIGNED` |
| Nhận cấu hình ký | Không | Bắt buộc |
| Thiếu chứng thư, SignTool, tên nhà phát hành, hoặc kênh còn `internal-qa` | Không liên quan | Dừng **trước khi dựng**, `SIGNING_BLOCKED`, mã 3, không để lại tệp nào |
| Kiểm | Bảng thành phần | SignTool từng tệp trong gói, chương trình gỡ và tệp cài: đúng người ký, có dấu thời gian, chuỗi tin cậy `/pa` |

```powershell
node apps\connect\phat-hanh\ban-phat-hanh.mjs dung --out D:\ra --ky-exe D:\rieng\ky.json --nha-phat-hanh "Tên trên chứng thư"
```

Sau khi chủ dự án tải tệp lên và tải lại về một thư mục trống:

```powershell
node apps\connect\phat-hanh\ban-phat-hanh.mjs kiem-lai --goc D:\ra --tai D:\tai-ve --nha-phat-hanh "Tên trên chứng thư"
```

Tên nhà phát hành là tên trong chứng thư, do bên cấp xác minh. Tên hiển thị trong hồ sơ hay chữ ký cuối thư không thay được tên này. Chọn cách ký: [docs/KENH-GO-NOGO.md](../docs/KENH-GO-NOGO.md).

Phần dưới là từng bước mà đường phát hành gọi, để chạy riêng khi cần.

## Cần gì

- Chứng thư ký mã đứng tên người hoặc tổ chức phát hành, khóa nằm trong thiết bị hoặc dịch vụ của người ký. Không đưa khóa vào repo hay CI.
- Windows SDK (có `signtool.exe`), Git, Node 22.24.0.
- Một tệp cấu hình **ngoài repo**, không chứa khóa hay mật khẩu:

```json
{ "enabled": true, "signtool": "C:\\Program Files (x86)\\Windows Kits\\10\\bin\\10.0.26100.0\\x64\\signtool.exe", "thumbprint": "40 ký tự hex của chứng thư", "timestampUrl": "địa chỉ dấu thời gian RFC 3161 của nhà cung cấp" }
```

## Thứ tự, không đổi được

1. Dựng và ký `cad3d-mcp.exe`, `plate-studio.exe` và chương trình khởi động `hardware-ai-studio-mcp.exe`. Ký trước khi tính mã băm; `node.exe` giữ nguyên chữ ký của OpenJS Foundation. Khóa Ed25519 ký `phat-hanh.json` sau cùng, rồi mới nén và tính SHA-256 của ZIP.

```powershell
node apps\connect\installer\dung.mjs --out D:\ra --ky-exe D:\rieng\ky.json --key D:\rieng\ed25519.pem
```

2. Hỏi SignTool từng tệp trong gói, đúng `signtool verify /pa /v`. Lệnh chỉ đạt khi chữ ký hợp lệ, đúng tên nhà phát hành và có dấu thời gian.

```powershell
node apps\connect\phat-hanh\kiem-chu-ky.mjs D:\ra\Hardware-AI-Studio-… --nha-phat-hanh "Tên trên chứng thư" --ra D:\ra\chu-ky.json
```

3. Từ đúng gói đã ký, dựng bộ cài `.exe`. Cùng một lệnh ký chương trình gỡ, ký bộ cài, rồi đọc lại chữ ký. Gói chưa ký thì lệnh dừng, để không có bộ cài đã ký bọc chương trình chưa ký.

```powershell
node apps\connect\exe\dung-exe.mjs --goi D:\ra\Hardware-AI-Studio-… --out D:\ra-exe --ky-exe D:\rieng\ky.json
```

4. Ký tiện ích bằng công cụ của chuẩn MCPB, rồi kiểm bằng chính công cụ đó.

```powershell
npx --yes @anthropic-ai/mcpb@2.1.2 sign D:\ra\Hardware-AI-Studio.mcpb --cert D:\rieng\cert.pem --key D:\rieng\key.pem
```

```powershell
npx --yes @anthropic-ai/mcpb@2.1.2 verify D:\ra\Hardware-AI-Studio.mcpb
```

5. Kiểm cả gói bằng bộ kiểm không dùng mã trong gói, trên một máy khác máy đã ký.

```powershell
node apps\connect\phat-hanh\kiem-phat-hanh.mjs D:\ra\Hardware-AI-Studio-….zip --sha256 ĐỦ_64_KÝ_TỰ --tam D:\xem --nguon D:\labwired-core --khoa MÃ_KHÓA
```

Ký lại thì mã băm đổi. Mọi bằng chứng cũ thuộc về tệp cũ và phải chạy lại trên tệp mới.

Sau khi đặt lên trang tải, tải lại từ một máy khác và so với bản `SHA256SUMS.txt` giữ riêng:

```powershell
node apps\connect\site\kiem-tai.mjs --goc https://… --ma D:\rieng\SHA256SUMS.txt
```

## Đã thử tới đâu

Ngày 2026-12-30, trên Linux, với chứng thư tự ký dùng một lần đã hủy khóa: ký được chương trình khởi động, chương trình gỡ và bộ cài; `osslsigncode` nhận đúng, báo hỏng khi không tin chứng thư và khi đổi một byte. **Chưa chạy:** SignTool, dấu thời gian, chứng thư thật, Windows. Việc này chỉ cho thấy quy trình nối đúng, không phải tệp đã được ký để phát hành.

## Điều chữ ký không làm được

- Không bảo đảm SmartScreen hết cảnh báo. [Microsoft ghi](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) rằng tệp đã ký nhưng mới vẫn có thể bị cảnh báo cho tới khi mã băm hoặc chứng thư có đủ danh tiếng, và chứng thư EV **không còn** được bỏ qua bước đó: đừng trả thêm tiền cho EV chỉ vì SmartScreen. Bản đăng qua Microsoft Store thì không có cảnh báo này. Không hướng dẫn người dùng bỏ cảnh báo.
- [`signtool verify`](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool) trả 0 là đạt, 1 là hỏng, 2 là có cảnh báo. `kiem-chu-ky.mjs` coi cả 1 và 2 là FAIL, và phải có `/pa`: thiếu nó thì SignTool dùng chính sách dành cho driver.
- `Cai-dat.cmd` trong ZIP là tệp lệnh nên không mang được Authenticode. Người dùng thường nên nhận bộ cài `.exe` đã ký; ZIP giữ cho nội bộ.
- Khóa Ed25519 chỉ có giá trị khi mã khóa được công bố ở nơi khác với nơi tải gói.
