# Giới hạn đã biết

## Mô phỏng

- **Chưa đối chiếu với phần cứng thật.** `FIDELITY.md` của LabWired cũng chưa có mục nào cho AVR hay ATmega328P.
- Chuyển đổi ADC trong engine xong ngay, không mất 13 chu kỳ ADC. UART phát cũng tức thời. Đừng dùng bài này để dạy thời gian đáp ứng.
- Engine không mô hình AREF, nhiễu điện hay sai số ADC. Nhiễu trong bài là chuỗi số cố định do người soạn viết.
- "Ánh sáng 0 đến 100" là thang quy ước, đổi tuyến tính thành 0 đến 5 V. Không phải lux, và quang trở thật không tuyến tính.
- LED D13 đại diện cho đèn, bơm, quạt hay thiết bị sưởi. Không có rơ le, mạch công suất hay điện lưới. Đừng dùng bài này để nối thiết bị 220 V.
- Độ ẩm đất và nhiệt độ cũng chỉ là điện áp trên A0, cùng mạch với cảm biến ánh sáng.

## Kiến trúc sư bài học

- Hiện là **bộ đọc theo quy tắc, không phải AI**. Nó nhận từ ngữ tiếng Việt có trong danh mục, gõ có dấu hoặc không dấu. Câu vòng vo, phủ định hai lần, viết tắt lạ hay lỗi chính tả vẫn có thể bị hiểu sai.
- Nó chỉ cảnh báo được điều nó nhận ra. Một thiết bị ngoài danh mục và không đi sau chữ "cảm biến" có thể không được nhắc tới. Vì vậy phiếu luôn ghi "Bài này chỉ có" kèm quy tắc thật; giáo viên phải đọc dòng đó.
- Gõ không dấu thì mơ hồ hơn: "den" có thể là đèn hoặc đến, "dung" có thể là dùng hoặc dừng.
- "Công nghệ 8 đèn" đọc được hai cách, nên hệ thống hỏi lại. "Công nghệ 8 em…", "Công nghệ 8 bài…" không có dấu phẩy cũng bị hỏi.
- **Không mô phỏng thời gian.** Firmware quyết định ngay ở từng mẫu, không có trễ, giữ, chu kỳ hay nhấp nháy. Yêu cầu có những điều đó thì giáo viên phải sửa hoặc xác nhận bỏ. Bộ đọc phân biệt "sau 5 giây" với "thảo luận 5 phút" bằng từ đứng cạnh; không chắc thì nó hỏi, nên đôi khi hỏi thừa.
- Bài chỉ có một cảm biến và một thiết bị. "8 đèn", "các đèn" cũng phải được xác nhận.
- Nhận ra "Bài 16 Công nghệ 8" không có nghĩa là bài đã bám sách giáo khoa.
- "Tạo firmware" nghĩa là chọn trong 50 bản đã biên dịch. Trình duyệt không biên dịch C.
- Chỉ dựng được bài điều khiển theo ngưỡng. Servo, siêu âm, DHT, động cơ, LCD, Bluetooth, ESP32 có mô hình trong LabWired nhưng chưa kiểm chứng ở đây. Hóa học, quang học, cơ học và sinh học chưa làm được.

## Tín hiệu cho CAD3D

- Mốc thời gian là số thứ tự mẫu, không phải giây. Không dùng tệp này để dạy thời gian đáp ứng.
- Mã băm trong tệp chỉ nói tệp khai báo phiên bản nào. Tệp bị sửa thì phải chạy lại mới biết.
- Hai lần dịch engine cho hai mã băm khác nhau, nên tệp xuất từ hai bản dựng khác nhau ở `engineSha256` dù `outputs` giống nhau. Lệnh kiểm báo `other-engine` cho trường hợp đó.

## Chương trình học

- Hai tham chiếu (Công nghệ 8, Cánh Diều bài 14 và Kết nối tri thức bài 16) lấy từ trang loigiaihay.com. Chưa đối chiếu với sách giáo khoa hay văn bản chương trình, nên giao diện chỉ ghi "có thể liên quan".
- Hiệu quả sư phạm chưa được kiểm chứng. Chưa có học sinh hay giáo viên nào dùng thử.

## Vận hành

- Dịch engine ở hai máy cho hai tệp WASM không giống từng byte (xem báo cáo kiểm thử). Hành vi được so bằng kiểm thử, không so bằng mã băm.
- WASM nặng 21,3 MB, nén còn 8,2 MB, vì chứa mọi dòng chip LabWired hỗ trợ. Phần mã chiếm 16,6 MB, dữ liệu 4,6 MB. Cách giảm hợp lý nhất là thêm cargo feature để chỉ dịch AVR; việc đó phải sửa core nên chưa làm. Máy chủ cần bật gzip hoặc brotli.
- Lưu ngoại tuyến bằng service worker chỉ chạy trên https hoặc localhost. Qua `http://` trong mạng LAN thì dùng bản một tệp.
- Bản một tệp cần `DecompressionStream`: Chrome hoặc Edge 80, Firefox 113, Safari 16.4 trở lên. Mới thử trên Chromium.
- Mới thử kích thước điện thoại bằng giả lập, chưa thử trên điện thoại, iPad, Chromebook hay máy cấu hình thấp thật.
- Bài lưu trong localStorage: ai dùng chung trình duyệt cũng đọc được. Xóa bài không xóa tệp JSON đã xuất.
- Phiếu không có chữ ký. Ứng dụng phát hiện kết quả sai so với chạy lại, nhưng không biết ai đã viết phiếu.
- Chưa có đồng bộ LAN hay tài khoản.
- Danh sách giấy phép của các thư viện Rust trong WASM chưa lập đầy đủ. Cần làm trước khi phát hành rộng.
