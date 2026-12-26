# Chuyển động: khai khớp, hỏi góc, đọc kết quả

Dành cho agent đã đọc [thiết kế tham số](thiet-ke-tham-so.md), và cho người ngồi cạnh nó. Dùng khi một cụm có một trục quay kéo các chi tiết khác, và cần biết ở mỗi góc trục thì chúng đứng đâu.

CAD3D giữ khớp, giải tư thế và thử khối. Màn **Chuyển động** chỉ hỏi và hiện câu trả lời; nó không tự tính tọa độ nào, và không hoạt cảnh nào chạy trước kết quả.

## Người dùng làm gì

1. Mở mô hình trong **Thiết kế tham số**, bấm **Chuyển động**. Cụm không khai khớp thì màn nói là đứng yên, không phải lỗi.
2. Kéo thanh góc, gõ góc, hoặc bấm **Chạy**. Số luôn ghi rõ là của góc nào. Số mờ đi là số cũ, đang chờ câu trả lời mới.
3. **Tính hành trình** cho đồ thị, bảng và tệp CSV. Góc nào hỏng thì có nút đưa tới đúng góc đó.
4. Đọc bảng **Đã kiểm tới đâu** trước khi tin. Năm dòng là năm việc khác nhau, dòng trên đạt không kéo dòng dưới đạt theo.

Kéo góc không đổi phiên bản, mốc hay việc duyệt. Đổi tham số, khớp, giới hạn hay khoảng góc thì phải duyệt lại.

## Agent khai khớp thế nào

`cad_capabilities` phải có `motion.schema` là `hsa.motion/v1` trong mục `parametric` của `projectKinds`. Không có thì bản CAD3D này chỉ làm được cụm tĩnh. Mục đó nói luôn các loại khớp, giới hạn và thứ chưa có.

Khớp nằm trong khối `motion` của chính mô hình. Ví dụ đủ để chạy: một chốt trên đĩa quay đẩy một thanh trượt có rãnh.

```json
{
  "schema": "hsa.parametric-model/v1",
  "parameters": { "tay": { "title": "Bán kính quay của chốt", "kind": "length", "value": 10 } },
  "parts": {
    "khung": {
      "profiles": { "day": { "loops": { "ngoai": { "polygon": [[-40, -30], [40, -30], [40, 30], [-40, 30]] } } } },
      "features": { "khoi": { "op": "extrude", "profile": "day", "from": -4, "to": -1 } },
      "body": "khoi"
    },
    "dia": {
      "profiles": {
        "vong": { "loops": { "ngoai": { "circle": { "diameter": 30 } } } },
        "chot": { "loops": { "ngoai": { "circle": { "center": [{ "param": "tay" }, 0], "diameter": 4 } } } }
      },
      "features": {
        "than": { "op": "extrude", "profile": "vong", "to": 3 },
        "mau": { "op": "extrude", "profile": "chot", "to": 9 },
        "ca": { "op": "union", "of": ["than", "mau"] }
      },
      "body": "ca"
    },
    "truot": {
      "profiles": { "thanh": { "loops": {
        "ngoai": { "polygon": [[-6, -20], [6, -20], [6, 20], [-6, 20]] },
        "ranh": { "polygon": [[-2.2, -14], [2.2, -14], [2.2, 14], [-2.2, 14]] }
      } } },
      "features": { "khoi": { "op": "extrude", "profile": "thanh", "to": 3 } },
      "body": "khoi"
    }
  },
  "occurrences": {
    "khung": { "part": "khung" },
    "dia": { "part": "dia" },
    "truot": { "part": "truot", "place": [{ "translate": [{ "param": "tay" }, 0, 5] }] }
  },
  "motion": {
    "schema": "hsa.motion/v1",
    "ground": ["khung"],
    "joints": {
      "truc": { "title": "Trục đĩa", "type": "revolute", "base": { "on": "khung" }, "moving": { "on": "dia" } },
      "ray": { "title": "Đường trượt", "type": "prismatic", "min": -11, "max": 11,
        "base": { "on": "khung", "origin": [0, 0, 5], "axis": [1, 0, 0], "x": [0, 1, 0] },
        "moving": { "on": "truot", "axis": [1, 0, 0], "x": [0, 1, 0] } },
      "chot": { "title": "Chốt trong rãnh", "type": "pin_in_slot", "min": -12, "max": 12,
        "pin": { "on": "dia", "origin": [{ "param": "tay" }, 0, 0] },
        "slot": { "on": "truot", "x": [0, 1, 0] } }
    },
    "driver": { "joint": "truc", "from": 0, "to": 360 },
    "probes": { "thanh": { "title": "Tâm thanh trượt", "on": "truot", "in": "khung" } }
  }
}
```

Bốn điều hay sai:

- Điểm và trục của khớp ghi trong hệ của **từng chi tiết**, trước khi đặt vào cụm. Dời cả cụm thì không phải sửa khớp.
- Các chi tiết phải được đặt sẵn đúng một tư thế của cơ cấu, nếu không thì CAD3D báo `placement_off`.
- `min`, `max` là giá trị tuyệt đối của khớp, không phải độ dời từ chỗ đang đứng.
- Cho góc trục rồi mà còn chi tiết tự do là `underconstrained`. Hỏi người dùng khớp còn thiếu; đừng tự chọn vị trí cho nó.

## Agent hỏi góc thế nào

`cad_motion_solve` nhận `project`, `contentHash` và `angles`, góc nào cũng được, thứ tự nào cũng được:

```json
{ "project": "…", "contentHash": "…", "angles": [0, 90, 37.5], "geometry": true }
```

Luôn gửi `contentHash` của lần `cad_open` gần nhất. Trả về `stale_content` nghĩa là mô hình đã đổi: bỏ hết số cũ, mở lại rồi hỏi lại. Không có `geometry` thì chưa ai thử xem các khối có lấn nhau không.

| Trường trong `states` | Đúng nghĩa là | Không nghĩa là |
|---|---|---|
| `kinematicSolved` | Cả khoảng của trục dẫn, góc nào cũng có đúng một tư thế | Các khối không đụng nhau |
| `geometryVerified` | Đã thử khối ở những góc đã hỏi và không cặp nào lấn nhau | Những góc ở giữa cũng sạch |
| `pathCoverage` | Biết tới đâu về đoạn nằm giữa các góc | |
| `commandSource` | Góc do ai đưa ra | Trục thật đã quay |
| `physicallyMeasured` | Luôn sai: chưa có phép đo nào trên vật thật | |

## Kết quả nói được gì

Đây là hình học của khớp lý tưởng. Nó không nói về lực, ma sát, độ rơ, dung sai, độ bền, động cơ có kéo nổi hay không, và không có phép đo nào trên vật thật. Lịch bước trên màn là lệnh thử do ứng dụng đặt ra, không phải phản hồi của động cơ.
