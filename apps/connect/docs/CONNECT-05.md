# CONNECT-05: một bản duy nhất cho Windows và người xét duyệt

Nhánh `feature/connect-05-owner-rc`, tách từ `f3dda0becd2541f7bd7792871393263e00452074`. Lúc viết trang này nhánh chưa push và chưa chạy CI; sau đó nhánh đã lên GitHub ở `6725e750f4caa846a42c2e4af3f0586c5c579a77`. Kết quả đo: [KET-QUA-05](KET-QUA-05.md).

## Vòng này đổi gì

| Trước | Bây giờ |
|---|---|
| Mỗi job CI tự dựng một ZIP; số ca cộng từ nhiều tệp khác nhau | Dựng một lần. [Bảng thành phần](../phat-hanh/thanh-phan.mjs) ghi mã từng tệp, mọi bước so lại trước khi dùng, và so cả bản đã cài |
| Hủy một lệnh ghi thì cửa nối chuyển nguyên câu "đã hủy" | Cửa nối nói **chưa rõ đã ghi hay chưa**, hoặc **đã ghi** nếu biết; không tự gọi lại lệnh ghi |
| Bài trình duyệt dùng trace viết tay | Thêm bài lấy trace từ đúng ELF trong gói đã cài, rồi mới xem ảnh mẫu 2 và 4 |
| Ba lệnh trên Windows, phần tay lẫn với phần dựng | Một lệnh. Máy dựng và tự kiểm trước; phần tay 10 phút, máy đọc kho để đối chiếu |
| Mục nối cũ chỉ được đánh dấu trong Studio | Mọi chỗ kiểm đều gọi tên nó và đề nghị nối lại; chỉ thay khi người dùng bấm đồng ý |
| Một công thức dựng, ký là tùy chọn | Hai đường: [QA](../phat-hanh/ban-qa.mjs) luôn UNSIGNED, [phát hành](../phat-hanh/ban-phat-hanh.mjs) dừng trước khi dựng nếu thiếu chứng thư |
| Chưa biết về Microsoft Store | [Thử tính khả thi MSIX](../msix/README.md): chưa phát hành được, có hai chỗ phải sửa trước |
| Bốn ô trong hồ sơ còn trống | Điền trong gói riêng. [Trang hỗ trợ](../submissions/ho-tro/dung.mjs) dựng từ tệp ngoài git; [phép dò](../phat-hanh/khong-lo.mjs) đọc cả lịch sử và ZIP lồng nhau |

## 408 là gì, và không phải là gì

- 408 là số ca bắt buộc trong bảng cố định `profiles.json` của agent CAD, cộng tám cột: 63 + 61 + 62 + 50 + 46 + 46 + 4 + 76. Mỗi nhóm môi trường chạy bảng đó một lần.
- Trên Windows CI, bộ chạy còn đánh dấu X08 là bắt buộc cho ba plugin, vì ở đó có bản cũ phù hợp. Cả ba đạt. Đó là ca **thêm theo phiên**, ghi riêng: 408 theo bảng, và 3 ca X08.
- 408 không phải số tính năng, không phải số người đã dùng.
- Ở lượt CI [52801909067](https://github.com/vansyson1308/labwired-core/actions/runs/52801909067), các con số đến từ **nhiều tệp**:

| Tệp | SHA-256, bắt đầu | Dùng cho |
|---|---|---|
| ZIP của job plugin Claude, Antigravity, trang | `496bc316` | Ba cột |
| ZIP của job plugin Codex, `.mcpb` | `ee5a3a6b` | Hai cột |
| ZIP của job Codex, STDIO, bộ v2 | `4cf42414` | Ba cột |
| ZIP của tổng kiểm | `04fdbd87` | Tổng kiểm, 18 PASS |
| Tệp cài `.exe` chưa ký | `cee6f226` | Cài, nâng cấp, gỡ |

Cùng nguồn, **không cùng tệp**. Vì vậy không ai được nói "tệp `.exe` này đã qua 408 ca". Lịch sử 04 giữ nguyên, không sửa số.

- Ca W01 tới W04 mở trang bằng trace **viết tay**. Chúng chứng minh trang vẽ đúng, không chứng minh firmware chạy đúng. Bài `e2e-firmware-trang.mjs` làm phần còn thiếu.

## Ba điều từng chặn

| Mã ca | Bây giờ | Vì sao |
|---|---|---|
| `chu-ky` | **BLOCKED** | Chưa có chứng thư. Chỉ hết khi một chữ ký thật được kiểm trên đúng tệp đã ký |
| `b-hop-dong` | **BLOCKED**, bằng chứng lịch sử | Hợp đồng v2 của agent CAD ghi mã của bản dựng ở máy bên đó. ZIP v2 gốc vẫn còn và đúng mã, nên `b-ma-bam` đạt; nhưng bản dựng mà hợp đồng nói tới thì không có, nên không kết luận được. Không ghi mã giả |
| `b-tien-ich-a01-a10` | **BLOCKED**, chờ duyệt thay cổng | Bộ v2 so từng byte với máy chủ gốc. Từ 04, câu trả lời cho trợ lý cố ý che đường dẫn, nên phép so đó không áp vào được |

## Bảng thay cổng kiểm

Đề nghị, **chưa có hiệu lực cho tới khi chủ dự án ghi tên vào cột duyệt**. Không cổng cũ nào bị đổi kết quả.

| Mã cũ | Lý do | Mã mới | Ca âm phải bắt được | Phạm vi | Duyệt |
|---|---|---|---|---|---|
| v2 A01, A02, A05–A10 | Vẫn đúng ý, cần chạy trên từng đường nối | v4 cùng mã, ở mỗi cột | V05: mười hai chỗ hỏng cố ý trên câu trả lời thật | Sáu đường nối của v4 | Chưa |
| v2 A03 | Một phép so gộp hai lớp có hai đáp án khác nhau | **A03-native**: lớp gốc đúng từng byte. **A03-agent**: lớp gửi tới AI đúng bằng thứ bảng `hsa.agent-view.v1` tính ra | V05 (sót đường dẫn, che quá tay, đổi kích thước), V01 (chữ người dùng gõ phải nguyên vẹn) | Như trên | Chưa |
| v2 A04 | Như A03, cho lời từ chối và lỗi | **A04-native**, **A04-agent** | V05, và lỗi hệ điều hành có kèm đường dẫn | Như trên | Chưa |
| "Cùng nhãn nguồn" giữa các job | Cùng nguồn không phải cùng tệp | Bảng thành phần, kiểm trước mỗi bước, `da-cai` sau khi cài | Đổi 1 byte; thêm một tệp; tráo bản cùng phiên bản; sai mã của chính bảng | Mọi gói từ 05 | Chưa |
| W01–W04 như bằng chứng firmware | Trace viết tay | Giữ W01–W04 cho phần vẽ, thêm `e2e-firmware-trang` | Trace sai ELF bị từ chối | Trang trong trình duyệt | Chưa |

A03 tách do agent CAD đề ra và chấm bằng bộ đọc riêng, không dùng lại mã che của bên này. Ánh xạ đủ từng ca: `review4/mapping.json` ở cad3d `75a2e85a…`.

## Hủy lệnh: ai nói gì

Runtime cũ `de5f00f595e10316ffdb23b2a177d6b7601e3614` có lỗi: hủy một lệnh ghi dài trong vài chục mili giây đầu thì máy chủ báo đã hủy nhưng bản nháp vẫn xuất hiện. Có hai lớp sửa, đo riêng:

- **Runtime CAD**, ở cad3d: `434e8225242078968154bdcf076fdc466168b58c`, một commit riêng, 18 tệp, không đổi danh sách công cụ, schema hay phụ thuộc. Nhận qua bundle của agent CAD, đã so mã và đọc trước khi ghim; chưa có trên GitHub. Bàn làm việc biết lệnh trước khi nhận nội dung, và mỗi lần ghi chỉ được chốt một lần: hủy tới trước lúc chốt thì không gì được ghi, tới sau thì thay đổi ở lại và máy chủ ghi lại điều đó vào nhật ký.
- **Cửa nối**, ở đây: thấy hủy, đứt kết nối hay quá hạn trong lúc một lệnh ghi còn dở thì nói chưa rõ, nhắc đọc danh sách dự án trước, và không gọi lại. Trả lời tới muộn thì nói đã ghi.

Commit cha của `434e8225` là `75a2e85a…`, commit bộ kiểm. Khác biệt mã chương trình so với `de5f00f5` chỉ nằm ở chính commit sửa; các commit ở giữa là bộ kiểm và tài liệu. Vì vậy bản ghim là commit sửa, không phải commit bộ kiểm.

Phép đo: `node test/e2e-huy.mjs GÓI RA`, thêm `--runtime-da-sua` khi runtime đã có bản sửa; khi đó một bản nháp ra đời dù lệnh hủy tới trước lúc ghi là FAIL. Bản nháp đã ghi xong trước lệnh hủy thì ở lại, theo hợp đồng của agent CAD, và nhận ra bằng dòng tương ứng trong nhật ký của máy chủ, hoặc bằng việc tệp dự án có tên trước lúc lệnh hủy được gửi. Lúc câu trả lời đã rời máy chủ mà chưa tới client thì không có dòng nào, và đó không phải lỗi; agent CAD chỉ ra điều này. Thêm `--quanh-luc-ghi` để hủy 24 lần sát lúc ghi.

Im lặng sau khi hủy **không** có nghĩa là chưa ghi, kể cả với runtime đã sửa: theo giao thức, máy chủ không trả lời một lệnh đã hủy. Vì vậy cửa nối vẫn nói "chưa rõ" và chỉ cách đọc lại.

Một lệnh quá `--time-limit` trả một trong hai mã: `timeout` là chưa ghi gì; `unsure` là đã ghi hoặc có thể đã ghi, phải đọc lại.

Khi đóng, cửa nối chờ máy chủ tới 8 giây để ghi xong việc dở. Trước đây là 3 giây, ngắn hơn thời gian `cad3d-mcp` có thể cần.

## Kiểm trace: `ok` chưa đủ

`lab_verify_trace` trả `ok: true` cả khi `status` là `other-engine`: đèn khớp, nhưng tệp ghi engine hoặc bo khác. Trong ứng dụng, tín hiệu vừa tạo giờ phải ra đúng `match` mới đi tiếp; trước đây hai chỗ chỉ xét `ok`. Tệp đưa từ ngoài vẫn được xem, kèm đúng trạng thái của nó.
