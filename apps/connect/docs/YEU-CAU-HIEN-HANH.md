# Yêu cầu hiện hành của từng nơi, và đường ký

Đọc ngày **2026-12-31**. Các trang của Claude, OpenAI và Antigravity không ghi ngày cập nhật. Đọc lại trước khi nộp. Chưa nộp, chưa trả tiền, chưa tạo tài khoản nào.

## Từng nơi nhận

| Nơi | Điều trang chính thức nói | Với bộ này | Trạng thái |
|---|---|---|---|
| Danh mục Claude, plugin | Nộp từ một repo GitHub ở cổng quản lý; repo phải công khai trước khi lên danh mục. Cần gói trả phí, cá nhân nộp được. Plugin cần `LICENSE` và `README` từ 40 từ. Có câu hỏi dữ liệu, câu hỏi dưới 18 tuổi, email liên hệ, bốn xác nhận ([nộp](https://claude.com/docs/plugins/submit), [ai được nộp](https://claude.com/docs/directory/publish.md)) | Còn thiếu bộ cài đã ký và địa chỉ tải công khai | **BLOCKED** |
| Như trên, lệnh ngoài plugin | Trang dặn mọi thứ plugin chạy phải nằm trong thư mục plugin, và mở máy chủ bằng một tệp ở `${CLAUDE_PLUGIN_ROOT}`; cách khác bị giữ lại cho người xét ([danh sách kiểm](https://claude.com/docs/plugins/pre-submission-checklist)) | Plugin gọi `hardware-ai-studio-mcp`, một chương trình do bộ cài đặt. Trang **không nói rõ** về một lệnh cài riêng như vậy | **Điểm số một phải hỏi người xét.** Nói thẳng trong [launcher.en.md](../submissions/claude/launcher.en.md) |
| Danh mục Claude, `.mcpb` | Danh mục **không còn nhận** `.mcpb`; máy chủ cục bộ đi trong plugin ([trang](https://claude.com/docs/connectors/building/mcpb.md)). Người dùng vẫn tự cài tệp trong Claude Desktop | `.mcpb` chỉ là cách nối cho Claude Chat, tải kèm bộ cài | Không nộp |
| OpenAI, plugin chỉ cho máy tính | "Local MCP submissions are limited to approved partners." Tổ chức phải được OpenAI cho vào danh sách trước khi nộp ([trang](https://developers.openai.com/plugins/deploy/desktop-only)). Cũng phải gói máy chủ và phụ thuộc trong plugin, và xác minh danh tính | Chưa là đối tác, máy chủ nằm ngoài gói | **ELIGIBILITY_BLOCKED** |
| Codex trên máy tính, nối thẳng | Không cần danh mục nào | Studio ghi một mục nối khi người dùng đồng ý | Không cần nộp |
| Antigravity | Có [biểu mẫu quan tâm](https://forms.gle/2EX5RFYPoJe1UgxR9) dẫn từ [trang Marketplace](https://antigravity.google/docs/marketplace); điều kiện là `agy plugin validate` không lỗi. Một trang khác gọi nó là biểu mẫu cho đối tác, nên chưa rõ người ngoài có được nhận | Qua `agy plugin validate`. Chưa có phiên đăng nhập thật | Chưa nộp |

Không nơi nào ở trên đã nhận, duyệt hay niêm yết bộ này.

## Ký tệp cài, với một cá nhân ở Việt Nam

| Cách | Dùng được không | Chi phí, nguồn |
|---|---|---|
| Microsoft Artifact Signing, Public Trust | **Không.** Cá nhân phải ở Hoa Kỳ hoặc Canada; Việt Nam cũng không có trong danh sách cho tổ chức ([quickstart](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart), cập nhật 2026-11-20) | – |
| **Certum Open Source, khóa trên đám mây** | Có vẻ được: có đường cho cá nhân, xác minh tự động bằng giấy tờ và ảnh, kèm hóa đơn tiện ích và **địa chỉ dự án mã mở công khai có tên mình** ([giấy tờ](https://support.certum.eu/en/code-signing-required-documents/)). Không thấy nói về người ngoài EU: **hỏi Certum trước khi trả** | €49 trên [cửa hàng EU](https://shop.certum.eu/open-source-code-signing-on-simplysign.html), 58 USD trên [cửa hàng kia](https://certum.store/open-source-code-signing-on-simplysign.html) |
| SSL.com, xác minh cá nhân (IV) | Có vẻ được: cần giấy tờ có ảnh và ảnh chụp cầm giấy tờ ([hướng dẫn](https://www.ssl.com/guide/identity-validation-for-ssl-com-certificates-a-complete-guide/)). Danh sách nước không nhận: chưa thấy | Từ 129 USD mỗi năm cho OV, theo [một trang so giá](https://costgoat.com/compare/code-signing), chưa xác nhận cho IV; phí ký đám mây tính riêng ([biểu phí](https://www.ssl.com/guide/esigner-pricing-for-code-signing/)) |
| SignPath Foundation | Có thể nộp đơn nếu cả hai repo đủ điều kiện mã mở. Chữ ký khi đó đứng tên tổ chức kia, không phải tên anh. Lần này không mở được trang của họ để đọc lại | Miễn phí nếu được nhận |
| MSIX qua Microsoft Store | Có. Cá nhân không mất phí đăng ký, xác minh bằng giấy tờ và ảnh; hàng bán trong khuôn khổ kinh doanh thì phải dùng tài khoản công ty ([điều kiện](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account)). Trang nói gần 200 thị trường mà không liệt kê; Việt Nam **chưa xác nhận** | 0 |

Giá và điều kiện của Certum và SSL.com lấy từ kết quả tìm kiếm trên chính trang của họ; trang gốc không mở được từ máy này. Kiểm lại lúc mua.

**Đề nghị.** Hỏi Certum một câu: "Tôi là cá nhân ở Việt Nam, có dự án mã mở công khai, có mua được Open Source Code Signing trên đám mây không, và chữ ký hiện tên gì?" Được thì dùng cho EXE. Song song sửa hai điểm của [MSIX](../msix/README.md) cho đường Store.

**Lộ trình EXE.** Có chứng thư → `phat-hanh/ban-phat-hanh.mjs` ký lại từ đúng commit → đó là **ứng viên mới, hash mới** → chạy lại toàn bộ `cong/` trên tệp đã ký → ba lượt thật trên Windows 11 sạch → chủ dự án quyết riêng. Tệp ký vẫn có thể gặp SmartScreen tới khi đủ danh tiếng ([Microsoft](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)).

**Lộ trình MSIX.** Tách kho bản vẽ khỏi thư mục mất khi gỡ, kèm bước chuyển dữ liệu có sao lưu → chạy được từ thư mục chỉ đọc → thử bản tự ký trên máy riêng → tài khoản Store do chủ dự án mở → Store ký. Chừng nào gỡ còn làm mất bản vẽ thì đường này **BLOCKED**.
