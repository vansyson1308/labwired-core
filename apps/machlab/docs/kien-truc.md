# Kiến trúc

## Từ câu nói của giáo viên tới bài học

```
yêu cầu tiếng Việt → bộ đọc → bản nháp → so phạm vi, giáo viên xác nhận → đặc tả bài
   → sơ đồ nối dây + chọn ELF → cổng kiểm chứng chạy ELF thật → mở / giao / in
```

| Phần trong định hướng sản phẩm | Tệp | Hiện trạng |
|---|---|---|
| 1. Yêu cầu bằng lời | `src/platform/reading.js`, `interpret.js` | Bộ đọc theo quy tắc, chạy trên máy. **Chưa nối mô hình AI** |
| 2. Đặc tả có cấu trúc | `src/platform/lesson.js` | Lược đồ `machlab.lesson`, kiểm tra chặt khi đọc tệp |
| 3. Danh mục linh kiện đã kiểm chứng | `src/platform/registry.js` | 1 bo, 3 cảm biến, 4 thiết bị, 4 cặp ghép |
| 4. Tạo mạch và firmware | `src/platform/circuit.js`, `firmware/` | Mạch sinh từ đặc tả. Firmware **chọn** trong 50 bản biên dịch sẵn từ một nguồn C, không sinh mã mới |
| 5. Kiểm chứng trước khi mở | `src/platform/gate.js` | 8 phép kiểm, chạy trên máy đang dùng |
| 6. Điều khiển thí nghiệm | `src/core/runner.js`, `src/ui/lab.jsx` | Chạy, tạm dừng, bước, làm lại, ghim hai lần |
| 7. Hướng dẫn và phiếu | `src/ui/print.jsx`, `Guide` trong `teacher.jsx` | Sinh từ đặc tả |
| 8. Giao và nhận bài | `src/ui/assignment.jsx`, `src/data/` | Tệp JSON, chạy lại khi nhận |
| 9. Mẫu tái sử dụng | `src/templates/` | 1 mẫu |
| 10. Chương trình học | `src/platform/curriculum.js` | 2 tham chiếu, đều ở mức `secondary` |

## Đường đi của một mẫu

1. Worker đặt điện áp A0 bằng `set_adc_channel_millivolts`, rồi gửi byte `s` qua UART.
2. Firmware đọc ADC đúng một lần, quyết định, ghi PORTB và in một dòng `D,n,adc,trước,sau,pinb5`.
3. `src/core/bench.js` đối chiếu bốn nguồn: dòng nhật ký, PINB đọc ngược, LED của bo trong engine, và cạnh do bộ phân tích logic ghi. Lệch một nguồn, rơi một cạnh hay sai số thứ tự đều dừng lần chạy.
4. Mỗi lô chạy tối đa 4.000 chu kỳ, mỗi mẫu tối đa 400.000 chu kỳ. Mỗi lần thử là một máy mới.

Thời gian trên màn hình (600 ms mỗi mẫu) chỉ là nhịp trình bày. Không chỗ nào dùng nó làm thời gian của vi điều khiển.

`snapshot_restore` của engine dùng được với bo này, nhưng nó dựng máy mới rồi phát lại nhật ký, nên không phải tua tức thời. Ứng dụng không dùng nó.

## Phạm vi bài phải rõ trước khi dựng

- `readRequest()` không chọn hộ. Hai thí nghiệm trở lên thì liệt kê hết; nhiều lớp, môn hay bộ sách mâu thuẫn thì để trống và hỏi.
- `scopeOf()` so phiếu đang có trên màn hình với câu gốc. `missing` là điều phải chọn xong, `notes` là chỗ bài khác với yêu cầu.
- `approveDraft()` là cửa duy nhất để phiếu thành bài. Nó từ chối khi còn `missing`, hoặc còn `notes` mà giáo viên chưa đánh dấu đồng ý. Giao diện chỉ là lớp ngoài của luật này.
- Sửa bất cứ ô nào, hoặc sửa câu yêu cầu, là mất xác nhận và kết quả kiểm chứng cũ. Bài dựng lại có mã mới.

## Nối mô hình AI sau này

Viết một đối tượng có `interpret(text)` trả về bản nháp, rồi truyền vào `readRequest(text, interpreter)`. Bản nháp luôn đi qua `sanitizeDraft`: linh kiện, lớp, môn và bộ sách phải nằm trong danh mục; trường lạ bị bỏ. Lớp, thiết bị bị phủ định, số thí nghiệm và phần chưa làm được đều do `reading.js` xét từ câu gốc, không hỏi mô hình. Nếu mô hình bỏ sót một thí nghiệm hay chọn thiết bị mà câu gốc nói không dùng, ứng dụng vẫn hỏi lại giáo viên. Mô hình không có đường nào đưa mã, kết quả hay nhãn "đã kiểm chứng" vào bài. `test/platform.test.mjs` có một bộ đọc giả cố ý trả lời bậy để giữ ranh giới này.

Đề bài pilot ghi "Không dùng API AI", nên phần này chưa được nối. Khi nối cần một máy chủ giữ khóa; không đặt khóa trong trang.

## Thêm nội dung

- **Bài mới, cùng linh kiện:** thêm tệp trong `src/templates/` và khai báo ở `index.js`. Kiểm thử tự chạy cổng cho mọi mẫu.
- **Cảm biến tương tự mới:** thêm vào `SENSORS` và `PAIRINGS`. Kiểm thử chạy cổng cho mọi cặp.
- **Loại thí nghiệm khác** (đo khoảng cách, động cơ): cần firmware mới, một lớp đo tương đương `Bench`, và loại thí nghiệm mới trong `lesson.js` cùng `gate.js`. Hiện chỉ có loại điều khiển theo ngưỡng.
- **Tham chiếu chương trình:** thêm vào `curriculum.js`. Mức `verified` bắt buộc có người đối chiếu, ngày và câu trích; kiểm thử chặn nếu thiếu.
- **Đồng bộ LAN:** viết lớp có `send()` và `receive()` như `FileTransport` trong `src/data/store.js`.
