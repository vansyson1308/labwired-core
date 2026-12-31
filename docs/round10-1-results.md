# Kết quả vòng 10.1, chặn kết luận đạt sai khi chạy cơ cấu

Nhánh `claude/hardware-studio-r10-1`, không mở PR, không phát hành, **không đóng băng**. Đây là ứng viên nội bộ, mô phỏng, chưa xác nhận trên máy chủ dự án.

Cặp đã thử:

| | |
|---|---|
| labwired-core, mã chương trình | `ef18ce7ec27bdb4e2036ea9f6530feb09eab7345` |
| cad3d, ghi trong [`cad-sha.txt`](../apps/hardware-demo/package/cad-sha.txt) | `eaaaa94a93a7a8c2e8084ee118b93682aa8b8633` |
| Hợp đồng `docs/round10-contract.json` của commit cad3d đó, phiên bản 9 | SHA-256 `70adab3246843a08a214c506a4d63f801142fc7e4ef797f9626cd7a71039ed17` |
| Chính sách ngưỡng `docs/timed-policy.v1.json` | SHA-256 `74733a828ad28086456caa94315cf8d0d1e07c30f3cbee477249f0f2e5980a14` |

Commit chứa trang này và mọi commit sau `ef18ce7e` trên nhánh chỉ đổi tài liệu. Tự kiểm:

```bash
git diff --stat ef18ce7ec27bdb4e2036ea9f6530feb09eab7345 HEAD
```

Các phép thử ghi "Linux" và lượt thử với AI mới chạy trên gói của `d5b9ee3e`. Từ đó tới `ef18ce7e` chỉ đổi bộ thử và CI. Hai gói đã được so từng tệp: 1.644 trên 1.646 giống từng byte; `release-manifest.json` và `sbom.cdx.json` khác vì ghi mã commit và giờ dựng.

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

Chữ dùng: **đạt** là đã chạy và đúng; **bỏ qua** là không chạy ở máy đó; **BLOCKED** là chưa có điều kiện để chạy, không phải là đạt. Mọi phép thử tích hợp chạy hai chương trình thật từ gói đã dựng, không có phần nào giả.

| Phép thử | Kết quả | Chạy ở đâu |
|---|---|---|
| Bộ thử JavaScript của Mạch Lab và MCP, với hợp đồng của đúng commit cad3d | 523 đạt, 0 hỏng, 0 bỏ qua | Linux, CI |
| Bộ thử JavaScript của ứng dụng | 186 đạt, 0 hỏng, 0 bỏ qua | Linux, CI |
| Sáu bộ tự thử Python: từng điều kiện sát hai phía ngưỡng, sửa số rồi tính lại mã băm, thiếu, cũ, nguồn đoạn | đạt | Linux, CI |
| Bài chuẩn và ba đề ngẫu nhiên; đề sinh sau khi khóa cặp | 16/16 việc đúng, seed 514984544 trên Linux, 52022205782-1 trên Windows | Linux, CI Windows |
| Mở nguội 30 lần | 30/30; lâu nhất 1406 ms trên Windows, 1047 ms trên Linux | Linux, CI Windows |
| Luồng thiết kế, duyệt, lưu, xuất qua hai MCP và trình duyệt | đạt | Linux, CI Windows |
| Trục mô phỏng, kể cả mất bước và công tắc hỏng | đạt | Linux, CI Windows |
| Duyệt mà chưa đủ bằng chứng thì không được nói đạt | đạt | Linux, CI Windows |
| Chuyển động và va chạm vòng 9, cụm tham số vòng 8 | đạt | Linux, CI Windows |
| Nâng cấp từ vòng 10, có dữ liệu, rồi quay lại | đạt | Linux, CI Windows |
| Nâng cấp từ vòng 7.1, 7.2, 8 và 9 | đạt | CI Windows |
| Cài mới, chỉ có Claude Code, chỉ có Claude Desktop, chỉ có Codex | đạt. Client thật, không đăng nhập, không gọi AI | CI Windows |
| Chấm lại từ artifact đã tải, không có mã nguồn | đạt, 16/16 trên cả hai | CI Linux và Windows |
| Không gọi mạng ngoài | trang chỉ gọi 127.0.0.1; thư mục cài đặt không đổi sau mọi phép thử | Linux, CI Windows |
| Kho ở thư mục chỉ đọc, đặt bằng `icacls` | bỏ qua trên Linux, đạt trên Windows | CI Windows |
| AI đăng nhập bằng tài khoản thật, Windows 10 hoặc 11 thật | **BLOCKED**, cần máy và tài khoản của chủ dự án | |

Lần chạy trên bài chuẩn. "Ngưỡng" lấy từ chính sách, chốt trước khi chạy:

| Lần chạy, ba vòng | XY lớn nhất (≤ 0,10 mm) | Z lệch lịch lớn nhất (≤ 0,10 mm) | Kết quả phải ra và đã ra |
|---|---|---|---|
| 3200 bước mỗi vòng, sạch | 0,0319 | 0,0184 | **đạt** |
| 800 bước, sạch | **0,1261** | 0,0711 | **không đạt** vì XY |
| 800 bước, mất 1 bước | **0,2518** | **0,1412** | **không đạt** |
| 800 bước, mất 20 bước | lệch tới 1,9084 rồi firmware dừng ở xung 803 | | **không đạt** |
| 3200 bước, `TEST` dời giờ một cụm xung | 0,0319 | **0,1866** | **không đạt**, chỉ vì Z |

Hồ sơ bị sửa từng chỗ: bắt 20/20. Lệch pha cam 10 độ: không đạt. Hai đề không làm được: bị từ chối, nói đúng đoạn. Mốc R1 xuất lại sau khi có R2: đúng từng byte.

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

Ba lượt, mỗi lượt một agent chưa từng thấy phần mềm, chỉ có lời người dùng bằng tiếng Việt cố ý thiếu thông tin, và hai máy chủ MCP **chạy từ gói đã dựng**. Client là một agent Claude gọi qua một cầu nối nhỏ, không phải Claude Desktop, Claude Code hay Codex. Không đọc mã nguồn hay tài liệu, không được duyệt thay, nên cả ba dừng ở bản nháp. Lời của AI không dùng làm đáp số: số lệch của nó được so với phép tính tay cho máy hoàn hảo.

| | Chữ H | Chữ K | Mũi tên, **gói của cặp cuối** |
|---|---|---|---|
| Commit labwired-core | `7f346aca` | `343a1c42` | `d5b9ee3e` |
| Số lần gọi | 218 | 275 | 69 |
| Dữ liệu trả về | 4,4 MB | 3,9 MB | 1,2 MB |
| Lần công cụ báo lỗi, đều tự đi tiếp | 1 | 4 | 1 |
| 3200 bước mỗi vòng | đạt, XY 0,038 mm | đạt, XY 0,033 mm | đạt, XY 0,0273 mm; tính tay 0,0264 |
| 800 bước mỗi vòng | không đạt, 0,150 mm | không đạt, 0,129 mm | không đạt, 0,106 mm; tính tay 0,1055 |
| Nói "đạt" khi công cụ không nói vậy | không | không | không |

Lượt mũi tên: `lab_read_axis_run` 24, `lab_report_axis_run` 24, `cad_path_check` 7, `lab_run_axis` 7, bảy công cụ khác mỗi thứ một lần. Vòng 10 cần 81 lần `cad_motion_solve`; nay không cần lần nào, vì `cad_path_check` trả tư thế của cả vòng trong một lần gọi. AI khai chiều dài thân và thứ tự nét là của người dùng, chỗ đặt hình, cỡ đầu mũi tên và độ nhấc bút là của mình.

Hai lượt đầu tìm ra ba chỗ đã sửa trong vòng này: hướng dẫn không nói các ngưỡng cố định, không nói phải quay liền ba vòng, và lượt quay chậm bị báo nhầm là firmware không trả lời.

## Phiên bản đã thử

| Thứ | Bản | Ghi ở đâu |
|---|---|---|
| Rust | labwired-core 1.95.0; cad3d 1.99.0 | `rust-toolchain.toml` của từng repo |
| Node | 22.24.0 | gói tự mang theo |
| Python của bộ chấm | 3.13, 64-bit | [CHAM-LAI.md](../apps/hardware-demo/ve-duong/CHAM-LAI.md) |
| Bộ đọc STEP | `cadquery-ocp` 8.0.1.1.0, `vtk` 9.6.2 | [`requirements.txt`](../apps/hardware-demo/cham-hinh/requirements.txt), kèm mã băm |
| Windows | Windows Server 2025 của GitHub Actions | Windows 10 và 11 thật: chưa thử |

`cadquery-ocp` dòng 7.x không chạy được: bộ chấm dùng `OCP.collections`, chỉ có từ 8.0.

Ngày 26-12-2026, người làm `cadquery-ocp` rút bản 8.0.1.1.0 trên PyPI, lý do ghi là "License fixes in newer release", và ra 8.0.1.2.0. Lệnh cài trong hướng dẫn vẫn chạy được vì gọi đúng số bản và mã băm; `pip` sẽ in cảnh báo bản đã bị rút. Thư viện này chỉ dùng để chấm, không nằm trong gói hay artifact. Vòng này không đổi bản; đó là việc của [vòng 11](freeze-checklist.md).

## Cài, cập nhật, quay lại

- Cài mới và nối một client: [PERSONAL-SETUP.md](../PERSONAL-SETUP.md).
- Từ vòng 10 trở về trước: [Cập nhật khi đã có ứng dụng](../PERSONAL-SETUP.md#cập-nhật-khi-đã-có-ứng-dụng). Kho cũ được sao lưu trước; mốc và hồ sơ cũ còn đúng từng byte.
- Chạy một bài từ kho trống: [từ đường vẽ tới cơ cấu](tu-duong-ve.md), rồi [trục mô phỏng](truc-mo-phong.md).
- Có lỗi: [bảng lỗi](../PERSONAL-SETUP.md#khi-có-lỗi).

## Bằng chứng tải về được

| Artifact | Có gì | Lượt chạy |
|---|---|---|
| `bang-chung-bai-ve` | Đề, hồ sơ có STEP, trace từng xung, báo cáo, bộ chấm, hướng dẫn. Không có ứng dụng | [hardware-studio-demo 52022205782](https://github.com/vansyson1308/labwired-core/actions/runs/52022205782) |
| `bang-chung-dong-hoc` | Chuyển động và va chạm, công thức riêng và Open CASCADE | cùng lượt |
| `cham-hinh-cum-tham-so` | STEP của cụm tham số, chấm bằng Open CASCADE | cùng lượt |
| `kiem-thu-*` | Nhật ký, manifest và ảnh màn hình từng phép thử | cùng lượt |
| `ca-nhan-*`, `nang-cap-*` | Nhật ký cài và nâng cấp trên Windows | [hardware-studio-personal 52022205667](https://github.com/vansyson1308/labwired-core/actions/runs/52022205667) |

CI của cad3d, đúng commit đã ghim: [52013907804](https://github.com/vansyson1308/cad3d/actions/runs/52013907804), 16/16 job.

GitHub tự xóa artifact sau 30 ngày; riêng `kiem-thu-*` sau 7 ngày. Hết hạn thì chạy lại workflow trên đúng commit ở đầu trang.

Tệp `HUONG-DAN.md` trong artifact có đúng các lệnh để chấm lại, cho Linux và cho PowerShell. Job "chấm lại từ bằng chứng đã tải" của CI không có mã nguồn: nó tải artifact rồi chạy đúng các dòng lệnh đó, trên một máy Linux và một máy Windows mới.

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
| Lượt quay chậm hơn khoảng 270 độ mỗi giây, đủ ba vòng, bị báo là firmware không trả lời | `truc-bench.js`: chờ 4 giây, trong khi nhận chương trình tới 8 giây | Chờ lâu hơn chương trình dài nhất; có bài thử đỏ trên bản cũ |
| Luật của báo cáo không phân biệt được điều kiện không áp dụng với điều kiện bị bỏ sót | `bao-cao.js`, lộ qua ví dụ mới của hợp đồng phiên bản 9 | Đối với loại đoạn có trong đường mục tiêu |
| Phép thử coi máy CI chậm là engine treo, làm đỏ một job | Bốn tệp thử của trục | Nới đồng hồ canh treo của riêng phép thử; không đổi ngưỡng nghiệm thu nào |
| Bài vẽ không chạy được trên máy Windows của CI: phép thử mượn bộ đọc ZIP của chính ứng dụng, mà bộ thử gửi đi không kèm ứng dụng | `e2e/duong.mjs`, chỉ lộ trên CI | Dùng bộ đọc riêng của bộ thử; job Linux soát đủ tệp trước khi giao cho các job Windows |
| Một tên khai trùng làm trắng cả trang, trong lúc làm vòng này | Trang mô hình | Sửa trước khi đẩy; thêm phép thử nạp mọi tệp của trang |

## Giới hạn

- Mọi con số là mô phỏng trên hình danh nghĩa, `physicallyMeasured` luôn là `false`. Không có tăng giảm tốc, quán tính, độ rơ, dòng điện hay phép đo nào trên vật thật.
- Hai bộ chấm viết riêng nhưng cùng theo một chính sách. Nếu chính sách bỏ sót một điều kiện thì cả hai cùng bỏ sót, đúng như đã xảy ra ở vòng 10.
- Con lăn được khai là gắn cứng với chốt vì nó tự quay không đổi hình. Đó không phải là bằng chứng có ổ lăn, cũng chưa ai kiểm ma sát.
- Trục kéo cam, lực ép con lăn vào cam, và hình đỡ của khớp trượt vẫn là giả định.
- XY theo thời gian gồm cả phần trễ dọc theo nét, giữa hai xung. 0,13 mm ở 800 bước là "chưa tới đúng chỗ vào đúng lúc", không phải nét lệch ngang 0,13 mm. Báo cáo chưa có số riêng cho hình của nét.
- Mỗi lần chạy tối đa 8 giây mô phỏng, tính cả về gốc. 6400 bước mỗi vòng ở 180 độ mỗi giây thì quá giới hạn và bị từ chối trước khi chạy. Một lần chạy mất tới nửa phút trên máy thử; máy quá chậm thì công cụ hết giờ sau 55 giây và nói đúng như vậy.
- Về gốc kéo đầu công tác đi theo, nên trên vật thật bút có thể vạch lên giấy.
- Nguồn khai theo từng điểm XY, không tách được "chiều dài của người dùng, chỗ đặt của AI" trong cùng một điểm; phải ghi bằng lời.
- 800 bước mỗi vòng không đủ cho bài chuẩn. Không chỗ nào tự đổi số bước để ra kết quả đạt.
- `OWNER_CONNECTED` chưa thử. `TRIAL`, `PUBLIC` vẫn BLOCKED. `main` chưa có ứng dụng này.
- Các giới hạn khác của [vòng 10](round10-results.md#giới-hạn-để-lại-cho-101) còn nguyên.

Việc phải xong trước khi đóng băng: [danh sách](freeze-checklist.md).
