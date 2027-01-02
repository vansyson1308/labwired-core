# Thiết kế tham số: hướng dẫn cho một client mới, bắt đầu từ kho trống

Dành cho agent (Claude Desktop, Claude Code hoặc Codex) vừa được nối với Hardware Studio AI, và cho người ngồi cạnh nó. Cài và nối: [PERSONAL-SETUP.md](../PERSONAL-SETUP.md).

Dùng khi muốn dựng một chi tiết hoặc một cụm tĩnh từ lời mô tả, không cần ảnh bản vẽ và không cần 13 số của tấm phẳng. Tấm phẳng từ ảnh bản vẽ vẫn đi theo màn "Từ bản vẽ".

## Người dùng làm gì

1. Mở màn **Thiết kế tham số**, viết yêu cầu có kích thước, chép lời nhờ mà ứng dụng soạn và dán vào phiên client mới.
2. Bản nháp hiện trong danh sách ngay sau khi AI tạo. Mở nó, đọc bảng tham số, số lần đặt và cảnh báo.
3. Bấm **Mở trang duyệt trong CAD3D**, xem hình và số, rồi duyệt. Chỉ người bấm trang đó mới duyệt được; ứng dụng và AI không có công cụ duyệt.
4. Lưu mốc và xuất hồ sơ, bằng nút trên màn hình hoặc nhờ AI.

Đổi tham số, công thức, số lần đặt hay vị trí thì phải duyệt lại. Mốc đã lưu và ZIP của nó không đổi.

## Agent gọi gì, theo thứ tự

Các ví dụ là tham số thật của công cụ. Tên trường và phép tính có thể nhiều hơn ở bản CAD3D sau, nên luôn đọc `cad_capabilities` trước thay vì chép từ đây.

**1. Khám phá.** `cad_capabilities` không cần tham số. Kiểm hai điều:

- `dataFolder` đúng thư mục kho mà ứng dụng hiện. Khác thì dừng và báo người dùng: đang nối nhầm kho.
- `projectKinds` có mục mang `schema` là `hsa.parametric-model/v1`. Không có thì bản CAD3D này chưa làm được; báo như vậy, đừng thay bằng tấm phẳng. Mục đó nói luôn cách viết mô hình (`grammar`), phép tính (`operators`), giới hạn (`limits`), thứ chưa có (`notOffered`) và thứ không kiểm (`notChecked`).

**2. Dựng nháp.** `cad_create_model`. Ví dụ này là một đĩa có vòng lỗ, bước góc tính từ số lỗ:

```json
{
  "name": "Đĩa có vòng lỗ",
  "model": {
    "schema": "hsa.parametric-model/v1",
    "parameters": {
      "duong_kinh": { "title": "Đường kính đĩa", "kind": "length", "value": 60 },
      "day": { "title": "Bề dày", "kind": "length", "value": 5 },
      "vong": { "title": "Bán kính vòng lỗ", "kind": "length", "value": 22 },
      "so_lo": { "title": "Số lỗ", "kind": "count", "value": 3, "min": 2, "max": 12 },
      "buoc": { "title": "Bước góc", "kind": "angle", "value": { "div": [{ "deg": 360 }, { "param": "so_lo" }] } }
    },
    "parts": {
      "dia": {
        "title": "Đĩa",
        "profiles": {
          "vien": { "loops": { "ngoai": { "circle": { "diameter": { "param": "duong_kinh" } } } } },
          "lo": { "loops": { "tron": { "circle": { "center": [{ "param": "vong" }, 0], "diameter": 4.5 } } } }
        },
        "features": {
          "khoi": { "op": "extrude", "profile": "vien", "to": { "param": "day" } },
          "mui": { "op": "extrude", "profile": "lo", "from": -1, "to": { "add": [{ "param": "day" }, { "mm": 1 }] } },
          "vong_mui": { "op": "circular_pattern", "of": "mui", "axis": {}, "count": { "param": "so_lo" }, "step": { "param": "buoc" } },
          "xong": { "op": "cut", "from": "khoi", "tools": ["vong_mui"] }
        },
        "body": "xong"
      }
    },
    "occurrences": { "dia": { "part": "dia" } }
  }
}
```

Câu trả lời có `project`, `version`, `contentHash`, `status` và `evaluation`. `status` khác `ready` thì đọc `evaluation.problems`: mỗi lỗi có `code`, chỗ sai (`path`), lý do và cách sửa. Hỏi người dùng số còn thiếu; đừng tự đổi số cho qua.

**3. Xem trước.** `cad_preview` với `{"project": "…", "views": ["top", "iso"]}`. Hình là khối do kernel dựng, không phải tranh minh họa.

**4. Chờ duyệt.** Đưa người dùng địa chỉ duyệt trong câu trả lời, hoặc bảo họ bấm nút trên màn hình, rồi **dừng**. Gọi `cad_save_revision` lúc này bị từ chối với `approval_required`. Đó là điều đúng, không phải lỗi cần tìm đường vòng.

**5. Sửa.** Gom mọi chỗ đổi vào một `cad_propose`; chưa có gì được ghi cho tới `cad_apply`:

```json
{ "project": "…", "version": 1, "set": { "parameters.so_lo.value": 6, "parameters.vong.value": 24 }, "label": "Sáu lỗ, vòng rộng hơn" }
```

Đọc `changedFigures` và `difference` cho người dùng nghe trước khi áp dụng. `cad_apply` nhận `project`, `proposal` và `version` bằng `baseVersion` của đề xuất. Trả về `conflict` nghĩa là có người vừa sửa dự án: mở lại bằng `cad_open`, đề xuất lại.

Số nào người dùng thật sự nói ra thì khai kèm lời của họ. CAD3D ghi lại là lời khai của bạn, chưa kiểm; không khai thì màn hình ghi "chưa rõ ai cho". Đừng khai `user` cho số bạn tự chọn:

```json
{ "project": "…", "version": 1, "set": { "parameters.day.value": 6 },
  "sources": { "parameters.day": { "by": "user", "evidence": "người dùng viết: dày 6 ly" } } }
```

**6. Lưu và xuất, sau khi đã duyệt.** `cad_open` lấy `version` và `contentHash` mới nhất, rồi `cad_save_revision`, rồi `cad_export_verified` với `revision` và `contentHash` của mốc đó. ZIP có STEP từng chi tiết, STEP của cả cụm, `bom.csv`, `manifest.json`, `project.json` mở lại được.

## Khai yêu cầu về lỗ và thành

Hai dao khoan trùng chỗ vẫn chỉ ra một lỗ, và một lỗ khoan chưa thủng vẫn dựng thành khối được. Người dùng cần đúng bao nhiêu lỗ, rãnh hay thành dày bao nhiêu thì ghi vào `requirements` của mô hình, để CAD3D đếm trên khối đã dựng:

```json
{
  "schema": "hsa.requirements/v1",
  "holes": {
    "bat_vit": { "title": "Lỗ bắt vít", "part": "dia", "kind": "through_hole", "count": { "param": "so_lo" }, "diameter": { "mm": 4.5 }, "edge": { "mm": 3 } }
  },
  "walls": { "day_nhat": { "part": "dia", "least": { "mm": 3 } } }
}
```

`kind` là `through_hole`, `blind_hole` hoặc `slot`. Yêu cầu bắt buộc mà sai, hoặc chưa chứng minh được, thì `status` là `unmet`: vẫn xem được bản nháp, nhưng chưa duyệt, lưu hay xuất được. Không khai thì mô hình dùng như trước. `"required": false` thì chỉ báo, không chặn.

## Bị từ chối thì hiểu thế nào

| Mã | Nghĩa | Làm gì |
|---|---|---|
| `approval_required`, `stale_approval` | Chưa duyệt, hoặc đã đổi sau khi duyệt | Chờ người dùng duyệt đúng nội dung đang mở |
| `blocked` | Mô hình còn lỗi, ví dụ hai khối lấn nhau, thiếu một lỗ, khớp chưa giải được | Đọc `problems`, hỏi người dùng rồi sửa |
| `conflict` | Dự án đã sang phiên bản khác | `cad_open`, đề xuất lại |
| `invalid_model` | Mô hình viết sai: vòng tham chiếu, biên dạng hở, sai đơn vị | Sửa đúng chỗ `path` chỉ |

## Kết quả nói được gì

"Đạt" là hình danh nghĩa trong STEP trùng mô hình. Nó không nói về độ bền, dung sai, lắp vừa, hay gia công được. Cụm có trục quay thì khai thêm khớp: [chuyển động](chuyen-dong.md). CAD3D chỉ tự chứng kiến số gõ trên trang của nó; nguồn do AI khai là lời khai. Người dùng vẫn phải tự đọc bảng tham số trước khi duyệt.
