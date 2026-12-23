# Báo cáo kiểm thử, 23/12/2026

Bản dựng `4162567c7183b06c`. Engine LabWired tại commit `2dbecf71c7d197d217b791b3e06e06512fd8a7a9`, không sửa mã nào trong core.

## Kết quả

| Bộ kiểm thử | Đạt |
|---|---|
| Engine, nền tảng, dữ liệu (Node, ELF và WASM thật) | 35/35 |
| Trình duyệt (Chromium 159) | 11/11 |
| Dịch lại firmware, so từng byte | 51/51 tệp |

Chạy trên bản clone sạch sau `npm ci`; mã bản dựng trùng với bản gốc. Bản clone dùng lại `engine/` đã dịch trên cùng máy từ cùng commit, chưa dịch engine lại lần thứ hai.

## Bảng của đề bài, kết quả từ ELF trong Web Worker

| Ca | Đầu vào | Một ngưỡng 50/50 | Hai ngưỡng 40/60 |
|---|---|---|---|
| Cơ bản | 80, 20, 80 | 0, 1, 0 | 0, 1, 0 |
| Chạng vạng | 80, 49, 51, 48, 52, 20, 51, 49, 52, 48, 80 | đổi 10 lần | đổi 2 lần, mẫu 6 và 11 |
| Cùng là 51 | 80, 51, 20, 51, 80 | | 0, 0, 1, 1, 0 |
| Chống mẹo | 20, 80, 20, 80 | 1, 0, 1, 0 | 1, 0, 1, 0 |

Đáp án chép tay trong `test/expected.js`; ứng dụng không nạp tệp này.

## Bằng chứng rằng kiểm thử bắt được lỗi

- Nạp firmware đảo logic: bảng đáp án báo sai, cổng kiểm chứng chặn bài.
- Sửa câu trả lời của engine về LED, về cạnh tín hiệu hoặc số cạnh rơi: lần chạy dừng.
- Sửa một byte trong ELF: worker từ chối nạp.
- Phiếu khai sai kết quả: bị đánh dấu, đồ thị vẽ kết quả chạy lại.

Ngoài ra đã kiểm: biên ngưỡng theo mã ADC cho cả 50 cấu hình, mọi mã ADC từ 0 đến 1023, 20 lần khởi động lại cho cùng quyết định và cùng chu kỳ, hủy giữa chừng, firmware im lặng.

## Trình duyệt

- Học sinh vào bài, dự đoán, chạy, cải tiến, đánh dấu, đổi thử thách với phiên khác, xuất phiếu. Giáo viên ở phiên khác nhập phiếu, mở lại mẫu 3 và mẫu 7: cùng 51, một lần tắt, một lần bật.
- Mô tả bài bằng lời, qua cổng, lưu tệp giao bài, học sinh mở ở phiên khác. Yêu cầu dùng servo và siêu âm bị báo ngoài khả năng.
- Nhập 24 tệp: nhận 20 phiếu thử, từ chối hoặc bỏ qua 4 tệp lỗi, mất khoảng 1 giây.
- Tải bộ bài, tắt hẳn máy chủ, mở lại và chạy được. Bản một tệp chạy từ `file://`.
- 1366×768, khung điện thoại 390×844, bàn phím. Không có yêu cầu nào ra ngoài.

## Hiệu năng

Máy ảo đám mây, Intel Xeon 2,80 GHz, 4 nhân, 16 GB RAM, Chromium 159 không giao diện. Số liệu thô: `do-hieu-nang.json`.

| Phép đo | Cỡ mẫu | p50 | p95 |
|---|---|---|---|
| Mở trang tới khi engine sẵn sàng, máy chủ cùng máy | 10 | 384 ms | 513 ms |
| Như trên, CPU chậm 6 lần và mạng 20 Mbit/s, giả lập | 5 | 5,3 s | 5,4 s |
| Bấm tới khi mẫu đầu hiện ra | 10 | 102 ms | 176 ms |
| Khởi động một máy mới | 60 | 3,1 ms | 9,0 ms |
| Một mẫu, cả đi và về worker | 660 | 2,1 ms | 4,8 ms |

- Với 10 và 5 lần đo, p95 chính là giá trị lớn nhất.
- Giả lập CPU chậm tác động lên luồng giao diện, **có thể không làm chậm Web Worker**. Đừng coi đó là số đo trên máy cấu hình thấp.
- WASM 21,3 MB, nén gzip 8,2 MB. Bản một tệp 11,3 MB.
- Tiến trình trang chiếm khoảng 220 MB RAM (RSS, đo một lần).
- Máy trạng thái viết bằng JS, chỉ có trong công cụ đo, mất khoảng 11 ns mỗi mẫu. Engine tốn hơn khoảng 160.000 lần cho mỗi quyết định; đó là giá của việc chạy firmware thật. 1,8 ms mỗi mẫu vẫn nhỏ hơn nhiều so với nhịp trình bày 600 ms.

## Chưa kiểm

- Bo Arduino Nano thật: **chưa đối chiếu**.
- Firefox, Safari, điện thoại thật, máy cấu hình thấp thật, máy chiếu thật.
- Trình đọc màn hình.
- Học sinh và giáo viên thật.
