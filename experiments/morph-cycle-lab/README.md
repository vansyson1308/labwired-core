# Vòng đếm cho MORPH ONE, phép thử offline

Đặt mười chữ số quanh một vòng thì xếp theo thứ tự nào? Thư mục này so thứ tự đếm 0…9 với thứ tự có ít bit đổi nhất, trên mặt nạ bảy đoạn do firmware ATmega328P phát trong LabWired.

**Đây là thí nghiệm, ngoài ứng dụng.** Hardware Studio AI không dùng, không đóng gói và không cần nó. Chưa chọn sản phẩm hay cơ cấu nào.

**Chỉ là phép tính trên mặt nạ.** "Bit đổi" là số đoạn có trạng thái khác nhau giữa hai chữ số. Từ nó không suy ra được điện năng, tốc độ, lực, kẹt hay vị trí thật của một cơ cấu. Chưa có phép đo nào.

## Kết quả

Trace: `lab_export_segment_trace` với 0 tới 9, SHA-256 `c04a79779781132bc896707431c065c65053b41ed21d2936918913f10d4fe6d3`, giữ nguyên byte ở [`du-lieu/`](du-lieu).

| Vòng, tính cả cạnh cuối về đầu | Thứ tự | Bit đổi lớn nhất ở một cạnh | Tổng bit đổi |
|---|---|---:|---:|
| Đếm | 0 1 2 3 4 5 6 7 8 9 | 5 | 30 |
| Ít bit đổi | 0 6 5 9 4 1 7 3 2 8 | 2 | 16 |

Khi neo số 0 ở vị trí 0, vòng ít bit đổi là duy nhất, tính cả chiều đi ngược của nó thì là hai. Hai cách tìm độc lập cho cùng kết quả: xét hết 362.880 thứ tự, và quy hoạch động theo tập. Mục tiêu là cạnh lớn nhất nhỏ nhất, rồi tới tổng nhỏ nhất.

Trục đi chiều ngắn hơn; hai chiều bằng nhau (5 bước) thì cả hai vòng cùng đi chiều tăng vị trí.

| Tải | Vòng | Lệnh | Bước trục | Đổi chiều | Trạng thái đi qua | Tổng bit đổi | Vị trí dừng |
|---|---|---:|---:|---:|---:|---:|---:|
| Cả 100 cặp, mỗi cặp độc lập | Đếm | 100 | 250 | – | 160 | 750 | – |
| | Ít bit đổi | 100 | 250 | – | 160 | 400 | – |
| 808619, đứng sẵn ở số 8 đầu | Đếm | 5 | 13 | 3 | 8 | 37 | 9 |
| | Ít bit đổi | 5 | 10 | 3 | 5 | 15 | 3 |
| 0…9 rồi về 0 | Đếm | 10 | 10 | 0 | 0 | 30 | 0 |
| | Ít bit đổi | 10 | 30 | 3 | 20 | 46 | 0 |

**Không vòng nào hơn ở mọi tải.** Với 808619 vòng ít bit đổi cần ít bước hơn (10 so với 13) và ít bit đổi hơn (15 so với 37). Với đếm 0…9 rồi về 0 thì ngược lại: 30 bước so với 10, 46 bit so với 30, và đi qua 20 trạng thái không ai yêu cầu. Trên cả 100 cặp, tổng số bước của mọi vòng mười vị trí đều là 250, nên thứ tự chỉ đổi số bit.

## Tệp cho CAD

| Tệp trong [`ket-qua/`](ket-qua) | Nội dung |
|---|---|
| `vong.csv` | Hai vòng và vòng đi ngược, bit đổi từng cạnh |
| `tai.csv` | Bảng trên |
| `lenh.csv` | Từng lệnh: vị trí đi, vị trí dừng, chiều, số bước, các số đi qua |
| `morph-ring-lab-v1.json` | Fixture, bốn phiên |
| `tom-tat.json` | Kết quả hai cách tìm và chênh lệch theo tải |

## Định dạng `morph-ring-lab/v1`

Luôn có `production: false`. Không thay cho `hsa.segment-trace`, không nhập vào kho thiết kế. `masks` xếp theo chữ số 0 tới 9; mỗi phiên có `digits`, `order` (chữ số ở từng vị trí) và `commands`. Mỗi lệnh tách ba thứ:

| Trường | Nghĩa |
|---|---|
| `requested` | Chữ số được yêu cầu và mặt nạ của nó |
| `simulated` | Chiều, số bước, các trạng thái đi qua, vị trí dừng do phép tính này suy ra |
| `observed` | Chữ số đọc được trên cơ cấu thật, kèm `source`. Ở đây luôn là `null` |

`source.kind` chỉ nhận `angleSensor`, `camera`, `measuredByHand`, kèm dụng cụ (`with`), chi tiết được đo (`part`) và thời điểm (`at`). Lệnh, bộ đếm bước, mặt nạ và mô phỏng không phải nguồn quan sát. [`dinh-dang.mjs`](dinh-dang.mjs) tính lại từng bước và từ chối fixture sai.

**Với `morph-cycle-lab/v1`:** repo cad3d đã đề xuất tên đó cho góc của từng thanh qua các bước lật, ở commit `a762215952949a86d0f4396aba321a44f9916b84`, thư mục `experiments/one-bar/fixtures/morph-cycle-lab`. Đó là định dạng chung cho cơ cấu lật. Tệp ở đây ghi chuyện khác, thứ tự chữ số trên một vòng, nên mang tên khác; cách khai nguồn quan sát thì giống nhau.

## Chạy lại

Tính lại và kiểm, chỉ cần Node 22:

```bash
node experiments/morph-cycle-lab/chay.mjs
```

```bash
node --test "experiments/morph-cycle-lab/test/*.test.mjs"
```

Chạy lại firmware và so trace với tệp đang giữ:

```bash
node apps/machlab/tools/engine-dung-san.mjs mo
```

```bash
npm ci --prefix apps/machlab/mcp
```

```bash
node experiments/morph-cycle-lab/lay-trace.mjs --kiem
```
