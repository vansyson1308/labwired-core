# Kết quả vòng 10.1, chặn kết luận đạt sai khi chạy cơ cấu

> **BẢN NHÁP, vòng này chưa xong.** Còn chờ bản cad3d nhận nguồn từng đoạn. Chưa ghim cặp cuối, chưa có CI của cặp cuối. Chỗ nào ghi "chưa có" là chưa có thật; phần về nguồn từng đoạn mới thử bằng dữ liệu mẫu của hợp đồng, chưa thử trên bản tích hợp.

Nhánh `claude/hardware-studio-r10-1`, không mở PR, không phát hành, **không đóng băng**. Đây là ứng viên nội bộ, mô phỏng, chưa xác nhận trên máy chủ dự án.

Cặp đã thử: chưa có cặp cuối.

## Lỗi chính, và nay thế nào

Bộ chấm theo thời gian của vòng 10 tính Z lệch lịch và chỗ khép vòng, rồi **không đưa hai số đó vào kết luận**. Ứng dụng, MCP, báo cáo tích hợp và bộ chấm Python cùng mắc: chúng có chung cách nghĩ nên không bắt lỗi cho nhau. Một trace dời giờ một cụm xung lúc bút đang hạ làm Z lệch 0,187 mm, gần gấp đôi ngưỡng, mà mọi nơi đều nói đạt.

| Cùng một trace dời giờ, 3200 bước mỗi vòng | Vòng 10 | Vòng 10.1 |
|---|---|---|
| Ứng dụng, MCP `lab_report_axis_run`, trang | PASS | **FAIL** vì `zMax` |
| Báo cáo tích hợp `hsa.path-integration` | PASS | **FAIL** |
| Bộ chấm Python `cham_truc.py` | đạt | **không đạt** vì `z_theo_lich` |
| XY lớn nhất | 0,0318 mm | 0,0318 mm, không đổi |
| Z lệch lịch lớn nhất | 0,1866 mm, có tính mà không dùng | 0,1866 mm, ngưỡng 0,10 |

Trace này là lỗi **tiêm vào để thử**, không phải firmware phát ra; mọi tệp của nó mang chữ `TEST` và nguồn `schedule`. Firmware thật với cấu hình của bài không tạo ra nó. Trong lần chạy đã ghi của vòng 10, 3200 bước vẫn đạt khi chấm lại, còn 800 bước vẫn không đạt.

Tự thấy lỗi, không cần cài gì ngoài Python 3.13 và Git:

```bash
git worktree add --detach ../lab-r10 13a7c61b4936e1095e18b7e25e42abc216995faf
```

```bash
python3 -I apps/hardware-demo/ve-duong/tai_hien_p0.py ../lab-r10/apps/hardware-demo/ve-duong
```

```bash
python3 -I apps/hardware-demo/ve-duong/tai_hien_p0.py
```

Lệnh thứ hai chấm bằng chương trình cũ, in `DƯƠNG TÍNH GIẢ` và thoát 1. Lệnh thứ ba chấm bằng bản mới, thoát 0.

## Đã thử gì

Chưa có.

## Bảng điều kiện

Chính sách `hsa.timed-policy/v1` do CAD3D công bố, Lab ghi mã SHA-256 của nó. Chín mục, mục nào cũng bắt buộc: XY lớn nhất, XY trung bình bình phương, Z lệch lịch, Z khi vẽ, Z khi chuyển, XY khi nhấc và hạ, khép **từng** vòng, số vòng, thứ tự xung. Ngưỡng giữ nguyên của đề 10B; đường mục tiêu chỉ được đặt chặt hơn. Cách lấy mẫu và cách đọc từng trạng thái: [trục mô phỏng](truc-mo-phong.md#bảng-điều-kiện-theo-thời-gian).

Hai bản viết riêng, JavaScript trong ứng dụng và Python trong bộ chấm, không dùng chung hàm. Mỗi bản được đối với đáp số mà CAD3D tính bằng cách thứ ba.

| Thử riêng từng vi phạm | Phải ra | Kết quả |
|---|---|---|
| Z sai chỉ giữa một nét | `FAIL` ở `zMax`, `zDrawing` | đúng |
| XY trôi khi nhấc bút | `FAIL` ở `xyLifting` | đúng |
| Chuyển mà nhấc chưa đủ | `FAIL` ở `zClear` | đúng |
| Một vòng khép sai rồi vòng sau tự bù | `FAIL` ở `closing` | đúng |
| Dừng trước khi đủ vòng | `FAIL` ở `turns`, `order` | đúng |
| Chỉ bảo đi hai vòng | `INCONCLUSIVE` | đúng |
| Thiếu một tư thế, chưa về gốc | `INCONCLUSIVE` hoặc `BLOCKED` | đúng |
| Hai xung cùng thời điểm, hoặc giờ lùi | `BLOCKED` | đúng |
| Sát hai phía từng ngưỡng | bên trong đạt, bên ngoài trượt, không làm tròn | đúng |

Phản ví dụ là `FAIL`. Thiếu dữ liệu là `INCONCLUSIVE` hoặc `BLOCKED`. Thiếu dữ liệu không che được phản ví dụ, và không bao giờ thành `PASS`.

## Báo cáo không được tự nói ngược

`hsa.path-integration/v2` bị từ chối khi: số vượt ngưỡng mà ghi đạt; đạt mà không có số; trượt mà số nằm trong ngưỡng; kết luận chung khác các mục bên trong; mục con thiếu, cũ hoặc trượt; trace, firmware, đường mục tiêu hay mốc không cùng một bản. Sửa số rồi tính lại mọi mã băm vẫn bị bắt, vì người đọc tính lại chứ không tin mã băm.

Báo cáo v1 của vòng 10 vẫn mở được, và ghi là **chưa có bảng theo thời gian**, không bao giờ được nâng thành đạt. Muốn có kết luận mới thì chạy lại; tệp cũ giữ nguyên.

Công tắc gốc chỉ biết đóng hay mở. Trace không còn ghi góc thật của trục cho nó.

## Ai cho từng đoạn

Người dùng cho điểm và nét, agent chia góc và tự thêm nhấc, hạ, quay về: nay khai được từng chỗ, và đi cùng lời duyệt, mốc, hồ sơ, trang và lệnh kiểm. Đổi người cho mà không đổi hình thì lời duyệt cũ hết hiệu lực. Sửa `sources.json` trong gói rồi tính lại mã băm của tệp thì bốn cách đã thử đều bị `plate-studio verify` bắt: đổi người cho, giả là gõ trên trang, sửa trị, bỏ một chỗ. **Không phải cách nào cũng bắt được**: phía CAD3D cho biết ai đổi người cho của một góc rồi viết lại mọi mã trong gói thì chỉ đọc gói không thấy; phải so với lời duyệt trong kho. Hồ sơ vòng 10 chỉ có một lời cho cả đường: trang nói đúng như vậy, không tự chia ra. Cách khai: [từ đường vẽ tới cơ cấu](tu-duong-ve.md#ai-cho-đoạn-nào).

Đây là lời khai. Không ai xác minh danh tính của "người dùng".

## Đầu ra phụ trên cùng trục

Phép thăm dò, không phải điều kiện của vòng này. Chỉ dùng MCP: dựng cơ cấu vẽ chữ L, rồi thêm một cam lệch tâm, con lăn và con trượt kéo bởi cùng trục.

- **Làm được:** thêm trong một đề xuất, quét cả vòng, lưu, tắt, mở lại, quét lại. Đường chính vẫn đạt. Vị trí đầu ra phụ khớp công thức tay ở 7 góc. Hai lỗi trong thiết kế thử (đặt sai điểm neo, thanh trượt đè lên cam) đều bị CAD3D báo đúng chỗ.
- **Vướng:** cam phụ phải tự khai bằng tay, không có bước tổng hợp cho nó. Không gắn được đường mục tiêu cho nó, nên **không có kết luận nào về đầu ra phụ**; "đạt" chỉ nói về đầu ra chính. Con trượt phụ không có ray đỡ mà không tầng nào phản đối: CAD3D chỉ xét hình đỡ của khớp gắn cứng.

Lượt này dùng bản dở cad3d `8d7caf1f`, trước commit đã ghim, kho tạm, và lời duyệt do chương trình thử bấm.

## Lượt thử với một AI mới

Chưa có.

## Phiên bản đã thử

| Thứ | Bản | Ghi ở đâu |
|---|---|---|
| Rust | chưa chốt | `rust-toolchain.toml` của từng repo |
| Node | 22.24.0 | gói tự mang theo |
| Python của bộ chấm | 3.13, 64-bit | [CHAM-LAI.md](../apps/hardware-demo/ve-duong/CHAM-LAI.md) |
| Bộ đọc STEP | `cadquery-ocp` 8.0.1.1.0, `vtk` 9.6.2 | [`requirements.txt`](../apps/hardware-demo/cham-hinh/requirements.txt), kèm mã băm |
| Windows | Windows Server 2025 của GitHub Actions | Windows 10 và 11 thật: chưa thử |

`cadquery-ocp` dòng 7.x không chạy được: bộ chấm dùng `OCP.collections`, chỉ có từ 8.0.

## Cài, cập nhật, quay lại

- Cài mới và nối một client: [PERSONAL-SETUP.md](../PERSONAL-SETUP.md).
- Từ vòng 10 trở về trước: [Cập nhật khi đã có ứng dụng](../PERSONAL-SETUP.md#cập-nhật-khi-đã-có-ứng-dụng). Kho cũ được sao lưu trước; mốc và hồ sơ cũ còn đúng từng byte.
- Chạy một bài từ kho trống: [từ đường vẽ tới cơ cấu](tu-duong-ve.md), rồi [trục mô phỏng](truc-mo-phong.md).
- Có lỗi: [bảng lỗi](../PERSONAL-SETUP.md#khi-có-lỗi).

## Bằng chứng tải về được

Chưa có.

Tệp `HUONG-DAN.md` trong artifact có đúng các lệnh để chấm lại, cho Linux và cho PowerShell. Job `cham-lai` của CI sẽ làm theo chúng trên một máy Windows sạch; chưa chạy.

## Lỗi tìm ra trong vòng này, đã sửa

| Lỗi | Ở đâu | Nay |
|---|---|---|
| Z lệch lịch và khép vòng có tính mà không chấm | Ứng dụng, MCP, bộ chấm Python | Chín điều kiện, mục nào cũng bắt buộc |
| Bộ chấm chỉ xét vài lần chạy đã chờ sẵn, rồi gộp thành một chữ đạt | `bai.py` | Từng kết quả đã chốt trước được xét riêng; thiếu lần nào là chưa xong |
| Dừng sớm chỉ là "chưa kết luận" | Cả hai bộ chấm | `FAIL`: lịch đi tiếp mà trục đứng |
| Trace gán góc thật cho công tắc gốc | `hsa-trace.js` | Bỏ trống |
| Lệnh trong báo cáo vòng 10 thiếu `--ghi` nên không chạy | Tài liệu | Sửa, và CI chạy đúng lệnh in trong tài liệu |
| Từ chối gói đúng khi CAD3D ghi "trị thường dùng" cho một tham số, hoặc gom các chỗ theo luật vào một hàng | `sources.mjs`, chỉ lộ khi ghép với cad3d thật | Đọc đúng hợp đồng; có bài thử |
| Thử quyền ghi để lại tệp rỗng trong kho khi thư mục cho tạo mà cấm xóa | Bộ cài, lộ trên CI Windows | Lần chạy được kế tiếp tự dọn; phép nâng cấp soát lại |
| Một tên khai trùng làm trắng cả trang, trong lúc làm vòng này | Trang mô hình | Sửa trước khi đẩy; thêm phép thử nạp mọi tệp của trang |

## Giới hạn

- Mọi con số là mô phỏng trên hình danh nghĩa, `physicallyMeasured` luôn là `false`. Không có tăng giảm tốc, quán tính, độ rơ, dòng điện hay phép đo nào trên vật thật.
- Hai bộ chấm viết riêng nhưng cùng theo một chính sách. Nếu chính sách bỏ sót một điều kiện thì cả hai cùng bỏ sót, đúng như đã xảy ra ở vòng 10.
- Con lăn được khai là gắn cứng với chốt vì nó tự quay không đổi hình. Đó không phải là bằng chứng có ổ lăn, cũng chưa ai kiểm ma sát.
- Trục kéo cam, lực ép con lăn vào cam, và hình đỡ của khớp trượt vẫn là giả định.
- 800 bước mỗi vòng không đủ cho bài chuẩn. Không chỗ nào tự đổi số bước để ra kết quả đạt.
- `OWNER_CONNECTED` chưa thử. `TRIAL`, `PUBLIC` vẫn BLOCKED. `main` chưa có ứng dụng này.
- Các giới hạn khác của [vòng 10](round10-results.md#giới-hạn-để-lại-cho-101) còn nguyên.

Việc phải xong trước khi đóng băng: [danh sách](freeze-checklist.md).
