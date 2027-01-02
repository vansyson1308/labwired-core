# Vòng 11: bằng chứng không được tự mâu thuẫn, và cách khóa một cặp

> Trang này ghi lại trạng thái lúc kết thúc vòng 11. Câu nào nói về nhánh hay `main` là của lúc đó.

Trang này nói lỗi nào đã sửa, luật nào đổi, đã thử những gì, và điều gì vẫn chưa ai xác nhận. **Số của lượt chạy cuối không nằm ở đây**: một commit không thể ghi trước mã của mình và kết quả CI của mình. Chúng nằm trong `freeze-manifest.json`, viết sau khi khóa, ngoài cả hai commit. [Cách đọc và kiểm lại](freeze-checklist.md#cách-khóa-một-cặp).

| | |
|---|---|
| Sản phẩm | Hardware Studio AI Personal 1.0, ứng viên đóng băng nội bộ, Windows x64, mô phỏng khớp lý tưởng, dựng từ mã nguồn |
| labwired-core | Commit chứa trang này, nhánh `claude/hardware-studio-r11` |
| cad3d | Commit ghi trong [`cad-sha.txt`](../apps/hardware-demo/package/cad-sha.txt) |
| Hợp đồng, chính sách | `docs/round11-contract.json` và `docs/timed-policy.v2.json` của đúng commit cad3d đó |
| Nền | Vòng 10.1: `c96eaaa17657bbafd8f1b4981f468486a13bbeb9`, chạy bằng cad3d `eaaaa94a93a7a8c2e8084ee118b93682aa8b8633` |

## Lỗi chính

Bộ kiểm vòng 10.1 so các mã băm và con số **trong cùng một gói với nhau**. Ai sửa một chỗ rồi băm lại thì mọi thứ vẫn khớp. Kiểm độc lập đã chỉ ra bảy chỗ như vậy và đề nghị thử thêm một. Vòng này viết chúng thành phép thử trước khi sửa, chạy trên một lần chạy 3200 bước thật của firmware mô phỏng, mỗi lần sửa đúng một chỗ:

| Sửa đúng một chỗ, rồi băm lại | Python 10.1 | Mã ứng dụng 10.1 | Vòng 11, cả hai |
|---|---|---|---|
| Không sửa gì, đối chứng | đạt | đạt | đạt |
| `policy.sha256` toàn số 0 | **vẫn đạt** | chặn | chặn, nêu `policy.sha256` |
| `programs.contractSha256` toàn số 0 | **vẫn đạt** | **không thấy** | chặn, nêu `programs.contractSha256` |
| `schedule.cycleUs` giảm một nửa | **vẫn đạt** | **không thấy** | chặn, nêu `schedule.cycleUs` |
| `for.proofSha256` của trace toàn số 0 | **vẫn đạt** | **vẫn đạt** | chặn, nêu `for.proofSha256` |
| `events[1].angleMod360Deg` là 123 | **vẫn đạt** | chặn, chưa nêu trường | chặn, nêu `events[1].angleMod360Deg` |
| `drive.zeroDeg` là 90, góc giữ nguyên | **vẫn đạt** | chặn, chưa nêu trường | chặn, nêu `drive.zeroDeg` |
| Cụm cuối trễ đúng một giây | **vẫn đạt** | **vẫn đạt** | không đạt, chỉ vì `deadline` |
| Mô hình hụt một bước ở khoảng dừng cuối | **vẫn đạt** | **vẫn đạt** | không đạt, chỉ vì `phase` |
| Mất xung cuối | không đạt | không đạt | không đạt |

Các ca này là lỗi **tiêm vào để thử bộ kiểm**, không phải trace do firmware phát, và mang chữ `TEST ONLY` trong mã. Chúng chạy ở ba chỗ: bộ chấm Python độc lập ([`tai_hien_r11.py`](../apps/hardware-demo/ve-duong/tai_hien_r11.py)), chính mã JavaScript trong gói đã dựng ([`phan-vi-du.mjs`](../apps/hardware-demo/e2e/phan-vi-du.mjs)), và phép thử đơn vị từng trường.

Artifact gốc của lượt 52022205782 không tải được từ môi trường làm việc, vì mạng ở đó chặn nơi GitHub để tệp. Bảng trên dùng một lượt cùng cấu trúc, cùng chương trình, dựng lại tại chỗ, seed 771-1. Số của đối chứng trùng với số kiểm độc lập đã ghi: 9600 xung, Z lệch 0,01844532 mm.

Tự thấy: tải `bang-chung-bai-ve` của lượt CI, rồi làm theo [`HUONG-DAN.md`](../apps/hardware-demo/ve-duong/CHAM-LAI.md) trong đó. Lệnh thứ tư là bảng trên.

## Nay kiểm bằng gì

- Mã của hợp đồng và chính sách được **tính lại từ byte** lấy bằng `git show` ở commit cad3d đã ghim. Bộ QC mang theo các byte đó, và hướng dẫn chỉ cách lấy lại chúng từ repo cad3d nếu không muốn tin cả gói.
- Mã của chứng minh, mốc, hồ sơ tính lại từ hồ sơ đã xuất. Mã của trace tính lại từ chính tệp trace.
- Lịch, số bước, lúc bắt đầu, góc đã lệnh, góc của mô hình, phần dư 360°, gốc, thứ tự sự kiện, đồng hồ, cấu hình được tính lại từ lần chạy. Trace trùng, thiếu, sai tên, hay đúng mã nhưng của mốc khác đều bị nêu.
- Mỗi lỗi có đường dẫn trường, giá trị đọc được và giá trị phải có.
- Hình học đạt vẫn ghi là đạt. Chỉ tầng tích hợp là không đạt hoặc bị chặn. Công tắc gốc không bao giờ được ghi thành góc đo.

## Luật mới, có phiên bản riêng

Luật cũ được giữ nguyên để đọc hồ sơ cũ: `docs/round10-contract.json` và `docs/timed-policy.v1.json` không đổi một byte.

| | Vòng 10.1 | Vòng 11 |
|---|---|---|
| Chính sách | `hsa.timed-policy/v1`, chín điều kiện | `hsa.timed-policy/v2`, chín điều kiện cũ với ngưỡng cũ, thêm `deadline` và `phase` |
| Báo cáo | `hsa.path-integration/v2` | `hsa.path-integration/v3` |
| Phạm vi | nói bằng lời | `scope`, máy đọc được |

- `deadline`: xung cuối của từng vòng, kể cả vòng cuối, lệch hạn không quá `cycleUs / stepsPerTurn + 1 µs`. Đó là một nhịp danh nghĩa cộng độ phân giải của đồng hồ, tính theo từng lịch.
- `phase`: mô hình trục phải đúng số bước ở cuối từng vòng. Ngưỡng 0.
- Bốn câu hỏi được trả lời riêng: chạy xong lịch chưa, đầu công tác có khép lại chỗ cũ không, đủ bước chưa, trục còn đúng pha không. Đạt câu này không suy ra câu kia. Không câu nào nói vị trí thật của trục: trên máy thật chỉ có công tắc gốc.

Báo cáo cũ mở được, không được nâng thành đạt. Bảng, công thức và lịch nào chấm được: [trục mô phỏng](truc-mo-phong.md#bảng-điều-kiện-theo-thời-gian).

## Phần chưa ai chấm

Trước đây "đạt" của một đầu công tác dễ bị đọc là cả máy đạt. Nay mọi câu trả lời của đường, của lượt quét và báo cáo đều kèm: đầu nào được chấm, chi tiết chuyển động nào chưa, khớp nào chưa kiểm có gì đỡ, giả định nào còn thiếu, và cả máy là `NOT_JUDGED`. Mạch Lab tự tính lại phạm vi từ mô hình rồi so với lời của CAD3D. CAD3D giấu một đầu ra phụ có nhánh riêng từ trục thì báo cáo bị từ chối; có phép thử cho đúng việc đó. Đầu ra phụ cưỡi trên con trượt của đầu chính thì phép tính của Mạch Lab không tách ra được, nên chỗ đó dựa vào danh sách chặt hơn của CAD3D.

Trang hiện dòng tóm tắt ngay cạnh nút duyệt, có nút tới chi tiết. Trang trục nói vùng đường được chấm và rủi ro lúc về gốc trước khi bấm Chạy. Dựng lại cơ cấu mà sẽ mất phần thêm tay thì bị từ chối, kèm danh sách từng chỗ.

## Chi phí gọi

Lượt AI của vòng 10.1 gọi 69 lần, trong đó 24 lần đọc góc theo trang và 24 lần gửi tư thế theo trang. Nay `lab_run_axis` trả sẵn lưới góc, CAD3D trả tư thế của cả lưới một lần, và báo cáo nhận cả lưới một lần:

| Một cơ cấu, 3200 bước mỗi vòng | Vòng 10.1 | Vòng 11 |
|---|---|---|
| Lần chạy đầu | 1 chạy, 8 đọc, 1 `cad_path_check`, 8 báo cáo | 1 chạy, 1 `cad_path_check`, 1 báo cáo |
| Chạy lại với tốc độ hay lỗi khác | như trên | 1 chạy, 1 báo cáo, không gửi lại tư thế |

Dữ liệu của lần đầu vẫn lớn: khoảng 0,2 MB tư thế đi ra từ CAD3D rồi đi vào Mạch Lab. AI có chỗ chạy mã thì chép được. AI chỉ trò chuyện thì nên mời người dùng bấm **Chạy** ở màn Trục, nơi trang tự hỏi cả hai bên; mô tả công cụ nói đúng như vậy. [`dau-phu.mjs`](../apps/hardware-demo/e2e/dau-phu.mjs) đếm lại số lần gọi và số byte trong mỗi lượt CI, và lượt AI cuối ghi số của nó vào bản kê.

Mỗi lần chạy trả lời khi xong, chờ tối đa 55 giây, và cả chương trình không quá 8 giây mô phỏng. Quá giờ hay bị hủy thì không có kết quả dở dang nào được giữ.

## Phụ thuộc của bộ chấm

`cadquery-ocp` 8.0.1.1.0 bị nơi phát hành rút trên PyPI vì thiếu giấy phép. Hai repo cùng chuyển sang **8.0.1.2.0**, kèm `vtk` 9.6.2, ghim theo mã băm cho Linux và Windows, Python 3.13 x64.

| Đã xem | Kết quả |
|---|---|
| Trạng thái trên PyPI | Chưa bị rút |
| Giấy phép trong wheel | Có đủ tệp giấy phép; bản cũ thiếu |
| `OCP.collections`, `vtk` | Nạp được |
| Chấm cùng một gói vòng 10.1 bằng hai bản | 723 con số giống hệt, không phán quyết nào đổi |
| Bộ tự thử dùng Open CASCADE | Mọi bộ đạt trên Linux; CI chạy lại, và chấm lại từ artifact trên Linux và Windows |

Đây là phụ thuộc **chỉ của CI và người chấm lại**. Ứng dụng không chứa nó; người dùng không cần cài Python.

## Đã thử gì

Kết quả từng job, số lần chạy và máy chạy trên đúng cặp cuối: `freeze-manifest.json`. Bảng này nói phép thử nào hỏi điều gì.

| Hỏi gì | Ở đâu |
|---|---|
| Khối đúng qua, từng điều sai bị bắt, kể cả sửa rồi băm lại | Bộ tự thử Python và JavaScript, Linux |
| Đường tính lại từ STEP có đúng đề không, với biến thể sinh sau khi khóa | Windows ghi, Linux chấm bằng chương trình khác |
| Hai MCP của gói đã giải nén làm trọn bài: đường, đầu ra phụ, trục, bằng chứng mâu thuẫn | Windows, máy không có mã nguồn |
| Người không có mã nguồn có chấm lại được bằng đúng các lệnh đã in không | Linux và Windows, chỉ có artifact |
| Cài mới, chỉ có Claude Desktop, chỉ có Claude Code, chỉ có Codex | Windows, ba máy riêng, thư mục có tên tiếng Việt |
| Lên từ vòng 7.1, 7.2, 8, 9, 10 và 10.1 với kho có dữ liệu, quay lại, đi tới, phục hồi trên bản chép | Windows, sáu máy riêng |
| 30 lần mở nguội; ứng dụng có gọi ra ngoài không | Windows |
| Nguồn từng tệp, giấy phép, danh mục thành phần, Microsoft Defender | Windows |
| Bản kê có đúng không, và sửa một mã có bị chặn không | Hai máy sạch, sau tất cả |

Mỗi phép thử trên Windows có vài bước không chạy vì thuộc phép khác. Bản kê ghi tên từng bước bị bỏ, và công cụ chỉ nhận những bước có lý do viết sẵn.

Lời duyệt trong CI do phép thử bấm, ở một kho tạm. Đó không phải là duyệt của người, và không có AI nào trong CI.

## Giới hạn

- Mọi con số là mô phỏng trên hình danh nghĩa. `physicallyMeasured` luôn là `false`. Không có tăng giảm tốc, quán tính, độ rơ, lực, dòng điện.
- Chỉ một đầu công tác được chấm. Đầu ra phụ khai bằng tay, mức thử nghiệm, luôn là chưa chấm. Không có bước tổng hợp nhiều đầu ra.
- Lúc về gốc chưa có chứng minh về khoảng hở. Trên máy thật phải nhấc đầu công tác hoặc bỏ phôi ra trước.
- Hình đỡ của khớp, then giữ cam, lực ép con lăn, lắp ráp: vẫn là giả định, và được kể tên.
- Hai bộ chấm viết riêng nhưng theo cùng một chính sách. Chính sách bỏ sót điều gì thì cả hai cùng bỏ sót, như đã xảy ra ở vòng 10 và 10.1.
- Lịch của mỗi lần chạy tối đa 8 giây mô phỏng, 5000 bước mỗi giây.
- "Người dùng cho số này" là lời khai của AI. Không ai xác minh danh tính.
- CI là Windows Server 2025. Windows 10, 11 thật, máy của chủ dự án, macOS: chưa thử.
- `main` chưa có ứng dụng. `TRIAL`, `PUBLIC` vẫn BLOCKED. `OWNER_CONNECTED` và đóng băng chỉ do chủ dự án xác nhận.
