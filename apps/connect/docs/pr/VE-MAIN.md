# Đường về main

Lập ngày 2026-12-31 cho CONNECT-06, sửa ở CONNECT-07 khi bắt đầu ghép. Quyền ghép mã và quyền phát hành là hai quyền riêng: ghép xong vẫn chưa phát hành gì.

## Hiện trạng

`main` đứng ở `2dbecf71c7d197d217b791b3e06e06512fd8a7a9` và chưa tiến thêm từ lúc tách nhánh. Từ `main` tới đầu 04 là 252 commit, 664 tệp, +88.035 −10. Gần như toàn bộ là tệp mới trong `apps/`. Phía cad3d: 285 commit từ `8d83a7c4…` tới `75a2e85a…`.

| Mảng | Commit | Diff | Nội dung |
|---|---|---|---|
| 1. Mạch Lab, `2dbecf71` → `0a0bfdde` | 14 | 200 tệp, +16.169 | PR 1, 2, 3 |
| 2. Hardware AI Studio, → `f8b01ab4` (R11) | 171 | 317 tệp, +58.662 −177 | Vòng 5 tới 11 |
| 3. CONNECT-01, → `243ba83a` | 9 | 64 tệp, +4.251 −36 | Cửa nối, trang, bộ cài |
| 4. CONNECT-02, → `9cd777cf` | 25 | 79 tệp, +3.326 −353 | So kho, tổng kiểm |
| 5. CONNECT-03, → `29cc9ba7` | 11 | 87 tệp, +3.749 −254 | Lệnh gốc, `.exe`, plugin |
| 6. CONNECT-04, → `f3dda0be` | 22 | 83 tệp, +2.904 −216 | Lớp che đường dẫn, hồ sơ |
| 7. CONNECT-05 và 06, → đầu của `feature/connect-06-launch` | xem PR nháp 06 | xem PR nháp 06 | Hủy lệnh, một ứng viên, trang ba cảnh, cổng đọc độc lập |

Mảng 2 lớn hơn mọi mảng CONNECT cộng lại và trước CONNECT-07 chưa có PR nào. Đó là chỗ thiếu người rà nhất.

## PR và nhánh cũ

| Nhánh | PR | Đầu nhánh | So với 04 |
|---|---|---|---|
| `claude/great-turing-bk45cm`, bài STEM đầu tiên | [PR 1](https://github.com/vansyson1308/labwired-core/pull/1), nháp | `ccbe880d` | Nằm trọn trong 04 |
| `claude/machlab-light-trace` | [PR 2](https://github.com/vansyson1308/labwired-core/pull/2) | `a28344bb` | Nằm trọn trong 04 |
| `claude/machlab-mcp` | [PR 3](https://github.com/vansyson1308/labwired-core/pull/3) | `0a0bfdde` | Nằm trọn trong 04 |
| `claude/machlab-morph-one` | [PR 4](https://github.com/vansyson1308/labwired-core/pull/4), nháp | `4ef7ca7d` | **Thừa đúng một commit**: `4ef7ca7d` sửa 4 dòng trong `docs/hardware-studio-progress.md`. Hỏi chủ dự án có giữ không |

Bốn nhánh mang STEM: PR 1 đưa bài học vào trước. Ghép theo mảng thì bài học vào nguyên trạng, không nhánh nào phải sửa. cad3d: PR 1 tới 4 đều nằm trọn trong `75a2e85a…`.

## Ngoài `apps/`

Chín tệp sẵn có của dự án gốc bị sửa: `README.md`, `CHANGELOG.md`, `Cargo.lock` và sáu tệp trong `crates/` (`core`, `gdbstub`, `loader`, `wasm`). Ba commit làm việc đó: `bc63e1e0` (dịch được mà không kèm ROM console ESP32), `1bc201bc` (phép thử theo nó), `9558bee9` (bỏ phụ thuộc không dùng). **Rà ba commit này riêng**, vì chúng đụng tới người dùng của bộ mô phỏng, không chỉ Studio.

Cổng bắt buộc của PR vào `main`, chạy thử tại máy trên cây 05: tám phép so nguồn của `fast-gate` đạt; `cargo fmt --check` sạch; `cargo clippy --locked -- -D warnings` đạt. Chưa chạy bộ `core-ci` đầy đủ.

## Workflow

Có 15 tệp mới. Mười hai tệp chỉ chạy theo tên nhánh cũ hoặc bấm tay, nên vào `main` thì nằm im. Ba tệp chạy trên mọi PR chạm đường dẫn của chúng: `machlab.yml`, `machlab-two-mcp.yml` và `studio-pr.yml`. Cả ba chỉ có quyền đọc, không dùng khóa.

`deploy-docs.yml` của dự án gốc chạy khi `main` đổi `docs/` hay `crates/`: nó đẩy nhánh `gh-pages` và mang tên miền của dự án gốc. CONNECT-07 thêm điều kiện để nó chỉ chạy ở kho gốc.

**Trước khi mở PR có đích là `main`:** `fmt-autofix.yml` của dự án gốc có thể **tự đẩy một commit định dạng lên nhánh của PR** nếu kho có khóa ghi riêng. Commit đó làm đầu nhánh khác SHA đã đo. Mã hiện đã đúng định dạng nên không có gì để đẩy, nhưng hãy mở PR từ nhánh ghép, không từ nhánh bằng chứng.

## Cách ghép, từ CONNECT-07

1. `integration/connect-06` tách từ `main` ở `2dbecf71…`. Không ghép vào R11, không sửa nhánh cũ.
2. Mỗi mốc một PR riêng vào nhánh đó, lấy đúng SHA cuối mảng. Mảng 2 chia theo vòng, và ba commit nhân tách thành một PR riêng. CONNECT-03 đi cùng 04, vì lượt CI riêng của 03 đỏ do hai lỗi chỉ được sửa ở 04.
3. **Chỉ merge commit. Không squash, không rebase, không cherry-pick.** `release.json` và lệnh dựng gói lấy mã theo SHA; viết lại lịch sử thì các SHA đã ghim biến mất.
4. Ghép xong một mốc thì so cây thư mục với SHA cuối mốc. Khác một tệp là dừng.
5. Sau mốc cuối là hai PR sửa lỗi tìm được khi rà. Mã ứng dụng đổi nên `release.json` ghim lại, và gói phải dựng và đo lại từ đầu; kết quả của gói 06 không mang sang.
6. Một PR nháp từ `integration/connect-06` vào `main`. Chủ dự án quyết định trên PR đó. Phát hành là việc sau và riêng, qua `phat-hanh/ban-phat-hanh.mjs`.

SHA của từng merge commit và lệnh gỡ tương ứng nằm trong mô tả PR nháp, vì một commit không thể ghi trước mã của chính nó.

**Khôi phục:** `git revert -m 1 <merge commit>`, từ mốc cuối ngược lên.
