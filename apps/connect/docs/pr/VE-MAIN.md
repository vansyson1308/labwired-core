# Đường về main

Kết quả kiểm bằng git tại máy, ngày 2026-12-31. **Chưa làm gì trên GitHub.** Quyền ghép mã và quyền phát hành là hai quyền riêng: ghép xong vẫn chưa phát hành gì.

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

Mảng 2 lớn hơn mọi mảng CONNECT cộng lại và **chưa có PR nào**. Đó là chỗ thiếu người rà nhất.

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

04 thêm 12 tệp: 10 chỉ chạy theo tên nhánh cũ hoặc bấm tay, nên vào `main` thì nằm im. Hai tệp chạy trên mọi PR chạm đường dẫn của chúng: `machlab.yml` và `machlab-two-mcp.yml`. Cả hai chỉ có quyền đọc, không dùng khóa. `connect-05.yml` chỉ bấm tay.

**Trước khi mở PR có đích là `main`:** `fmt-autofix.yml` của dự án gốc có thể **tự đẩy một commit định dạng lên nhánh của PR** nếu kho có khóa ghi riêng. Commit đó làm đầu nhánh khác SHA đã đo. Mã hiện đã đúng định dạng nên không có gì để đẩy, nhưng hãy mở PR từ nhánh ghép, không từ nhánh bằng chứng.

## Đề nghị

1. Tạo `integration/connect` từ `main`. Không ghép vào R11, không sửa nhánh cũ.
2. Ghép từng mảng bằng `git merge --no-ff <SHA cuối mảng>`, mỗi mảng một PR nhỏ hơn vào `integration/connect`, rà xong mới tới mảng sau. Mảng 2 nên rà theo vòng: `038826f2`, `f6e00575`, `ebd8803d`, `13a7c61b`, `c96eaaa1`, `f8b01ab4`.
3. **Không squash, không rebase, không cherry-pick.** `release.json` và lệnh dựng gói lấy mã theo SHA. Ghép giữ lịch sử thì mọi SHA đã ghim vẫn lấy được; viết lại lịch sử thì chúng biến mất. Nếu buộc phải cherry-pick: giữ một nhánh bất biến ở SHA cũ, ghim lại, dựng lại và đo lại mọi thứ.
4. Mỗi mảng ghép xong thì so cây thư mục với SHA cuối mảng. Khác một tệp là dừng.
5. Khi `integration/connect` xanh, mở một PR vào `main`. Chủ dự án bấm ghép.
6. Phát hành là việc sau và riêng, qua `phat-hanh/ban-phat-hanh.mjs`.

**Đã ghép thử trên một bản sao tạm rồi bỏ:** sáu lần ghép theo thứ tự trên không xung đột, và cây sau mỗi lần trùng đúng cây ở SHA cuối mảng. Commit Lab đang ghim vẫn lấy được từ nhánh ghép.

**Khôi phục:** mỗi mảng là một commit ghép, nên `git revert -m 1` gỡ được từng mảng, từ mảng cuối ngược lên.
