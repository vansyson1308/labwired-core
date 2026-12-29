# Ma trận kết quả CONNECT-02

Ngày 2026-12-29. Không đăng nhập và không gọi AI ở bất kỳ phép nào. Bản cho máy đọc nằm trong `bang-chung` của bộ bàn giao.

**Kết luận: RC_INTERNAL.** Không đường nào được ghi PILOT_CANDIDATE.

## Các mã SHA

| Loại | Giá trị |
|---|---|
| Runtime Lab đang ghim | trường `lab.sha` của `release.json` |
| Runtime CAD đang ghim | `de5f00f595e10316ffdb23b2a177d6b7601e3614`; trước đó `80f0cbc41947a3d4a204a39887176e4aa74f66c0` |
| Phép kiểm của agent CAD | v2 `3af93d804d5f067f64165fb61f0442aa930cf828`; v1 `076ca5b5bd87bd62bb8fc37201ebfa8423ef7fcc` |
| Commit tích hợp, mã băm từng gói, từng tệp chạy | `da-dung*.json` và `tong-kiem.json` trong `bang-chung` |
| Gói Windows dựng trên CI, 76.590.535 byte | SHA-256 `a11b8ee8a33848c5fab5c129532e2e0008671b41580a5eddeb98b051f1714b4e` |
| Tiện ích `.mcpb` dựng trên Windows CI | SHA-256 `0a04e945be792a7cdd881ff0d3cd43cc1e5f6f751f95c96f691884409d7044e9` |
| Gói Linux dùng để thử | SHA-256 `536cd610d7fab9a7c64300a8a6209b9fe8a92f246b848e8dd22e769d5384e2c0` |
| Tiện ích `.mcpb` trong bộ bàn giao, dựng và thử trên Linux | SHA-256 `54bd5aea9667e3d68967823bcf28c79b3b45fbf0ba3617960eee3d2b86c06808` |

Chưa tệp nào được ký, nên chưa có mã băm sau ký.

Hai tệp `.mcpb` dựng ở hai hệ điều hành nên khác mã băm. Mỗi bằng chứng chỉ thuộc về đúng tệp đã thử.

## Tổng kiểm, theo môi trường

Gói `0.1.0-b303d156-de5f00f5`. Linux: 2026-12-29 16:58 UTC. Windows CI: [lượt 52568526021](https://github.com/vansyson1308/labwired-core/actions/runs/52568526021), 2026-12-29 17:32 UTC, commit `feb3eb321581236f28a6be0ea462314100627fcd`.

| Phép | Linux | Windows CI |
|---|---|---|
| `nguoi-dung-thuong` | BLOCKED | PASS |
| `goi-ma-bam` | PASS | PASS |
| `goi-doc-lap` | PASS | PASS |
| `quyen-phan-phoi` | PASS | PASS |
| `chu-ky` | BLOCKED, 0,1 giây | BLOCKED, 1,5 giây |
| `tien-ich-mo` | PASS | PASS |
| `b-ma-bam` | BLOCKED | BLOCKED |
| `b-adapter` | PASS, 8,6 giây | PASS, 59,3 giây |
| `b-probe` | PASS, 92,7 giây | PASS, 139,3 giây |
| `a-trang-edge` | — | PASS, 56,9 giây |
| `a-goi-hong` | PASS, 9 giây | PASS, 98,5 giây |
| `a-khoi-dong` | PASS, 2,3 giây | PASS, 4,5 giây |
| `a-tien-ich` | PASS, 21,2 giây | PASS, 118,9 giây |
| `a-trang-chrome` | — | PASS, 38,6 giây |
| `a-lightdock` | PASS, 27,4 giây | PASS, 78,6 giây |
| `a-noi-trong-studio` | PASS, 28,1 giây | PASS, 132,1 giây |
| `a-man-studio` | PASS, 39,3 giây | PASS, 81,9 giây |
| `a-tro-ngai` | PASS, 12,8 giây | PASS, 83,4 giây |
| `a-bo-cai` | PASS, 56,6 giây | PASS, 246,9 giây |
| `a-nang-cap` | PASS, 46,9 giây | PASS, 190,5 giây |
| `a-codex-that` | NOT_RUN | NOT_RUN |
| `a-claude-code-that` | NOT_RUN | NOT_RUN |
| `a-claude-chat-that` | NOT_RUN | NOT_RUN |
| `a-codex-cli-that` | NOT_RUN | NOT_RUN |
| `a-claude-cli-that` | NOT_RUN | NOT_RUN |
| `a-trang-chromium` | PASS, 16,2 giây | — |

Tổng: Linux BLOCKED 3, NOT_RUN 5, PASS 16; Windows CI BLOCKED 2, NOT_RUN 5, PASS 18. “—” là phép không có ở môi trường đó.

“Linux” là gói Linux dựng từ cùng nguồn, chạy bằng quyền quản trị trong container. “Windows CI” là gói Windows trên Windows Server 2025, tài khoản thường. Không cái nào là Windows 10 hay 11.

## Mức của từng client

| Client | Mức cao nhất đã chứng minh | Còn thiếu |
|---|---|---|
| Codex trong ứng dụng ChatGPT | MCP_SMOKE: đúng hai mục trong `config.toml`, client MCP thử mở được | Ứng dụng thật, đăng nhập |
| Claude Desktop, tab Code | MCP_SMOKE | Ứng dụng thật, đăng nhập |
| Claude Desktop, tab Chat với `.mcpb` | MCP_SMOKE | Cài tiện ích trong ứng dụng thật, đăng nhập |
| Claude Code CLI 2.1.358 | MCP_SMOKE; lệnh thật ghi, đọc và gỡ cấu hình | Đăng nhập |
| Gemini CLI 0.74.1 | CONFIGURED; client thật tự mở được hai máy chủ, chỉ trên Linux, trên gói `58677a96` | Windows, đăng nhập |
| VS Code, Cursor, Antigravity | Không có | Tất cả |

Ba lượt sạch liền nhau với client thật: NOT_RUN. Ba lượt liền nhau bằng client MCP thử, trên Linux, mỗi lượt một hồ sơ mới: `noi-trong-studio` và `lightdock` đều đạt cả ba lượt (`bang-chung/linux-ba-luot`).

## Đèn 40/60

| Dãy | LED |
|---|---|
| 80, 51, 20, 51, 80 | 0, 0, 1, 1, 0 |
| 80, 40, 39, 40, 59, 60, 59 | 0, 0, 1, 1, 1, 0, 0 |
| 60, 39, 59, 60, 40, 39, 60 | 0, 1, 1, 0, 0, 1, 0 |

Chạy firmware thật qua `lab_export_trace`, kiểm bằng `lab_verify_trace`, đưa nguyên byte sang `cad_import_light_trace`, rồi so từng `cad_light_frame` với chữ, bảng số và màu đèn trên trang. Số mẫu được so trước khi so từng giá trị. Năm ca phá đều bị từ chối: đảo một mẫu, thiếu số 0 cuối với mã cũ, thiếu số 0 cuối với mã tính lại, tráo tín hiệu của dãy khác, sai mã.

Giới hạn đã biết: đổi một đầu ra rồi tính lại mã thì CAD3D nhận, vì nó không chạy firmware. `lab_verify_trace` bắt được ca này. Vì vậy câu nhờ thử luôn có bước kiểm ở Mạch Lab.

## Cùng kho

Hai kho khác nhau ở cùng đường dẫn có cùng `workspace.id`. Màn Kết nối chỉ sáng mức “Đúng kho” khi thay đổi do client làm xuất hiện trong đúng bản nháp thử của phiên này. Ca âm có phép thử: kho song sinh cùng dữ liệu, bản sao cùng id, cổng dùng lại, chỉ một máy chủ chạy. Đây là mô phỏng tình huống; bản `.msix` thật NOT_RUN.

Từ commit CAD đang ghim, `cad_capabilities` nêu `workbench.run`, cùng giá trị với `/api/meta` và “Mã phiên” trên trang CAD. Bộ kiểm hợp đồng hỏi lại binary thật và so hai giá trị đó. Studio đọc mã phiên từ `/api/meta` của địa chỉ do chính máy chủ đưa, chỉ so bằng nhau, nên chạy với cả bản cũ và bản mới.

## Trở ngại trên máy người dùng

| Tình huống | Có phép thử |
|---|---|
| Cổng quen của CAD3D bị chương trình khác giữ; mở hai lần cùng lúc; trang cũ trong bộ nhớ đệm; tệp cấu hình bị cấm ghi | `tro-ngai` |
| Đường dẫn có dấu và khoảng trắng | Mọi ca dùng hồ sơ “Nhà của Ân 8” |
| Client đã có mục khác, mục lạ trùng tên | `noi-trong-studio`, `bo-cai` |
| Gói hỏng, gói ký bằng khóa khác | `goi-hong` |
| Mất mạng | Tổng kiểm không cần mạng. Lời trên màn hình tách lỗi dịch vụ AI khỏi hai máy chủ trên máy |
| MSIX | Chỉ mô phỏng hai kho cùng đường dẫn |
| WSL | Không phép thử nào; trang ghi rõ phải chạy bản Windows, không hỗ trợ client trong WSL |

## Đối chứng và nâng cấp

| Phép | Linux | Windows CI |
|---|---|---|
| Gói R11 bị phép thử mới từ chối | PASS: BLOCKED, “Gói này dựng từ commit chưa có màn Kết nối mới” | NOT_RUN |
| Nâng cấp từ gói R11: phải xin, bản vẽ nguyên từng byte, client thứ hai, quay lại, gỡ | PASS | xem `a-nang-cap` ở bảng trên |
| Nâng cấp từ bản Personal tự dựng của R11 | PASS, trên gói `807715ee` | NOT_RUN |
| Dựng CAD từ bản sao cục bộ; gói tự khai nguồn chưa công khai | PASS, trên gói `807715ee` | NOT_RUN |

## Phép kiểm của agent CAD trên gói này

Phép kiểm v2 lấy từ nguồn công khai, đúng commit nêu ở trên, hồ sơ `package`, thêm bản cũ R11 và lớp đứng giữa. Lớp đứng giữa là đúng tệp `.mcpb` và đúng gói đã đo, cài vào một hồ sơ riêng.

| | Linux | Windows CI, tài khoản thường |
|---|---|---|
| Ca đạt; bắt buộc | 87; 84/84 | 86; 84/84 |
| Qua tiện ích, A01–A10 | 10/10 | 10/10 |
| Hỏng | 0 | 0 |
| Chưa chạy | 10: C19, C22, T14, T15, L01–L06 | 11: C10, C18, C22, T14, T15, L01–L06 |

Trạng thái là **SELF_TESTED**. Chương trình của họ tự in CROSS_CHECKED vì nó chỉ so gói phía Lab. Tổng kiểm không nhận chữ đó khi chưa có `connect-handoff-v2.zip` và hợp đồng bên trong. Đường nhận ZIP v2 đã thử bằng một ZIP dựng tại chỗ có nhãn FIXTURE, trên Linux.

Phép kiểm v1 trên gói trước (`9dc671cf-80f0cbc4`) là FAIL trên Linux và giữ nguyên như vậy trong `bang-chung/cap-cu-80f0cbc4`: nó chỉ tìm tên có `.exe` và cần SDK dạng CommonJS. Bản v2 không còn hai điều đó.

## Đo

Mỗi số là một lần đo trong tổng kiểm ở trên, trừ khi ghi khác.

| Việc | Linux | Windows CI |
|---|---|---|
| Cài lần đầu; cài lại khi đã có | 7,9 giây; 1,3 giây | 49,2 giây; 2,8 giây |
| CAD3D trả lời lần đầu; bốn lần sau | 127 ms; 41–62 ms | 246 ms; 66–92 ms |
| Mạch Lab trả lời lần đầu; bốn lần sau | 387 ms; 271–425 ms | 598 ms; 554–869 ms |
| Từ câu nhờ tới “Đã chạy thử”, client MCP thử | 7,2 giây | 9,4 giây |
| Phép `noi-trong-studio` trọn đường | Ba lượt liền: 28,8; 27,8; 27,8 giây | Một lượt: 132,1 giây |

Lượt Windows trước, gói `9dc671cf-80f0cbc4`, nhanh hơn: cài 36,1 giây, câu nhờ 7,0 giây. Máy CI mỗi lượt mỗi khác, nên chưa đủ để nói gói nào nhanh hơn.

“Lần đầu” là lần gọi đầu của phép đo, không phải sau khi khởi động lại máy; bộ đệm của hệ điều hành có thể đã ấm.

Đếm theo màn hình Studio, chưa phải trên người dùng thật: nối một client cần hai lần bấm, trong đó một lần đồng ý. Bắt đầu thử cần thêm hai lần bấm, trong đó một lần đồng ý. Chưa tính thao tác cài, chép câu, mở lại client và bấm gửi trong client.

Thời gian “Chạy thử” ở đây là của client MCP thử, không phải của một phiên AI. Thời gian, số lần bấm và số lần đồng ý với client thật: NOT_RUN, có chỗ ghi trong [thẻ 10 phút](THE-10-PHUT.md).

## Lượt hỏng đã giữ lại

| Lượt | Hỏng gì | Nguyên nhân, cách sửa |
|---|---|---|
| CONNECT-01, [lượt 52534671317](https://github.com/vansyson1308/labwired-core/actions/runs/52534671317) | Trang trên Edge và Chrome hỏng, phép thử tiện ích treo, bị dừng tay | `wmic` không còn trên Windows Server 2025; phép thử đổi cách đếm tiến trình |
| CONNECT-02, [lượt 52541013938](https://github.com/vansyson1308/labwired-core/actions/runs/52541013938) | Trang trên Edge và Chrome, màn Studio, LightDock, nối trong Studio | Người thử thừa hưởng thư mục tạm của quản trị viên; `WScript.Shell` không đọc được lối tắt ở đường dẫn có dấu. Cả hai là lỗi của phép thử, không của ứng dụng |
| CONNECT-02, [lượt 52545351658](https://github.com/vansyson1308/labwired-core/actions/runs/52545351658), gói `58677a96` | Nối trong Studio, LightDock; các ca khác đạt | **Một lỗi của ứng dụng:** vừa mở lại, Studio nói “bản nháp thử vẫn đúng nội dung” theo sổ cũ, trước khi đọc xong kho. Nay phải đọc lại kho mới được nói; có phép thử hỏng với mã cũ. **Một lỗi của phép thử:** đo màu đèn khi hình 3D chưa dựng xong. Dựng lại được trên Linux: lúc đó khung chỉ có dòng “Kernel đang dựng và soát…”. 25 điểm màu đo được trên Windows nhiều khả năng là viền chữ của dòng đó; không có ảnh để khẳng định. Nay chờ nhãn đèn hiện trên hình rồi mới đo |
| Linux, ba lượt liền trên gói `d4e652f5` | Nối trong Studio hỏng ở lượt 2 và 3; sau đó dựng lại được khi máy bận | Danh sách bản vẽ trong Studio có thể chậm một nhịp đọc (2 giây) ngay sau khi tạo bản nháp thử, vì dùng chung lần đọc bắt đầu từ trước. Không mất, không thừa bản vẽ. Nay ghi xong thì đọc một lần mới; phép thử đếm ở chính kho. Sáu lượt sau khi sửa, ba lượt có tải CPU: đều đạt |
| CONNECT-02, lượt 52551065598, 52551767772, 52551858200 | Bị hủy, không có kết quả | Có commit mới hơn trên nhánh |
| Linux, lượt trước | Nâng cấp: `~/.claude.json` của máy thử đổi | Phiên Claude Code của chính máy thử ghi tệp đó. Phép thử chạy với hồ sơ riêng; điều kiện giữ nguyên |

## Chưa thử

Windows 10, Windows 11; Claude Desktop `.msix` và `.exe`; Codex trong ứng dụng ChatGPT; máy có chính sách của cơ quan; SmartScreen với tệp tải từ Internet; tải qua HTTPS; chữ ký thật; chứng thư không được tin; máy chủ WSL.

## Giới hạn

Mọi kết quả đèn là mô phỏng firmware, không phải đo trên mạch thật.
