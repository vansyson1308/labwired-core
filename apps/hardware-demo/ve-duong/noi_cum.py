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


def cum(a):
    """assembly.json thành NOI.json của tai_lap.py. Không có chỗ nào cho mục tiêu hay tọa độ đầu công tác."""
    ds = lambda v: v.items() if isinstance(v, dict) else [(_lay(x, "id"), x) for x in v]
    vat = {}
    for t, v in ds(_lay(a, "parts")):
        cho = v.get("place", v)
        vat[t] = {"tep": _lay(v, "file"), "ten": v.get("name", t), "dat": [[*map(float, h), float(o)] for h, o in zip(_lay(cho, "rotation"), _lay(cho, "origin"))]}
    khop = {}
    for t, k in ds(_lay(a, "joints")):
        loai = _lay(k, "type")
        if loai not in BEN:
            raise ThieuTruong(f"khớp {t} loại {loai}: bộ tái lập không biết loại này")
        ben = [{"on": _lay(k, b, "on"), "goc": _lay(k, b, "origin"), "truc": _lay(k, b, "axis"), "x": _lay(k, b, "x")} for b in BEN[loai]]
        khop[t] = {"loai": loai, "ben": ben, **({"r": _lay(k, "radius")} if loai == "cam_roller" else {})}
    d = _lay(a, "probe")
    nen = _lay(a, "ground")
    return {"khung": [nen] if isinstance(nen, str) else list(nen), "vat": vat, "khop": khop, "dan": _lay(a, "driver", "joint"), "dau": {"on": _lay(d, "on"), "diem": _lay(d, "point"), "trong": _lay(d, "in")}}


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
