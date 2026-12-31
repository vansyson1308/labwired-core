# SPDX-License-Identifier: MIT
"""CHỈ ĐỂ THỬ BỘ TÁI LẬP. Một máy ba cam trên một trục, dựng từ đề bằng Open CASCADE, đúng hoặc cố ý sai.

Không phải kết quả của CAD3D, không phải lời giải mẫu cho ai, và không đi vào ứng dụng hay bộ cài. Máy này
không tránh va chạm: nó chỉ có đủ hình để thử việc đọc vách cam, con lăn, dẫn hướng và mặt nghiêng.

Chuỗi: trục quay ba cam. Cam X đẩy bàn X. Cam Y đẩy con đẩy Y, mặt phẳng của nó đẩy bàn Y nằm trên bàn X.
Cam Z đẩy một nêm, nêm nâng tấm nâng, tấm nâng giữ đầu bút trượt đứng trong bàn Y.
"""

import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "cham-hinh"), str(HERE.parent / "dong-hoc")]
import de_bai  # noqa: E402
import loi_giai as lg  # noqa: E402

R0, RL, SO = 34.0, 4.0, 1440  # bán kính nhỏ nhất của tâm con lăn, bán kính con lăn, số điểm vách
Q = math.sqrt(0.5)


def toa(ds, truc, goc):
    """Tọa độ mục tiêu trên một trục và đạo hàm theo góc, mm và mm/rad."""
    p, d = de_bai.tai(ds, goc)
    u = ((goc % 360) - d["tu"]) / (d["den"] - d["tu"])
    return p[truc], 30 * u * u * (1 - u) ** 2 * (d["b"][truc] - d["a"][truc]) / math.radians(d["den"] - d["tu"])


def vach(ds, truc, huong, pha=0.0, doi=None):
    """Các điểm vách cam cho con lăn đi ra theo `huong` độ. Trả (điểm, chỗ thấp nhất của trục đó)."""
    doi = doi or (lambda g, v: v)
    thap = min(p[truc] for d in ds for p in (d["a"], d["b"]))
    ra = []
    for i in range(SO):
        g = 360 * i / SO
        v, dv = doi(g, toa(ds, truc, g))
        r, a = R0 + v - thap, math.radians(huong - g + pha)
        # Tâm con lăn đi quanh trục theo chiều âm: P(g) = r·(cos a, sin a), a giảm khi g tăng.
        px, py = r * math.cos(a), r * math.sin(a)
        tx, ty = dv * math.cos(a) + r * math.sin(a), dv * math.sin(a) - r * math.cos(a)
        n = math.hypot(tx, ty)
        ra.append((px + RL * ty / n, py - RL * tx / n))
    return ra, thap


def hinh_may(de, sai=None):
    """{tên: khối trong hệ của máy lúc 0°}, khớp trong hệ của máy, gốc giấy."""
    from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut, BRepAlgoAPI_Fuse
    from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeEdge, BRepBuilderAPI_MakeFace, BRepBuilderAPI_MakePolygon, BRepBuilderAPI_MakeWire
    from OCP.BRepPrimAPI import BRepPrimAPI_MakeBox, BRepPrimAPI_MakeCylinder, BRepPrimAPI_MakePrism
    from OCP.collections import HArray1_gp_Pnt
    from OCP.GeomAPI import GeomAPI_Interpolate
    from OCP.gp import gp_Ax2, gp_Dir, gp_Pnt, gp_Vec

    def hop(x0, y0, z0, x1, y1, z1):
        return BRepPrimAPI_MakeBox(gp_Pnt(x0, y0, z0), gp_Pnt(x1, y1, z1)).Shape()

    def tru(p, w, r, dai):
        return BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(*p), gp_Dir(*w)), r, dai).Shape()

    def gop(*s):
        ra = s[0]
        for x in s[1:]:
            ra = BRepAlgoAPI_Fuse(ra, x).Shape()
        return ra

    def bot(s, *lo):
        for x in lo:
            s = BRepAlgoAPI_Cut(s, x).Shape()
        return s

    def cam(ps, z0, z1):
        a = HArray1_gp_Pnt(1, len(ps))
        for i, (x, y) in enumerate(ps):
            a.SetValue(i + 1, gp_Pnt(x, y, z0))
        noi = GeomAPI_Interpolate(a, True, 1e-9)
        noi.Perform()
        w = BRepBuilderAPI_MakeWire(BRepBuilderAPI_MakeEdge(noi.Curve()).Edge()).Wire()
        return BRepPrimAPI_MakePrism(BRepBuilderAPI_MakeFace(w, True).Face(), gp_Vec(0, 0, z1 - z0)).Shape()

    ds = de_bai.doan(de)
    pha = lambda k: 10.0 if sai == f"pha-{k}" else 0.0
    truc = (1, 0, 2) if sai == "trao-truc" else (0, 1, 2)
    xoa = (lambda g, v: (v[0], v[1]) if not 180 <= g < 210 else (toa(ds, 1, 180)[0], 0.0)) if sai == "xoa-doan" else None
    vx, tx = vach(ds, truc[0], 0, pha("x"))
    vy, ty = vach(ds, truc[1], 90, pha("y"), xoa)
    vz, tz = vach(ds, truc[2], 180, pha("z"))
    x0, y0, z0 = (toa(ds, k, 0)[0] - t for k, t in zip(truc, (tx, ty, tz)))
    rx, ry, rz = R0 + x0, R0 + y0, R0 + z0
    cx, cz = -66.0 - rz, 30.0
    lan = 3.0
    pl = (cx - lan * Q, 0.0, cz + lan * Q)  # tâm con lăn của tấm nâng
    bx, my = rx + 66, ry + 60  # bàn X, và mặt đẩy của con đẩy Y
    by = my + 3
    khoi = {
        "khung": bot(
            gop(hop(-140, -30, -20, 80, 70, -12), hop(60, -6, -20, 70, 6, 10), hop(-6, 55, -20, 6, 65, 20), hop(-70, -6, -20, -60, 6, 30), hop(-140, -6, -20, -132, 6, 70), hop(-140, -6, 60, -90, 6, 70), hop(60, 60, -45, 130, 170, -38), hop(60, 60, -45, 80, 70, -12)),
            tru((0, 0, -30), (0, 0, 1), 5.1, 30), tru((50, 0, 3), (1, 0, 0), 2.6, 30), tru((0, 50, 13), (0, 1, 0), 2.6, 20), tru((-80, 0, 23), (1, 0, 0), 2.6, 30), tru((pl[0], 0, 55), (0, 0, 1), 2.6, 20)),
        "truc": gop(tru((0, 0, -20), (0, 0, 1), 5, 50), cam(vx, 0, 6), cam(vy, 10, 16), cam(vz, 20, 26)),
        "ban_x": bot(gop(tru((rx, 0, -1), (0, 0, 1), RL, 8), tru((rx, 0, 3), (1, 0, 0), 2.5, 66), hop(bx - 5, -5, 0, bx + 5, by + 25, 6), hop(bx - 5, by + 13, 0, bx + 5, by + 23, 20)), tru((bx, by, 13), (0, 1, 0), 2.6, 40)),
        "day_y": gop(tru((0, ry, 9), (0, 0, 1), RL, 8), tru((0, ry, 13), (0, 1, 0), 2.5, 58), hop(-5, my - 4, 10, bx + 20, my, 16)),
        "ban_y": bot(gop(tru((bx, by, 9), (0, 0, 1), 3, 8), tru((bx, by, 13), (0, 1, 0), 2.5, 45), hop(bx - 5, by + 43, 0, bx + 5, by + 53, 20)), tru((bx, by + 48, -5), (0, 0, 1), 2.6, 30)),
        "but": tru((bx, by + 48, -30), (0, 0, 1), 2.5, 116),
        "nem": None,
        "nang": gop(tru((pl[0], -5, pl[2]), (0, 1, 0), lan, 10), tru(pl, (0, 0, 1), 2.5, 56), hop(pl[0] - 5, -8, 86, bx + 25, by + 68, 90)),
    }
    p = BRepBuilderAPI_MakePolygon()
    for x, z in ((cx - 15, 5), (cx + 15, 5), (cx + 15, cz + 15), (cx - 15, cz - 15)):
        p.Add(gp_Pnt(x, -6, z))
    p.Close()
    khoi["nem"] = gop(BRepPrimAPI_MakePrism(BRepBuilderAPI_MakeFace(p.Wire()).Face(), gp_Vec(0, 12, 0)).Shape(), tru((-rz, 0, 19), (0, 0, 1), RL, 8), tru((-rz, 0, 23), (-1, 0, 0), 2.5, 60))
    # Gốc giấy đặt sao cho lúc 0° đầu bút đứng đúng tọa độ của đề.
    a = ds[0]["a"]
    giay = (bx - a[0], by + 48 - a[1], -30 - a[2])
    khoi["giay"] = hop(giay[0] - 15, giay[1] - 12, -38, giay[0] + 15, giay[1] + 12, giay[2])
    b = lambda on, goc, w, x: {"on": on, "goc": goc, "truc": w, "x": x}
    z, X, Y, D = (0, 0, 1), (1, 0, 0), (0, 1, 0), (-Q, 0, Q)
    if sai == "thieu-hinh":  # con đẩy Y không còn thanh trượt trong khung
        khoi["day_y"] = gop(tru((0, ry, 9), (0, 0, 1), RL, 8), hop(-5, ry, 10, 5, my, 16), hop(-5, my - 4, 10, bx + 20, my, 16))
    khop = {
        "o_truc": ("revolute", b("khung", (0, 0, 0), z, X), b("truc", (0, 0, 0), z, X)),
        "dan_x": ("prismatic", b("khung", (0, 0, 3), X, Y), b("ban_x", (0, 0, 3), X, Y)),
        "dan_day_y": ("prismatic", b("khung", (0, 0, 13), Y, z), b("day_y", (0, 0, 13), Y, z)),
        "dan_y": ("prismatic", b("ban_x", (bx, 0, 13), Y, z), b("ban_y", (bx, 0, 13), Y, z)),
        "dan_but": ("prismatic", b("ban_y", (bx, by + 48, 0), z, X), b("but", (bx, by + 48, 0), z, X)),
        "dan_nem": ("prismatic", b("khung", (0, 0, 23), X, Y), b("nem", (0, 0, 23), X, Y)),
        "dan_nang": ("prismatic", b("khung", (pl[0], 0, 0), z, X), b("nang", (pl[0], 0, 0), z, X)),
        "cam_x": ("cam_roller", b("truc", (0, 0, 3), z, X), b("ban_x", (rx, 0, 3), z, X)),
        "cam_y": ("cam_roller", b("truc", (0, 0, 13), z, X), b("day_y", (0, ry, 13), z, X)),
        "cam_z": ("cam_roller", b("truc", (0, 0, 23), z, X), b("nem", (-rz, 0, 23), z, X)),
        "mat_y": ("point_on_plane", b("ban_y", (bx, by, 13), Y, z), b("day_y", (0, by, 13), Y, z)),
        "mat_nem": ("point_on_plane", b("nang", pl, D, Y), b("nem", pl, D, Y)),
        "mat_nang": ("point_on_plane", b("but", (bx, by + 48, 86), z, X), b("nang", (0, 0, 86), z, X)),
        "dan_giay": ("fixed", b("khung", (0, 0, 0), z, X), b("giay", (0, 0, 0), z, X)),
    }
    if sai == "thieu-khop":
        del khop["mat_y"]
    return khoi, khop, giay, (bx, by + 48, -30)


def dat_rieng(i, giay=None):
    """Mỗi chi tiết có hệ tệp riêng, xoay và dời khác nhau, để bắt nhầm hàng cột và nhầm chiều."""
    if giay:
        return lg.doi(*giay)
    r = lg.quay(((1, 2, 3), (0, 1, 1), (3, -1, 2), (1, 0, 0))[i % 4], (0, 90, 37, 180, 211, 15, 120)[i % 7])
    return tuple((*r[k][:3], float((7 * i, -3 * i, 2 * i)[k])) for k in range(3))


def viet(thu_muc, de, sai=None):
    """Ghi part_*.step và noi.json. Trả {tên: ma trận đặt}."""
    from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform
    from OCP.STEPControl import STEPControl_AsIs, STEPControl_Writer
    from OCP.gp import gp_Trsf, gp_Pnt
    import mau

    thu_muc = Path(thu_muc)
    thu_muc.mkdir(parents=True, exist_ok=True)
    khoi, khop, giay, dau = hinh_may(de, sai)
    dat = {t: dat_rieng(i, giay if t == "giay" else None) for i, t in enumerate(khoi)}
    ve = {t: lg.nghich(m) for t, m in dat.items()}
    for t, s in khoi.items():
        s = BRepBuilderAPI_Transform(s, mau.dat(ve[t]), True).Shape()
        if sai == "sai-don-vi" and t == "truc":
            n = gp_Trsf()
            n.SetScale(gp_Pnt(0, 0, 0), 1 / 25.4)
            s = BRepBuilderAPI_Transform(s, n, True).Shape()
        w = STEPControl_Writer()
        w.Transfer(s, STEPControl_AsIs)
        w.Write(str(thu_muc / f"part_{t}.step"))
    xoay = lambda m, v: [sum(m[i][j] * v[j] for j in range(3)) for i in range(3)]
    ben = lambda b: {"on": b["on"], "goc": list(lg.di(ve[b["on"]], b["goc"])), "truc": xoay(ve[b["on"]], b["truc"]), "x": xoay(ve[b["on"]], b["x"])}
    noi = {
        "khung": ["khung"], "dan": "o_truc", "vat": {t: {"tep": f"part_{t}.step", "dat": [list(h) for h in m]} for t, m in dat.items()},
        "khop": {t: {"loai": k[0], "ben": [ben(k[1]), ben(k[2])], **({"r": RL} if k[0] == "cam_roller" else {})} for t, k in khop.items()},
        "dau": {"on": "but", "diem": list(lg.di(ve["but"], dau)), "trong": "giay"},
    }
    (thu_muc / "noi.json").write_text(json.dumps(noi, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return dat


def viet_cum(path, thu_muc, cho):
    """STEP cả cụm với từng khối ở chỗ đã cho."""
    import mau
    import tai_lap

    noi = json.loads((Path(thu_muc) / "noi.json").read_text(encoding="utf-8"))
    mau.viet_cum(path, [(t, f"goc-{t}", tai_lap.ChiTiet(Path(thu_muc) / v["tep"]).khoi.shape, cho[t]) for t, v in noi["vat"].items()])


if __name__ == "__main__":
    viet(sys.argv[1], de_bai.CHUAN, sys.argv[2] if len(sys.argv) > 2 else None)
