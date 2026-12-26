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
3. Bấm **Chạy**. Trục luôn về gốc trước. Về gốc cũng kéo đầu công tác đi theo, nên trên vật thật bút có thể vạch lên giấy: mô phỏng không cảnh báo chuyện này.
4. Kéo thanh thời gian, hoặc bấm **Xung trước**, **Xung sau**. Chân, góc đã lệnh, góc của mô hình, công tắc và đầu công tác cùng đi theo một con trỏ. **Tới chỗ lệch nhất** đưa tới đúng xung đó.
5. Tải bảng từng xung. Có đường mục tiêu và mốc đã duyệt thì tải thêm trace `hsa.drive-trace/v1` và báo cáo `hsa.path-integration/v2`.

## Agent gọi thế nào

| Bước | Công cụ |
|---|---|
| Chạy. Cùng cấu hình thì luôn ra cùng mã `run` | `lab_run_axis` |
| Lấy các góc cần tư thế, từng trang | `lab_read_axis_run`, `what: "angles"` |
| Hỏi CAD3D đúng các góc đó | `cad_motion_solve` |
| Gửi lại `[độ, x, y, z]`, nhận báo cáo từng tầng | `lab_report_axis_run` |
| Chạy lại để đối chiếu mã | `lab_verify_axis_run` |

Muốn chấm theo thời gian thì sau khi về gốc phải là **đúng một lượt quay liền**, ít nhất ba vòng (`turn` 1080°), và cả chương trình không quá 8 giây mô phỏng. Tư thế của cả vòng lấy bằng một lần `cad_path_check` có `grid`. Góc bật nguồn không trúng lưới bước thì có hai lưới góc, phải hỏi cả hai, và không lập được `hsa.drive-trace/v1`.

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
| `total` | Cả bảng điều kiện dưới đây theo thời gian thật của từng xung. Trượt một mục là trượt cả tầng |

Mỗi tầng là đạt, không đạt, chưa kết luận hoặc bị chặn. Cả chuỗi chỉ đạt khi mọi tầng đạt. Không có đường mục tiêu thì ba tầng cuối và tầng cơ khí bị chặn: máy vẫn chạy được, nhưng không có gì để nói nó đi đúng.

### Bảng điều kiện theo thời gian

| Điều kiện | Ngưỡng |
|---|---|
| `xyMax`, XY lệch lịch nhiều nhất | tới 0,10 mm |
| `xyRms`, XY trung bình bình phương, chia cho đúng thời gian | tới 0,05 mm |
| `zMax`, Z lệch lịch, **kể cả khi đang nhấc và hạ** | tới 0,10 mm |
| `zDrawing`, Z khi vẽ | tới 0,05 mm |
| `zClear`, Z thấp nhất khi chuyển, tính từ mặt vẽ | từ 2 mm |
| `xyLifting`, XY khi nhấc và hạ | tới 0,05 mm |
| `closing`, đầu công tác so với chỗ xuất phát lúc hết **từng** vòng | tới 0,01 mm |
| `turns`, số vòng đã đi hết | từ 3 |
| `order`, xung nối tiếp, đủ, và hết mỗi vòng thì đúng số bước của vòng đó | |

Mỗi mục có số, ngưỡng, chỗ xấu nhất và một trong bốn trạng thái. Có số vượt ngưỡng là `FAIL`. Thiếu tư thế, thiếu vòng hay thiếu lịch là `INCONCLUSIVE` hoặc `BLOCKED`, không bao giờ là `PASS`. Dừng giữa chừng là `FAIL`: trục đứng lại mà lịch đi tiếp.

Khoảng xét bắt đầu một nhịp trước xung tiến đầu tiên và kéo dài đúng số vòng đã đặt. Trạng thái ở một thời điểm tính cả mọi xung cùng thời điểm đó. Giữa hai xung trục đứng yên còn lịch vẫn đi, nên chỗ xấu nhất luôn ở ngay trước hoặc ngay sau một xung, hoặc ở mốc đổi đoạn; cả hai phía đều được xét, không lấy mẫu theo lưới.

Đường mục tiêu chỉ được đặt ngưỡng **chặt hơn** bảng này. Đặt rộng hơn thì bảng vẫn chấm theo số ở trên, và báo cáo nêu tên chỗ đã khai rộng. Chính sách có tên và phiên bản, `hsa.timed-policy/v1`, nằm ở repo cad3d; báo cáo ghi mã SHA-256 của nó.

Báo cáo do bản vòng 10 lập (`hsa.path-integration/v1`) chưa có bảng này nên không được đọc là đạt. Chạy lại để có báo cáo mới; tệp cũ giữ nguyên.

Với bài hai nét của [vòng 10](../apps/hardware-demo/ve-duong/README.md), 800 bước mỗi vòng **không đạt** tầng thời gian dù cơ cấu hoàn hảo: giữa hai xung đầu bút trễ tới 0,126 mm. 3200 bước thì đạt. Không có chỗ nào tự đổi số bước để ra kết quả đạt.

## Chưa có

Tăng giảm tốc, quán tính, độ rơ, cộng hưởng, dòng điện, và độ chính xác thật của vi bước. Tốc độ quá 5000 bước mỗi giây thì firmware từ chối.
