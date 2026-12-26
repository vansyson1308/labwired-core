# SPDX-License-Identifier: MIT
"""Mỗi cơ cấu phải đứng ở đâu tại góc θ, tính bằng công thức kín từ đề bài.

Không gọi CAD3D, không giải lặp, không đọc kết quả nào. Mọi phép đặt là ba hàng [R | T] nhân vectơ
cột: p_ngoài = R·p + T. Chiều dài mm, góc độ, dương theo quy tắc bàn tay phải quanh trục đã khai.

`dat` là phép đặt cả cụm {truc, do, dich}: xoay quanh gốc rồi mới dời. `chieu` là −1 khi trục dẫn
được khai ngược hướng Z của cụm: cùng một góc vào, trục quay theo chiều kia.
"""

import math

GOC = ((1.0, 0.0, 0.0, 0.0), (0.0, 1.0, 0.0, 0.0), (0.0, 0.0, 1.0, 0.0))


def nhan(a, b):
    """Phép đặt b rồi tới a."""
    return tuple(tuple(sum(a[i][k] * b[k][j] for k in range(3)) + (a[i][3] if j == 3 else 0.0) for j in range(4)) for i in range(3))


def di(m, p):
    return tuple(sum(m[i][j] * p[j] for j in range(3)) + m[i][3] for i in range(3))


def nghich(m):
    r = [[m[j][i] for j in range(3)] for i in range(3)]
    return tuple((*r[i], -sum(r[i][j] * m[j][3] for j in range(3))) for i in range(3))


def doi(x, y, z=0.0):
    return ((1.0, 0.0, 0.0, x), (0.0, 1.0, 0.0, y), (0.0, 0.0, 1.0, z))


def cos_do(do):
    """Cos của góc độ; các bội của 90° ra đúng 0, ±1, để đáp án không mang sai số của π/2."""
    d = math.fmod(abs(do), 360.0)
    if d % 90 == 0:
        return (1.0, 0.0, -1.0, 0.0)[int(d // 90)]
    return math.cos(math.radians(d))


def sin_do(do):
    return cos_do(do - 90.0)


def quay_z(do, x=0.0, y=0.0):
    c, s = cos_do(do), sin_do(do)
    return ((c, -s, 0.0, x), (s, c, 0.0, y), (0.0, 0.0, 1.0, 0.0))


def quay(truc, do):
    """Công thức Rodrigues quanh một trục qua gốc."""
    n = math.hypot(*truc)
    x, y, z = (c / n for c in truc)
    c, s = cos_do(do), sin_do(do)
    v = 1 - c
    return ((x * x * v + c, x * y * v - z * s, x * z * v + y * s, 0.0), (y * x * v + z * s, y * y * v + c, y * z * v - x * s, 0.0), (z * x * v - y * s, z * y * v + x * s, z * z * v + c, 0.0))


def dat_cum(d):
    if not d:
        return GOC
    r = quay(d["truc"], d["do"])
    return tuple((*r[i][:3], float(d["dich"][i])) for i in range(3))


def _hai_ranh(c, t):
    """Hai chốt trên một trục, hai con trượt thẳng góc nhau, mỗi con có rãnh vuông góc với hướng trượt."""
    x = c["rA"] * cos_do(t + c["phaA"])
    y = c["rB"] * sin_do(t + c["phaB"])
    vat = {"khung": GOC, "rotor": quay_z(t), "truotA": doi(x, 0.0), "truotB": doi(0.0, y)}
    return vat, {"A": (x, 0.0, 0.0), "B": (0.0, y, 0.0)}


def _tay_quay(c, t):
    """Tay quay r, thanh truyền l, con trượt chạy trên đường y = e, luôn ở phía +X của chốt."""
    px, py = c["r"] * cos_do(t), c["r"] * sin_do(t)
    cao = c["e"] - py
    if abs(cao) >= c["l"]:
        raise ValueError("thanh truyền không với tới đường trượt")
    ngang = math.sqrt(c["l"] ** 2 - cao**2)
    x, cs, sn = px + ngang, ngang / c["l"], cao / c["l"]
    vat = {"khung": GOC, "rotor": quay_z(t), "thanh": ((cs, -sn, 0.0, px), (sn, cs, 0.0, py), (0.0, 0.0, 1.0, 0.0)), "truot": doi(x, c["e"])}
    return vat, {"A": (x, c["e"], 0.0), "B": ((px + x) / 2, (py + c["e"]) / 2, 0.0)}


def _cu_lit(c, t):
    """Chốt bán kính r chạy trong rãnh của một cần lắc có tâm ở (−d, 0), d > r. Đầu đo B ở cách tâm cần L."""
    if c["d"] <= c["r"]:
        raise ValueError("cần lắc quay đủ vòng, ngoài bài này")
    u, v = c["d"] + c["r"] * cos_do(t), c["r"] * sin_do(t)
    n = math.hypot(u, v)
    cs, sn = u / n, v / n
    vat = {"khung": GOC, "rotor": quay_z(t), "can": ((cs, -sn, 0.0, -c["d"]), (sn, cs, 0.0, 0.0), (0.0, 0.0, 1.0, 0.0))}
    return vat, {"A": (c["r"] * cos_do(t), c["r"] * sin_do(t), 0.0), "B": (c["L"] * cs - c["d"], c["L"] * sn, 0.0)}


def _chot_tru(c, t):
    """Một chốt quay trên vòng bán kính R, những trụ đứng yên. Dùng cho bài va chạm giữa mẫu."""
    return {"khung": GOC, "rotor": quay_z(t), **{v["ten"]: GOC for v in c["vat_can"]}}, {"A": (c["R"] * cos_do(t), c["R"] * sin_do(t), 0.0)}


CO_CAU = {"hai-ranh": _hai_ranh, "tay-quay": _tay_quay, "cu-lit": _cu_lit, "chot-tru": _chot_tru}


def tu_the(co_cau, goc):
    """(phép đặt của từng lần đặt, tọa độ từng đầu đo), cả hai trong hệ ngoài cùng."""
    vat, do = CO_CAU[co_cau["loai"]](co_cau, co_cau.get("chieu", 1) * goc)
    f = dat_cum(co_cau.get("dat"))
    return {k: nhan(f, m) for k, m in vat.items()}, {k: di(f, p) for k, p in do.items()}


# --------------------------------------------------------- va chạm của một chốt trên vòng với trụ đứng


def khoang_lan(co_cau, can):
    """Khoảng góc mà chốt và trụ `can` chiếm chung chỗ, trong (−180, 180] quanh góc của trụ, hoặc None.

    Hai trụ cùng hướng, có chung một đoạn dọc trục, cắt nhau đúng khi hai tâm gần hơn tổng bán kính.
    """
    r, rho, tong = co_cau["R"], can["rho"], co_cau["r"] + can["r"]
    if min(co_cau["z"][1], can["z"][1]) <= max(co_cau["z"][0], can["z"][0]):
        return None
    k = (r * r + rho * rho - tong * tong) / (2 * r * rho)
    if k >= 1:
        return None
    nua = 180.0 if k <= -1 else math.degrees(math.acos(k))
    giua = co_cau.get("chieu", 1) * can["goc"]
    return giua - nua, giua + nua


def the_tich_lan(co_cau, can, goc):
    """Thể tích chung của chốt và trụ tại một góc: diện tích hình hạt đậu nhân đoạn Z chung."""
    a, b = co_cau["r"], can["r"]
    t = co_cau.get("chieu", 1) * goc - can["goc"]
    d = math.sqrt((co_cau["R"] - can["rho"]) ** 2 + 4 * co_cau["R"] * can["rho"] * math.sin(math.radians(t) / 2) ** 2)
    cao = max(0.0, min(co_cau["z"][1], can["z"][1]) - max(co_cau["z"][0], can["z"][0]))
    if d >= a + b:
        return 0.0
    if d <= abs(a - b):
        return math.pi * min(a, b) ** 2 * cao
    u, v = math.acos((d * d + a * a - b * b) / (2 * d * a)), math.acos((d * d + b * b - a * a) / (2 * d * b))
    return (a * a * (u - math.sin(2 * u) / 2) + b * b * (v - math.sin(2 * v) / 2)) * cao


def khe_nho_nhat(co_cau, can, tu, den):
    """Khe hở nhỏ nhất giữa hai trụ trong đoạn góc; âm là lấn. Nhỏ nhất ở góc của trụ hoặc ở một đầu đoạn."""
    s = co_cau.get("chieu", 1)
    ung = [tu, den, *(s * can["goc"] + 360 * k for k in range(-3, 4))]
    xa = lambda g: math.sqrt((co_cau["R"] - can["rho"]) ** 2 + 4 * co_cau["R"] * can["rho"] * math.sin(math.radians(s * g - can["goc"]) / 2) ** 2)
    return min(xa(g) for g in ung if min(tu, den) <= g <= max(tu, den)) - co_cau["r"] - can["r"]
