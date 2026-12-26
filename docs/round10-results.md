# Kết quả vòng 10, từ đường mong muốn tới cơ cấu và firmware

Nhánh `claude/hardware-studio-r10`, không mở PR, không phát hành. Cặp đã thử: labwired-core `b8e77fdb997fd4cb78945d3d2ad97c61a48d79e2` và cad3d `e8ae2bdeeb4cbfe3747f501568bdaf694f5b9a7a`. Commit bàn giao là commit chứa tệp này: nó chỉ thêm tài liệu, không đổi chương trình.

Hợp đồng chung là `docs/round10-contract.json` của đúng commit cad3d đó, phiên bản 6, SHA-256 `4c09f303a75822451c49653b707d7a30739355f67452524e883a9210732a00ba`. Các dạng dữ liệu: `hsa.path-target/v1`, `hsa.path-proof/v1`, `hsa.drive-trace/v1`. Lab đọc thẳng từ đó, không giữ bản chép.

**Mọi con số là mô phỏng trên hình danh nghĩa.** Không có động cơ, bo mạch hay phép đo nào trên vật thật.

> **Đọc kèm [vòng 10.1](round10-1-results.md).** Bộ chấm theo thời gian của vòng này tính Z lệch lịch và khép vòng nhưng không đưa vào kết luận, nên một trace sai Z 0,187 mm vẫn được gọi là đạt. Các số dưới đây không đổi; chữ "đạt" ở phần chạy theo firmware chỉ đúng cho lần chạy đã ghi, và phải chấm lại bằng bản 10.1.

## Bảng kết quả

| Việc | Trạng thái | Bằng chứng |
|---|---|---|
| Bài vẽ 10B: đề chung, ba biến thể kín và R2, đo bằng đường tính lại từ STEP | PASS trên Linux và Windows Server: đủ 10 tầng ở cả năm hồ sơ | `e2e/duong.mjs`, rồi `ve-duong/bai.py` |
| Hai đề không thể; xoay một cam 10° mà giữ đề cũ | PASS: từ chối đúng đoạn; CAD3D tự thấy sai pha và không cho lưu | Cùng hai chương trình đó |
| Tám cách làm hỏng hồ sơ, có và không tính lại mã băm | PASS: bắt đủ 16/16 | `ve-duong/kiem_duong.py` |
| R1 sau khi có R2, tắt và mở lại | PASS: xuất lại đúng từng byte | `ve-duong/bai.py` |
| Firmware mô phỏng kéo cơ cấu của bài | 3200 bước mỗi vòng **đạt**; 800 bước **không đạt** | `ve-duong/cham_truc.py` |
| Lời duyệt tách khỏi kết luận kỹ thuật: khe chưa chứng minh được thì vẫn lưu được để xem lại, nhưng trang, MCP, lệnh kiểm và hồ sơ đều không gọi là đạt | PASS trên Linux và Windows Server | `e2e/ket-luan.mjs` |
| Nguồn của số và giả định đi cùng lời duyệt và hồ sơ; đổi nguồn thì mất lời duyệt, giữ phép quét | PASS trên Linux và Windows Server | `e2e/ket-luan.mjs`, `kiem_duong.py` |
| Trục mô phỏng qua MCP và trên trang: về gốc, công tắc kẹt, dừng, đảo chiều, mất bước | PASS trên Linux và Windows Server | `e2e/truc.mjs`, `test/truc*.test.mjs` |
| X = 12·cos θ, 800 bước mỗi vòng, mất một bước ở 90° | PASS: lệch 0,09425 mm, mã chuỗi lệnh không đổi | `e2e/truc.mjs` |
| Nâng cấp từ cặp vòng 9: mốc cũ y nguyên, nháp cũ được hỏi duyệt lại một lần, tệp dạng cũ được giữ trong `backup/models`, chép về chỗ cũ thì đủ từng byte, Rollback | PASS trên Linux và Windows Server | `e2e/nang-cap.mjs` |
| Nâng cấp từ vòng 8, 7.2, 7.1; cài mới cho từng client; 30 lần mở nguội; hồi quy vòng 8 và 9 | PASS trên Windows Server | Hai lượt CI ở dưới |
| Bộ test Rust của CAD3D, đúng commit đã ghim | PASS: 622 bài trên Windows, 0 hỏng, 0 bỏ qua | Lượt bộ cài cá nhân, job Codex |
| `OWNER_CONNECTED`; Windows 10 và 11 thật | **Chưa thử** | Chỉ máy của chủ dự án chứng minh được |
| `TRIAL`, `PUBLIC` | **BLOCKED** | Không đổi |

Hai lượt CI của đúng cặp này: [gói và bài vẽ, 51980391270](https://github.com/vansyson1308/labwired-core/actions/runs/51980391270) và [bộ cài cá nhân, 51980391290](https://github.com/vansyson1308/labwired-core/actions/runs/51980391290).

## Sai số của bài vẽ

Đề chung 10B, đo trên đường mà Lab tự tính lại từ STEP:

| Đại lượng | Đo được | Ngưỡng |
|---|---|---|
| XY lớn nhất, 3795 góc | 0,00122 mm ở 45,6° | 0,10 mm |
| XY trung bình bình phương, lưới 0,1° | 0,00047 mm | 0,05 mm |
| Độ cao Z khi vẽ | dưới 0,000001 mm | 0,05 mm |
| Z thấp nhất khi chuyển | hơn 2,4999 mm | từ 2 mm |
| Z so với lịch, kể cả nhấc và hạ | 0,00085 mm ở 165,2° | 0,10 mm |
| XY khi nhấc và hạ | dưới 0,000001 mm | 0,05 mm |
| Khép chu kỳ sau ba vòng | dưới 0,000001 mm | 0,01 mm |

Ba biến thể kín lệch nhiều nhất 0,00117 đến 0,00123 mm. Đây là sai số tính toán của hình danh nghĩa, **không phải độ chính xác của một máy thật**.

Bộ chấm của Lab chỉ thử các góc rời, cách nhau không quá 0,1°. Khoảng ở giữa do CAD3D chứng minh bằng cận, và nó báo không còn đoạn nào chưa chứng minh.

Biến thể sinh từ seed chỉ có sau khi SHA đã ghim, và công bố sau khi thử. Linux: số ngẫu nhiên `6d2f806ae381`. Windows: mã của lượt CI, `51980391270-1`.

## Chạy bằng firmware mô phỏng, 360°/s, ba vòng

| | 800 bước mỗi vòng | 3200 bước mỗi vòng |
|---|---|---|
| Tổng, XY lớn nhất (ngưỡng 0,10) | **0,1261 mm, không đạt** | 0,0319 mm, đạt |
| Do bước rời rạc | 0,0500 mm | 0,0125 mm |
| Do trễ giữa hai xung | 0,1265 mm | 0,0317 mm |
| Do mất bước | 0 | 0 |

800 bước không đạt kể cả khi cơ cấu hoàn hảo: ngay trước mỗi xung, đầu bút còn đứng ở bước cũ. Hai mức bước, tốc độ và ngưỡng được chốt trong [`tieu-chi.json`](../apps/hardware-demo/ve-duong/tieu-chi.json) trước khi thấy cơ cấu nào. Mất một bước thì lệch tới 0,2518 mm. Mất 20 bước thì lệch 1,9084 mm và firmware dừng khi đi qua gốc.

## Vì sao tin được

- CAD3D dựng cơ cấu. Lab tính lại đường trong một tiến trình riêng, chỉ có STEP từng chi tiết, `assembly.json` và góc: không có đề, không có bảng tọa độ. Đường tính lại khớp bảng của CAD3D tới 0,000002 mm.
- Vách cam lấy từ mặt cắt của khối, bán kính con lăn đo trên khối. Mỗi khớp phải có hình đỡ thật; khớp cố định thì hai khối phải áp vào nhau, cách không quá 0,01 mm.
- Trong mười tầng có một tầng chép lời CAD3D, gộp bốn điều: một bậc tự do, đường danh nghĩa, tiếp xúc và va chạm. Lab chỉ kiểm rằng nó không tự nói ngược và có nêu đủ giả định. Riêng đường danh nghĩa thì Lab còn tự đo lại như trên.

## Lượt thử với một AI mới

Một agent chưa biết gì về dự án chỉ nhận hai máy chủ MCP trong gói và một yêu cầu bằng lời: vẽ chữ T. Nó tự dựng cơ cấu, kiểm đường, quét va chạm, chạy firmware ở hai mức bước và dừng ở bản nháp, không tự duyệt. 138 lần gọi, một lần bị từ chối rồi tự sửa. Đường lệch nhiều nhất 0,00109 mm.

Cả bài của nó **không được tính là đạt**: nó đặt mức an toàn khi chuyển đúng bằng độ cao đi chuyển, 2,5 mm, nên không còn dư. Nó nói đúng như vậy và để người dùng quyết. Lượt này chạy trên `9366fbab`, ngay trước các sửa đổi dưới đây; chưa lặp lại với bản chốt.

Nó tìm ra câu báo của Lab "Z chỉ còn 2,5 mm" đã làm tròn mất phần thiếu, và lời giới thiệu máy chủ Lab chưa nhắc tới trục. Cả hai đã sửa ở `8b666aab`. Bốn chỗ ở CAD3D đã báo cho phía đó. Ba chỗ được sửa ở `e8ae2bde`: phần tóm tắt các góc đã hỏi luôn nói lệch 0, lời báo không nói mức an toàn còn thiếu bao nhiêu, và chưa nói `frame` với `tool` do bên gọi đặt tên. Còn lại cho 10.1: `sources` chưa ghi được đoạn nào do người dùng cho, đoạn nào do agent chọn.

Agent gọi MCP qua một lệnh nhỏ, không qua Claude Desktop, Claude Code hay Codex trên máy thật.

## Bằng chứng tải về được

Trong [lượt 51980391270](https://github.com/vansyson1308/labwired-core/actions/runs/51980391270), không artifact nào dưới đây chứa ứng dụng:

| Artifact | Có gì | Giữ tới |
|---|---|---|
| `bang-chung-bai-ve` | Đề, seed, hồ sơ có STEP, đường mục tiêu và bằng chứng, bảng CSV từng góc, trace từng xung, kết quả từng tầng, ảnh màn hình, lệnh MCP đã lọc, chương trình chấm lại được | 25/01/2027 |
| `bang-chung-dong-hoc` | Hồi quy vòng 9: tư thế, CSV, STEP ở từng góc | 25/01/2027 |
| `hinh-hoc-cum-tham-so`, `cham-hinh-cum-tham-so` | Hồi quy vòng 8: ZIP, STEP, báo cáo đo | 25/01/2027 |

Chấm lại trên bằng chứng đã tải, cần Python 3.13 và các gói ở [`requirements.txt`](../apps/hardware-demo/cham-hinh/requirements.txt), nhất là `cadquery-ocp==8.0.1.1.0`:

```bash
python -I chuong-trinh/ve-duong/bai.py du-lieu --ghi ket-qua.json
```

Bản đầu của tệp này thiếu `--ghi`, nên lệnh dừng ngay. Hướng dẫn đầy đủ cho Linux và Windows: [chấm lại](../apps/hardware-demo/ve-duong/CHAM-LAI.md).

## Lỗi tìm ra trong vòng này, đã sửa trước khi chốt

| Lỗi | Ở đâu | Nay |
|---|---|---|
| Lời duyệt có thể bị đọc thành "đã đạt" dù còn khe chưa chứng minh | Cả hai | Hai điều hiện riêng ở mọi nơi |
| Cam cách trục 0,1 mm, con lăn cách chốt 0,1 mm: bộ chấm ghi BLOCKED dù đường đi đúng | CAD3D | Lỗ khít, và tự bắt bằng mã `joint_apart`. Ngưỡng của Lab không đổi |
| Hồ sơ hành trình của vòng 9 bị báo sai vì một câu chú thích được viết lại | CAD3D | Mở lại được |
| Màn trục báo cả chuỗi đạt mà không nói cam được giữ bằng gì | Ứng dụng | Ghi cạnh kết quả cơ khí |
| Giả định "gắn cứng" chỉ có trong câu trả lời lúc tổng hợp | CAD3D | Có trong hộp duyệt, `sources.json` và bằng chứng; Lab từ chối hồ sơ thiếu nó |
| `cad_path_check` luôn nói lệch 0 cho các góc được hỏi riêng. Kết luận chung vẫn đúng | CAD3D; phép thử của Lab có ghi lại mà không đối chiếu | Tính từ chính các góc đó; Lab đối chiếu ở mọi lượt |
| Phép thử nâng cấp treo thay vì báo hỏng khi có lỗi | Phép thử của Lab | Hỏng thì thoát ngay |

## Thời gian đo được

Mỗi số là một lần đo. Máy ở nhà sẽ khác.

| Việc | Thời gian |
|---|---|
| Cài mới trên Windows: Claude Desktop, Claude Code, Codex | 5 phút 39 giây; 8 phút 11 giây; 9 phút 13 giây |
| Nâng cấp trên Windows từ vòng 9; 8; 7.2; 7.1 | 8 phút 07 giây; 5 phút 32 giây; 7 phút 33 giây; 7 phút 14 giây |
| Mở nguội 30 lần trên Windows, không lần nào hỏng | giữa 1,7 giây; chậm nhất 2,0 giây |
| Dựng cơ cấu từ đường (Linux) | 0,8 đến 1,3 giây |
| Xuất hồ sơ có STEP và bằng chứng (Linux) | 18 đến 30 giây |
| Chạy trục ba vòng cùng tư thế trên trang (Linux) | 7 đến 24 giây |

## Kiểm và cập nhật

Bản vòng 9 đang chạy tốt thì không bắt buộc cập nhật. Cách làm: [Cập nhật khi đã có ứng dụng](../PERSONAL-SETUP.md#cập-nhật-khi-đã-có-ứng-dụng). Dùng thế nào: [từ đường vẽ tới cơ cấu](tu-duong-ve.md), [trục mô phỏng](truc-mo-phong.md).

## Giới hạn, để lại cho 10.1

- **Chưa chứng minh được trục kéo cam.** Lỗ tròn khít chỉ giữ cam đúng chỗ; chưa có then, chốt hay lực kẹp. Đó là giả định `held_fixed`, ghi cho từng khớp.
- Chưa có lò xo hay rãnh giữ con lăn tì vào cam, khe để con lăn quay, thứ tự lắp, chặn dọc trục, động cơ, mặt bàn. Chưa tính lực, dung sai, độ rơ, độ bền.
- Trục mô phỏng không có tăng giảm tốc, quán tính, cộng hưởng hay độ chính xác thật của vi bước. 800 bước mỗi vòng không đủ cho bài này.
- CAD3D chỉ dựng một loại cơ cấu: một trục, ba cam đĩa, ba con trượt. "Không thể" nghĩa là không thể với loại đó.
- Hồ sơ và lời duyệt làm bằng các bản thử vòng 10 trước `9366fbab` phải làm lại nếu mô hình có khớp cố định. Của vòng 9 trở về trước thì không.
- `main` **chưa có** ứng dụng này.
- Các giới hạn khác của [vòng 9](round9-results.md#giới-hạn), [vòng 8](round8-results.md#giới-hạn) và [vòng 7.2](round7.2-results.md#giới-hạn) còn nguyên.
