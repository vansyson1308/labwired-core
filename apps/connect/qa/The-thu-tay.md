# Thẻ thử tay

Phần máy tự kiểm đã xong khi có tệp `Ket-qua-Hardware-AI-Studio-….zip`. Thẻ này dành cho phần chỉ người làm được: đăng nhập trợ lý, bấm gửi, bấm cho phép. Thử một kênh là đủ cho kênh đó; kênh khác vẫn ghi NOT_RUN.

Muốn được dẫn từng bước thì bấm đúp `Thu-Windows.cmd` thay vì thẻ này. Thẻ này dành cho người muốn tự ghi, và cho các ca ở cuối trang.

Dùng tài khoản Windows và dự án thử. Đừng mở bản vẽ thật. Khi chụp màn hình, che tên tài khoản và hội thoại khác.

## Trước khi thử

1. Cài Studio bằng tệp `.exe` hoặc `Cai-dat.cmd`. Windows chặn tệp chưa ký thì chép nguyên câu báo rồi dừng, ghi BLOCKED. Không tắt lớp bảo vệ nào.
2. Mở Studio từ Start Menu. Phải thấy màn chính, không có lỗi đỏ.
3. Chọn **một** đường nối cho trợ lý. Đừng bật cả plugin lẫn đường nối trong màn Kết nối; nếu lỡ bật cả hai, `studio_connection_status` phải nói đã có một bộ công cụ khác.

| Kênh | Nối bằng gì | Mở lại |
|---|---|---|
| Claude, tab Code | Màn Kết nối, **Nối** cạnh Claude | Thoát hẳn Claude, mở lại, phiên mới |
| Claude, tab Chat | Cài `Hardware-AI-Studio.mcpb` trong Settings, Extensions | Phiên mới |
| Claude Code hoặc Cowork, bằng plugin | Bật lệnh cho plugin, rồi cài thư mục plugin theo README của nó | Thoát hẳn, mở lại |
| Codex | Màn Kết nối, **Nối** cạnh Codex | Thoát hẳn Codex, mở lại, phiên mới |
| Antigravity | Bật lệnh cho plugin, rồi cài thư mục plugin theo README của nó | Thoát hẳn, mở lại |

## Bài thử chung

Trong Studio chọn “Thiết kế đèn thông minh”, dán lời nhờ vào phiên mới, tự bấm gửi và tự duyệt từng yêu cầu.

| Bước | Phải thấy |
|---|---|
| 1. Nhờ trợ lý kiểm tra kết nối | Gọi thật `studio_connection_status`, `lab_capabilities`, `cad_capabilities`. Danh sách dự án không dài thêm |
| 2. Dãy sáng 80, 51, 20, 51, 80 với ngưỡng 40/60 | Đèn 0, 0, 1, 1, 0. Hai ảnh cùng số 51: mẫu 2 tắt, mẫu 4 sáng |
| 3. Dãy 80, 40, 39, 40, 59, 60, 59 | Đèn 0, 0, 1, 1, 1, 0, 0. Đủ bảy mẫu, không thiếu số cuối |
| 4. Thu vỏ hộp từ 80 xuống 70 mm | Studio báo mạch chạm vỏ, không nói là đạt |
| 5. Trên cùng đề xuất rộng 70, dời `mount.x` từ 14 về 9 | Hết va chạm, vỏ vẫn 70, trạng thái đèn không đổi |
| 6. Nhìn Studio | Tên bản nháp, phiên bản và mã đúng với điều trợ lý kể. Trợ lý không tự duyệt, không xuất bản vẽ |
| 7. Thử số của bạn rồi quay lại bản trước | Bản trước còn nguyên |

Trợ lý kể xong mà Studio không đổi thì ghi FAIL.

## Ghi lại

| Ngày | Windows | Trợ lý, phiên bản | Đường nối | Phiên bản Studio | Tới công cụ đầu | Lần bấm duyệt | Bước 1 đến 7 | Câu lỗi nguyên văn |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

Chỉ khi cả bảy bước đạt mới ghi CLIENT_VERIFIED, cho đúng bản Studio và đúng kênh vừa thử.

## Các ca riêng, mỗi ca ghi một dòng

Không ca nào ở đây được tính thay cho ca khác.

| Mã | Làm gì | Phải thấy |
|---|---|---|
| `hai-host` | Mở cùng lúc Claude và Codex, nhờ mỗi bên tạo một bản nháp, rồi nhờ bên thứ hai tạo thêm một bản trùng tên bên thứ nhất | Hai bản, hai ID, bên nào cũng đọc được bản của bên kia. Lần trùng tên bị từ chối và chỉ đúng bản đã có |
| `msix` | Làm bài thử chung trên Claude Desktop cài từ bản MSIX | Phần xem máy ghi “bản MSIX”; bảy bước đạt |
| `cowork` | Làm bài thử chung trong Cowork bằng plugin | Bảy bước đạt, hoặc chép nguyên câu báo nếu Cowork không nạp được máy chủ cục bộ |
| `hai-tai-khoan` | Đăng nhập Windows bằng tài khoản thứ hai, cài và tạo một bản nháp, rồi quay lại tài khoản đầu | Tài khoản này không thấy bản nháp của tài khoản kia |
| `mat-tra-loi` | Bấm Dừng trong trợ lý ngay sau khi cho phép tạo bản nháp | Trợ lý hoặc Studio nói chưa rõ đã lưu hay chưa và xem danh sách dự án trước. Không có hai bản |

## Dọn

Studio không có nút xóa dự án, nên bản nháp thử còn trong danh sách và không ảnh hưởng gì. Muốn sạch hẳn thì thử bằng một tài khoản Windows riêng. Gỡ plugin hoặc bấm Ngắt trong màn Kết nối. Muốn gỡ Studio thì vào Settings, Apps; bản vẽ vẫn được giữ.
