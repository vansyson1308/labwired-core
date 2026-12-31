# Kết quả CONNECT-05

Đo ngày 2026-12-31, trên Linux x64, trong một container. Tổng kiểm chạy bằng tài khoản thường; các phép còn lại chạy bằng root của container. Không đăng nhập và không gọi AI ở bất kỳ phép nào. **Mọi phép trên gói Linux ở trang này dùng đúng một tệp ZIP**, dựng một lần, so mã trước khi dùng. Hai chỗ nói về gói ứng viên trước đó, và có ghi rõ: đối chứng runtime cũ ở mục Hủy lệnh, và mục Lượt hỏng.

**Kết luận: RC_INTERNAL.** TRIAL và PUBLIC vẫn đóng. Chưa chạy gì trên Windows ở vòng này, chưa có CLIENT_VERIFIED, chưa ký, chưa nộp.

## Tệp đã đo

| Thứ | Giá trị |
|---|---|
| Bản dựng | `0.1.0-18c2f841-434e8225-ec286851`, đường QA, UNSIGNED |
| Nguồn Lab | `18c2f841a4140ddd0bd7eaaf4561d27f7fe30b75`, chỉ có trong bundle |
| Runtime CAD | `434e8225242078968154bdcf076fdc466168b58c`, nhận qua bundle của agent CAD, chưa ở GitHub |
| Bộ cài, plugin, cửa nối, tiện ích | `ec286851c45f0def3f6c3d61f3ea1a536fad2a6d` |
| Gói Linux | 76.013.871 byte, 1.620 tệp, SHA-256 `b36678b29dec7e133c4c17fd5af7f9e9953d5fefd3ff60b1e43d59493735352a` |
| Bảng thành phần | SHA-256 `92eef01e787fd0a36ba0554ebb19826ff4482fe21d1430be1a06f98c607583d2` |
| `cad3d-mcp` trong gói | `a274af15b937d6db1585c3617c0eb67f83ed1135dd253262680b737a352bd2cd` |
| `plate-studio` trong gói | `870d73c408294767152a9002ebc5dce0bc3b0ef89abe27c8915fc43b7db2f4db` |
| Lệnh mở cho plugin | `d5a2707a5b5ae3f07eb5c92f36ad644f724654c2ad53ce1832ed1d4a398e9de6` |
| `.mcpb`, chưa ký | 38.118 byte, SHA-256 `ed0016b7bb5facab96d992c612afad416b2159372bc09fda166e133cb53209d2` |
| Plugin claude | `2fc5ff67691286bbde74688eaa61e668a505eb77fded95b5bd49cb9e70504f4f` |
| Plugin antigravity | `5a7e3b93ea8a1beba49967cb475448b5d8d980ef673df5b7fcaf89dd2f78765f` |
| Plugin openai | `8e60858155062f5bbedcaf614b028375f00dc5137b05ba381de634c845a53f78` |
| Công cụ dựng | Node 22.24.0, rustc 1.99.0 (b940084d7 2026-09-28) |

Commit bàn giao đứng sau commit dựng gói và chỉ đổi tài liệu, công cụ đóng gói bàn giao, bước chuẩn bị `qa/dung-tu-nguon.mjs` cùng phép thử của nó. Không tệp nào trong số đó nằm trong gói đã đo. `Thu-Windows.cmd` dựng từ commit bàn giao, nên tệp Windows sẽ có mã riêng, và phải tự đo.

## Các phép đã chạy

| Phép | Kết quả | Giây | Thấy gì |
|---|---|---|---|
| Bảng thành phần, `kiem` và `da-cai` | PASS |  | Tệp đúng thì qua; 1619 tệp sau khi cài trùng từng byte với gói. Bốn ca âm đều bị từ chối: đổi 1 byte trong ZIP, tráo ZIP khác giữ tên, sai mã của bảng, thêm 1 byte vào `cad3d-mcp` đã cài |
| `e2e-firmware-trang.mjs` | PASS | 16 | ELF trong gói `026ce3e1…`: [80, 51, 20, 51, 80] ra [0, 0, 1, 1, 0]. Trang vẽ mẫu 2 tắt, mẫu 4 sáng, cùng mức 51. Vỏ 70 chỉ xem thử, bản 80 không đổi. Tắt, mở lại vẫn đúng. Firmware khác ra [0, 0, 0, 0, 0] |
| `e2e-huy.mjs` | Cửa nối **PASS**, runtime **PASS** | 75 | Xem mục Hủy lệnh |
| `e2e-cau-hinh-cu.mjs` | PASS | 47 | Mục nối cũ còn lộ đường dẫn: mọi chỗ kiểm đều nói ra và không sửa một byte. Chỉ đổi sau khi bấm đồng ý, có bản sao, mục của ứng dụng khác nguyên vẹn |
| `e2e-buoi-thu.mjs` | PASS | 20 | Bộ dẫn buổi thử: có kho cũ thì dừng; tệp bị đổi thì không dùng; bị chặn thì giữ câu báo; trợ lý chỉ kể mà không làm thì máy so báo hỏng. Lượt tự động ra `NOT_RUN`, không ra CLIENT_VERIFIED |
| `e2e-launcher.mjs` | PASS | 39 | Tám bước, gồm nâng cấp từ bản 03 |
| `e2e-nang-cap.mjs` | PASS | 33 | Từ gói 04 lên, quay lại, gỡ; bản vẽ còn nguyên |
| `e2e-to-hop.mjs` | PASS | 30 | 22 dòng tổ hợp; không có hai bộ công cụ trùng tên cùng chạy |
| `e2e-plugin.mjs` | PASS | 35 | Lệnh `claude`, `codex`, `agy` thật, chưa đăng nhập |
| Bộ cài và bài đèn khi tắt hẳn mạng ngoài | PASS | 335 | Không cần mạng sau khi đã có gói |
| Quay bài trình diễn | PASS | 104 | 87–90 giây, có phụ đề; ba ảnh |

## Tổng kiểm

Mã thoát 3: không ca nào trượt, còn ca bị chặn.

| Kết quả | Mã ca |
|---|---|
| PASS (18) | `nguoi-dung-thuong` `goi-ma-bam` `goi-doc-lap` `quyen-phan-phoi` `tien-ich-mo` `b-ma-bam` `b-chuan-bi-adapter` `b-probe` `a-trang-chromium` `a-goi-hong` `a-khoi-dong` `a-tien-ich` `a-lightdock` `a-noi-trong-studio` `a-man-studio` `a-tro-ngai` `a-bo-cai` `a-nang-cap` |
| FAIL (0) | – |
| BLOCKED (3) | `chu-ky` `b-hop-dong` `b-tien-ich-a01-a10`. Lý do từng ca và đề nghị thay cổng: [CONNECT-05](CONNECT-05.md) |
| NOT_RUN (5) | `a-codex-that` `a-claude-code-that` `a-claude-chat-that` `a-codex-cli-that` `a-claude-cli-that` |

## Bộ kiểm v4 của agent CAD, trên cùng tệp ZIP

Bộ kiểm: cad3d `75a2e85ac0892d656531fff26a448d14e49c9039`. Đó là phép kiểm, không phải runtime.

| Cột | Ca bắt buộc đạt |
|---|---|
| claude-plugin | 63/63 |
| antigravity | 61/61 |
| codex-plugin | 62/62 |
| mcpb | 50/50 |
| codex | 46/46 |
| stdio | 46/46 |
| trang | 4/4 |
| v2 | 76/76 |

Theo bảng cố định: **408/408**, cổng `PASS`. Ở lượt Linux này X08 không được đánh dấu bắt buộc thêm; ở Windows CI của 04 có thêm 3 ca X08, ghi riêng. Không cộng hai số.

**Mức: SELF_TESTED, chưa phải CROSS_CHECKED.** Ba plugin và tiện ích của 05 khác byte so với bản 04, nên chưa có trong danh sách agent CAD đã duyệt. Bên này truyền mã băm của chính mình bằng `--approve` để bộ kiểm chạy hết. Bốn mã chờ agent CAD duyệt nằm ở `bang-chung/linux/goi/duyet.txt`.

## Hủy lệnh

Lệnh ghi mất 799 ms khi không bị hủy. Hủy ở các mốc khác nhau rồi đọc lại kho:

| Hủy sau, ms | Bản nháp còn lại | Người dùng được nghe |
|---|---|---|
| 0 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 0 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 2 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 5 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 10 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 15 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 24 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 40 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 60 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 400 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 759 | 0 | Chưa rõ đã ghi hay chưa, đọc danh sách trước khi gọi lại |
| 1199 | 1 | Trả lời bình thường, trước lúc hủy |

- **Runtime `434e8225`: PASS.** Không bản nháp nào còn lại sau một lệnh đã báo hủy. Ở `de5f00f5`, trên gói ứng viên trước, cùng phép đo này để lại 6 bản (`linux/huy-de5f00f5/`). Ghi xong trước lệnh hủy và được máy chủ ghi nhận: 0.
- **Cửa nối: PASS.** Không tự gọi lại lệnh ghi, và vẫn nói "chưa rõ" vì nó không thể tự biết máy chủ đã ghi hay chưa.

## Trạng thái theo cột

| Đường, bản 05 | SELF_TESTED | CROSS_CHECKED | CLIENT_VERIFIED | Ký | Đủ điều kiện xét duyệt | Đã gửi | Được duyệt | Đã niêm yết |
|---|---|---|---|---|---|---|---|---|
| Plugin Claude | Linux | Chưa, chờ B duyệt mã mới | NOT_RUN | SIGNING_BLOCKED | Chưa | Chưa | Chưa | Chưa |
| `.mcpb`, Claude Chat | Linux | Như trên | NOT_RUN | SIGNING_BLOCKED | Danh mục không nhận loại này | Không nộp | – | – |
| Nối thẳng STDIO | Linux | Như trên | NOT_RUN | SIGNING_BLOCKED | Không cần | – | – | – |
| Plugin Antigravity | Linux | Như trên | NOT_RUN | SIGNING_BLOCKED | Chưa hỏi | Chưa | Chưa | Chưa |
| Plugin Codex | Linux | Như trên | NOT_RUN | SIGNING_BLOCKED | ELIGIBILITY_BLOCKED | Chưa | Chưa | Chưa |
| `.exe` tải thẳng | NOT_RUN | NOT_RUN | NOT_RUN | SIGNING_BLOCKED | – | Không | – | – |
| MSIX | BLOCKED | NOT_RUN | NOT_RUN | Store ký sau chứng nhận | Chưa | Không | – | – |

## Phép thử mã nguồn

71 phép thử đơn vị của `apps/connect` và 261 của `apps/hardware-demo` đạt, 0 trượt, 0 bỏ qua. Các phép cần gói thật, checkout CAD hay lệnh `codex` đã được trỏ tới đúng gói này, đúng commit `434e8225…` và lệnh thật. Trang giới thiệu chạy trong trình duyệt đạt (`e2e-trang.mjs`). `cargo clippy --locked -- -D warnings` và `cargo fmt --check` sạch, chạy ở đầu vòng này; mã trong `native/` không đổi từ 04. Chưa chạy `core-ci`.

## Chưa chạy

Danh sách đủ, kèm điều cần có, ở [PROGRESS](PROGRESS.md). Quan trọng nhất: chưa có dòng nào ở trang này đo trên Windows, và chưa có trợ lý thật nào được thử.

## Đường chuẩn bị của Thu-Windows.cmd

`e2e-chuan-bi.mjs` lấy đúng `Kiem-thu-Connect.zip` của bộ bàn giao này và đi từng bước mà `Thu-Windows.cmd` sẽ làm: clone, nạp hai bundle, dựng, so bảng thành phần, máy tự kiểm, xếp bộ sẵn sàng; bấm lần hai thì dùng lại. Kết quả nằm ở `bang-chung/linux/chuan-bi/report.json`. Phép này chạy trên Linux, bằng root nên ca tài khoản thường bị chặn, và mượn thư mục biên dịch cũ nên số phút không nói gì về máy Windows. Phần `.cmd`, tệp `.exe` và trình gỡ: NOT_RUN.

## Lượt hỏng đã giữ lại

Ca đầu và ca cuối là lượt trên gói ứng viên trước. Trên gói này mọi phép đạt ngay lượt đầu; `e2e-huy` chạy hai lượt, cả hai không sót bản nháp nào.

- `e2e-launcher` trượt lần đầu vì bên này đưa gói 04 làm "bản cũ chưa có biên nhận", trong khi 04 đã có. Chạy lại với gói 03 thì đạt. Nhật ký lần trượt ở `bang-chung/linux/launcher-lan-1/`. Nâng cấp từ 04 đo bằng phép riêng.
- Lần đầu dựng lại đúng theo README bàn giao thì hỏng: commit trong `cad-runtime.bundle` được nạp vào chỗ bước dựng không đọc tới. `Thu-Windows.cmd` có cùng lỗi, và sẽ dừng ở lần bấm đầu. Đã sửa cả hai và thêm phép thử ở mục trên.
- Lệnh tổng kiểm trong README thiếu tham số và thiếu hai lệnh `npm ci`, nên người khác chép lại sẽ hỏng. Đã sửa. Lượt đo chạy từng dòng trên một clone mới, thêm hai lệnh `npm ci` ngay trong lượt đó: 12 ca đạt, 5 ca bị chặn vì thiếu chữ ký, tài khoản thường, gói của agent CAD, lệnh `claude` và gói bản trước; 0 ca hỏng. Kết quả ở `bang-chung/linux/dung-lai/`.
- Ca âm "thêm một byte vào tệp đã cài" lần đầu không đổi được tệp vì chương trình đang chạy, nên bước kiểm báo đúng. Sửa cách thử: thay tệp, xác nhận mã đã khác, rồi mới kiểm.

## Chạy lại

Gói Windows và buổi thử: bấm `Thu-Windows.cmd` trong `Kiem-thu-Connect.zip`. Trên Linux, từ mã nguồn:

```
node apps/connect/phat-hanh/ban-qa.mjs --out RA --cad-tu CLONE_CAD3D
node apps/connect/phat-hanh/thanh-phan.mjs kiem --bang RA/thanh-phan.json --bang-sha MÃ --tu RA
node apps/connect/test/e2e-firmware-trang.mjs GÓI KẾT_QUẢ
node apps/connect/test/e2e-huy.mjs GÓI KẾT_QUẢ --runtime-da-sua
node apps/connect/tong-kiem/tong-kiem.mjs --help
```

Dựng lại cho mã ZIP khác, vì giờ dựng nằm trong ZIP. `.mcpb` và plugin thì trùng từng byte.
