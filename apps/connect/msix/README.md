# MSIX: thử tính khả thi

Trạng thái: **BLOCKED cho phát hành**. Chưa có gói MSIX nào được cài hay chạy. MakeAppx không có trên máy Linux dùng để dựng, nên bước đóng gói trả `BLOCKED`; bản nháp workflow có sẵn bước chạy nó trên Windows.

## Kết luận từ tài liệu và phép thăm dò

Tài liệu đọc ngày 2026-12-31: [cách gói desktop chạy](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes), [ảo hóa linh hoạt](https://learn.microsoft.com/en-us/windows/msix/desktop/flexible-virtualization), [quy định gói MSIX](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-package-requirements). Phép thăm dò là `tham-do-chi-doc.mjs`, chạy trên Linux: đặt thư mục chương trình thành chỉ đọc rồi gọi lệnh mở cửa nối. Đó **không phải** MSIX.

| Câu hỏi | Biết được gì | Mức bằng chứng |
|---|---|---|
| Lệnh mở cửa nối có chạy khi thư mục cài chỉ đọc không? | **Chưa.** Chỉ có chương trình thì cửa nối báo `not-installed`, vì cần biên nhận `ca-nhan.json` do bộ cài ghi. Thêm biên nhận thì mở đủ 39 công cụ | Đã đo, Linux |
| Tạo nháp được không? | **Không.** Lệnh đặt cả chương trình lẫn dữ liệu vào một gốc, `HARDWARE_STUDIO_HOME`, nên kho rơi vào vùng chỉ đọc. Nháp bị từ chối, báo lỗi rõ, không báo thành công giả | Đã đo, Linux |
| Kho bản vẽ còn không khi gỡ? | **Mặc định là mất.** Tệp mới trong `AppData` bị chuyển vào vùng riêng của gói và bị xóa khi gỡ. Kho hiện nằm trong `%LOCALAPPDATA%` | Tài liệu, chưa thử |
| Studio nối Claude Desktop, Codex được không? | **Nhiều khả năng hỏng.** Studio ghi một tệp tạm mới rồi đổi tên đè lên cấu hình. Trong gói, tệp mới bị chuyển vào vùng riêng nên Claude có thể không thấy | Suy từ tài liệu và mã, chưa thử |
| Nâng cấp có giữ nháp không? | Dữ liệu riêng của gói giữ qua nâng cấp theo tài liệu | Tài liệu, chưa thử |
| Quay lại bản trước? | Hai bản nằm cạnh nhau như bộ cài EXE không còn dùng được: Store chọn bản có số cao nhất. Cần thiết kế lại | Tài liệu, chưa thử |
| Claude, Codex gọi được lệnh từ ngoài không? | Khai được bằng App Execution Alias. Người dùng tắt được bí danh trong Settings. Stdio qua bí danh, và khi chưa mở Studio, chưa thử | Chưa thử |
| Mã phiên và "cùng kho" giữa Studio với lệnh ngoài? | Hai bên cùng gói thì cùng vùng riêng. Người dùng vừa có bản EXE vừa có bản MSIX sẽ có **hai kho** | Suy từ tài liệu, chưa thử |
| Hai tài khoản Windows? | Gói cài theo từng tài khoản | Tài liệu, chưa thử |

## Việc phải làm trước khi thử lại

1. Tách gốc chương trình khỏi gốc dữ liệu trong lệnh mở cửa nối; cửa nối nhận ra bản nằm trong gói mà không cần biên nhận ghi đường dẫn tuyệt đối.
2. Đưa kho ra khỏi vùng bị xóa khi gỡ. Đề nghị dùng một thư mục người dùng tự chọn trong hồ sơ của họ, ngoài `AppData`. Cách khác là khai `virtualization:ExcludedDirectories`, nhưng cần quyền hạn chế `unvirtualizedResources`, phải giải trình với Store.
3. Chuyển kho cũ theo ba bước, người dùng bấm đồng ý: sao lưu, chép sang chỗ mới, so từng tệp bằng SHA-256. Kho cũ giữ nguyên cho tới khi người dùng tự xóa. **Không** phát hành MSIX trước khi có bước này.
4. Để Studio trong gói không tự sửa cấu hình của Claude hay Codex; dùng plugin và tiện ích, vốn đi qua kênh của chính ứng dụng đó.
5. Thử trên Windows 11 desktop, hồ sơ riêng: từng dòng của bảng trên, hai tài khoản, app đang đóng, nâng cấp, gỡ.

`AppxManifest.xml` dùng danh tính giả ghi rõ là QA. Tên gói và Publisher thật do Partner Center cấp sau khi chủ dự án xác minh; không điền trước.
