# SPDX-License-Identifier: MIT
"""Chỗ duy nhất của bộ chấm biết CAD3D đặt tên các trường trong gói là gì (docs/round10-contract.json của cad3d).

Chỉ đổi tên và chép số. Thiếu trường nào thì nói thiếu trường đó, không đoán và không điền thay.
"""

import math

import de_bai

LUAT, CHIEU = "poly345", "ccw_seen_from_plus_z"
LOAI_DOAN = {"draw": "ve", "travel": "chuyen", "lift": "nhac", "lower": "ha", "dwell": "dung"}
BEN = {"revolute": ("base", "moving"), "prismatic": ("base", "moving"), "fixed": ("base", "moving"), "cam_roller": ("cam", "roller"), "point_on_plane": ("point", "plane"), "pin_in_slot": ("pin", "slot")}


class ThieuTruong(Exception):
    pass


def _lay(o, *duong):
    for k in duong:
        try:
            o = o[k]
        except (KeyError, IndexError, TypeError):
            raise ThieuTruong("thiếu " + ".".join(map(str, duong))) from None
    return o


def _nguoc(cho, p, huong=False):
    """Điểm hay hướng p của cả cụm, đọc trong hệ của một chi tiết đang đứng ở `cho`."""
    d = p if huong else [v - h[3] for v, h in zip(p, cho)]
    return [sum(cho[i][k] * d[i] for i in range(3)) for k in range(3)]


def cum(a):
    """assembly.json (hsa.assembly/v1) thành NOI.json của tai_lap.py. Không có chỗ nào cho mục tiêu hay tọa độ đầu công tác."""
    if a.get("schema") != "hsa.assembly/v1" or (a.get("lengthUnit"), a.get("angleUnit")) != ("mm", "deg"):
        raise ThieuTruong(f"không phải hsa.assembly/v1 theo mm và độ, thấy {a.get('schema')}")
    if _lay(a, "zero", "angle") != 0:
        raise ThieuTruong(f"chỗ đứng ghi ở {a['zero']['angle']}°, bộ tái lập cần ở 0°")
    vat = {}
    for v in _lay(a, "parts"):
        if not v.get("file"):
            raise ThieuTruong(f"chi tiết {_lay(v, 'id')} không có STEP")
        vat[_lay(v, "id")] = {"tep": v["file"], "dat": [[*map(float, h), float(o)] for h, o in zip(_lay(v, "rotation"), _lay(v, "origin"))]}
    khop = {}
    for k in _lay(a, "joints"):
        t, loai = _lay(k, "id"), _lay(k, "type")
        if loai not in BEN:
            raise ThieuTruong(f"khớp {t} loại {loai}: bộ tái lập không biết loại này")
        if loai == "fixed" and "anchors" not in k:
            # Cố định là giữ nguyên chỗ đứng tương đối lúc 0°, nên hệ của cả cụm là mặt chung của hai bên.
            ben = [{"on": v, "goc": _nguoc(_lay(vat, v, "dat"), [0, 0, 0]), "truc": _nguoc(vat[v]["dat"], [0, 0, 1], True), "x": _nguoc(vat[v]["dat"], [1, 0, 0], True)} for v in _lay(k, "between")]
        else:
            ben = [{"on": _lay(k, "anchors", b, "on"), "goc": _lay(k, "anchors", b, "origin"), "truc": _lay(k, "anchors", b, "axis"), "x": _lay(k, "anchors", b, "x")} for b in BEN[loai]]
        khop[t] = {"loai": loai, "ben": ben, **({"r": _lay(k, "radius")} if loai == "cam_roller" else {})}
    d = dau(a)
    if _lay(d, "in") != _lay(a, "frame"):
        raise ThieuTruong(f"đầu công tác đọc trong {d['in']}, đường mục tiêu trong {a['frame']}")
    return {"khung": list(_lay(a, "ground")), "vat": vat, "khop": khop, "dan": _lay(a, "driver", "joint"), "dau": {"on": _lay(d, "on"), "diem": _lay(d, "point"), "trong": d["in"]}}


def dau(a):
    """Đầu công tác trong assembly.json: đúng một đầu mang tên `tool`."""
    co = [p for p in _lay(a, "probes") if p.get("id") == a.get("tool")]
    if len(co) != 1:
        raise ThieuTruong(f"có {len(co)} đầu công tác mang tên {a.get('tool')}")
    return co[0]


def khac_de(t, de):
    """target.json khác đề ở đâu; [] là đúng đề. So từng đoạn theo thứ tự: loại, góc cuối, điểm cuối."""
    ra = []
    if t.get("law") != LUAT or t.get("turn") != CHIEU or t.get("units") != {"angle": "deg", "length": "mm"}:
        ra.append("luật, chiều quay hoặc đơn vị")
    ds = de_bai.doan(de)
    dau = t.get("start") or {}
    if [dau.get("angle"), *(dau.get("at") or [])] != [ds[0]["tu"], *ds[0]["a"]]:
        ra.append("điểm đầu")
    co = t.get("segments") or []
    if len(co) != len(ds):
        ra.append(f"có {len(co)} đoạn, đề có {len(ds)}")
    for i, (s, d) in enumerate(zip(co, ds), 1):
        if LOAI_DOAN.get(s.get("kind")) != d["loai"] or not math.isclose(s.get("to", math.nan), d["den"], abs_tol=1e-9) or [float(x) for x in s.get("at", [])] != [float(x) for x in d["b"]]:
            ra.append(f"đoạn {i}")
    return ra


CO = ("freedom", "nominal", "contact", "clearance")


def bang_chung_mau_thuan(p):
    """Những chỗ path-proof.json tự nói ngược chính nó."""
    ra = []
    tt = {n: (p.get("layers", {}).get(n) or {}).get("status") for n in CO}
    if (p.get("status") == "PASS") != all(s == "PASS" for s in tt.values()):
        ra.append(f"status {p.get('status')} mà các tầng là {tt}")
    if p.get("physicallyMeasured") is not False:
        ra.append("physicallyMeasured")
    for n, c in (p.get("checks") or {}).items():
        w, l = c.get("worstMm"), c.get("limitMm")
        if c.get("status") == "PASS" and (w is None or l is None or (w < l if n == "zClear" else w > l)):
            ra.append(f"checks.{n} ghi PASS với {w} và ngưỡng {l}")
    if tt["nominal"] == "PASS" and (len(p.get("checks") or {}) < 8 or any(c.get("status") != "PASS" for c in p["checks"].values())):
        ra.append("tầng nominal ghi PASS mà còn mục chưa đạt")
    if p.get("status") == "PASS" and p.get("unproved", {}).get("degrees") != 0:
        ra.append("còn khoảng chưa chứng minh mà ghi PASS")
    return ra
