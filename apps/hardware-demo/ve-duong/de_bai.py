# SPDX-License-Identifier: MIT
"""Lịch đường của bài vẽ vòng 10 và các biến thể của nó. Viết riêng từ đề, không gọi hay chép mã CAD3D.

Đề là một dict chỉ có số, ghi được ra JSON:
  {"ten", "diem": {tên: [x, y]}, "moc": [[góc, tên điểm, z], ...], "z_cao"}
Mỗi mốc là góc cuối và tọa độ cuối của một đoạn; mốc đầu ở 0°, mốc cuối ở 360° trùng tọa độ mốc đầu.
Trong một đoạn, từng tọa độ đi theo s(u) = 10u³ − 15u⁴ + 6u⁵. Chiều dài mm, góc độ, ngược chiều kim
đồng hồ khi nhìn từ +Z.
"""

import hashlib
import json
import math
import random

CHUAN = {
    "ten": "10B",
    "z_cao": 2.5,
    "diem": {"A": [-4.0, -2.0], "B": [-2.0, 2.0], "C": [0.0, 1.0], "D": [1.0, -1.0], "E": [4.0, 1.0]},
    "moc": [[0, "A", 2.5], [30, "A", 0.0], [60, "B", 0.0], [90, "C", 0.0], [120, "C", 2.5], [150, "D", 2.5], [180, "D", 0.0], [210, "E", 0.0], [240, "E", 2.5], [330, "A", 2.5], [360, "A", 2.5]],
}


def s(u):
    return u * u * u * (10.0 + u * (-15.0 + 6.0 * u))


class DeSai(ValueError):
    """Đề tự nó không thể đúng. `doan` là đoạn thứ mấy, từ 1; `goc` là nơi hỏng."""

    def __init__(self, ly_do, doan, goc):
        super().__init__(f"{ly_do} (đoạn {doan}, {goc}°)")
        self.ly_do, self.doan, self.goc = ly_do, doan, goc


def doan(de):
    """Các đoạn [{tu, den, a, b, loai}], kiểm đề trước. Loại: ve, chuyen, nhac, ha, dung."""
    moc = de["moc"]
    if moc[0][0] != 0 or moc[-1][0] != 360:
        raise DeSai("chu kỳ không phải 0° tới 360°", 1, moc[0][0])
    diem = lambda m: (*de["diem"][m[1]], m[2])
    ra = []
    for i, (p, q) in enumerate(zip(moc, moc[1:]), 1):
        if not q[0] > p[0]:
            raise DeSai("góc không tăng", i, q[0])
        a, b = diem(p), diem(q)
        dung_xy, dung_z = a[:2] == b[:2], a[2] == b[2]
        if not dung_xy and not dung_z:
            raise DeSai("vừa đi ngang vừa nhấc hạ", i, p[0])
        loai = ("dung" if dung_z else "nhac" if b[2] > a[2] else "ha") if dung_xy else ("ve" if a[2] == 0 else "chuyen")
        ra.append({"tu": p[0], "den": q[0], "a": a, "b": b, "loai": loai})
    if ra[0]["a"] != ra[-1]["b"]:
        raise DeSai("cuối chu kỳ không về điểm đầu", len(ra), 360)
    return ra


def tai(ds, goc):
    """Tọa độ mục tiêu ở một góc bất kỳ, và đoạn chứa nó. Đúng biên thì hai đoạn cho cùng một điểm."""
    g = math.fmod(goc, 360.0)
    g += 360.0 if g < 0 else 0.0
    for d in ds:
        if g < d["den"]:
            u = (g - d["tu"]) / (d["den"] - d["tu"])
            k = s(u)
            return tuple(p + (q - p) * k for p, q in zip(d["a"], d["b"])), d
    raise AssertionError(goc)


def net(de):
    """Các nét phải thấy trên giấy: dãy tên điểm giữa một lần hạ và một lần nhấc."""
    ra, dang = [], None
    for (_, _, z0), (_, ten, z1) in zip(de["moc"], de["moc"][1:]):
        if z0 != 0 and z1 == 0:
            dang = [ten]
        elif z0 == 0 and z1 == 0 and dang[-1] != ten:
            dang.append(ten)
        elif z0 == 0 and z1 != 0:
            ra.append(dang)
            dang = None
    return ra


def ma(de):
    return hashlib.sha256(json.dumps(de, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def _dung(ten, diem, cac_net, dai, z):
    """Lắp mốc từ các nét. `dai` là độ dài từng đoạn theo thứ tự, độ; đoạn cuối là khoảng dừng cho đủ vòng."""
    dai = iter(dai)
    goc, moc = 0, [[0, cac_net[0][0], z]]

    def toi(d, z1):
        nonlocal goc
        goc = round(goc + next(dai), 6)
        moc.append([goc, d, z1])

    for i, n in enumerate(cac_net):
        toi(n[0], 0.0)
        for d in n[1:]:
            toi(d, 0.0)
        toi(n[-1], z)
        toi(cac_net[(i + 1) % len(cac_net)][0], z)
    moc.append([360, cac_net[0][0], z])
    return {"ten": ten, "z_cao": z, "diem": diem, "moc": moc}


def xoay_pha(de, goc):
    """Cùng đường, gốc pha lệch: mọi việc xảy ra muộn hơn `goc` độ. Chỉ nhận góc rơi vào khoảng dừng cuối."""
    cuoi = de["moc"][-2][0]
    if not 0 < goc < 360 - cuoi:
        raise ValueError("chỉ dời pha trong khoảng dừng cuối chu kỳ")
    dau = de["moc"][0]
    return {**de, "ten": f"{de['ten']}, pha +{goc:g}°", "moc": [dau, [goc, dau[1], dau[2]], *([round(g + goc, 6), d, z] for g, d, z in de["moc"][1:-1]), [360, dau[1], dau[2]]]}


def bien_the(seed):
    """Từ một seed: ba bài làm được, khác cỡ, khác pha, khác số đoạn và độ dài đoạn, và hai bài không thể.

    Seed sinh sau khi hai bên khóa bản và chỉ công bố sau khi chạy xong.
    """
    r = random.Random(f"ve-duong {seed}")
    so = lambda a, b: round(r.uniform(a, b), 3)

    def diem(ten, k, gan=1.8):
        """Các điểm trong một hộp cỡ k, hai điểm liền nhau không quá gần."""
        while True:
            ps = [[so(-4.5 * k, 4.5 * k), so(-2.5 * k, 2.5 * k)] for _ in ten]
            if all(math.dist(p, q) >= gan * k for p, q in zip(ps, ps[1:] + ps[:1])):
                return dict(zip(ten, ps))

    # 1. Cùng cấu trúc với bài chuẩn, khác cỡ, khác độ dài đoạn, khác gốc pha.
    k = so(0.7, 1.15)
    co = {t: [round(x * k + so(-0.4, 0.4), 3), round(y * k + so(-0.4, 0.4), 3)] for t, (x, y) in CHUAN["diem"].items()}
    dai = [so(26, 32) for _ in range(8)] + [so(62, 72)]
    v1 = xoay_pha(_dung("khác cỡ, khác pha", co, [["A", "B", "C"], ["D", "E"]], dai, so(2.3, 2.7)), so(4, 12))
    # 2. Nhiều đoạn hơn: ba điểm rồi ba điểm.
    v2 = _dung("nhiều đoạn", diem("PQRSTU", so(0.7, 0.95)), [["P", "Q", "R"], ["S", "T", "U"]], [so(26, 33) for _ in range(10)], so(2.3, 2.6))
    # 3. Ít đoạn hơn: một nét gấp khúc.
    v3 = _dung("một nét", diem("KLMN", so(0.8, 1.1)), [["K", "L", "M", "N"]], [so(38, 55) for _ in range(6)], so(2.3, 2.7))
    # Không thể 1: một đoạn vẽ dài bị ép trong một phần nhỏ của độ. Cam nào nhỏ hơn cỡ cho phép cũng tự cắt chính nó.
    x1 = json.loads(json.dumps(CHUAN))
    ep = round(r.uniform(0.02, 0.08), 3)
    x1["ten"] = "ép đoạn DE"
    x1["moc"][7][0] = round(180 + ep, 6)
    # Không thể 2: cuối chu kỳ không về điểm đầu.
    x2 = json.loads(json.dumps(CHUAN))
    x2["ten"], x2["diem"]["F"] = "không khép chu kỳ", [so(-3, -1), so(-2, -1)]
    x2["moc"][-2][1] = x2["moc"][-1][1] = "F"
    return {
        "lam_duoc": [v1, v2, v3],
        "khong_the": [{"de": x1, "doan": 7, "goc": [180, round(180 + ep, 6)], "vi_sao": "quá dốc"}, {"de": x2, "doan": 10, "goc": [330, 360], "vi_sao": "không khép kín"}],
    }


def sua_mot_diem(de, seed):
    """R2 của người dùng: chỉ dời điểm C, mọi góc và mọi điểm khác giữ nguyên."""
    r = random.Random(f"sua mot diem {seed}")
    ra = json.loads(json.dumps(de))
    x, y = ra["diem"]["C"]
    while ra["diem"]["C"] == [x, y]:
        ra["diem"]["C"] = [round(x + r.choice((-1, 1)) * r.uniform(0.2, 0.5), 2), round(y + r.uniform(0.1, 0.4), 2)]
    ra["ten"] = f"{de['ten']}, dời điểm C"
    return ra
