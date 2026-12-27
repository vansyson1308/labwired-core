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
3. Đọc hai điều màn hình nói trước khi chạy: đường được chấm nằm trong vùng nào, phần nào của máy chưa ai chấm; và lượt **về gốc**. Trục về gốc trước mọi lượt chạy, từ một góc chưa ai biết, kéo đầu công tác qua cả những đoạn hạ xuống mặt làm việc. Chưa có chứng minh nào về khoảng hở lúc đó. Trên máy thật phải bỏ phôi hoặc nhấc đầu công tác ra trước.
   Rồi bấm **Chạy**. Một lần mất từ vài giây tới nửa phút, và cả chương trình không quá 8 giây mô phỏng.
4. Kéo thanh thời gian, hoặc bấm **Xung trước**, **Xung sau**. Chân, góc đã lệnh, góc của mô hình, công tắc và đầu công tác cùng đi theo một con trỏ. **Tới chỗ lệch nhất** đưa tới đúng xung đó.
5. Tải bảng từng xung. Có đường mục tiêu và mốc đã duyệt thì tải thêm trace `hsa.drive-trace/v1` và báo cáo `hsa.path-integration/v3`.

## Agent gọi thế nào

Ba lần gọi cho một lần chạy:

| Bước | Công cụ | Lấy gì cho bước sau |
|---|---|---|
| Chạy. Cùng cấu hình thì luôn ra cùng mã `run` | `lab_run_axis` | `run`, `angles.grid` |
| Hỏi CAD3D tư thế của cả vòng ở đúng lưới đó | `cad_path_check`, `grid` | `atGrid`, `proof`, `scope` |
| Nhận kết luận từng tầng | `lab_report_axis_run`, `grid` là `atGrid` của bước trên | |

Chạy lại cùng cơ cấu với tốc độ hay lỗi khác thì chỉ cần bước 1 và 3: Mạch Lab nhớ tư thế theo mã nội dung của cơ cấu. Báo cáo mặc định là bản ngắn; cần bảng đủ thì xin thêm bằng `include`. Cách cũ vẫn dùng được: `lab_read_axis_run` với `what: "angles"` từng trang, `cad_motion_solve`, rồi gửi `[độ, x, y, z]` vào `poses`; cơ cấu không có đường mục tiêu thì chỉ có cách này. `lab_verify_axis_run` chạy lại để đối chiếu mã.

Muốn chấm theo thời gian thì sau khi về gốc phải là **đúng một lượt quay liền**, ít nhất ba vòng (`turn` 1080°), và cả chương trình không quá 8 giây mô phỏng. Góc bật nguồn không trúng lưới bước thì có hai lưới góc, phải hỏi cả hai, và không lập được `hsa.drive-trace/v1`.

Chờ, hủy, quá giờ: một lần gọi trả lời khi chạy xong, tối đa 55 giây; quá thì lỗi `timeout`, không có số dở dang nào được giữ. Gọi lại cùng cấu hình là an toàn. Mạch Lab giữ một số ít lần chạy gần nhất; lần đã bị đẩy ra thì lỗi `run-gone`, và chạy lại đúng cấu hình đó ra đúng mã cũ. Mọi lỗi nêu tên trường và cách làm tiếp.

`x, y, z` là trường `at` của đầu đo, trong trục của khung. Thiếu góc nào thì báo cáo nói thiếu, không nội suy.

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

Hai câu trả lời đi kèm, vì đầu công tác đúng chỗ chưa có nghĩa là trục chạy đúng:

| | Hỏi gì | Gồm mục nào của bảng dưới |
|---|---|---|
| `onPath` | Đầu công tác có ở trong ngưỡng của đường không | Các mục tính bằng mm |
| `onTime` | Trục có chạy đủ, đúng hạn, không mất bước không | `turns`, `order`, `deadline`, `phase` |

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
| `deadline`, xung cuối của **từng** vòng, kể cả vòng cuối, sớm hay muộn so với hạn | tới một nhịp danh nghĩa cộng 1 µs |
| `phase`, số bước mà mô hình trục thiếu hoặc thừa ở cuối vòng | 0 |

Hạn của vòng thứ *n* là `startUs + n × cycleUs`. Ngưỡng của `deadline` là `cycleUs / stepsPerTurn + 1 µs`, tính theo từng lịch: 313,5 µs với 3200 bước và một giây mỗi vòng. Trễ đúng bằng ngưỡng là đạt, thêm một micro giây là trượt. Hai mục này có từ vòng 11, vì trước đó một xung cuối đến muộn cả giây, hay một trục hụt bước trong lúc đầu công tác đứng nghỉ, vẫn được gọi là đạt: đầu công tác không nhúc nhích nên không mục nào khác thấy.

`phase` đọc góc của **mô hình**. Trên máy thật chỉ có công tắc gốc, và công tắc chỉ nói đóng hay mở: nó không cho biết trục đang ở góc nào, càng không cho biết đã hụt mấy bước.

Mỗi mục có số, ngưỡng, chỗ xấu nhất và một trong bốn trạng thái. Có số vượt ngưỡng là `FAIL`. Thiếu tư thế, thiếu vòng hay thiếu lịch là `INCONCLUSIVE` hoặc `BLOCKED`, không bao giờ là `PASS`. Riêng tầng `geometry` thiếu tư thế thì luôn là `BLOCKED` và nêu góc thiếu. Dừng giữa chừng là `FAIL`: trục đứng lại mà lịch đi tiếp.

Khoảng xét bắt đầu một nhịp trước xung tiến đầu tiên và kéo dài đúng số vòng đã đặt. Trạng thái ở một thời điểm tính cả mọi xung cùng thời điểm đó. Giữa hai xung trục đứng yên còn lịch vẫn đi, nên chỗ xấu nhất luôn ở ngay trước hoặc ngay sau một xung, hoặc ở mốc đổi đoạn; cả hai phía đều được xét, không lấy mẫu theo lưới.

Đường mục tiêu chỉ được đặt ngưỡng **chặt hơn** bảng này. Đặt rộng hơn thì bảng vẫn chấm theo số ở trên, và báo cáo nêu tên chỗ đã khai rộng. Chính sách có tên và phiên bản, `hsa.timed-policy/v2`, nằm ở repo cad3d. Lab không có bảng ngưỡng thứ hai: lúc đóng gói và lúc thử, mã của nó được đối với đúng tệp ở commit cad3d đã ghim.

Báo cáo cũ không được đọc là đạt theo bảng này: `hsa.path-integration/v1` của vòng 10 không có bảng, `v2` của vòng 10.1 không có `deadline`, `phase` và phạm vi chưa chấm. Mở được, xem được, nhưng muốn có kết luận mới thì chạy lại; tệp cũ giữ nguyên.

### Lịch nào chấm được

| Lịch | Được không |
|---|---|
| Góc bắt đầu khác 0, mặt vẽ khác 0, số bước và tốc độ khác | Được, tính theo đúng giá trị đó, không thay ngầm bằng 0 hay 360 |
| Quá 5000 bước mỗi giây, hoặc quá 8 giây mô phỏng | Từ chối trước khi chạy |
| Dưới ba vòng, hoặc nhiều lượt quay rời nhau | Chạy được, tầng thời gian là chưa kết luận |
| Trace có `drive.zeroDeg` khác 0 | Từ chối: chưa có quy tắc nào nói các góc khác phải đổi theo thế nào |
| Đề khác bài chuẩn của vòng 10, đưa vào bộ chấm Python riêng | Bộ chấm đó nói không chấm và dừng, không ra số |

### Phần chưa ai chấm

Lời "đạt" chỉ nói về **một** đầu công tác đã nêu tên. Báo cáo luôn kèm `scope`: đầu nào được chấm; chi tiết chuyển động nào khác chưa chấm, kèm đầu đo của nó; đầu đo nào nằm trên chính chi tiết đưa đầu công tác đi mà cũng không có đường mục tiêu; khớp nào chưa ai kiểm có gì đỡ; và cả máy là `NOT_JUDGED`. Trang hiện cùng nội dung trước khi duyệt và trước khi chạy. Mạch Lab tự tính phạm vi này từ mô hình rồi mới so với lời của CAD3D. CAD3D kể thiếu một chi tiết chưa chấm so với phần tự tính, hay để một chi tiết chuyển động không ở bên nào, thì dừng; kể thêm thì nhận, vì đó là nói ít đi.

Thêm một đầu ra phụ trên cùng trục thì khai bằng tay trong mô hình, ở mức thử nghiệm: [từ đường vẽ tới cơ cấu](tu-duong-ve.md#đầu-ra-phụ-trên-cùng-trục).

### Báo cáo được đối với cái gì

Mã băm trong báo cáo không tự chứng minh được mình. Khi lập và khi đọc lại, các mã được tính lại từ byte gốc: hợp đồng và chính sách từ commit cad3d đã ghim, chứng minh từ hồ sơ đã xuất, trace từ chính tệp trace. Lịch, số bước, góc đã lệnh, góc của mô hình, phần dư 360°, thứ tự sự kiện và cấu hình được tính lại từ lần chạy. Lệch chỗ nào thì nêu tên trường, giá trị đọc được và giá trị phải có. Hình học đạt vẫn ghi là đạt; chỉ tầng tích hợp bị chặn.

Với bài hai nét của [vòng 10](../apps/hardware-demo/ve-duong/README.md), 800 bước mỗi vòng **không đạt** tầng thời gian dù cơ cấu hoàn hảo: giữa hai xung đầu bút trễ tới 0,126 mm. 3200 bước thì đạt. Không có chỗ nào tự đổi số bước để ra kết quả đạt.

## Chưa có

Tăng giảm tốc, quán tính, độ rơ, cộng hưởng, dòng điện, và độ chính xác thật của vi bước. Tốc độ quá 5000 bước mỗi giây thì firmware từ chối.
