# Báo cáo kiểm thử, 23/12/2026

Engine LabWired tại commit `2dbecf71c7d197d217b791b3e06e06512fd8a7a9`, không sửa mã nào trong core.

## Vòng này: hỏi lại khi mơ hồ, xuất tín hiệu PB5

| Bộ kiểm thử | Trước | Sau |
|---|---|---|
| Node | 133/133 | 278/278 |
| Trình duyệt | 14/14 | 19/19 |

Không bỏ hay nới test cũ nào. Kết quả ở từng commit nằm trong thẻ Checks của [PR 2](https://github.com/vansyson1308/labwired-core/pull/2); tệp thật nằm trong artifact `lightdock-traces`.

**Đọc yêu cầu.** Ở `ccbe880d`, "Công nghệ 8 đèn…" và "lớp 8 máy bơm…" mất lớp mà không báo; "…sau 5 giây" không có cảnh báo và vẫn dựng được. `test/pham-vi.test.mjs` viết trước khi sửa. Ảnh: `docs/anh/15-hoi-lop-8-hay-8-den.png`, `16-chua-mo-phong-thoi-gian.png`.

**Tín hiệu.** Đầu ra từ firmware thật, kỳ vọng viết riêng trong test:

| Tệp | Đổi trạng thái | Sát ngưỡng |
|---|---|---|
| `light-50.json` | 10 lần, mẫu 2 đến 11 | 80, 50, 49, 50, 49 → 0, 0, 1, 0, 1 |
| `light-40-60.json` | 2 lần, mẫu 6 và 11 | 80, 40, 39, 40, 59, 60, 59 → 0, 0, 1, 1, 1, 0, 0 |

- 20 lần khởi động lại cho cùng dãy, cùng ADC, cùng chu kỳ. Cả 25 cặp ngưỡng của đèn được thử ngay hai bên ngưỡng.
- Tệp Chromium lưu khi mất mạng giống từng byte với tệp dòng lệnh. Bản một tệp mở bằng `file://` cũng xuất được.
- Cố tình phá: 18 kiểu lần chạy hỏng đều không đóng gói được; đổi từng đầu ra trong 11 mẫu, lệnh kiểm đều chỉ đúng mẫu.
- Phá mã nguồn: bỏ so PB5 với quyết định của firmware, bỏ so hai lần chạy, bỏ băm WASM đang chạy, bỏ bước đối chiếu khi kiểm. Test đều đỏ. Lần đầu, phép phá thứ nhất không bị bắt; đã thêm ca riêng.

## Kết quả ở commit `62367d88`

| Bộ kiểm thử | GitHub Actions | Dựng sạch cục bộ |
|---|---|---|
| Engine, nền tảng, dữ liệu, bộ đọc (Node, ELF và WASM thật) | 133/133 | 133/133 |
| Trình duyệt (Chromium 159) | 14/14 | 14/14 |
| Dịch lại firmware, so từng byte | 51/51 tệp | 51/51 tệp |

Số 133 tính cả test con. Trước đợt sửa này là 35 và 11; không bỏ test nào. Commit sau `62367d88` chỉ đổi tài liệu; kết quả CI của nó ở thẻ Checks của pull request.

- Lượt CI: https://github.com/vansyson1308/labwired-core/actions/runs/51291026176. Dịch engine mất 10 phút 54 giây, cả lượt gần 15 phút.
- Dựng sạch cục bộ: clone mới từ GitHub, `CARGO_HOME` và `target/` mới, không có `engine/` hay `dist/` từ trước. Thứ tự: `npm ci`, `firmware:check`, `engine`, `build`, `test`, `test:browser`.

| Nơi dịch | WASM | Nén gzip | SHA-256 của WASM |
|---|---|---|---|
| GitHub Actions | 21.282.163 byte | 8.215.677 byte | `dc9c72eea45fadc038686f325abf374d1d050bd20c905efe31ff3451c22e9cdf` |
| Dựng sạch cục bộ | 21.291.218 byte | 8.215.635 byte | `dc280077f64ced67833bdeb3561fceb5e67173c167822108c56ee8245253580f` |

**Hai tệp WASM không giống từng byte**, dù cùng commit và cùng công cụ. Trong tệp có đường dẫn thư mục dịch, khác nhau theo máy; đó nhiều khả năng là nguyên nhân, nhưng tôi chưa chứng minh là nguyên nhân duy nhất. Cả hai qua cùng bộ kiểm thử. Phiếu nộp từ một bản engine khác vẫn được chạy lại và đối chiếu.

## Ba lỗi QC tìm thấy ở commit `41705a14`

| Câu | Trước | Sau |
|---|---|---|
| "Tôi muốn dạy Bài 16 Công nghệ 8, bộ Kết nối tri thức…" | Lớp: trống | Lớp 8, Công nghệ, Kết nối tri thức, ánh sáng và đèn |
| "Lớp 8: đo nhiệt độ bật quạt và đo độ ẩm đất bật máy bơm" | Giữ bơm, bỏ quạt, không báo | Liệt kê cả hai, để giáo viên chọn một hoặc tách hai phiếu |
| "Lớp 8 không dùng đèn, dùng cảm biến ánh sáng" | Chọn đèn, không báo | Không chọn đèn, hỏi lại thiết bị |

Test viết trước khi sửa, và ba câu trên cho đúng kết quả sai mà QC mô tả. Sau đó:

- `test/interpret.test.mjs`: 98 test. Có hai test sinh câu tự động: 1.920 câu ghép hai thí nghiệm và 1.152 câu loại một thiết bị, đủ thứ tự, có dấu và không dấu.
- `browser-test/pham-vi.test.mjs`: cùng ba câu trên giao diện. Kiểm rằng chưa rõ phạm vi thì không có nút dựng, mở, giao hay in; sửa phiếu hoặc sửa câu yêu cầu thì mất kiểm chứng cũ.
- Khi rà thêm, tôi tìm ra và sửa một lỗi cùng loại: câu QC 3 gõ không dấu vẫn chọn đèn.

Ảnh: `docs/anh/11-qc1-bai-16-lop-8.png`, `12-qc2-hai-thi-nghiem.png`, `13-qc2-tach-hai-phieu.png`, `14-qc3-khong-dung-den.png`.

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

Máy ảo đám mây, Intel Xeon 2,80 GHz, 4 nhân, 16 GB RAM, Chromium 159 không giao diện. Số liệu thô: `do-hieu-nang.json`. Đo ở bản dựng `4162567c7183b06c`, trước đợt sửa bộ đọc; chưa đo lại.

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
