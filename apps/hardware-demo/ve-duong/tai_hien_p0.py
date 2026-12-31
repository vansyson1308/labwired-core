# SPDX-License-Identifier: MIT
"""Tái hiện lỗi P0 của vòng 10 trên bất kỳ bản nào của bộ chấm.

    python -I tai_hien_p0.py [THƯ_MỤC_ve-duong]

Một máy hoàn hảo, 3200 bước mỗi vòng, ba vòng. Lượt thứ hai chỉ dời giờ một cụm xung lúc bút đang hạ, đúng công
thức của QC: không đổi thứ tự, không đổi số bước, không đổi XY. Đây là lỗi tiêm vào để thử, KHÔNG phải trace do
firmware phát. Bộ chấm đúng phải cho lượt đầu đạt và lượt hai trượt vì |ΔZ| quá 0,10 mm.
Mã thoát: 0 là bộ chấm bắt được, 1 là dương tính giả.
"""
import sys
from pathlib import Path

for s in (sys.stdout, sys.stderr):
    s.reconfigure(encoding="utf-8")
sys.path[:0] = [str(Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent).resolve())]
import cham_truc  # noqa: E402
import de_bai  # noqa: E402

DOAN, BUOC = de_bai.doan(de_bai.CHUAN), 3200
sach = [(round(5000 + k * 1e6 / BUOC), k, k) for k in range(1, 3 * BUOC + 1)]
hong = [(t + round(3000 * max(0, 1 - abs(i - 133) / 30)), i, m) for t, i, m in sach]
assert all(a[0] < b[0] for a, b in zip(hong, hong[1:])), "trace thử phải còn đúng thứ tự"


def lech_z(xung):
    """|ΔZ| lớn nhất, tính thẳng ngay trước từng xung; không nhờ bộ chấm đang bị thử."""
    dau, truoc, xau = xung[0][0] - 1e6 / BUOC, 0, 0
    for t, _, m in xung:
        lich = de_bai.tai(DOAN, (t - dau) * 360 / 1e6 % 360)[0][2]
        xau, truoc = max(xau, abs(de_bai.tai(DOAN, truoc * 360 / BUOC % 360)[0][2] - lich)), m
    return xau


ket = {}
for ten, xung in (("đúng nhịp", sach), ("TEST dời cụm quanh bước 133", hong)):
    ket[ten] = cham_truc.cham(de_bai.CHUAN, xung, BUOC, lambda goc: de_bai.tai(DOAN, goc)[0])["dat"]
    print(f"{ten}: Z lệch lịch {lech_z(xung):.4f} mm, ngưỡng 0.10; bộ chấm nói {'ĐẠT' if ket[ten] else 'KHÔNG ĐẠT'}")
dung = list(ket.values()) == [True, False]
print("Bộ chấm bắt được lỗi." if dung else "DƯƠNG TÍNH GIẢ: bộ chấm bỏ qua Z lệch lịch." if ket["đúng nhịp"] else "SAI: lượt đúng nhịp cũng bị đánh trượt.")
sys.exit(0 if dung else 1)
