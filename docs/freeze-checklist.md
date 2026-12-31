# Danh sách phải xong trước khi đóng băng

Dùng cho vòng 11. **Vòng 10.1 chưa đóng băng gì.** Ô nào chưa có bằng chứng mới thì để trống, kể cả khi vòng trước đã làm.

Thứ được đóng băng chỉ được gọi là **ứng viên nội bộ, mô phỏng, chưa xác nhận trên máy chủ dự án, chưa phải bản sản xuất hay phát hành**. Nhãn gói cách ly, cổng `TRIAL` và `PUBLIC` giữ nguyên.

## Cách khóa một cặp

- [`apps/hardware-demo/package/cad-sha.txt`](../apps/hardware-demo/package/cad-sha.txt) là **chỗ duy nhất** chọn cặp: commit labwired-core chứa nó, cộng với commit cad3d ghi trong đó. Tài liệu cad3d trỏ sang đây, không ghi ngược SHA của Lab, để hai commit không phải tự biết nhau.
- Khi khóa, viết một manifest **nằm ngoài cả hai commit** (artifact của lượt CI, hoặc ghi chú của chủ dự án), có đủ:
  - hai SHA 40 ký tự;
  - SHA-256 của `docs/round10-contract.json` và `docs/timed-policy.v1.json` ở đúng commit cad3d;
  - phiên bản rustc, Node, Python, `cadquery-ocp`, và mã băm của các tệp khóa phụ thuộc;
  - địa chỉ từng lượt CI, trạng thái từng job;
  - tên và SHA-256 của từng artifact bằng chứng.
- Sửa **bất kỳ** dòng mã nào sau lần kiểm cuối thì cặp đó hết hiệu lực: chạy lại toàn bộ trên cặp mới. Commit chỉ đổi tài liệu thì ghi rõ commit mã và commit tài liệu là hai commit nào, và chứng minh bằng `git diff --stat`.

## Tài liệu: phải đọc lại và sửa, không chỉ xem qua

- [ ] README gốc của labwired-core: phần của fork, nhánh, bảng tương thích, liên kết. Giữ nguyên phần của dự án gốc
- [ ] README gốc của cad3d, cùng các liên kết sang Lab
- [ ] [PERSONAL-SETUP.md](../PERSONAL-SETUP.md): cài mới, nâng cấp, sao lưu, phục hồi, bảng lỗi
- [ ] [README của ứng dụng](../apps/hardware-demo/README.md)
- [ ] `README-VI.txt` trong gói
- [ ] Mô tả công cụ MCP của cả hai máy chủ, đối với hành vi thật; tệp schema và ví dụ trong hợp đồng
- [ ] [Từ đường vẽ tới cơ cấu](tu-duong-ve.md), [trục mô phỏng](truc-mo-phong.md), [chuyển động](chuyen-dong.md), [thiết kế tham số](thiet-ke-tham-so.md)
- [ ] CHANGELOG của cả hai repo: có gì mới, dạng dữ liệu nào đổi, bản cũ đọc thế nào
- [ ] Bảng tương thích: cặp nào với cặp nào, kho và hồ sơ của vòng nào mở được
- [ ] Mọi liên kết trong các tệp trên mở được; không trỏ tới nhánh hay bản cũ làm điểm bắt đầu
- [ ] Mọi lệnh trong các tệp trên chạy được từ một checkout sạch, trên đúng hệ mà tài liệu nói

## Chương trình, trên đúng cặp cuối

- [ ] Bộ thử của cả hai repo, không test nào bị bỏ hay cách ly để lấy màu xanh. Test nào `skipped` thì nêu tên và lý do
- [ ] Bài 10B, các biến thể sinh **sau** khi khóa SHA, R2, đề không làm được, cam lệch pha 10°, hồ sơ bị sửa
- [ ] Bảng điều kiện theo thời gian: 3200 bước đạt; 800 bước trượt đúng vì XY; trace dời giờ trượt đúng vì Z. Kiểm riêng từng kết quả đã chốt trước, không lấy cái này bù cái kia
- [ ] Hai máy chủ MCP chạy từ gói đã giải nén, không từ cây mã nguồn
- [ ] Nâng cấp có dữ liệu từ từng cặp đã giao, rồi Rollback, rồi đi tới lại
- [ ] Phục hồi tệp dự án dạng cũ từ `backup/models`, đủ từng byte
- [ ] 30 lần mở nguội trên Windows
- [ ] Chạy không có mạng: ứng dụng không gọi ra ngoài
- [ ] Cài mới cho từng client: Claude Desktop, Claude Code, Codex CLI, mỗi lần một client
- [ ] Đổi `cadquery-ocp` khỏi 8.0.1.1.0, bản đã bị rút trên PyPI vì giấy phép, ở cả hai repo; đọc lại giấy phép của bản mới, ghim mã băm, chấm lại toàn bộ và so với số cũ
- [ ] Artifact QC không có ứng dụng chạy được, và bộ chấm trong đó chạy được bằng [đúng các lệnh ghi trong tài liệu](../apps/hardware-demo/ve-duong/CHAM-LAI.md) trên Linux và Windows
- [ ] Một AI mới, qua MCP thật, với đề chưa ai thử; ghi số lần gọi, lỗi, chỗ tự sửa. Không dùng lời của nó làm đáp số

## Chỉ chủ dự án làm được

- [ ] `OWNER_CONNECTED`: báo cáo từ màn **Bản đang chạy** trên máy của mình, ghi hai commit, client, phiên bản Windows
- [ ] Quyết định phạm vi được đóng băng, gồm hoặc không gồm [đầu ra phụ](round10-1-results.md#đầu-ra-phụ-trên-cùng-trục)
- [ ] Đồng ý đóng băng. Không chương trình hay agent nào đánh dấu thay ô này

## Lệnh phục hồi phải thử lại, từng lệnh một

Trong PowerShell, đứng ở thư mục mã nguồn của **commit mới**, đã đóng hẳn các client:

```powershell
.\apps\hardware-demo\personal.ps1 -Action Doctor
```

```powershell
.\apps\hardware-demo\personal.ps1 -Action Rollback
```

Rollback lần nữa là đi tới lại. Việc từng lệnh làm: [PERSONAL-SETUP.md](../PERSONAL-SETUP.md#cập-nhật-khi-đã-có-ứng-dụng).
