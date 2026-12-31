# Trục mô phỏng: chạy firmware, xem đầu công tác lệch bao nhiêu

Dành cho agent đã đọc [chuyển động](chuyen-dong.md), và cho người ngồi cạnh nó. Dùng khi đã có một cơ cấu một trục quay trong CAD3D và cần biết điều khiển bằng động cơ bước thì đầu công tác đi thế nào theo thời gian.

Firmware ATmega328P thật chạy trong engine LabWired và phát STEP, DIR, EN. Trục, tải và công tắc gốc là mô hình số. Không cổng COM, không động cơ, không phép đo nào trên vật thật.

## Bốn thứ tách nhau

| Thứ | Từ đâu ra |
|---|---|
| Lịch yêu cầu | Tốc độ đều, tính từ một nhịp trước xung đầu của lượt quay |
| Lệnh đã phát | Từng sườn chân mà engine ghi lại, giờ tính từ chu kỳ của vi điều khiển |
| Góc của mô hình | Chỉ đi theo sườn STEP. Mất bước thì chỉ nó đổi |
| Công tắc gốc giả lập | Đọc góc của mô hình, không đọc góc đã lệnh |

Bộ điều khiển chỉ thấy công tắc. Mất bước giữa vòng thì nó không biết cho tới khi trục đi qua gốc, và lệch ít hơn ngưỡng của firmware thì không bao giờ báo. Màn hình và báo cáo ghi rõ ai biết điều gì.

## Người dùng làm gì

1. Mở cơ cấu ở màn **Chuyển động**, bấm **Chạy với trục và firmware mô phỏng**.
2. Chọn số bước mỗi vòng, tốc độ, chiều, số vòng, góc lúc bật nguồn. Muốn thử lỗi thì chọn mất một bước, mất nhiều bước, công tắc kẹt đóng hay hở.
3. Bấm **Chạy**. Trục luôn về gốc trước.
4. Kéo thanh thời gian, hoặc bấm **Xung trước**, **Xung sau**. Chân, góc đã lệnh, góc của mô hình, công tắc và đầu công tác cùng đi theo một con trỏ. **Tới chỗ lệch nhất** đưa tới đúng xung đó.
5. Tải bảng từng xung. Có đường mục tiêu và mốc đã duyệt thì tải thêm trace `hsa.drive-trace/v1` và báo cáo `hsa.path-integration/v1`.

## Agent gọi thế nào

| Bước | Công cụ |
|---|---|
| Chạy. Cùng cấu hình thì luôn ra cùng mã `run` | `lab_run_axis` |
| Lấy các góc cần tư thế, từng trang | `lab_read_axis_run`, `what: "angles"` |
| Hỏi CAD3D đúng các góc đó | `cad_motion_solve` |
| Gửi lại `[độ, x, y, z]`, nhận báo cáo từng tầng | `lab_report_axis_run` |
| Chạy lại để đối chiếu mã | `lab_verify_axis_run` |

`x, y, z` là trường `at` của đầu đo, trong trục của khung. Thiếu góc nào thì báo cáo nói thiếu, không nội suy. Một lần chạy dài nhất 8 giây mô phỏng, mất khoảng nửa phút.

```json
{ "stepsPerTurn": 3200, "speedDegPerS": 360, "program": [{ "do": "home" }, { "do": "turn", "degrees": 1080 }], "fault": { "kind": "lost_steps", "afterPulse": 200, "count": 1 } }
```

## Đọc báo cáo

| Tầng | Hỏi gì |
|---|---|
| `drive` | Firmware có làm xong chương trình không |
| `mechanical` | CAD3D có chứng minh cơ cấu đi đúng đường ở mọi góc không. Mạch Lab chép lại lời đó |
| `quantization` | Bước gần nhất cách góc lý tưởng bao xa |
| `timing` | Lúc đó bước đáng lẽ đã tới đâu so với bước đã phát |
| `stepLoss` | Góc của mô hình cách góc đã phát bao xa |
| `geometry` | Đầu công tác ở đúng các góc có bước so với đường mục tiêu |
| `total` | Mọi sai số cộng lại theo thời gian, kể cả ngay trước và ngay sau từng xung |

Mỗi tầng là đạt, không đạt, chưa kết luận hoặc bị chặn. Cả chuỗi chỉ đạt khi mọi tầng đạt. Không có đường mục tiêu thì ba tầng cuối và tầng cơ khí bị chặn: máy vẫn chạy được, nhưng không có gì để nói nó đi đúng.

Ngưỡng lấy từ đường mục tiêu, mặc định 0,10 mm. Với bài hai nét của [vòng 10](../apps/hardware-demo/ve-duong/README.md), 800 bước mỗi vòng **không đạt** tầng thời gian dù cơ cấu hoàn hảo: giữa hai xung đầu bút trễ tới 0,126 mm. 3200 bước thì đạt. Không có chỗ nào tự đổi số bước để ra kết quả đạt.

## Chưa có

Tăng giảm tốc, quán tính, độ rơ, cộng hưởng, dòng điện, và độ chính xác thật của vi bước. Tốc độ quá 5000 bước mỗi giây thì firmware từ chối.
