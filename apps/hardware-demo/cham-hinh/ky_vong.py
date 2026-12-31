# SPDX-License-Identifier: MIT
"""Khối phải như thế nào, tính bằng tay từ đề bài. Không đọc gì từ CAD3D và không dùng kernel nào.

Mỗi khối mong đợi có: thể tích, hộp bao, từng trụ (lỗ hoặc thành ngoài), từng đỉnh của biên dạng
thẳng, và một hàm trả lời một điểm có nằm trong lòng vật liệu không. Đề bài: giá đỡ, bích và N ống
lót, mm, Z hướng lên, góc dương ngược kim đồng hồ khi nhìn từ +Z.
"""

import math
import random
from dataclasses import dataclass, field

DA_GIAC = [(-74, -50), (74, -50), (74, 38), (62, 50), (-74, 50)]
CAO_GIA, DAY_BICH, R_BICH = 8.0, 6.0, 38.0
R_VONG, R_LO, R_ONG, R_TRONG, DAI_ONG, TAM_Y = 29.0, 4.2, 4.0, 2.0, 14.0, 3.0
DUNG = (0.0, 0.0, 1.0)


@dataclass
class Tru:
    """Một trụ vật lý: chân trục (điểm của trục gần gốc nhất), hướng, bán kính, hai đầu dọc trục."""

    chan: tuple
    r: float
    tu: float
    den: float
    lo: bool
    huong: tuple = DUNG


@dataclass
class Mong:
    ten: str
    goc: str  # tên chi tiết gốc
    the_tich: float
    hop: tuple
    tru: list
    dinh: list
    trong: object
    ma_tran: list = field(default=None)


def dien_tich(da_giac):
    n = len(da_giac)
    return abs(sum(da_giac[i][0] * da_giac[(i + 1) % n][1] - da_giac[(i + 1) % n][0] * da_giac[i][1] for i in range(n))) / 2


def trong_da_giac(da_giac, x, y):
    inside, n = False, len(da_giac)
    for i in range(n):
        (x1, y1), (x2, y2) = da_giac[i], da_giac[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def vong_lo(n, x, goc_dau):
    """Tâm từng lỗ trên đường tròn quanh C = (x, 3)."""
    return [(x + R_VONG * math.cos(math.radians(goc_dau + 360 * k / n)), TAM_Y + R_VONG * math.sin(math.radians(goc_dau + 360 * k / n))) for k in range(n)]


def cum_gia_do(n, x, d, goc_dau=13.0):
    """Cụm giá đỡ tĩnh của bài nghiệm thu công khai, với bất kỳ N, x, D và góc đầu nào."""
    tam = (x, TAM_Y)
    lo = vong_lo(n, x, goc_dau)
    r = d / 2
    khoan = math.pi * (r**2 + n * R_LO**2)
    xa = lambda px, py, c: math.hypot(px - c[0], py - c[1])
    thung = lambda px, py: xa(px, py, tam) > r and all(xa(px, py, c) > R_LO for c in lo)
    tren = CAO_GIA + DAY_BICH
    lo_o = lambda tu, den: [Tru((*tam, 0.0), r, tu, den, True)] + [Tru((*c, 0.0), R_LO, tu, den, True) for c in lo]
    out = [
        Mong("giá đỡ", "gia", (dien_tich(DA_GIAC) - khoan) * CAO_GIA, (-74, -50, 0, 74, 50, CAO_GIA), lo_o(0, CAO_GIA),
             [(a, b, z) for a, b in DA_GIAC for z in (0.0, CAO_GIA)], lambda p: 0 < p[2] < CAO_GIA and trong_da_giac(DA_GIAC, p[0], p[1]) and thung(p[0], p[1])),
        Mong("bích", "bich", (math.pi * R_BICH**2 - khoan) * DAY_BICH, (x - R_BICH, TAM_Y - R_BICH, CAO_GIA, x + R_BICH, TAM_Y + R_BICH, tren),
             [Tru((*tam, 0.0), R_BICH, CAO_GIA, tren, False), *lo_o(CAO_GIA, tren)], [], lambda p: CAO_GIA < p[2] < tren and xa(p[0], p[1], tam) < R_BICH and thung(p[0], p[1])),
    ]
    for k, c in enumerate(lo):
        out.append(Mong(f"ống {k + 1}", "ong", math.pi * (R_ONG**2 - R_TRONG**2) * DAI_ONG, (c[0] - R_ONG, c[1] - R_ONG, 0, c[0] + R_ONG, c[1] + R_ONG, DAI_ONG),
                        [Tru((*c, 0.0), R_ONG, 0, DAI_ONG, False), Tru((*c, 0.0), R_TRONG, 0, DAI_ONG, True)], [], lambda p, c=c: 0 < p[2] < DAI_ONG and R_TRONG < xa(p[0], p[1], c) < R_ONG))
    return out


def chi_tiet(goc, n, x, d, goc_dau=13.0):
    """Một chi tiết gốc trong hệ tọa độ của chính nó: giá như trong cụm, bích và ống có tâm ở gốc, đáy ở z = 0."""
    m = next(m for m in cum_gia_do(n, x, d, goc_dau) if m.goc == goc)
    ve = {"gia": (0, 0, 0), "bich": (-x, -TAM_Y, -CAO_GIA), "ong": tuple(-c for c in (*vong_lo(n, x, goc_dau)[0], 0))}[goc]
    doi = lambda p: tuple(a + b for a, b in zip(p, ve))
    tru = [Tru(doi((*t.chan[:2], -ve[2])), t.r, t.tu + ve[2], t.den + ve[2], t.lo) for t in m.tru]
    return Mong(m.ten, goc, m.the_tich, doi(m.hop[:3]) + doi(m.hop[3:]), tru, [doi(p) for p in m.dinh], lambda p: m.trong(tuple(a - b for a, b in zip(p, ve))))


def khe_ho(n):
    """Khoảng cách phải có giữa từng cặp chi tiết gốc. Giá và bích chạm mặt là chủ đích."""
    day = 2 * R_VONG * math.sin(math.pi / n) - 2 * R_ONG
    return {("bich", "gia"): 0.0, ("gia", "ong"): R_LO - R_ONG, ("bich", "ong"): R_LO - R_ONG, ("ong", "ong"): day}


def dun(da_giac, cao, ten, goc, ma_tran=None, lo=()):
    """Một lăng trụ thẳng có các lỗ suốt (x, y, bán kính), đặt bằng [R | T] nhân vectơ cột: p' = R·p + T."""
    m = ma_tran or [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]]
    di = lambda p: tuple(sum(m[i][j] * p[j] for j in range(3)) + m[i][3] for i in range(3))
    # Nghịch đảo của một phép quay là chuyển vị của nó.
    ve = lambda p: tuple(sum(m[i][j] * (p[i] - m[i][3]) for i in range(3)) for j in range(3))
    dinh = [di((a, b, z)) for a, b in da_giac for z in (0.0, cao)]
    hop = tuple(min(p[i] for p in dinh) for i in range(3)) + tuple(max(p[i] for p in dinh) for i in range(3))

    def trong(p):
        q = ve(p)
        return 0 < q[2] < cao and trong_da_giac(da_giac, q[0], q[1]) and all(math.hypot(q[0] - a, q[1] - b) > r for a, b, r in lo)

    # Trục lỗ sau khi đặt. Chiều dương chung: thành phần khác 0 cuối cùng của hướng là dương.
    w = tuple(m[i][2] for i in range(3))
    dau = math.copysign(1, next(c for c in reversed(w) if abs(c) > 1e-9))
    w = tuple(c * dau for c in w)
    tru = []
    for a, b, r in lo:
        hai = sorted(sum(c * v for c, v in zip(di((a, b, z)), w)) for z in (0.0, cao))
        p = di((a, b, 0.0))
        doc = sum(c * v for c, v in zip(p, w))
        tru.append(Tru(tuple(c - doc * v for c, v in zip(p, w)), r, *hai, True, w))
    return Mong(ten, goc, (dien_tich(da_giac) - sum(math.pi * r * r for *_, r in lo)) * cao, hop, tru, dinh, trong, m)


# Mô hình thứ hai, khác hẳn cụm giá đỡ: một tấm chữ L có một lỗ lệch, không đối xứng qua phép nào,
# đặt nhiều lần với góc xoay khác nhau. Không có bích, không có ống, không có vòng lỗ.
CHU_L, DAY_L, LO_L = [(0, 0), (40, 0), (40, 12), (15, 12), (15, 30), (0, 30)], 7.0, (31.0, 5.0, 2.5)


def chu_l(dat, day=DAY_L):
    """@param dat [(tên, trục, góc độ, tịnh tiến)], xoay quanh gốc của chi tiết rồi mới dời.  @param day bề dày, mm"""
    out = []
    for ten, truc, do, t in dat:
        r = quay(truc, do)
        out.append(dun(CHU_L, day, ten, "l", [[*r[i], t[i]] for i in range(3)], [LO_L]))
    return out


def quay(truc, do):
    """Ma trận quay quanh một trục qua gốc, góc dương theo quy tắc bàn tay phải."""
    n = math.hypot(*truc)
    x, y, z = (c / n for c in truc)
    c, s, v = math.cos(math.radians(do)), math.sin(math.radians(do)), 1 - math.cos(math.radians(do))
    return [[x * x * v + c, x * y * v - z * s, x * z * v + y * s], [y * x * v + z * s, y * y * v + c, y * z * v - x * s], [z * x * v - y * s, z * y * v + x * s, z * z * v + c]]


def bien_the(seed):
    """Một bộ số khác hẳn hai mốc của đề, lấy từ seed. In lại seed là dựng lại đúng bộ số đó."""
    r = random.Random(seed)
    goc = r.choice([g / 2 for g in range(2, 60) if g != 26])
    return {"seed": seed, "n": r.choice([4, 6, 8]), "x": round(r.uniform(-8, 8), 2), "d": round(r.uniform(16, 26), 2), "goc_dau": goc}
