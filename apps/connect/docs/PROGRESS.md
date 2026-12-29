# Tiến độ CONNECT-02

Tệp trạng thái để làm tiếp sau khi đổi phiên. Nhánh `feature/connect-02-windows-pilot`, tách từ `243ba83aa7e8c4da9841735f6947998ab24c866f` của `feature/connect-01`. Cả hai nhánh đã push theo phép của chủ dự án ngày 2026-12-29; không PR, không merge, không tag.

## Đã xong

- Kiểm cùng kho bằng nháp thử và phiên bàn làm việc, không dựa vào `workspace.id`; ca âm có phép thử.
- Nối, kiểm, ngắt và chạy thử ngay trong Studio; năm mức riêng; đường tay khi client không hỗ trợ.
- Đèn 40/60: ba dãy bảy và năm mẫu, so số lượng trước khi so từng phần tử, đi hết từ firmware tới từng khung CAD.
- Gói dựng từ cặp ghim có màn Kết nối; bộ kiểm độc lập; đối chứng âm bằng gói R11; nâng cấp từ R11, client thứ hai, quay lại, gỡ.
- Bảng quyền phân phối sinh từ gói; đường ký và kiểm SignTool viết sẵn, chưa có chứng thư.
- Tổng kiểm một lệnh cho Windows, nhận ZIP của agent CAD, adapter và gói bản trước.
- Tổng kiểm Windows Server 2025 bằng tài khoản thường: 16 PASS, 0 FAIL, 2 BLOCKED (chữ ký, ZIP của agent CAD), 5 NOT_RUN (client thật). Lượt 52553890022, commit `8836de63`.
- Codex theo tài liệu mới của ứng dụng ChatGPT; Gemini CLI thử nghiệm; nháp CONNECT-03.

## Làm tiếp, theo thứ tự

1. Nhận ZIP của agent CAD, chạy `Tong-kiem.cmd` với nó. Bản v2 đổi runtime thì sửa `package/cad-sha.txt`, dựng lại, thử lại. Agent CAD đã báo trước hợp đồng v2: thêm `workbench.run` vào `cad_capabilities`, launch spec không đổi, nhánh `feature/connect-02-cad`; chưa có commit runtime. Cách so kho của Studio đọc cùng giá trị ở `/api/meta` nên không phải sửa.
2. [Thẻ 10 phút](THE-10-PHUT.md) trên Windows thật, ghi `status`, `version`, `evidence` vào `release.json`.
3. [Quyết định của chủ dự án](QUYET-DINH.md): chữ ký, dạng bộ cài, nơi để gói.
4. [Thử kín](THU-KIN.md), rồi [CONNECT-03](CONNECT-03.md).

## Lưu ý cho người làm tiếp

- Hai phép thử mở `cad3d-mcp` không được chạy cùng lúc: bộ cài nhìn tiến trình của cả máy.
- Đổi mã chạy trong gói thì phải commit, ghim lại `release.json`, rồi dựng. Cây `apps/` còn sửa dở thì gói tự ghi là bẩn và bị bộ kiểm từ chối.
- Chỉ mã băm của đúng tệp phát đi mới mang được bằng chứng. Dựng lại hay ký lại thì chạy lại.
- Không dùng artifact `cach-ly-chua-duyet` của CI, và không lấy artifact CI làm đường dẫn tải.
