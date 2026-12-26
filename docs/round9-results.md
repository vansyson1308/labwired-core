# Kết quả vòng 9, cụm chuyển động

Nhánh `claude/hardware-studio-r9`, không mở PR, không phát hành. Cặp đã thử: labwired-core `3f74c31fe7550ed39fc19abe7e2c580ad8d7dec4` và cad3d `7627a2774b43c6f652308255710e2e666381e238`. Commit bàn giao là commit chứa tệp này: nó chỉ thêm tài liệu, và cũng có lượt CI Personal của chính nó. Cặp [vòng 8](round8-results.md) vẫn dùng được: labwired-core `723732f86bcd7bb41684a09328f5e0adcf26f331`, cad3d `1ee641896dc4c731adff2a60ca924a8215c6e637`.

**Vòng này chưa chạy trên máy của chủ dự án.** Mọi kết quả Windows là trên Windows Server 2025 của GitHub Actions, trong hồ sơ người dùng tạm, không đăng nhập AI nào. Mọi con số là của hình danh nghĩa và khớp lý tưởng, chưa đo trên vật thật.

Hai lượt CI của cặp, chạy một lần, không job nào phải chạy lại:

- [Lượt 51907936872](https://github.com/vansyson1308/labwired-core/actions/runs/51907936872), Personal: 6 trên 6 job đạt.
- [Lượt 51907936921](https://github.com/vansyson1308/labwired-core/actions/runs/51907936921), gói, thiết kế tham số và chuyển động: 15 trên 15 job đạt, không job nào bị bỏ qua.

## Bảng kết quả

| Việc | Trạng thái | Bằng chứng |
|---|---|---|
| Tọa độ hai đầu đo ở 361 góc nguyên, đi xuôi, đi ngược, dừng, nhảy, lặp, và 48 góc lẻ | PASS | Job "kiểm động học", 63 trên 63 việc |
| Bốn cơ cấu theo seed: xoay và dời cả cụm, đảo chiều trục, tay quay với con trượt, cần lắc có rãnh | PASS | Cùng job |
| STEP cả cụm đọc bằng Open CASCADE ở 0°, 90°, 180°, 270° và ba góc lẻ, cho cả R1 và R2 | PASS, 14 tệp; thêm 8 tệp của bốn cơ cấu theo seed | Cùng job |
| Va chạm nằm giữa hai góc sạch: trụ ở 2,5°, trụ lệch chỗ theo seed, và trụ cách 0,02 mm không được báo nhầm | PASS | Cùng job |
| Khớp thiếu, khớp trái nhau, sai trục, quá hành trình, chốt ra khỏi rãnh, đặt lệch chỗ | PASS: đúng loại lỗi, không lưu mốc được | `e2e/chuyen-dong.mjs`, job chuyen-dong trên Windows |
| Có va chạm thì người và AI đều không duyệt được; gói chẩn đoán không có STEP và luôn mang nhãn chưa đạt | PASS | Cùng phép thử |
| Sửa một số trong bảng, đổi chỗ hai góc, dời khối trong STEP, rồi khai lại mã băm cho khớp | PASS: đều bị bắt | Cùng phép thử |
| Tua nhanh, dừng, mở lại, mất kho, mô hình đổi giữa chừng: số cũ không đứng dưới nhãn mới | PASS | Cùng phép thử; `test/chuyen-dong.test.mjs` |
| Đúng số lỗ, rãnh, thành đã khai; nguồn của từng số; chi tiết bị dời mà thể tích như cũ | PASS, mười tấm thử | Cùng phép thử |
| Nguồn góc do firmware mô phỏng phát | PASS, **là lệnh, không phải phép đo**; chỉ có trong phép thử | `e2e/truc-buoc/`; cùng job |
| Hồi quy vòng 8: cụm giá đỡ R1, R2, ống lệch 1 mm, biến thể theo seed | PASS, 17 trên 17 tệp STEP | Job "chấm STEP của cụm tham số" |
| Cài mới: Claude Desktop, Claude Code, Codex | PASS | Lượt Personal, ba job |
| Nâng cấp từ cặp 7.1, 7.2 và vòng 8 có dữ liệu, phiên client cũ còn mở, Rollback, quay lại | PASS | Lượt Personal, ba job |
| CAD3D cũ chưa có chuyển động | PASS: màn mới nói rõ là chưa có, không báo lỗi cấu hình | `npm test` |
| Phép thử nhỏ của ứng dụng | PASS: 138 trên Linux, 124 trên Windows | `npm test` |
| Bộ test Rust của CAD3D | PASS: 527 bài trên Windows, đúng commit đã ghim, 0 bỏ qua. Thêm 431 bài của bốn phần ứng dụng trên Linux, chạy tay ở phía Lab với `4c1534aa`, có cùng mã chương trình | Lượt Personal, job Codex |
| CI của repo cad3d tại đúng SHA | 16 trên 16 mục đạt, **theo báo cáo của phiên CAD3D**; Lab không tự đọc được. Một phép thử hộp chọn thư mục bị bỏ qua trên Windows | [Lượt 51907782577](https://github.com/vansyson1308/cad3d/actions/runs/51907782577) |
| Một AI mới, chỉ có mô tả công cụ và một yêu cầu bằng lời | PASS một lần, ở máy đám mây, với bản CAD3D trước `7dee2b35`; xem bên dưới | Không phải `OWNER_CONNECTED` |
| Trace của vỏ đèn | **Chưa hỗ trợ**, không tính là đạt | Như vòng 8 |
| Đo trên vật thật, ma sát, độ rơ, độ bền | **Chưa kiểm** | Không có vật thật |
| `OWNER_CONNECTED`; Windows 10 và 11 thật; Smart App Control | **Chưa thử** | Chỉ máy của chủ dự án chứng minh được |
| `TRIAL`, `PUBLIC` | **BLOCKED** | Không đổi so với vòng 7.1 |

## Sai số so với công thức riêng của Lab

Mức cho phép là 0,00001 mm, viết và đẩy lên nhánh trước khi Lab thấy kết quả chuyển động đầu tiên của CAD3D. Đây là sai số toán học, không phải dung sai chế tạo. Số dưới lấy từ lượt CI, 361 góc nguyên:

| Bài | Đầu đo | Lớn nhất | RMS |
|---|---|---|---|
| R1: bán kính A 12, pha 0; B 8, pha +30° | A | 2,2e-15 mm | 2,9e-16 mm |
| | B | 4,9e-15 mm | 1,8e-15 mm |
| R2: B 10, pha −15° | A | 2,2e-15 mm | 2,9e-16 mm |
| | B | 5,3e-15 mm | 1,6e-15 mm |
| Bốn cơ cấu theo seed, mọi dãy | cả hai | 2,1e-14 mm | 1,1e-14 mm |

Bộ kiểm không gọi bộ giải của CAD3D và không lấy đáp án từ câu trả lời của nó. Nó còn tự tính lại mã tư thế ở từng góc, từng dòng CSV và từng tệp STEP. Seed của lượt CI là `51907936921-1`; các lượt ở máy Linux với cùng mã chương trình dùng thêm seed `827ed542da60` và `e48a0db8da5d`.

Phiên CAD3D đọc được mã sinh biến thể trên nhánh và đã tự chạy với seed của họ. Seed của CI chỉ có khi lượt chạy bắt đầu, sau khi SHA đã ghim.

## Lượt thử với một AI mới

Một agent chưa biết gì về dự án nhận mô tả công cụ của CAD3D và một yêu cầu bằng lời: hai chốt trên một trục đẩy hai con trượt vuông góc, kích thước khác bài mẫu. Nó tự dựng xong sau 11 lần gọi; một lần sai ở khớp trượt và tự sửa theo lời báo lỗi. Tọa độ ở bốn góc trùng công thức riêng, lệch dưới 3e-15 mm. Mô hình dừng ở bản nháp chờ người duyệt, nên chưa có STEP để đối chiếu.

Agent gọi MCP qua một lệnh nhỏ, không qua Claude Desktop, Claude Code hay Codex trên máy thật. Những chỗ mô tả làm nó vấp đã được CAD3D sửa trong commit ghim ở trên, và ghi trong [hướng dẫn](chuyen-dong.md).

## Bằng chứng tải về được

Trong [lượt 51907936921](https://github.com/vansyson1308/labwired-core/actions/runs/51907936921), không artifact nào dưới đây chứa ứng dụng:

| Artifact | Có gì | Giữ tới |
|---|---|---|
| `bang-chung-dong-hoc` | Mô hình, hợp đồng, STEP ở từng góc, bảng tư thế và CSV, sai số, seed, ảnh màn hình, nhật ký đã lọc, bộ kiểm độc lập chạy lại được | 25/01/2027 |
| `hinh-hoc-cum-tham-so`, `cham-hinh-cum-tham-so` | Hồi quy vòng 8: ZIP, STEP, báo cáo đo | 25/01/2027 |
| `kiem-thu-chuyen-dong` | Ảnh màn hình, lệnh MCP đã lọc, thời gian | 02/01/2027 |

Chạy lại bộ kiểm trên bằng chứng đã tải, cần Python có `cadquery-ocp==8.0.1.1.0`:

```bash
python -I apps/hardware-demo/dong-hoc/kiem.py bai /tmp/bang-chung/dong-hoc
```

## Lỗi tìm ra trong vòng này, đã sửa trước khi chốt

| Lỗi | Ở đâu | Nay |
|---|---|---|
| Đã xét hết mọi góc và có lấn, nhưng màn vẫn hiện dòng xanh "đã chứng minh" | Ứng dụng | Hiện đỏ, ghi rõ có chỗ không đạt |
| Biến thể tay quay của Lab tự đâm vào đầu rãnh 25 mm³ | Phép thử của Lab, **CAD3D đã bắt đúng** | Sửa khoảng rút, thêm phép thử cho 2000 seed |
| Bộ đọc của Lab hiểu sai chỗ bắt đầu và chỗ hết lấn, vì hợp đồng chưa nói đó là cặp góc | Cả hai | Sửa bộ đọc; hợp đồng đã ghi rõ |
| Hợp đồng nói mỗi tư thế có mã, chương trình chưa ghi | CAD3D | Đã ghi, Lab tính lại được |
| Khớp quay có giới hạn vắt qua 180° bị báo quá hành trình; hai vòng khớp nối tiếp bỏ sót tư thế kỳ dị | CAD3D tự tìm ra | Đã sửa ở phía họ |

## Thời gian đo được

Mỗi số là một lần đo. Máy ở nhà sẽ khác.

| Việc | Thời gian |
|---|---|
| Cài mới trên Windows: Claude Desktop, Claude Code, Codex | 5 phút 48 giây; 6 phút 07 giây; 9 phút 11 giây |
| Nâng cấp từ vòng 8; 7.2; 7.1 | 6 phút 51 giây; 5 phút 26 giây; 7 phút 25 giây |
| Giải 361 góc (Linux) | 0,10 đến 0,11 giây |
| Quét va chạm cả vòng (Linux) | 0,3 đến 1,1 giây |
| Duyệt một cụm có khớp trên trang CAD3D, gồm quét cả hành trình (Linux) | 1,4 đến 2,1 giây |
| Xuất hồ sơ hành trình có 7 tệp STEP (Linux) | 0,6 giây |

## Kiểm và cập nhật

Bản vòng 8 đang chạy tốt thì không bắt buộc cập nhật. Cách làm: [Cập nhật khi đã có ứng dụng](../PERSONAL-SETUP.md#cập-nhật-khi-đã-có-ứng-dụng). Dùng thế nào: [chuyen-dong.md](chuyen-dong.md).

## Giới hạn

- Khớp lý tưởng, chi tiết cứng. Không nói về lực, ma sát, độ rơ, dung sai, độ bền hay cách lắp.
- Một trục dẫn cho mỗi cụm. Một tệp STEP chỉ giữ một tư thế; hành trình nằm ở bảng số.
- "Đã chứng minh cả đoạn" là kết luận của phép quét trong CAD3D. Bộ kiểm của Lab chỉ thử lại ở những chỗ có đáp án riêng: các khoảng lấn đã biết và những cụm được dựng cho hở.
- Đoạn chưa chứng minh xong không cản việc duyệt; màn và hồ sơ ghi rõ, và hồ sơ đó không được tính là đạt.
- Hồ sơ hành trình xuất bằng các bản thử CAD3D trước `4c1534aa` phải xuất lại.
- `main` **chưa có** ứng dụng này.
- Các giới hạn khác của [vòng 7.2](round7.2-results.md#giới-hạn) và [vòng 8](round8-results.md#giới-hạn) còn nguyên, trừ hai điều vòng 9 đã làm: cụm chuyển động, và nguồn của từng số.
