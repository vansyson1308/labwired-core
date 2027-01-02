# Danh sách phải xong trước khi đóng băng

Dùng cho **Hardware Studio AI Personal 1.0**. Trang này là danh sách việc, không phải kết quả: ô nào đã đạt, trên commit nào, bằng lượt chạy nào thì nằm trong `freeze-manifest.json`, viết sau khi khóa và ở ngoài cả hai commit. Đánh dấu ở đây sẽ là sửa commit đang được chứng nhận.

Thứ được đóng băng chỉ được gọi là **ứng viên nội bộ, mô phỏng khớp lý tưởng, dựng từ mã nguồn, Windows x64**. Không phải bản sản xuất hay phát hành. Nhãn gói cách ly, cổng `TRIAL` và `PUBLIC` giữ nguyên.

## Cách khóa một cặp

- [`apps/hardware-demo/package/cad-sha.txt`](../apps/hardware-demo/package/cad-sha.txt) là **chỗ duy nhất** chọn cặp: commit labwired-core chứa nó, cộng với commit cad3d ghi trong đó. Tài liệu cad3d trỏ sang đây, không ghi ngược SHA của Lab, để hai commit không phải tự biết nhau.
- Bằng chứng phải là của **đúng hai commit cuối**. Sửa bất kỳ tệp nào, kể cả một chữ trong tài liệu, thì chạy lại toàn bộ trên cặp mới.
- Bản kê do [`dong-bang.mjs`](../apps/hardware-demo/dong-bang/dong-bang.mjs) viết và kiểm. Nó đọc từ hai repo và từ GitHub: SHA và mã cây của hai commit, hợp đồng, chính sách, tệp khóa phụ thuộc, tài liệu, phiên bản; từng lượt CI, từng job, số lần chạy, máy chạy, bước bị bỏ; tên và SHA-256 từng artifact; và lượt thử với AI.
- `SHA256SUMS` kể bản kê và các tệp nhỏ đi kèm, không kể chính nó. Bản kê không ghi mã của mình.

Kiểm lại một gói bàn giao, có Node 22, Git và GitHub CLI đã đăng nhập, từ một thư mục trống:

```bash
git clone --filter=blob:none https://github.com/vansyson1308/labwired-core.git lab
```

```bash
git -C lab checkout --detach "$(node -p "require('./goi/freeze-manifest.json').lab.sha")"
```

```bash
git clone --bare https://github.com/vansyson1308/cad3d.git cad3d.git
```

```bash
node lab/apps/hardware-demo/dong-bang/dong-bang.mjs kiem goi --lab lab --cad cad3d.git --github vansyson1308/labwired-core
```

`goi` là thư mục của gói. Mã thoát 0 là đúng và đủ, 1 là sai, 3 là đúng nhưng còn thiếu hoặc chưa đối được gì đó; lệnh nêu tên từng chỗ. So hai SHA mà lệnh in ra với hai SHA của lời bàn giao: gói không tự chứng minh được nó là gói của mình. Artifact đã hết hạn thì bỏ `--zip` như trên; các tệp nhỏ vẫn còn trong gói.

## Tài liệu, sửa xong trước khi khóa

- [ ] README gốc của hai repo: phần của fork, bảng tương thích, `main` có gì. Giữ nguyên phần của dự án gốc
- [ ] [PERSONAL-SETUP.md](../PERSONAL-SETUP.md): cài mới, một client, nâng cấp, sao lưu, phục hồi, bảng lỗi
- [ ] [README của ứng dụng](../apps/hardware-demo/README.md), [README của MCP](../apps/machlab/mcp/README.md), `README-VI.txt` trong gói
- [ ] Mô tả công cụ MCP của cả hai máy chủ, đối với hành vi thật; schema và ví dụ trong hợp đồng
- [ ] [Từ đường vẽ tới cơ cấu](tu-duong-ve.md), [trục mô phỏng](truc-mo-phong.md), [chuyển động](chuyen-dong.md), [thiết kế tham số](thiet-ke-tham-so.md)
- [ ] [CHAM-LAI.md](../apps/hardware-demo/ve-duong/CHAM-LAI.md), và `HUONG-DAN.md` trong artifact là đúng tệp đó
- [ ] CHANGELOG của hai repo, và [kết quả vòng 11](round11-results.md)
- [ ] Mọi liên kết và neo mở được; không trỏ tới nhánh hay bản cũ làm điểm bắt đầu
- [ ] Lệnh trong tài liệu chạy được từ một checkout sạch

## Chương trình, trên đúng cặp cuối

- [ ] Bộ thử của hai repo, không test nào bị bỏ để lấy màu xanh. Bước hay test nào không chạy thì nêu tên và lý do
- [ ] Bài 10B, các biến thể sinh **sau** khi khóa SHA, R2, đề không làm được, cam lệch pha, hồ sơ bị sửa
- [ ] Chín phản ví dụ của vòng 11 bị chặn đúng tên trường ở Python, ở mã trong gói và qua MCP; đối chứng sạch vẫn đạt
- [ ] Thời hạn từng vòng thử sát hai phía ở mọi tốc độ được hỗ trợ, cả JavaScript và Python
- [ ] Đầu ra phụ: chưa chấm ở mọi chỗ, còn nguyên khi dựng lại hoặc bị từ chối có giải thích
- [ ] Hai máy chủ MCP chạy từ gói đã giải nén, không từ cây mã nguồn
- [ ] Nâng cấp có dữ liệu từ từng cặp đã giao, gồm 10.1, rồi Rollback, rồi đi tới lại; phục hồi trên một bản chép, đủ từng byte
- [ ] 30 lần mở nguội trên Windows; thư mục trắng có tên tiếng Việt
- [ ] Chạy không có mạng: ứng dụng không gọi ra ngoài
- [ ] Cài mới cho từng client, mỗi lần một client; Doctor, Setup, Verify, Rollback, Disconnect
- [ ] `cadquery-ocp` là bản chưa bị rút, cùng một bản ở hai repo, có mã băm cho Linux và Windows; chấm lại cùng gói cũ và so số
- [ ] Artifact QC không có ứng dụng, và bộ chấm trong đó chạy được bằng đúng các lệnh của hướng dẫn trên Linux và Windows
- [ ] Một AI chưa từng thấy phần mềm, qua hai MCP của gói cuối, đề chọn sau khi khóa. Dừng ở bản nháp, nói chỗ thiếu, xin duyệt. Đáp số do phép tính độc lập, không phải lời của nó
- [ ] Bản kê được kiểm lại trên máy sạch, và đổi từng mã đều bị chặn

Đủ các ô trên thì trạng thái là `READY_FOR_OWNER`; thiếu một ô là `BLOCKED`. Không có trạng thái nào khác do chương trình hay agent ghi.

## Chỉ chủ dự án làm được

Phép kiểm trên máy của mình:

- [ ] `OWNER_CONNECTED`: báo cáo từ màn **Bản đang chạy**, có đúng hai commit của bản kê, client đang dùng, phiên bản Windows

Quyết định:

- [ ] Chấp nhận phạm vi: một trục, một đầu công tác được chấm; đầu ra phụ ở mức thử nghiệm, chưa chấm
- [ ] Đồng ý đóng băng

Không chương trình hay agent nào đánh dấu thay hai mục này. Không cần merge vào `main`, ký số, macOS hay gia công để chốt bản cá nhân.

## Lệnh phục hồi phải thử lại, từng lệnh một

Trong PowerShell, đứng ở thư mục mã nguồn của **commit mới**, đã đóng hẳn các client:

```powershell
.\apps\hardware-demo\personal.ps1 -Action Doctor
```

```powershell
.\apps\hardware-demo\personal.ps1 -Action Rollback
```

Rollback lần nữa là đi tới lại. Việc từng lệnh làm: [PERSONAL-SETUP.md](../PERSONAL-SETUP.md#cập-nhật-khi-đã-có-ứng-dụng).
