# Hardware Studio AI

**Muốn dùng trên máy mình:** [PERSONAL-SETUP.md](../../PERSONAL-SETUP.md). Agent trên máy đọc tệp đó, tự dựng, cài và nối với Claude Desktop, Claude Code hoặc Codex CLI. Trang này dành cho người sửa mã.

Một ứng dụng trên máy của bạn: đưa ảnh bản vẽ vào, tự nhập số hoặc nhờ Claude Desktop, Claude Code hay Codex CLI đọc, duyệt trên trang CAD3D, lưu mốc và xuất hồ sơ STEP. Chỉ cần một trong các cách đó. Kèm hai bài mẫu chạy firmware ATmega328P thật trong LabWired: chữ số lật và đèn tự bật.

Ứng dụng không gọi mạng ngoài, không có tài khoản, không gọi AI. Claude Desktop, Claude Code và Codex là các client MCP riêng do người dùng cài; ứng dụng chỉ đưa ra lệnh hoặc khối cấu hình để họ tự dán. Bộ cài cá nhân thì làm việc đó khi được yêu cầu.

| Kho | Chỗ | Ai dùng |
|---|---|---|
| Thiết kế | `%LOCALAPPDATA%\HardwareStudioAI\workspaces\v1\cad` | Ứng dụng, trang CAD3D, Claude Desktop, Claude Code, Codex, qua cùng một `cad3d-mcp --data-dir` |
| Bài mẫu, nhật ký, tự kiểm | `…\phien-<giờ mở>` | Chỉ ứng dụng |

Đường dẫn và hai lệnh chỉ định nghĩa một lần, trong [`layout.mjs`](layout.mjs).

## Duyệt nằm ở CAD3D

Ứng dụng không tự duyệt và không đoán số nào do máy tự điền. Nguồn của từng số và trạng thái duyệt đều đọc từ CAD3D, qua một chỗ duy nhất là [`contract.mjs`](contract.mjs). Bản CAD3D chưa khai đủ khả năng thì ứng dụng chỉ cho xem và đo, ghi "cần cập nhật", và khóa lưu mốc, xuất và tải.

Hợp đồng là `hsa.plate-approval/v1`, tệp `docs/round7-contract.json` trong repo `cad3d`. Ứng dụng đưa ảnh gốc cho CAD3D giữ cùng dự án; lời duyệt ở đó gắn với đúng ảnh và đúng số.

Giới hạn, theo hợp đồng của CAD3D: AI đi qua MCP không duyệt được, nhưng một chương trình có quyền chạy lệnh hoặc điều khiển trình duyệt thay người dùng thì bấm được nút đó. Trên máy dùng chung, chương trình của tài khoản hệ điều hành khác đang chạy cùng lúc cũng gửi được lời duyệt.

## Thiết kế tham số

Màn **Thiết kế tham số** hiện mô hình khai bằng tham số và công thức, một chi tiết hoặc cụm tĩnh, theo hợp đồng `hsa.parametric-model/v1` của CAD3D (`docs/round8-contract.json` trong repo `cad3d`). Mọi thứ đọc từ CAD3D qua [`parametric.mjs`](parametric.mjs): ứng dụng không tính hình, không có mô hình viết sẵn, không có cách duyệt riêng. Màn hiện cả yêu cầu về lỗ và thành mà mô hình tự khai, và ai đã cho từng số khi CAD3D có chứng cứ. CAD3D chưa khai khả năng này thì màn nói là chưa có và các chức năng khác vẫn dùng được. Hướng dẫn cho client mới: [`docs/thiet-ke-tham-so.md`](../../docs/thiet-ke-tham-so.md).

| Phép thử | Việc |
|---|---|
| `test/tham-so.test.mjs` | Ứng dụng với một máy chủ CAD **giả, chỉ để thử** (`test/cad-gia/`), không có trong gói |
| `e2e/tham-so.mjs` | Gói đã dựng, CAD3D thật, chỉ MCP và trình duyệt, kho trống, biến thể theo seed. CAD3D chưa có khả năng này thì mã thoát 3 |
| `cham-hinh/cham.py bai` | Đọc STEP, manifest và BOM do phép thử trên xuất ra bằng Open CASCADE, so với công thức riêng |

## Chuyển động

Màn **Chuyển động** hỏi CAD3D từng góc của trục dẫn và hiện tọa độ đầu đo, giới hạn, va chạm và mức đã kiểm, theo hợp đồng `hsa.motion/v1` (`docs/round9-contract.json` trong repo `cad3d`). Chỗ duy nhất đọc hợp đồng là [`motion.mjs`](motion.mjs): câu trả lời sai góc, sai mô hình hay sai dạng thì bỏ, kèm tên trường bị lệch. Va chạm trên cả đoạn cũng do CAD3D quét; đoạn chưa chứng minh xong thì không bao giờ hiện là sạch. **Xuất hồ sơ hành trình** chỉ nhận mốc đã duyệt, và mở lại gói bằng `plate-studio verify` trước khi nói kết quả. Ứng dụng không giải khớp, không nội suy tư thế. CAD3D chưa có khả năng này thì không phải lỗi, và cụm đứng yên dùng như cũ. Hướng dẫn: [`docs/chuyen-dong.md`](../../docs/chuyen-dong.md).

| Tệp | Việc |
|---|---|
| `web/ask-pose.js` | Mỗi lúc một câu hỏi, luôn hỏi góc mới nhất; câu trả lời muộn hay của mô hình cũ thì bỏ |
| `angle-source.mjs` | Lịch bước thử cho một trục, tải về và tính lại SHA-256 được. Là lệnh, không phải phép đo |
| `test/chuyen-dong.test.mjs` | Ứng dụng với máy chủ CAD **giả**, và dạng câu trả lời đối với hợp đồng thật của CAD3D |
| `e2e/ket-luan.mjs` | Duyệt không phải là đạt: khe chưa chứng minh được mà người đã duyệt, đổi nguồn của số, đổi pha, sửa hồ sơ rồi tính lại mã băm. CAD3D chưa nói kết luận riêng thì mã thoát 3 |
| `e2e/duong.mjs` | Từ đường mong muốn tới cơ cấu một trục, chạy bằng firmware mô phỏng. Chỉ ghi câu trả lời; [`ve-duong/bai.py`](ve-duong/README.md) mới chấm. CAD3D chưa dựng được cơ cấu từ đường thì mã thoát 3 |
| `e2e/chuyen-dong.mjs` | Gói đã dựng, CAD3D thật, MCP và trình duyệt, biến thể theo seed. Tự nó không nói tư thế nào đúng. CAD3D thiếu công cụ thì mã thoát 3 |
| `e2e/truc-buoc/` | Firmware một trục **chỉ để thử**, chạy trên engine LabWired của gói. Bước đếm trên chân STEP, thành lịch góc khai nguồn là firmware. Vẫn là lệnh, không phải phép đo |
| [`dong-hoc/`](dong-hoc/README.md) | Bộ kiểm độc lập: công thức riêng và Open CASCADE, chấm những gì phép thử trên ghi ra |

## Trục mô phỏng

Từ màn Chuyển động, bấm **Chạy với trục và firmware mô phỏng**: firmware thật phát STEP/DIR trong engine, mô hình trục đi theo từng xung, CAD3D giải đầu công tác ở đúng các góc đó. Mô hình có đường mục tiêu `hsa.path-target/v1` thì báo cáo so từng tầng với đường đó, theo `docs/round11-contract.json` và `docs/timed-policy.v2.json` của `cad3d`. Mã của hai tệp đó được tính lại từ byte ở commit đã ghim, lúc đóng gói và lúc thử; ứng dụng không có bảng ngưỡng riêng. Lời "đạt" của tầng cơ khí là của CAD3D; ứng dụng chỉ chép khi mọi phần bên trong cũng nói vậy. Lời đó chỉ nói về một đầu công tác: phần chuyển động khác, khớp chưa kiểm và rủi ro lúc về gốc hiện trước khi duyệt và trước khi chạy. Hướng dẫn: [`docs/truc-mo-phong.md`](../../docs/truc-mo-phong.md).

| Tệp | Việc |
|---|---|
| `axis.mjs`, `web/drive.js` | Chạy trục, hỏi tư thế, và màn một con trỏ thời gian |
| `path.mjs` | Chỗ duy nhất đọc đường mục tiêu, bằng chứng đường và phạm vi chưa chấm của CAD3D |
| `web/pham-vi.js` | "Điều chưa ai chấm", cạnh nút duyệt và trước nút chạy |
| `sources.mjs` | Ai cho từng chỗ của đường mục tiêu: đọc từ hồ sơ và từ `cad_open`, đối với luật của hợp đồng rồi mới hiện. Chỗ không ai nói thì là "chưa rõ" |
| [`../machlab/truc/`](../machlab/truc) | Firmware, mô hình trục, công tắc giả lập, trace, [bảng điều kiện theo thời gian](../../docs/truc-mo-phong.md#bảng-điều-kiện-theo-thời-gian) và báo cáo. `doi-chieu.js` đối báo cáo với byte gốc và lần chạy, `pham-vi.js` tự tính phần nào chưa được chấm |
| `test/truc.test.mjs` | Ứng dụng với máy chủ CAD **giả**: mâu thuẫn, số cũ, thiếu góc |
| `e2e/truc.mjs` | Gói đã dựng, CAD3D thật, một client qua MCP rồi người dùng trên trang. X = 12·cos θ, tính tay |
| `e2e/dau-phu.mjs` | Gói đã dựng, hai MCP và trang: thêm một đầu ra phụ cùng trục, nó phải hiện là chưa chấm ở mọi chỗ, và dựng lại không được làm mất nó. Đếm số lần gọi và số byte. Lời duyệt do phép thử bấm |
| `e2e/phan-vi-du.mjs` | Chín bằng chứng mâu thuẫn mà QC đã tìm ra, chạy trên chính mã trong gói |
| [`ve-duong/`](ve-duong/README.md) | Bộ chấm đường độc lập, và bộ tái lập đường chỉ từ STEP, khớp và góc |

## Kiểm hồ sơ và trace gốc

Trang **Kiểm hồ sơ** nhận ZIP đã xuất, kể cả ZIP do trang CAD3D tải về, và nói riêng từng tầng. Không tầng nào suy ra tầng khác.

| Tầng | Ai kiểm |
|---|---|
| Hình học (`geometryVerified`) | `plate-studio verify GÓI.zip`. Với hồ sơ hành trình: giải lại mọi góc và quét lại cả hành trình; chưa duyệt hoặc chưa chứng minh sạch thì là chưa đủ, không phải đạt |
| Trace (`traceVerified`) | `plate-studio verify GÓI.zip TRACE.json`, với đúng tệp trace gốc tìm theo SHA-256. Thiếu tệp thì ghi "chưa đối chiếu trace", không tính là đạt |
| Trong kho | Dự án, mốc, mã nội dung và SHA-256 của ZIP có đúng như kho đã ghi |
| Chạy lại firmware | Mạch Lab chạy lại và so từng mẫu |
| Cơ cấu thật | Luôn là "chưa kiểm" |

Trace gốc giữ nguyên byte ở `workspaces/v1/trace-goc/<sha256>.json`, kết quả ở `workspaces/v1/kiem-ho-so.json`; không ghi vào kho CAD3D. Trace khác bị từ chối, không gắn được vào hồ sơ cũ. Tấm khoan lỗ không có trace. Vỏ đèn không ghi trace nào trong gói, nên phần tín hiệu của nó là "chưa hỗ trợ". Mã: [`evidence.mjs`](evidence.mjs). Hồ sơ mẫu dùng chung với CAD3D: [gói](test/ho-so-mau) và [trace](ho-so-mau/segment-tu-nhap.json); ứng dụng mang nội dung gói đó dưới dạng tệp rời.

Trang **Bản đang chạy** và lệnh Doctor, Verify dùng chung [`diagnose.mjs`](diagnose.mjs).

## Bộ cài cá nhân

[`personal.ps1`](personal.ps1) tìm hoặc tải Node đã khóa mã băm rồi gọi `personal/main.mjs`. Bảy lệnh và chỗ ghi tệp: [PERSONAL-SETUP.md](../../PERSONAL-SETUP.md).

| Tệp | Việc |
|---|---|
| `personal/main.mjs` | Trình tự của từng lệnh, năm tầng kết quả |
| `personal/source.mjs` | Khóa cặp commit, checkout riêng, Rust GNU riêng, gọi `package/build.mjs --personal` |
| `personal/app.mjs` | Nhận hay từ chối một thư mục ứng dụng, mở, tắt, thử |
| `personal/client.mjs` | Thêm, gỡ hai mục MCP: bằng lệnh của chính client, hoặc trong tệp cấu hình của Claude Desktop |
| `desktop.mjs` | Claude Desktop để cấu hình ở đâu, và đọc hai mục trong đó |
| `personal/place.mjs` | Thư mục, trạng thái, khóa, sao lưu |
| `personal-check.mjs` | Phép kiểm chạy bằng Node và mã của chính bản đã cài |
| `e2e/profile.mjs` | Hồ sơ người dùng tạm dùng chung cho hai phép thử dưới |
| `e2e/nang-cap.mjs` | Cài cặp cũ, làm dữ liệu thật, nâng cấp, đổi client, quay lại, đi tới |
| `e2e/personal.mjs` | Cả đường, trong hồ sơ tạm. CI: [`hardware-studio-personal.yml`](../../.github/workflows/hardware-studio-personal.yml) |

## Chạy từ mã nguồn khi sửa mã

Cần `cad3d-mcp` đã dựng, và `plate-studio` nằm cạnh nó. Engine lấy bản dựng sẵn đã đối chiếu nguồn; sửa `crates/` thì phải `npm run engine`, cần Rust và wasm-pack 0.13.1.

```bash
node apps/machlab/tools/engine-dung-san.mjs mo
```

```bash
npm ci --prefix apps/machlab/mcp
```

```bash
node apps/hardware-demo/start.mjs --cad /duong/dan/cad3d/apps/target/release/cad3d-mcp
```

## Kiểm thử

```bash
cd apps/hardware-demo && npm test
```

Gồm cả 100 cặp chữ số liền nhau bằng firmware thật. Khi một khung CAD có một phần thanh theo mẫu trước và một phần theo mẫu này, launcher báo xé mẫu và dừng.

## Bản kê của ứng viên đóng băng

Viết sau khi hai lượt CI của đúng một commit đã xong, và nằm ngoài cả hai commit. [`hardware-studio-dong-bang.yml`](../../.github/workflows/hardware-studio-dong-bang.yml) làm việc này, rồi hai máy sạch kiểm lại và đổi từng mã để chắc là bị chặn.

| Lệnh của [`dong-bang/dong-bang.mjs`](dong-bang/dong-bang.mjs) | Việc |
|---|---|
| `ghi` | Đọc hai commit, hai lượt CI, artifact và lượt thử AI; viết `freeze-manifest.json` và `SHA256SUMS`. Trạng thái chỉ là `BLOCKED` hoặc `READY_FOR_OWNER` |
| `kiem` | Đọc lại mọi thứ từ hai repo, GitHub và từng ZIP, không tin gói. Chỗ không được cho nguồn thì nói chưa đối |
| `tai`, `thu-sua` | Tải artifact và so mã băm; sửa từng giá trị rồi tính lại `SHA256SUMS`, phải bị chặn |

Công cụ không có cách nào ghi `OWNER_CONNECTED` hay đóng băng. Danh sách việc: [`docs/freeze-checklist.md`](../../docs/freeze-checklist.md).

## Gói Windows để kiểm tra, không phải bản cá nhân

Workflow [`hardware-studio-demo.yml`](../../.github/workflows/hardware-studio-demo.yml) dựng `cad3d` ở SHA cố định và repo này ở commit đang chạy, đóng ZIP, đối chiếu nguồn từng tệp, xem chữ ký và quét bằng Microsoft Defender. Đạt hết mới mở ZIP trên bốn máy Windows khác. Artifact `cach-ly-chua-duyet` chỉ để kiểm tra, **không phải bản mời tải**. Việc giao do [`hardware-studio-giao.yml`](../../.github/workflows/hardware-studio-giao.yml) xét theo `package/phan-phoi.json`; hiện đang BLOCKED.

| Tệp | Việc |
|---|---|
| `package/build.mjs` | Đóng gói; tải Node chính thức và đối chiếu SHA-256; dừng nếu một `.exe` cần cài thêm DLL |
| `package/sign.mjs` | Bộ khung ký số, tắt sẵn. Từ chối khi thiếu chứng thư, không ký đè `node.exe`. Chưa ký thật lần nào |
| `package/audit.mjs`, `audit-windows.ps1` | Đối chiếu tĩnh; chữ ký và Defender |
| `package/gate.mjs`, `phan-phoi.json` | Cổng giao: còn thiếu bằng chứng nào, ai duyệt đúng tệp nào |
| `package/sbom.mjs` | Bảng thành phần CycloneDX |
| `package/licenses.mjs` | Gom giấy phép của các crate Rust có trong tệp chạy |
| `package/CAN-XEM-LAI.txt` | Việc phải giải quyết trước khi phát hành công khai |
| `package/thu-ai/` | Hướng dẫn thử với một client AI thật, script gom bằng chứng đã lọc, và `so-sanh/` để đo hai client |
| `e2e/driver.mjs` | Hai bài mẫu: mở gói như người dùng, bấm, tắt ngang, phá tệp |
| `e2e/design.mjs` | Chọn một client, bài HS-06 và biến thể: trang cùng hai tiến trình MCP độc lập, tắt mở lại, xung đột, kho chỉ đọc |
| `e2e/ho-so.mjs` | Xuất MORPH ONE trên trang CAD3D, tải ZIP, đối chiếu trace gốc; hồ sơ sửa, thiếu trace, sai trace; vỏ đèn |
| `e2e/cold.mjs` | 30 lần mở nguội |
| `e2e/clients.mjs` | Dán lệnh cấu hình vào `claude` và `codex` thật, nhà tạm, không đăng nhập |

Kịch bản trình diễn một phút nằm trong [`package/README-VI.txt`](package/README-VI.txt).

Ứng dụng tự tắt sau 5 phút không có trang nào mở, trừ khi còn client hay trang CAD3D đang dùng kho.
