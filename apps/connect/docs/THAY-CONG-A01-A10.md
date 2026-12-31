# Thay mười ca A01–A10 của bộ v2

Chủ dự án cho phép chuyển theo phạm vi này trong đề bài CONNECT-06, ngày 31/12/2026. Kết quả v2 cũ giữ nguyên trạng, không dòng nào được sửa thành PASS.

**Vì sao phải thay.** Bộ v2 so câu trả lời qua cửa nối với máy chủ gốc, từng byte. Từ CONNECT-04, câu trả lời gửi tới AI cố ý không còn đường dẫn máy (`hsa.agent-view.v1`), nên một phép so không thể đúng cho cả hai lớp. Lớp gốc vẫn so từng byte. Chỉ lớp gửi tới AI đổi cách so.

**Ai chấm.** Mọi mã ở cột "Mã thay" nằm trong bộ v4 của bên CAD, cad3d `75a2e85ac0892d656531fff26a448d14e49c9039`. Bộ đó tự tính đáp án từ bảng, không dùng lại mã che của bên này. Mỗi mã chạy trên sáu đường nối: ba plugin, tiện ích `.mcpb`, Codex STDIO, STDIO trực tiếp.

| Mã cũ | Mã thay | Khác biệt được phép | So thế nào | Ca âm phải bắt được |
|---|---|---|---|---|
| A01 | A01 | Không | Mã phiên của Studio trùng với khi nối thẳng; chương trình gốc là tệp của gói | Mở bản cài khác hoặc kho khác |
| A02 | A02 | Tiêu đề và mô tả của 13 công cụ Mạch Lab | Tên, khuôn dữ liệu, lời khai quyền của mọi công cụ phải bằng nhau | Thiếu, thừa hoặc trùng tên công cụ |
| A03 | A03-native | Không | Từng byte, kể cả đường dẫn thật và ảnh | Đổi một byte bất kỳ |
| A03 | A03-agent | Chỉ các dòng AV01–AV18 của bảng | Lấy câu gốc, áp bảng, rồi so mọi trường: chữ, `structuredContent`, lỗi, metadata, thứ tự khóa, cách viết số, ảnh. Mã phiên phải đúng phiên đang mở | Sót đường dẫn trong chữ hoặc bên cạnh chữ; che quá tay vào chữ người dùng gõ; đổi kích thước, phê duyệt, phiên bản, mã băm; mất mẫu `0` cuối; đổi một byte ảnh |
| A04 | A04-native | Không | Từng byte cho lời từ chối và lỗi | Đổi mã lỗi, lời hoặc cách sửa |
| A04 | A04-agent | Các dòng lỗi AV08–AV16 | Mã lỗi, lời, cách sửa và bản hiện tại còn đủ; không còn thư mục nào | Lỗi hệ điều hành kèm đường dẫn; lỗi bị biến thành không lỗi; `null` bị đổi |
| A05 | A05 | Không | Nháp tên ngẫu nhiên thấy cùng ID ở cửa nối, nối thẳng và trang | Hai phiên khác nhau |
| A06 | A06 | Không | Hủy giữa chừng không để lại gì, lệnh cùng lúc vẫn có trả lời | Bản nháp sinh ra sau khi hủy; bộ v5 đo sâu hơn ở K01–K14 |
| A07 | A07 | Không | Ba chuỗi ánh sáng 40/60, firmware chạy thật | Thiếu số 0 cuối, đảo trace |
| A08 | A08 | Không | Đóng đầu vào: dừng với mã 0, kho còn nguyên | Tiến trình còn lại |
| A09 | A09 | Không | Bị cắt ngang: mở lại không cần xóa khóa, đúng dự án | Khóa còn lại, dự án khác |
| A10 | A10 | Không | stdout chỉ có giao thức | Một dòng chữ lạ ở stdout |

Ca âm nằm ở `review4/tests/oracle.test.mjs` và ca V05 của v4 bên CAD, và ở `apps/hardware-demo/test/agent-view.test.mjs` bên này.

## Bên CAD đã đối chiếu bảng này

Bên CAD tự viết bảng của họ ở cad3d `989da5c7ecfa315dd64072b21c6d205067d14937`, `apps/cad3d-mcp/proof6/replaced.json`, kèm tên từng phép thử âm. `cong/ca.json` ghim commit và SHA-256 của tệp đó, và `test/cong.test.mjs` so từng mã: hai bảng trùng nhau. Bảng của họ chặt hơn ở một điểm: hàng có mã `-agent` chỉ đạt khi cả V05, ca tự chấm người chấm, cũng đạt.

## Trạng thái

`apps/connect/cong/doc.mjs` tính lại bảng này trên từng gói, mục "Thay mười ca A01–A10". Một dòng chỉ PASS khi mã thay đạt trên cả sáu đường nối **và** bên CAD xác nhận trên đúng SHA-256 của gói đó. Đo đủ mà chưa có xác nhận thì là **BLOCKED**.

Bên CAD xác nhận bằng một tệp JSON trong repo của họ, đưa vào qua `--b-xac-nhan`:

```json
{ "packages": [{ "sha256": "SHA-256 đầy đủ của gói ZIP", "reviewedReport": true, "replacements": true, "reranSameBytes": false }] }
```

`reranSameBytes` chỉ là `true` khi họ đã chạy lại trên cùng tệp. Không có kênh riêng tư để chuyển gói thì giữ `false`, và gói không được đưa lên CI công khai để đạt mức đó.

`cong/doc-b.mjs` chạy thêm bộ đọc độc lập của họ trên cùng kết quả thô. Nó không dùng lại mã nào của `doc.mjs`, nên hai bên tính ra cùng số là một phép đối chứng. Người chạy vẫn là bên này: không tính là họ đã đọc báo cáo.

## Bốn thành phần

Bên CAD đã đọc nguồn, tự dựng lại và nhận cả bốn, ghi ở cad3d `0241b867defa300247d1adac9185373c037c1804`, `apps/cad3d-mcp/proof6/verdict/`. `cong/ca.json` ghim commit và SHA-256 của tệp đó.

Khuyến nghị của họ, không chặn: `SKILL.md` nên nói rõ khi có **nhiều nháp cùng tên** thì để người dùng chọn. Sửa câu đó là đổi cả bốn mã và phải đọc lại, nên để vòng sau. Trong lúc này kho CAD từ chối tạo dự án trùng tên, và `test/e2e-chua-ro.mjs` đo điều đó.
