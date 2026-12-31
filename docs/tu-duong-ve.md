# Từ đường muốn vẽ tới cơ cấu

Dành cho người có một đường muốn đầu công tác đi theo, và cho agent làm việc đó cùng họ. Kết quả là một cơ cấu trong CAD3D: một trục, ba cam đĩa, ba con trượt chồng nhau, một vòng 360° là một chu kỳ. Có sẵn cơ cấu rồi thì đọc [chuyển động](chuyen-dong.md).

## Người dùng làm gì

1. Đưa cho agent bảng góc và điểm: trục ở góc nào thì bút ở đâu, chỗ nào vẽ, chỗ nào nhấc. Đơn vị là mm và độ.
2. Đọc lại bảng mà agent ghi. Số nào agent tự chọn thì nó phải nói là tự chọn.
3. Xem kết luận về đường và về va chạm. Hai thứ này do CAD3D tính từ hình khối, không lấy từ đường mục tiêu.
4. Duyệt trên trang CAD3D. Không agent nào duyệt thay được. Duyệt nghĩa là đồng ý với các con số và giả định, **không** phải là kết luận máy chạy đúng.
5. Muốn biết chạy bằng động cơ bước thì ra sao: [trục mô phỏng](truc-mo-phong.md).

Câu mở đầu gửi cho client đã nối, thay phần trong ngoặc:

> Dùng hai công cụ hardware-studio. Dựng cơ cấu một trục, mỗi chu kỳ đúng một vòng, để bút đi theo bảng này: [góc, x, y, z, vẽ hay nhấc]. Số nào tôi chưa cho thì hỏi, hoặc ghi rõ là bạn chọn. Dựng xong thì kiểm đường và quét va chạm cả vòng, cho tôi biết chỗ lệch nhiều nhất ở góc nào, còn gì chưa chứng minh, còn gì là giả định. Đừng duyệt thay tôi.

## Agent gọi thế nào

| Bước | Công cụ |
|---|---|
| Dựng bản nháp từ đường. Dự án có sẵn thì gửi `project` và `version`, nhận một đề xuất | `cad_path_synthesize` |
| Tính lại đường thật từ khối và khớp, so với mục tiêu ở cùng góc | `cad_path_check` |
| Quét va chạm cả vòng, hỏi lại tới khi xong | `cad_motion_scan`, `from` 0, `to` 360 |
| Kiểm lại để có kết luận đủ tầng | `cad_path_check` |
| Hỏi đầu công tác ở vài góc | `cad_motion_solve` |
| Lưu mốc, sau khi **người dùng** đã duyệt | `cad_save_revision` |
| Xuất hồ sơ có `target.json` và `path-proof.json` | `cad_motion_export` |

Chưa quét thì tầng va chạm là BLOCKED và cả bài chưa đạt. Đó không phải là lỗi.

```json
{
  "schema": "hsa.path-target/v1",
  "title": "Chữ L",
  "frame": "khung",
  "tool": "dau",
  "units": { "length": "mm", "angle": "deg" },
  "turn": "ccw_seen_from_plus_z",
  "law": "poly345",
  "start": { "angle": 0, "at": [-2, 3, 2.5] },
  "segments": [
    { "id": "ha", "kind": "lower", "to": 40, "at": [-2, 3, 0] },
    { "id": "net-doc", "kind": "draw", "to": 110, "at": [-2, -3, 0] },
    { "id": "net-ngang", "kind": "draw", "to": 170, "at": [2, -3, 0] },
    { "id": "nhac", "kind": "lift", "to": 210, "at": [2, -3, 2.5] },
    { "id": "ve", "kind": "travel", "to": 330, "at": [-2, 3, 2.5] },
    { "id": "nghi", "kind": "dwell", "to": 360, "at": [-2, 3, 2.5] }
  ],
  "levels": { "drawing": 0, "clear": 2 },
  "tolerance": { "xyMax": 0.1, "xyRms": 0.05, "zMax": 0.1, "zDrawing": 0.05, "xyLifting": 0.05, "closing": 0.01 }
}
```

Đoạn đầu bắt đầu từ `start`; mỗi đoạn kết thúc ở góc `to`, điểm `at`. Đoạn cuối phải kết thúc ở 360° và đúng điểm đầu. `draw` ở mức `levels.drawing`, `travel` không thấp hơn `levels.clear`. `levels.clear` là ngưỡng cứng, không có dung sai: đặt thấp hơn độ cao đi chuyển, như 2 so với 2,5 ở trên, nếu không thì hụt một phần nghìn mm cũng là không đạt. Giữa hai mốc, đầu công tác đi theo luật `poly345`: 10u³ − 15u⁴ + 6u⁵, nên đứng yên ở mỗi mốc.

### Ai cho đoạn nào

Người dùng thường chỉ cho điểm và nét. Agent chia góc, thêm nhấc, hạ và đoạn quay về. Phải khai đúng như vậy, từng chỗ một, trong `sources` của `cad_path_synthesize`, `cad_create_model` hoặc `cad_propose`:

```json
{
  "target.segments.*.to": { "by": "agent", "evidence": "chia đều góc" },
  "target.segments.*.kind": { "by": "agent", "evidence": "tự thêm nhấc, hạ và quay về" },
  "target.segments.net-doc.kind": { "by": "user", "evidence": "nét dọc" },
  "target.segments.net-doc.xy": { "by": "user", "evidence": "điểm (-2; -3)" },
  "target.segments.ve.xy": { "by": "derived", "from": ["target.start.xy"], "evidence": "về điểm đầu" }
}
```

Tên cụ thể thắng dấu `*`. Chỗ không ai nói thì trang ghi **chưa rõ**, không đoán hộ. Tối đa 200 chữ mỗi lời, không ghi tên người hay đường dẫn máy.

Trang mô hình của ứng dụng có bảng từng đoạn: loại, góc, điểm, độ cao, mỗi ô kèm ai cho. Đọc bảng đó trước khi duyệt. Chỉ đổi người cho mà không đổi hình thì lời duyệt cũ vẫn hết hiệu lực. Đây là lời khai: không ai xác minh danh tính. Mô hình và hồ sơ của vòng 10 chỉ có một lời cho cả đường, và trang nói đúng như vậy.

Một điểm mà người dùng cho kích thước còn agent chọn chỗ đặt thì không phải của riêng ai: khai `by: "agent"` và viết trong `evidence` phần nào là của người dùng, ví dụ "nét dài 8 mm của người dùng, chỗ đặt do tôi chọn".

Đề không làm được thì CAD3D nói đoạn nào và giới hạn nào: `path_infeasible` là đã chứng minh cho loại cơ cấu này, `search_exhausted` chỉ là các cỡ đã thử không vừa. Nói lại đúng như vậy. Không tự nới `tolerance` hay sửa điểm để cho qua.

### Đổi đường của dự án có sẵn

Gửi `project` và `version` cho `cad_path_synthesize` thì nhận một đề xuất, và mốc cũ không đổi. Dự án đã có phần thêm bằng tay, hoặc số đã sửa, mà dựng lại sẽ mất thì CAD3D **từ chối** bằng mã `would_lose_work` và kể từng chỗ sẽ mất. Khi đó có hai cách: dựng thành dự án mới rồi thêm lại phần cần giữ, hoặc sửa trực tiếp bằng `cad_propose`. Hỏi người dùng, đừng tự chọn cách làm mất phần của họ.

### Đầu ra phụ trên cùng trục

Làm được ở mức **thử nghiệm**, không có bước tổng hợp: thêm một cam, con lăn, con trượt và một đầu đo vào mô hình bằng `cad_propose`, cùng kéo bởi trục có sẵn. Quét va chạm cả vòng bao gồm cả phần mới.

- Đường mục tiêu vẫn chỉ có một. Đầu ra phụ **không được chấm**, dù đường chính đạt. Trang, báo cáo và hồ sơ đều nêu tên nó là chưa chấm.
- Muốn biết nó ở đâu thì hỏi `cad_motion_solve` ở các góc cần, rồi tự so với yêu cầu. Nói với người dùng đó là số đọc ra, không phải kết luận đạt.
- Thanh trượt mới có gì đỡ không, có lắp được không: chưa ai kiểm.

## Kết quả nói được gì

- `PASS` cần đủ bốn thứ: chỉ một bậc tự do, đường danh nghĩa trong ngưỡng, cam và con lăn luôn tiếp xúc, cả vòng không va chạm.
- Mọi thứ là hình danh nghĩa và khớp lý tưởng. **Chưa có then hay chốt giữ cam trên trục, chưa có lò xo ép con lăn vào cam**, chưa tính lực, độ rơ, dung sai, độ bền, thứ tự lắp, động cơ. Danh sách nằm trong `assumptions` và `notChecked`, và đi cùng hồ sơ.
- `PASS` nói về một đầu công tác đã nêu tên. Cả máy luôn là chưa chấm.
- Đây chưa phải bản vẽ để đem đi gia công.
