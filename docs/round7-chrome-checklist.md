# Kiểm việc tải bằng Chrome trên Windows 10 và 11

Trạng thái: **BLOCKED**, chưa có máy nào chạy bài này.

**Không dùng bài này cho gói R6.** Chỉ làm với bản mới, khi lượt dựng ghi đối chiếu tĩnh đạt và Defender đạt. Tải bằng API, `gh` hay máy CI không tính là đạt.

## Trước khi bắt đầu

- Máy thử riêng, không có dữ liệu quan trọng, chủ máy đồng ý. Một máy Windows 10 và một máy Windows 11.
- Chrome Stable bản mới nhất, hồ sơ dùng bình thường. Duyệt web an toàn ở mức mặc định. Defender và SmartScreen bật. **Không tắt lớp bảo vệ nào, không thêm loại trừ.**
- Có link lượt chạy và SHA-256 trong phần tóm tắt của lượt đó.

## Ghi lại

| Mục | Windows 10 | Windows 11 |
|---|---|---|
| Bản Windows (`winver`) | | |
| Bản Chrome (`chrome://version`) | | |
| Mức Duyệt web an toàn (`chrome://settings/security`) | | |
| `chrome://policy` có chính sách nào không | | |
| Phần mềm diệt virus, bản chữ ký nhận diện | | |
| Lượt chạy, SHA-256 cần có | | |
| Giờ bắt đầu, có múi giờ | | |

## Bước 1. Tải

1. Mở trang lượt chạy trên GitHub bằng Chrome, bấm artifact đã nêu. Đây là kênh sẽ dùng thật.
2. Chép nguyên văn mọi thông báo của Chrome. Chụp màn hình, che tên người dùng, ảnh đại diện và thanh địa chỉ. **Không chép địa chỉ tải:** nó có chữ ký tạm thời.
3. **Chrome chặn hay cảnh báo thì dừng tại đây.** Ghi FAIL. Không chọn giữ tệp, không đổi trình duyệt, không tải lại bằng cách khác.

## Bước 2. Đối chiếu, chưa mở gì

Artifact `cach-ly-chua-duyet` có một lớp ZIP bọc ngoài của GitHub. Mở lớp đó bằng Explorer, chưa giải nén ZIP bên trong.

```powershell
Get-FileHash .\Hardware-Studio-AI-win-x64.zip
```

Khác SHA-256 đã ghi thì dừng, ghi FAIL. Trùng cũng chỉ là đúng tệp, chưa phải là an toàn.

Bấm chuột phải vào tệp ZIP, chọn quét bằng Microsoft Defender. Có phát hiện thì để Defender xử lý, dừng, ghi FAIL, chép tên phát hiện trong Lịch sử bảo vệ.

## Bước 3. Mở, chỉ khi hai bước trên đạt

1. Giải nén bằng Explorer. Không gỡ dấu nguồn tải của tệp (không dùng “Unblock”).
2. Bấm đúp `Start-Hardware-Studio.cmd`. Chép nguyên văn mọi hộp cảnh báo. **SmartScreen chặn thì chọn không chạy**, ghi FAIL và dừng.
3. Mở được thì ghi: cửa sổ nhìn thấy, trang mở trong trình duyệt, bốn phần sẵn sàng, không hỏi quyền quản trị.
4. Dựng thử một tấm bằng cách nhập tay. Bấm **Tắt ứng dụng**; cửa sổ phải đóng, Task Manager không còn `node.exe`, `cad3d-mcp.exe` của gói. Mở lại rồi đóng bằng dấu X; kết quả phải như vậy.
5. Khởi động lại máy: ứng dụng không được tự chạy.

## Ghi kết quả

Điền vào `apps/hardware-demo/package/phan-phoi.json`, mục `chromeWindows10` và `chromeWindows11`:

```json
{ "status": "PASS", "by": "người kiểm", "at": "2026-12-25T10:00:00+07:00", "source": "nơi để bảng và ảnh đã che", "sha256": "SHA-256 của ZIP bên trong" }
```

Ghi `FAIL` hoặc `BLOCKED` kèm `note` nếu không đạt hay chưa làm. Dựng lại gói hoặc đổi kênh tải thì phải làm lại từ đầu.
