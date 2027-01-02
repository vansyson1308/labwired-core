# CONNECT-04: ứng viên phân phối cục bộ trên Windows x64

Nhánh `feature/connect-04-directory-rc`, tách từ `29cc9ba70408c34067c1c6f1c98c45b575fa8622`. Nhánh 03 giữ nguyên làm mốc. **Chưa nộp ở đâu, chưa ký, chưa ai xét duyệt.** Kết quả đo: [KET-QUA-04](KET-QUA-04.md).

## Khác gì so với 03

| Phần | Trước | Bây giờ |
|---|---|---|
| Đường dẫn do máy tự ghi | Tới trợ lý AI nguyên văn, có tên tài khoản Windows | Thành nhãn `<workspace>`, `<exports>`, `<app>`; thông báo lỗi còn chứa đường dẫn khác thì thay cả câu |
| Đường nối được che | Không đường nào | Plugin, `.mcpb`, và mục nối thẳng do Studio 04 ghi |
| Mục nối thẳng do bản cũ ghi | Dùng được | Vẫn chạy nhưng **chưa che**. Studio đánh dấu và đề nghị nối lại; không tự sửa |
| Lệnh cho plugin | So mã của tệp Studio | So thêm biên nhận của chính bộ công cụ nối trước khi mở |
| Trùng tên trong Path | Không báo | Bộ cài nhận ra và nói tên tệp; không đụng tới tệp đó |
| Gỡ | Path mất dấu `;` cuối | Path trở lại đúng từng chữ |

## Hai lớp, một chỗ chuyển

- **Lớp gốc**: `cad3d-mcp` và máy chủ Mạch Lab giữ nguyên giao thức. Giao diện Studio và phép thử gốc dùng lớp này.
- **Lớp gửi tới AI**: `hsa.agent-view.v1`. Bảng quy tắc do agent CAD giữ, chép nguyên byte ở [`agent-view/`](agent-view/hsa.agent-view.v1.json), nguồn ghi trong `NGUON.json`. Mã ở `apps/hardware-demo/agent-view.mjs`, dùng chung cho cửa nối và `relay.mjs`.

Lớp che chỉ xử lý thứ máy tự sinh ra. Chữ người dùng gõ, kể cả một đường dẫn họ tự đặt vào tên dự án, đi nguyên văn. Kết quả công cụ vẫn tới nhà cung cấp trợ lý AI; "chạy cục bộ" không có nghĩa là không gửi gì.

**Xác nhận cùng kho** không cần đường dẫn: so mã kho (`workspace.id`) và mã phiên (`workbench.run`) trên trang Kết nối. Trùng mã kho thôi thì chưa đủ.

## Giới hạn phải nói với người dùng

Kiểm tra khe hở và chuyển động không tự chứng minh đủ liên kết truyền lực. Ca N8 ghi nhận trên R11 là **HISTORICAL / NOT_RETESTED** ở bản này. Agent CAD đo lại một mẫu bốn vật tương tự trên `de5f00f5`: bỏ chốt nối đĩa với con trượt mà vẫn khai khớp thì phép quét vẫn PASS. Skill của plugin nay dặn trợ lý nói rõ điều này.

Hủy một lệnh dài trong khoảng 24 ms đầu có thể bị CAD bỏ qua và để lại một bản nháp. Lỗi có sẵn ở CAD, chưa sửa ở vòng này; skill dặn xem danh sách dự án trước khi gọi lại.

## Chạy lại

```
node apps/connect/installer/dung.mjs --out RA --cho-dung CHO_DUNG
node apps/connect/test/e2e-launcher.mjs GOI RA1 --claude TEP_LENH_CLAUDE --cu GOI_03
node apps/connect/test/e2e-to-hop.mjs GOI TIEN_ICH RA2 THU_MUC_CO_CLAUDE
node apps/connect/test/cham-b.mjs CHECKOUT_CAD3D
```

`cham-b.mjs` cần cad3d ở `1d27c6d929e5355e048b7a200721d39fbda6e56e`. Phép thử mở `cad3d-mcp` không được chạy hai cái cùng lúc trên một máy.
