# SPDX-License-Identifier: MIT
"""Khối của từng bài động học, tính bằng tay. Không đọc gì từ CAD3D, không dùng kernel nào.

Một chi tiết là một dãy lăng trụ thẳng đứng trong hệ của chính nó, cộng hoặc trừ theo thứ tự. Đặc trưng
để nhận ra nó trong tệp là các mặt trụ; mỗi chi tiết có ít nhất một lỗ lệch, nên quay hay lật nhầm là lộ.
"""

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class Tron:
    x: float
    y: float
    r: float

    @property
    def dien_tich(self):
        return math.pi * self.r**2

    def trong(self, x, y):
        return math.hypot(x - self.x, y - self.y) < self.r

    @property
    def cung(self):
        return [(self.x, self.y, self.r, 360.0)]


@dataclass(frozen=True)
class Hop:
    x0: float
    y0: float
    x1: float
    y1: float

    @property
    def dien_tich(self):
        return (self.x1 - self.x0) * (self.y1 - self.y0)

    def trong(self, x, y):
        return self.x0 < x < self.x1 and self.y0 < y < self.y1

    cung = ()


@dataclass(frozen=True)
class Ranh:
    """Rãnh hai đầu tròn: tâm, nửa chiều dài giữa hai tâm cung, nửa bề rộng, chạy dọc x hay y."""

    x: float
    y: float
    nua: float
    r: float
    doc: str

    @property
    def dien_tich(self):
        return math.pi * self.r**2 + 4 * self.nua * self.r

    def _xoay(self, x, y):
        return (x - self.x, y - self.y) if self.doc == "x" else (y - self.y, x - self.x)

    def trong(self, x, y):
        u, v = self._xoay(x, y)
        return math.hypot(max(abs(u) - self.nua, 0.0), v) < self.r

    @property
    def cung(self):
        d = (self.nua, 0.0) if self.doc == "x" else (0.0, self.nua)
        return [(self.x + s * d[0], self.y + s * d[1], self.r, 180.0) for s in (-1, 1)]


@dataclass(frozen=True)
class ChiTiet:
    """`buoc` là [(dấu, biên dạng, z dưới, z trên)]. Phần cộng rời nhau, phần trừ nằm trọn trong một phần cộng."""

    buoc: tuple

    def trong(self, p):
        o = False
        for dau, h, z0, z1 in self.buoc:
            if z0 < p[2] < z1 and h.trong(p[0], p[1]):
                o = dau > 0
        return o

    @property
    def the_tich(self):
        return sum(dau * h.dien_tich * (z1 - z0) for dau, h, z0, z1 in self.buoc)

    @property
    def tru(self):
        """[(x, y, r, z dưới, z trên, là lỗ, số độ của cung)]"""
        return [(x, y, r, z0, z1, dau < 0, do) for dau, h, z0, z1 in self.buoc for x, y, r, do in h.cung]

    @property
    def hop(self):
        xs, ys, zs = [], [], []
        for dau, h, z0, z1 in self.buoc:
            if dau > 0:
                a = (h.x - h.r, h.y - h.r, h.x + h.r, h.y + h.r) if isinstance(h, Tron) else (h.x0, h.y0, h.x1, h.y1)
                xs += [a[0], a[2]]
                ys += [a[1], a[3]]
                zs += [z0, z1]
        return (min(xs), min(ys), min(zs), max(xs), max(ys), max(zs))


def _cuc(r, do):
    import loi_giai as lg

    return r * lg.cos_do(do), r * lg.sin_do(do)


def _hai_ranh(c):
    return {
        "khung": ChiTiet(((1, Hop(-32, -32, 32, 32), 0, 4), (-1, Tron(0, 0, 20.2), 0, 4), (-1, Tron(28, 28, 1.5), 0, 4),
                          (1, Hop(-30, 20.3, 30, 24.3), 4, 10), (1, Hop(-30, -24.3, 30, -20.3), 4, 10), (1, Hop(20.3, -30, 24.3, 30), -6, 0), (1, Hop(-24.3, -30, -20.3, 30), -6, 0))),
        "rotor": ChiTiet(((1, Tron(0, 0, 20), 0, 4), (-1, Tron(*_cuc(15, 200), 1.5), 0, 4), (1, Tron(*_cuc(c["rA"], c["phaA"]), 2), 4, 11), (1, Tron(*_cuc(c["rB"], c["phaB"]), 2), -7, 0))),
        "truotA": ChiTiet(((1, Hop(-8, -20.2, 8, 20.2), 6, 10), (-1, Ranh(0, 0, 12, 2.1, "y"), 6, 10), (-1, Tron(5, -16.5, 1.5), 6, 10))),
        "truotB": ChiTiet(((1, Hop(-20.2, -8, 20.2, 8), -6, -2), (-1, Ranh(0, 0, 12, 2.1, "x"), -6, -2), (-1, Tron(17, 5, 1.5), -6, -2))),
    }


def _tay_quay(c):
    e, l = c["e"], c["l"]
    return {
        "khung": ChiTiet(((1, Hop(-18, -18, 56, 18), 0, 4), (-1, Tron(0, 0, 14.2), 0, 4), (-1, Hop(16, e - 4.1, 52, e + 4.1), 0, 4), (-1, Tron(-15, 14, 1.5), 0, 4))),
        "rotor": ChiTiet(((1, Tron(0, 0, 14), 0, 4), (-1, Tron(*_cuc(9, 130), 1.5), 0, 4), (1, Tron(c["r"], 0, 2), 4, 11))),
        "thanh": ChiTiet(((1, Hop(-5, -4, l + 5, 4), 6, 9), (-1, Tron(0, 0, 2.1), 6, 9), (-1, Tron(l, 0, 2.1), 6, 9), (-1, Tron(12, 1.5, 1), 6, 9))),
        "truot": ChiTiet(((1, Hop(-6, -4, 6, 4), 0, 4), (1, Tron(0, 0, 2), 4, 11), (-1, Tron(4, 2, 1), 0, 4))),
    }


def _cu_lit(c):
    d, L = c["d"], c["L"]
    return {
        "khung": ChiTiet(((1, Hop(-d - 6, -18, 18, 18), 0, 4), (-1, Tron(0, 0, 14.2), 0, 4), (1, Tron(-d, 0, 2), 4, 11), (-1, Tron(15, 14, 1.5), 0, 4))),
        "rotor": ChiTiet(((1, Tron(0, 0, 14), 0, 4), (-1, Tron(*_cuc(9, 130), 1.5), 0, 4), (1, Tron(c["r"], 0, 2), 4, 11))),
        "can": ChiTiet(((1, Hop(-5, -5, L + 4, 5), 6, 9), (-1, Tron(0, 0, 2.1), 6, 9), (-1, Ranh(d, 0, c["r"] + 2, 2.1, "x"), 6, 9), (-1, Tron(8, 2.5, 1), 6, 9), (-1, Tron(L, 0, 1), 6, 9))),
    }


def _chot_tru(c):
    z0, z1 = c["z"]
    return {
        "khung": ChiTiet(((1, Hop(-105, -105, 105, 105), -6, -4), (-1, Tron(90, 80, 3), -6, -4))),
        "rotor": ChiTiet(((1, Tron(0, 0, c["R"] + 3), z0 - 2, z0), (-1, Tron(*_cuc(60, 200), 3), z0 - 2, z0), (1, Tron(c["R"], 0, c["r"]), z0, z1))),
        **{v["ten"]: ChiTiet(((1, Tron(*_cuc(v["rho"], v["goc"]), v["r"]), *v["z"]),)) for v in c["vat_can"]},
    }


HINH = {"hai-ranh": _hai_ranh, "tay-quay": _tay_quay, "cu-lit": _cu_lit, "chot-tru": _chot_tru}


def chi_tiet(co_cau):
    return HINH[co_cau["loai"]](co_cau)


# Đầu đo nào là tâm của mặt trụ nào: (vật, [các mặt trụ lấy trung điểm]).
DAU_DO = {
    "hai-ranh": {"A": ("truotA", (0, 1)), "B": ("truotB", (0, 1))},
    "tay-quay": {"A": ("truot", (0,)), "B": ("thanh", (0, 1))},
    "cu-lit": {"A": ("rotor", (2,)), "B": ("can", (4,))},
    "chot-tru": {"A": ("rotor", (2,))},
}
