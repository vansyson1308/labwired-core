# Ký và kiểm chữ ký

Trạng thái hiện tại: **SIGNING_BLOCKED**. Chưa có danh tính nhà phát hành và chứng thư ký mã, nên chưa tệp nào của dự án được ký và đường ký dưới đây chưa chạy với chứng thư thật. Gói nội bộ không ký luôn được ghi riêng là `UNSIGNED`, kênh `internal-qa`.

## Cần gì

- Chứng thư ký mã đứng tên người hoặc tổ chức phát hành, khóa nằm trong thiết bị hoặc dịch vụ của người ký. Không đưa khóa vào repo hay CI.
- Windows SDK (có `signtool.exe`), Git, Node 22.24.0.
- Một tệp cấu hình **ngoài repo**, không chứa khóa hay mật khẩu:

```json
{ "enabled": true, "signtool": "C:\\Program Files (x86)\\Windows Kits\\10\\bin\\10.0.26100.0\\x64\\signtool.exe", "thumbprint": "40 ký tự hex của chứng thư", "timestampUrl": "địa chỉ dấu thời gian RFC 3161 của nhà cung cấp" }
```

## Thứ tự, không đổi được

1. Dựng và ký hai tệp `cad3d-mcp.exe`, `plate-studio.exe`. Ký trước khi tính mã băm; `node.exe` giữ nguyên chữ ký của OpenJS Foundation. Khóa Ed25519 ký `phat-hanh.json` sau cùng, rồi mới nén và tính SHA-256 của ZIP.

```powershell
node apps\connect\installer\dung.mjs --out D:\ra --ky-exe D:\rieng\ky.json --key D:\rieng\ed25519.pem
```

2. Hỏi SignTool từng tệp trong gói, đúng `signtool verify /pa /v`. Lệnh chỉ đạt khi chữ ký hợp lệ, đúng tên nhà phát hành và có dấu thời gian.

```powershell
node apps\connect\phat-hanh\kiem-chu-ky.mjs D:\ra\Hardware-AI-Studio-… --nha-phat-hanh "Tên trên chứng thư" --ra D:\ra\chu-ky.json
```

3. Ký tiện ích bằng công cụ của chuẩn MCPB, rồi kiểm bằng chính công cụ đó.

```powershell
npx --yes @anthropic-ai/mcpb@2.1.2 sign D:\ra\Hardware-AI-Studio.mcpb --cert D:\rieng\cert.pem --key D:\rieng\key.pem
```

```powershell
npx --yes @anthropic-ai/mcpb@2.1.2 verify D:\ra\Hardware-AI-Studio.mcpb
```

4. Kiểm cả gói bằng bộ kiểm không dùng mã trong gói, trên một máy khác máy đã ký.

```powershell
node apps\connect\phat-hanh\kiem-phat-hanh.mjs D:\ra\Hardware-AI-Studio-….zip --sha256 ĐỦ_64_KÝ_TỰ --tam D:\xem --nguon D:\labwired-core --khoa MÃ_KHÓA
```

Ký lại thì mã băm đổi. Mọi bằng chứng cũ thuộc về tệp cũ và phải chạy lại trên tệp mới.

## Điều chữ ký không làm được

- Không bảo đảm SmartScreen hết cảnh báo. [Microsoft ghi](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation) rằng tệp đã ký nhưng mới vẫn có thể bị cảnh báo cho tới khi mã băm hoặc chứng thư có đủ danh tiếng, và chứng thư EV **không còn** được bỏ qua bước đó: đừng trả thêm tiền cho EV chỉ vì SmartScreen. Bản đăng qua Microsoft Store thì không có cảnh báo này. Không hướng dẫn người dùng bỏ cảnh báo.
- [`signtool verify`](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool) trả 0 là đạt, 1 là hỏng, 2 là có cảnh báo. `kiem-chu-ky.mjs` coi cả 1 và 2 là FAIL, và phải có `/pa`: thiếu nó thì SignTool dùng chính sách dành cho driver.
- `Cai-dat.cmd` là tệp lệnh nên không mang được Authenticode. Ai mở ZIP sẽ thấy Windows nói nhà phát hành không rõ cho tệp này dù hai tệp .exe đã ký. Muốn cửa vào duy nhất cũng có chữ ký thì cần đóng thành bộ cài .exe hoặc MSIX có ký; đó là quyết định của chủ dự án sau khi có chứng thư.
- Khóa Ed25519 chỉ có giá trị khi mã khóa được công bố ở nơi khác với nơi tải gói.
