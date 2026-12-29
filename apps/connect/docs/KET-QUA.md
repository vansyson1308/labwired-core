# Ma trận kết quả CONNECT-02

Ngày 2026-12-29. Không đăng nhập và không gọi AI ở bất kỳ phép nào. Bản cho máy đọc nằm trong `bang-chung` của bộ bàn giao.

**Kết luận: RC_INTERNAL.** Không đường nào được ghi PILOT_CANDIDATE.

## Các mã SHA

| Loại | Giá trị |
|---|---|
| Runtime Lab đang ghim | trường `lab.sha` của `release.json` |
| Runtime CAD | `80f0cbc41947a3d4a204a39887176e4aa74f66c0` |
| Phép kiểm v1 của agent CAD | `076ca5b5bd87bd62bb8fc37201ebfa8423ef7fcc` |
| Commit tích hợp, mã băm từng gói, từng tệp chạy | `da-dung*.json` và `tong-kiem.json` trong `bang-chung` |
| Gói Windows dựng trên CI, 76.576.606 byte | SHA-256 `38483fa74f5a5f7e6432b06a1466bc5a436ad6671ec4b491243acc26d915ce54` |
| Tiện ích `.mcpb` dựng trên Windows CI | SHA-256 `0a04e945be792a7cdd881ff0d3cd43cc1e5f6f751f95c96f691884409d7044e9` |
| Gói Linux dùng để thử | SHA-256 `6d2c26c5856629b9f3d3b823cb626cfa7e124de0f95c3d2c1714e75b07943361` |
| Tiện ích `.mcpb` trong bộ bàn giao, dựng và thử trên Linux | SHA-256 `54bd5aea9667e3d68967823bcf28c79b3b45fbf0ba3617960eee3d2b86c06808` |

Chưa tệp nào được ký, nên chưa có mã băm sau ký.

Hai tệp `.mcpb` dựng ở hai hệ điều hành nên khác mã băm. Mỗi bằng chứng chỉ thuộc về đúng tệp đã thử.

## Tổng kiểm, theo môi trường

Gói `0.1.0-9dc671cf-80f0cbc4`. Linux: 2026-12-29 15:40 UTC. Windows CI: [lượt 52553890022](https://github.com/vansyson1308/labwired-core/actions/runs/52553890022), 2026-12-29 15:56 UTC, commit `8836de63f2aabc6b57a306957b8b9de7703c111e`.

| Phép | Linux | Windows CI |
|---|---|---|
| `nguoi-dung-thuong` | BLOCKED | PASS |
| `goi-ma-bam` | PASS | PASS |
| `goi-doc-lap` | PASS | PASS |
| `quyen-phan-phoi` | PASS | PASS |
| `chu-ky` | BLOCKED, 0,1 giây | BLOCKED, 6,3 giây |
| `tien-ich-mo` | PASS | PASS |
| `b-ma-bam` | PASS | BLOCKED |
| `a-trang-edge` | — | PASS, 46,3 giây |
| `a-goi-hong` | PASS, 8,3 giây | PASS, 77,1 giây |
| `a-khoi-dong` | PASS, 2,4 giây | PASS, 3,3 giây |
| `a-tien-ich` | PASS, 20,7 giây | PASS, 106,4 giây |
| `a-trang-chrome` | — | PASS, 28,9 giây |
| `a-lightdock` | PASS, 29,8 giây | PASS, 57,5 giây |
| `a-noi-trong-studio` | PASS, 30,6 giây | PASS, 96,5 giây |
| `a-man-studio` | PASS, 40,1 giây | PASS, 67,2 giây |
| `a-tro-ngai` | PASS, 13,9 giây | PASS, 61,2 giây |
| `a-bo-cai` | PASS, 62,4 giây | PASS, 182,6 giây |
| `a-nang-cap` | PASS, 52,3 giây | PASS, 133 giây |
| `a-codex-that` | NOT_RUN | NOT_RUN |
| `a-claude-code-that` | NOT_RUN | NOT_RUN |
| `a-claude-chat-that` | NOT_RUN | NOT_RUN |
| `a-codex-cli-that` | NOT_RUN | NOT_RUN |
| `a-claude-cli-that` | NOT_RUN | NOT_RUN |
| `b-hop-dong` | BLOCKED, 0,4 giây | — |
| `b-probe` | FAIL, 38,3 giây | — |
| `b-probe-sdk-du` | PASS, 10,9 giây | — |
| `a-trang-chromium` | PASS, 14,9 giây | — |

Tổng: Linux BLOCKED 3, FAIL 1, NOT_RUN 5, PASS 16; Windows CI BLOCKED 2, NOT_RUN 5, PASS 16. “—” là phép không có ở môi trường đó.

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

Agent CAD báo trước rằng bản v2 sẽ thêm `workbench.run` vào `cad_capabilities`. Studio đọc cùng giá trị đó từ `/api/meta` của địa chỉ do chính máy chủ đưa, và chỉ so bằng nhau, nên cách so này chạy với R11 và không cần đổi khi có v2. Ca chạy với v2: NOT_RUN, chưa có commit runtime v2.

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

## Phép kiểm v1 của agent CAD trên gói này

Chạy từ clone công khai, vì ZIP v1 chưa được đưa vào phiên này: **SELF_TESTED**. Trên Linux ca gốc là FAIL, giữ nguyên là FAIL. Hai nguyên nhân: phép kiểm chỉ tìm tên có `.exe`; nó cũng nạp SDK dạng CommonJS mà gói không mang. Chạy thêm với SDK đủ thì 24 ca đạt, gồm lớp giữa của tiện ích; đó là ca riêng, không thay ca gốc. Đã báo agent CAD.

## Đo

Mỗi số là một lần đo trong tổng kiểm ở trên, trừ khi ghi khác.

| Việc | Linux | Windows CI |
|---|---|---|
| Cài lần đầu; cài lại khi đã có | 8,9 giây; 1,3 giây | 36,1 giây; 1,8 giây |
| CAD3D trả lời lần đầu; bốn lần sau | 116 ms; 42–61 ms | 193 ms; 53–69 ms |
| Mạch Lab trả lời lần đầu; bốn lần sau | 424 ms; 306–359 ms | 494 ms; 398–612 ms |
| Từ câu nhờ tới “Đã chạy thử”, client MCP thử | 7,8 giây | 7,0 giây |
| Tổng kiểm trọn bộ `noi-trong-studio`, ba lượt liền | 29,3; 30,6; 28,6 giây | Một lượt: 96,5 giây |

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
