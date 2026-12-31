# Kết quả CONNECT-04

Đo ngày 2026-12-30. Không đăng nhập và không gọi AI ở bất kỳ phép nào. Mỗi kết quả thuộc về đúng mã băm ghi cạnh nó.

**Kết luận: RC_INTERNAL.** TRIAL và PUBLIC vẫn đóng. Chưa có CLIENT_VERIFIED, chưa ký, chưa nộp.

## Bản đã đo

| Thứ | Giá trị |
|---|---|
| Mốc 03 | `29cc9ba70408c34067c1c6f1c98c45b575fa8622`, đã push, không đổi |
| Bộ cài, plugin, tiện ích dựng từ | `99220c6a08f49f0ed199f4ff5be8c07f8114c827`, cây mã sạch |
| CI Windows dựng từ | `450b5d992f1e5dec17f4182fc00075c1b591a56b`: commit trên cộng thay đổi ở workflow, tài liệu, công cụ đóng gói bàn giao và phần thử lại khi tải công cụ dựng |
| Chương trình | Lab `f76a1389758ae2e17c192ec6f69406940008bb30`, CAD `de5f00f595e10316ffdb23b2a177d6b7601e3614` |
| Gói Linux, 75.908.669 byte | SHA-256 `3aa16c38d231640e4c0ed7d05ca091e9777a0abd047f37de03a428c66b904081` |
| Tiện ích `.mcpb`, 36.502 byte, chưa ký | SHA-256 `3804260df6eebbbb5abc61a3d70b0a808ad769933409f383c6189026c88aa2a5` |
| Plugin Claude, Antigravity, Codex (mã theo cách tính của v4) | `044bd2fbc00988488544c77c04345db0e96c6fcccb8d51506f9fe786a83ef68b`, `8c08dffbfc11046463915fde71cde78e1f8c8ef6de9ae2f0921bb77c6fda18e7`, `aee92adbb95e59fd79f1f268cc733794a657053ebe9b5d91e729169e61a60c76` |
| Gói Windows trên CI | 77.069.544 byte, SHA-256 `04fdbd87fee551895ead837db4c9c9e2159a74f89701455347667f83ed89955f`; mỗi job v4 dựng một ZIP riêng, mã ở mục v4 |
| Bảng `hsa.agent-view.v1` | cad3d `1d27c6d929e5355e048b7a200721d39fbda6e56e`, SHA-256 `c5d8ce79a512ce72caa33e5b67b37f6fd9a9c85ec865e62a5031393a0f498557` |

## Trạng thái theo cột

| Đường, bản 04 | SELF_TESTED | CROSS_CHECKED | CLIENT_VERIFIED | Ký | Đủ điều kiện xét duyệt | Đã gửi | Được duyệt | Đã niêm yết |
|---|---|---|---|---|---|---|---|---|
| Plugin Claude | Linux, Windows CI | Linux, Windows CI | NOT_RUN | SIGNING_BLOCKED | Chưa | Chưa | Chưa | Chưa |
| `.mcpb`, tab Chat | Linux, Windows CI | Linux, Windows CI | NOT_RUN | SIGNING_BLOCKED | Danh mục không nhận loại này | Không nộp | — | — |
| Nối thẳng STDIO | Linux, Windows CI | Linux, Windows CI | NOT_RUN | SIGNING_BLOCKED | Không cần | — | — | — |
| Plugin Antigravity | Linux, Windows CI | Linux, Windows CI | NOT_RUN | SIGNING_BLOCKED | Chưa hỏi | Chưa | Chưa | Chưa |
| Plugin Codex | Linux, Windows CI | Linux, Windows CI | NOT_RUN | SIGNING_BLOCKED | ELIGIBILITY_BLOCKED | Chưa | Chưa | Chưa |

## Chốt lại 03

**CI Windows của 03**, `29cc9ba7`, [lượt 52762137211](https://github.com/vansyson1308/labwired-core/actions/runs/52762137211), workflow `connect-03.yml`, Windows Server 2025, tài khoản thường, gói Windows `50c1232ff68ac037f8521ddc682bddbb39be2ce18ac871792a333ff04cce2c71`:

| Kết quả | Mã ca |
|---|---|
| PASS (19) | `nguoi-dung-thuong` `goi-ma-bam` `goi-doc-lap` `quyen-phan-phoi` `tien-ich-mo` `b-chuan-bi-adapter` `b-probe` `b-tien-ich-a01-a10` `a-trang-edge` `a-goi-hong` `a-khoi-dong` `a-tien-ich` `a-trang-chrome` `a-lightdock` `a-noi-trong-studio` `a-man-studio` `a-tro-ngai` `a-bo-cai` `a-nang-cap` |
| BLOCKED (2) | `chu-ky`, `b-ma-bam` (ZIP của B không đưa lên CI) |
| NOT_RUN (5) | `a-codex-that` `a-claude-code-that` `a-claude-chat-that` `a-codex-cli-that` `a-claude-cli-that` |

Lượt đó vẫn **đỏ**, vì hai lỗi, cả hai sửa ở 04 và giữ nguyên ở 03: ba phép thử đơn vị không chịu dấu xuống dòng CRLF; phép thử `.exe` thấy Path mất dấu `;` cuối sau khi gỡ.

**v3 trên gói A của 03**, Linux, 276 giây, mã thoát 1. Lệnh ở đầu `README-FIRST.md` của v3, chạy trên `d1fa50d6…`:

| Đường | Kết quả v3 | Là lỗi của ai |
|---|---|---|
| `.mcpb` | 29/29, A01–A10 đạt | — |
| Codex STDIO | 26/26 | — |
| STDIO trực tiếp | 26/26 | — |
| Trang trong trình duyệt | 4/4 | — |
| Bộ v2 | 76/76 | — |
| Plugin Claude, Antigravity | FAIL, `LAUNCHER_NOT_APPROVED` | **Giới hạn của v3**: chỉ nhận `node` chạy một tệp trong plugin. Launcher không hỏng |
| Plugin Codex | FAIL, `PLUGIN_NOT_READ` | **Giới hạn của v3**: chưa đọc dạng tệp mô tả đó |

Không ca nào của sản phẩm trượt. Sản phẩm không bị đổi để v3 báo xanh.

## Lớp che đường dẫn

| Phép | Lệnh | Mong đợi | Thấy |
|---|---|---|---|
| Bộ chấm độc lập của B, câu đúng | `node test/cham-b.mjs CAD3D CÂU_THẬT` | Không câu nào lệch | 19/19 ví dụ của B, 14/14 mẫu của A, 71/71 câu thật từ 38 công cụ |
| Sót một đường dẫn | như trên | Bị bắt | 30/30 |
| Đổi kích thước | như trên | Bị bắt | 31/31 |
| Thiếu trường giới hạn | như trên | Bị bắt | 28/28 |
| Sửa trạng thái duyệt | như trên | Bị bắt | 13/13 |
| Thay một byte ảnh | như trên | Bị bắt | 8/8 |
| Bỏ số 0 cuối dãy | như trên | Bị bắt | 34/34 |
| Thay version | như trên | Bị bắt | 61/61 |
| `80.0` thành `80` | như trên | Bị bắt | 42/42 |

**Còn hở, nói thẳng:** mục nối thẳng do bản trước 04 ghi vẫn chạy và chưa che, cho tới khi người dùng bấm nối lại. `workspace.id` là 16 ký tự đầu của mã băm đường dẫn: không đọc ngược được, nhưng ai đoán đúng đường dẫn thì xác nhận được.

## Bộ kiểm v4 của agent CAD

Bộ kiểm: cad3d `75a2e85ac0892d656531fff26a448d14e49c9039`, chỉ là phép kiểm. B giữ mã nguồn, A chạy trên gói của A, cổng `gate.mjs` của B đọc lại bằng luật riêng. Lệnh ở cuối mục.

| Đường | Linux, ZIP `3aa16c38…` | Windows CI |
|---|---|---|
| Plugin Claude, có lệnh `claude` thật mở plugin | 63/63 | 63/63 |
| Plugin Antigravity | 61/61 | 61/61 |
| Plugin Codex | 62/62 | 62/62 |
| `.mcpb` | 50/50 | 50/50 |
| Codex STDIO | 46/46 | 46/46 |
| STDIO trực tiếp | 46/46 | 46/46 |
| Trang trong trình duyệt, gồm mất phần vẽ 3D | 4/4 | 4/4 |
| Bộ v2 | 76/76 | 76/76 |

Con số là ca bắt buộc đạt trên ca bắt buộc. Linux: 408/408, 0 FAIL, 1056 giây. Ca không bắt buộc còn `NOT_RUN`: hai tài khoản hệ điều hành (X10, C22), Claude Desktop bản Microsoft Store (X15), và ca không áp dụng cho đường đó. Đủ từng mã: `bang-chung/linux/v4/*/result.json` và `bang-chung/windows-ci/v4-*/`.

Mã bộ kiểm (`runner`): `b70a7a2f4ae6281b95bc397ec9c4991530aae2630368039af9a4dc7d421b056d`, giống nhau ở mọi lượt. Trên Windows, mỗi job dựng một ZIP riêng vì giờ dựng nằm trong ZIP; kết quả chỉ thuộc về đúng ZIP đó:

| Job | SHA-256 của ZIP đã đo |
|---|---|
| claude-plugin,antigravity | `496bc316c164781da2c2d4bdd8254f35648e8a50de9f7597735db67edddbad9a` |
| codex,stdio | `4cf4241455e4a152bebd66364f979fa7907bbbec64d61ff55f2332f3cfe0d184` |
| codex-plugin,mcpb | `ee5a3a6bb98bc7ca67d5994e316f90126292f9ee821b5b78775cbfd4b011f4c3` |

Ba plugin và tiện ích trong các ZIP đó trùng từng byte với bản Linux ở bảng đầu trang.

**Chạy lại:**

```
node apps/cad3d-mcp/review4/review.mjs --package GÓI --package-sha256 MÃ --temp TẠM --out RA --plugin PLUGIN_CLAUDE --plugin PLUGIN_ANTIGRAVITY --plugin PLUGIN_CODEX --plugin TIỆN_ÍCH.mcpb --approved apps/cad3d-mcp/review4/approved.json --old-package GÓI_03 --old-package GÓI_R11 --claude TỆP_CLAUDE --playwright THƯ_MỤC
node apps/cad3d-mcp/review4/gate.mjs --run RA --package-sha256 MÃ
```

## Launcher và bảng công cụ, gói cuối

| Phép | Linux, `3aa16c38…` | Windows CI |
|---|---|---|
| `e2e-launcher.mjs`, 8 bước: chưa cài, nâng cấp từ 03, không Node, Path cũ, trùng tên, 9 kiểu sửa biên nhận, `plugin validate`, gỡ | PASS | PASS |
| `e2e-to-hop.mjs`, 22 dòng tổ hợp | PASS | PASS |
| `e2e-plugin.mjs`, lệnh `claude` 2.1.358, `codex` 0.180.0, `agy` 1.6.6 thật, chưa đăng nhập | PASS | PASS, lệnh `claude` |

| Tổ hợp trong một ứng dụng | Công cụ gọi được | Trùng tên |
|---|---|---|
| Chưa cài Studio, plugin | 0, máy chủ không mở | Không |
| Chưa cài Studio, `.mcpb` | 1, báo `not-installed` | Không |
| Chỉ plugin, hoặc chỉ `.mcpb` | 25 CAD + 13 Lab + 1 tình trạng | Không |
| Chỉ nối thẳng | 25 CAD và 13 Lab, ở hai máy chủ | Không |
| Nối thẳng và plugin cùng bật | Nối thẳng giữ 25 + 13; plugin còn 1, báo `already-connected` | Không |
| `.mcpb` và plugin cùng bật | Bên mở trước giữ đủ; bên sau còn 1, báo `other-route-open` | Chỉ công cụ tình trạng |
| Tắt một đường, mở lại | Đường còn lại đủ bộ | Không |

Không cộng các ứng dụng với nhau. Đủ từng dòng, kèm nguồn và mã băm lược đồ: `bang-chung/to-hop`.

**Tiêu đề công cụ** nằm ở lớp nào: 13 công cụ Lab có cả `title` và `annotations.title` ngay ở máy chủ gốc, tiếng Việt; 25 công cụ CAD chỉ có `annotations.title`. Qua plugin, tiêu đề Lab là tiếng Anh.

## Tổng kiểm trên gói cuối

**Linux, gói `3aa16c38…`, 307 giây, mã thoát 3.** Mã 3 nghĩa là không ca nào trượt nhưng còn ca bị chặn. Lệnh: `node test/tong-kiem.mjs`.

| Kết quả | Mã ca |
|---|---|
| PASS (18) | `nguoi-dung-thuong` `goi-ma-bam` `goi-doc-lap` `quyen-phan-phoi` `tien-ich-mo` `b-ma-bam` `b-chuan-bi-adapter` `b-probe` `a-trang-chromium` `a-goi-hong` `a-khoi-dong` `a-tien-ich` `a-lightdock` `a-noi-trong-studio` `a-man-studio` `a-tro-ngai` `a-bo-cai` `a-nang-cap` |
| BLOCKED (3) | `chu-ky`: chưa có chứng thư. `b-hop-dong`: 13 điều khớp, nhưng `cad3d-mcp` của A và của B khác byte vì dựng ở hai máy, và hợp đồng v2 của B còn ghi bốn điều chặn. `b-tien-ich-a01-a10`: bộ v2 đòi tiện ích trả đúng từng byte như máy chủ gốc; bản 04 cố ý che đường dẫn, nên phần này do bộ v4 chấm |
| NOT_RUN (5) | `a-codex-that` `a-claude-code-that` `a-claude-chat-that` `a-codex-cli-that` `a-claude-cli-that` |

Thử không mạng: tắt hẳn mạng ngoài của tiến trình, bài đèn và toàn bộ phép thử bộ cài vẫn đạt, 352 giây.

**Windows CI, gói `04fdbd87…`, tài khoản thường, mã thoát 3.** [Lượt 52801909067](https://github.com/vansyson1308/labwired-core/actions/runs/52801909067), workflow `connect-04.yml`, `450b5d992f1e5dec17f4182fc00075c1b591a56b`.

| Kết quả | Mã ca |
|---|---|
| PASS (18) | `nguoi-dung-thuong` `goi-ma-bam` `goi-doc-lap` `quyen-phan-phoi` `tien-ich-mo` `b-chuan-bi-adapter` `b-probe` `a-trang-edge` `a-goi-hong` `a-khoi-dong` `a-tien-ich` `a-trang-chrome` `a-lightdock` `a-noi-trong-studio` `a-man-studio` `a-tro-ngai` `a-bo-cai` `a-nang-cap` |
| BLOCKED (3) | `chu-ky`: chưa có chứng thư. `b-ma-bam`: ZIP v2 của B không đưa lên CI. `b-tien-ich-a01-a10`: như trên |
| NOT_RUN (5) | `a-codex-that` `a-claude-code-that` `a-claude-chat-that` `a-codex-cli-that` `a-claude-cli-that` |

## Tệp cài `.exe` trên Windows CI

Tệp `Hardware-AI-Studio-Setup-0.1.0-f76a1389-de5f00f5-450b5d99-UNSIGNED.exe`, 42.477.583 byte, SHA-256 `cee6f226a06f31a7cd7fe3cce55ab5e1159301729a1890e896622259aaca9120`. Chưa ký, chỉ ở máy CI, không đưa lên nhánh.

| Bước, cài im lặng, chỉ cho tài khoản đang dùng | Giây |
|---|---|
| Cài bản cũ R11 vào máy trống | 25,3 |
| Cài bản này đè lên, bật lệnh cho plugin | 30,7 |
| Quay lại bản trước, bản vẽ nguyên từng byte | 11,3 |
| Cài lại đúng bản này | 12,1 |
| Mở máy chủ qua lệnh plugin tới câu trả lời đầu, trung vị 7 lần | 2,01 |

Gỡ: hết ứng dụng và lối tắt, Path trở lại như cũ, bản vẽ còn nguyên. Không ghi thời gian gỡ, vì trình gỡ của NSIS trả quyền điều khiển trước khi làm xong.

## Chưa chạy

| Việc | Trạng thái | Cần gì |
|---|---|---|
| Windows 11 x64 thật, SmartScreen, Claude Desktop bản Microsoft Store | NOT_RUN | Máy của chủ dự án, `Bat-dau.cmd` rồi `The-thu-tay.md` |
| Hai tài khoản Windows trên một máy (C22) | NOT_RUN | Như trên |
| Windows 10 | NOT_RUN, không công bố hỗ trợ | Một máy Windows 10 |
| Trợ lý đã đăng nhập | NOT_RUN | Chủ dự án tự đăng nhập, tự bấm gửi |
| Ký số, dấu thời gian | SIGNING_BLOCKED | Chứng thư đứng tên người phát hành |
| Cổng nộp của Claude | PORTAL_VALIDATION_NOT_RUN | Chủ tài khoản |
| N8 trên bản này | HISTORICAL / NOT_RETESTED | Dữ liệu ở dự án khác, không đưa lên đây |

## Lượt hỏng đã giữ lại

- CI [52767820414](https://github.com/vansyson1308/labwired-core/actions/runs/52767820414), `3e488e71`: phép thử đường dẫn của `relay.mjs` viết cho Linux; sửa phép thử. Vài bước bị hủy vì có commit mới.
- **Câu nhắc của bộ cài mang đường dẫn kho thật.** Lệnh Verify và Setup in ra câu để dán vào chat, câu đó có tên tài khoản Windows. Lớp che không thấy được vì đây là chữ bộ cài đưa cho người dùng. Lỗi có từ commit `510fcd09`, tự phát hiện, sửa ở `f76a1389`: câu chỉ mang mã kho 16 ký tự, và phép thử bộ cài từ chối mọi câu có `/` hoặc `\`. Mọi kết quả trên gói `b1cabde8…` (nguồn `3e8bc562`) được bỏ và đo lại.
- CI [52776171285](https://github.com/vansyson1308/labwired-core/actions/runs/52776171285), `f341869f`: ca R02 của v4 trượt ở ba plugin vì thấy `conhost.exe`, tiến trình Windows tự gắn cho chương trình dòng lệnh. Agent CAD kết luận đó là lỗi của bộ kiểm và sửa ở `8d585c86`: chỉ bỏ qua đúng tệp hệ thống, không mang lệnh, không mở gì; có ca âm. Sản phẩm không đổi.
- CI [52784059626](https://github.com/vansyson1308/labwired-core/actions/runs/52784059626), `8d0a72de`: bị lượt sau thay giữa chừng, vì lượt tập đóng gói lộ hai lỗi ở công cụ bàn giao: không chép được thư mục con của `docs`, và lệnh dựng từ nguồn trên Windows để git đổi dấu xuống dòng nên plugin sẽ ra mã khác. Đã sửa cả hai.
- CI [52786725188](https://github.com/vansyson1308/labwired-core/actions/runs/52786725188), `57e40614`: cả ba job v4 đạt với bộ kiểm `8d585c86`, nhưng agent CAD thấy bộ kiểm không đọc được chữ ký tệp trên máy CI (ghi `Unknown`). Bản `33b4f572` đọc được và so với lời khai của gói. Job gói của lượt này bị thay giữa chừng.
- CI [52794624022](https://github.com/vansyson1308/labwired-core/actions/runs/52794624022), `ce76025c`: cả ba job v4 và tổng kiểm đạt với bộ kiểm `33b4f572`, nhưng bước đóng tệp `.exe` hỏng vì máy CI không nối được SourceForge để tải NSIS. Công cụ dựng nay thử lại khi mạng chập chờn, sai mã băm vẫn dừng ngay. Cùng lúc, agent CAD thấy `33b4f572` thỉnh thoảng báo hỏng nhầm R02 vì Windows dùng lại số tiến trình; không ca nào đạt nhầm. Bản `75a2e85a` sửa đúng một dòng logic và là bản dùng ở lượt cuối.
- C21 và B04 của v2 trượt một lượt vì đưa nhầm bản 03 làm bản cũ, trong khi hai phép đó cần bản có `cad3d-mcp` khác byte. Chạy lại với R11.
- Một lượt tổng kiểm hỏng giữa chừng vì máy thử hết chỗ đĩa. Dọn bản giải nén rồi chạy lại từ đầu.
- Một lượt `e2e-launcher` trượt ở bước nâng cấp vì vùng cô lập tiến trình của phép thử không dọn tiến trình đã thoát, nên bộ cài tưởng bản cũ còn mở. Sửa cách chạy, không sửa sản phẩm.
- Clip dài 90,16 giây, quá mức 90: quay lại, không cắt.
