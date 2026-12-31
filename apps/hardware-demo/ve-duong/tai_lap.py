# SPDX-License-Identifier: MIT
"""Tính lại đường của đầu công tác chỉ từ hình trong STEP, danh sách khớp và góc trục. Cần Open CASCADE.

    python -I tai_lap.py NOI.json THU_MUC_STEP GOC.csv --ra DUONG.csv --ghi BAO.json

Không nhận đường mục tiêu, bảng tọa độ hay tư thế nào. Vách cam lấy từ mặt cắt của chính khối cam, bán
kính con lăn đo trên mặt trụ của con lăn. Mã thoát: 0 tính xong và cả chuỗi truyền động có hình thật,
3 tính xong nhưng có khớp không thấy hình (chuỗi chưa xác nhận), 2 không tính được.

NOI.json: {"khung": [tên], "vat": {tên: {"tep", "dat": ba hàng [R | T] lúc 0°}},
  "khop": {tên: {"loai", "ben": [mặt, mặt], "r"?}}, "dan": tên khớp quay, "dau": {"on", "diem", "trong"}}
  mặt = {"on", "goc", "truc", "x"}, trong hệ của tệp chi tiết. Thứ tự hai mặt: đứng yên rồi tới động;
  cam rồi tới con lăn; điểm rồi tới mặt phẳng; chốt rồi tới rãnh.
"""

import argparse
import csv
import hashlib
import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / "cham-hinh"), str(HERE.parent / "dong-hoc")]
from loi_giai import nghich  # noqa: E402

DAY = 1e-6  # mm, chỗ võng cho phép giữa cung thật và dây thay nó
DU = 1e-9  # mm, phần dư khi giải
KHE = 0.5  # mm, khe danh nghĩa lớn nhất để hai mặt còn gọi là dẫn hướng cho nhau
CAY = ("revolute", "prismatic", "fixed")
VONG = ("cam_roller", "point_on_plane", "pin_in_slot")


def nhan(a, b):
    """Phép đặt b rồi tới a. Viết bung ra vì nó chạy hàng trăm nghìn lần."""
    (b00, b01, b02, b03), (b10, b11, b12, b13), (b20, b21, b22, b23) = b
    return tuple([(x * b00 + y * b10 + z * b20, x * b01 + y * b11 + z * b21, x * b02 + y * b12 + z * b22, x * b03 + y * b13 + z * b23 + t) for x, y, z, t in a])


def di(m, p):
    a, b, c = p
    return tuple([x * a + y * b + z * c + t for x, y, z, t in m])


class KhongTinhDuoc(Exception):
    """Thiếu dữ liệu, hình không đọc được hoặc cơ cấu không giải được."""


def _tich(a, b):
    return sum(x * y for x, y in zip(a, b))


def _huu(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _tru(a, b):
    return tuple(x - y for x, y in zip(a, b))


def _huong(m, v):
    return tuple(_tich(m[i][:3], v) for i in range(3))


def _don_vi(v, ten):
    n = math.hypot(*v)
    if not n > 1e-9:
        raise KhongTinhDuoc(f"{ten}: hướng bằng không")
    return tuple(c / n for c in v)


def he(mat, ten):
    """Hệ của một mặt khớp trong hệ của tệp chi tiết: gốc, x, y, trục."""
    try:
        o, z, x = (tuple(float(c) for c in mat[k]) for k in ("goc", "truc", "x"))
    except (KeyError, TypeError, ValueError):
        raise KhongTinhDuoc(f"{ten}: mặt khớp thiếu goc, truc hoặc x") from None
    z = _don_vi(z, ten)
    x = _don_vi(tuple(c - _tich(x, z) * w for c, w in zip(x, z)), ten)
    y = _huu(z, x)
    return tuple((x[i], y[i], z[i], o[i]) for i in range(3))


# ------------------------------------------------------------------ hình thật của từng chi tiết


class ChiTiet:
    def __init__(self, path):
        import doc_step

        try:
            t = doc_step.doc(path)
        except doc_step.KhongDocDuoc as e:
            raise KhongTinhDuoc(str(e)) from None
        if len(t["khoi"]) != 1:
            raise KhongTinhDuoc(f"{path.name}: có {len(t['khoi'])} khối, phải đúng một")
        self.giu, self.khoi = t, t["khoi"][0]
        if not self.khoi.hop_le:
            raise KhongTinhDuoc(f"{path.name}: khối không hợp lệ")
        self._tru = self._phang = None

    @property
    def tru(self):
        self._tru = self._tru or self.khoi.tru()
        return self._tru

    @property
    def phang(self):
        """[(điểm, pháp tuyến hướng ra ngoài vật liệu)]"""
        if self._phang is None:
            import doc_step
            from OCP.BRepAdaptor import BRepAdaptor_Surface
            from OCP.GeomAbs import GeomAbs_Plane
            from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED
            from OCP.TopoDS import TopoDS

            self._phang = []
            for f in doc_step._tung(self.khoi.shape, TopAbs_FACE):
                face = TopoDS.Face(f)
                s = BRepAdaptor_Surface(face)
                if s.GetType() == GeomAbs_Plane:
                    p = s.Plane()
                    n = p.Axis().Direction().Coord()
                    dao = (face.Orientation() == TopAbs_REVERSED) == p.Position().Direct()
                    self._phang.append((p.Location().Coord(), tuple(-c for c in n) if dao else n))
        return self._phang

    def tru_quanh(self, h):
        """Các mặt trụ đồng trục với trục z của hệ h: [(r, là lỗ, từ, đến)], độ cao tính trong h."""
        ve, ra = nghich(h), []
        for c in self.tru:
            hai = [di(ve, [p + s * w for p, w in zip(c["chan"], c["huong"])]) for s in (c["tu"], c["den"])]
            if all(math.hypot(p[0], p[1]) < 1e-5 for p in hai):
                ra.append((c["r"], c["lo"], *sorted(p[2] for p in hai)))
        return ra

    def xa(self, p):
        from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeVertex
        from OCP.BRepExtrema import BRepExtrema_DistShapeShape
        from OCP.gp import gp_Pnt

        return BRepExtrema_DistShapeShape(self.khoi.shape, BRepBuilderAPI_MakeVertex(gp_Pnt(*p)).Vertex()).Value()

    def vach(self, h, cao=0.0):
        """Đường bao ngoài của mặt cắt vuông góc trục h ở độ cao `cao`, thành dây khép kín trong hệ h."""
        from OCP.BRepAdaptor import BRepAdaptor_Curve
        from OCP.BRepAlgoAPI import BRepAlgoAPI_Section
        from OCP.collections import HSequence_TopoDS_Shape
        from OCP.gp import gp_Dir, gp_Pln, gp_Pnt
        from OCP.ShapeAnalysis import ShapeAnalysis_FreeBounds
        from OCP.TopAbs import TopAbs_EDGE
        from OCP.TopoDS import TopoDS
        import doc_step

        z = tuple(h[i][2] for i in range(3))
        cat = BRepAlgoAPI_Section(self.khoi.shape, gp_Pln(gp_Pnt(*di(h, (0, 0, cao))), gp_Dir(*z)), False)
        cat.Approximation(False)
        cat.Build()
        canh, ra = HSequence_TopoDS_Shape(), HSequence_TopoDS_Shape()
        for e in doc_step._tung(cat.Shape(), TopAbs_EDGE):
            canh.Append(e)
        if not canh.Length():
            return None
        ShapeAnalysis_FreeBounds.ConnectEdgesToWires_s(canh, 1e-5, False, ra)
        ve, vong = nghich(h), []
        for i in range(ra.Length()):
            cung = [BRepAdaptor_Curve(TopoDS.Edge(e)) for e in doc_step._tung(ra.Value(i + 1), TopAbs_EDGE)]
            vong.append(_noi([_day(lambda t, c=c: di(ve, c.Value(t).Coord())[:2], c.FirstParameter(), c.LastParameter()) for c in cung]))
        ngoai = [v for v in vong if v and _trong((0.0, 0.0), v[0])]
        return max(ngoai, key=lambda v: abs(_dien_tich(v[0])), default=None)


def _day(f, a, b):
    """Dây thay cho một cung: chia đôi tới khi chỗ giữa lệch không quá DAY. Trả (điểm, lệch lớn nhất đo được)."""
    n = 24
    ts = [a + (b - a) * i / n for i in range(n + 1)]
    ps, ra, xau = [f(t) for t in ts], [], 0.0

    def chia(t0, p0, t1, p1, sau):
        nonlocal xau
        tm = (t0 + t1) / 2
        pm = f(tm)
        lech = _toi_doan(pm, p0, p1)[0]
        if lech > DAY and sau < 16:
            chia(t0, p0, tm, pm, sau + 1)
            chia(tm, pm, t1, p1, sau + 1)
        else:
            xau = max(xau, lech)
            ra.append(p1)

    ra.append(ps[0])
    for i in range(n):
        chia(ts[i], ps[i], ts[i + 1], ps[i + 1], 0)
    return ra, xau


def _noi(day):
    """Nối các dây thành một vòng khép kín. Trả (điểm không lặp, võng lớn nhất) hoặc None nếu hở."""
    xau = max(d[1] for d in day)
    con = [d[0] for d in day]
    ra = con.pop(0)
    while con:
        for i, d in enumerate(con):
            if math.dist(ra[-1], d[0]) < 1e-5 or math.dist(ra[-1], d[-1]) < 1e-5:
                ra += (d if math.dist(ra[-1], d[0]) < 1e-5 else d[::-1])[1:]
                con.pop(i)
                break
        else:
            return None
    return (ra[:-1], xau) if math.dist(ra[0], ra[-1]) < 1e-5 else None


def _dien_tich(ps):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ps, ps[1:] + ps[:1])) / 2


def _trong(p, ps):
    trong = False
    for a, b in zip(ps, ps[1:] + ps[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
            trong = not trong
    return trong


def _toi_doan(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    l = dx * dx + dy * dy
    t = 0.0 if l == 0 else max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l))
    q = (a[0] + t * dx, a[1] + t * dy)
    return math.hypot(p[0] - q[0], p[1] - q[1]), q


class Vach:
    """Vách ngoài của cam. `cach` trả khoảng cách có dấu tới chỗ gần nhất trên CẢ vòng, và hướng ra khỏi vách."""

    NHOM = 48

    def __init__(self, ps, vong):
        self.ps, self.vong = ps, vong
        n, self.nhom = len(ps), []
        for i in range(0, n, self.NHOM):
            ds = [ps[(i + k) % n] for k in range(min(self.NHOM, n - i) + 1)]
            c = (sum(p[0] for p in ds) / len(ds), sum(p[1] for p in ds) / len(ds))
            self.nhom.append((c, max(math.dist(c, p) for p in ds), ds, min(p[1] for p in ds), max(p[1] for p in ds)))

    def _trong(self, x, y):
        trong = False
        for _, _, ds, thap, cao in self.nhom:
            if thap <= y <= cao:
                for a, b in zip(ds, ds[1:]):
                    if (a[1] > y) != (b[1] > y) and x < a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
                        trong = not trong
        return trong

    def cach(self, p):
        x, y = p
        xa = sorted((math.hypot(x - c[0], y - c[1]) - r, i) for i, (c, r, *_) in enumerate(self.nhom))
        gan, q = math.inf, None
        for duoi, i in xa:
            if duoi >= gan:
                break
            ds = self.nhom[i][2]
            for a, b in zip(ds, ds[1:]):
                d, k = _toi_doan(p, a, b)
                if d < gan:
                    gan, q = d, k
        dau = -1.0 if self._trong(x, y) else 1.0
        n = (0.0, 0.0) if gan == 0 else (dau * (x - q[0]) / gan, dau * (y - q[1]) / gan)
        return dau * gan, n


# ------------------------------------------------------------------ giải


def _qr(a, b):
    """Bình phương tối thiểu của a·x = b bằng Householder. Trả (x, hạng)."""
    m, n = len(a), len(a[0])
    a, b = [list(h) for h in a], list(b)
    lon = max((abs(v) for h in a for v in h), default=0.0) or 1.0
    if m < n:
        return None, m
    for k in range(n):
        s = math.sqrt(sum(a[i][k] ** 2 for i in range(k, m)))
        if s < 1e-8 * lon:
            return None, k
        s = -s if a[k][k] > 0 else s
        v = [a[i][k] for i in range(k, m)]
        v[0] -= s
        vv = sum(c * c for c in v)
        if vv:
            for j in range(k, n):
                t = 2 * sum(v[i - k] * a[i][j] for i in range(k, m)) / vv
                for i in range(k, m):
                    a[i][j] -= t * v[i - k]
            t = 2 * sum(v[i - k] * b[i] for i in range(k, m)) / vv
            for i in range(k, m):
                b[i] -= t * v[i - k]
    x = [0.0] * n
    for k in reversed(range(n)):
        x[k] = (b[k] - sum(a[k][j] * x[j] for j in range(k + 1, n))) / a[k][k]
    return x, n


class CoCau:
    def __init__(self, noi, thu_muc):
        self.noi = noi
        self.tep, self.hinh = {}, {}
        for ten, v in noi["vat"].items():
            path = Path(thu_muc) / v["tep"]
            if Path(v["tep"]).name != v["tep"] or not path.is_file():
                raise KhongTinhDuoc(f"không có tệp {v['tep']} của {ten}")
            self.tep[v["tep"]] = hashlib.sha256(path.read_bytes()).hexdigest()
            self.hinh[ten] = ChiTiet(path)
        self.dat = {ten: tuple(tuple(map(float, h)) for h in v["dat"]) for ten, v in noi["vat"].items()}
        self.khop = {}
        for ten, k in noi["khop"].items():
            if k["loai"] not in CAY + VONG:
                raise KhongTinhDuoc(f"khớp {ten}: chưa biết loại {k['loai']}")
            for b in k["ben"]:
                if b.get("on") not in self.hinh:
                    raise KhongTinhDuoc(f"khớp {ten}: không có chi tiết {b.get('on')}")
            self.khop[ten] = (k["loai"], [b["on"] for b in k["ben"]], [he(b, f"khớp {ten}") for b in k["ben"]], k)
        if self.khop.get(noi["dan"], ("",))[0] != "revolute":
            raise KhongTinhDuoc("khớp dẫn phải là một khớp quay")
        self._cay()
        self._cam()

    def _cay(self):
        """Cây khớp từ khung. Khớp dẫn đi trước, để góc trục không bao giờ thành ẩn."""
        toi, self.nhanh, dung = set(self.noi["khung"]), [], set()
        thu_tu = sorted((t for t, k in self.khop.items() if k[0] in CAY), key=lambda t: t != self.noi["dan"])
        doi = True
        while doi:
            doi = False
            for t in thu_tu:
                _, (a, b), _, _ = self.khop[t]
                if t not in dung and (a in toi) != (b in toi):
                    self.nhanh.append((t, a in toi))
                    toi |= {a, b}
                    dung.add(t)
                    doi = True
        roi = set(self.hinh) - toi
        if roi:
            raise KhongTinhDuoc(f"không có khớp nào nối {', '.join(sorted(roi))} với khung")
        if self.noi["dan"] not in dung:
            raise KhongTinhDuoc("trục dẫn không nối tới khung")
        self.dong = [t for t in self.khop if t not in dung]
        self.an = [t for t, _ in self.nhanh if self.khop[t][0] != "fixed" and t != self.noi["dan"]]
        # Góc và hành trình lúc đặt: chỗ bắt đầu giải.
        self.dau = []
        for t in self.an:
            loai, (a, b), (ha, hb), _ = self.khop[t]
            m = nhan(nghich(nhan(self.dat[a], ha)), nhan(self.dat[b], hb))
            self.dau.append(math.atan2(m[1][0], m[0][0]) if loai == "revolute" else m[2][3])

    def _cam(self):
        self.vach, self.con_lan, self.vach_noi = {}, {}, {}
        for t, (loai, (a, b), (ha, hb), k) in self.khop.items():
            if loai != "cam_roller":
                continue
            v = self.hinh[a].vach(ha)
            if v is None:
                raise KhongTinhDuoc(f"khớp {t}: không cắt được vách cam của {a} quanh trục ở độ cao đã khai")
            self.vach[t] = Vach(*v)
            tru = [c for c in self.hinh[b].tru_quanh(hb) if not c[1] and c[2] <= 1e-6 and c[3] >= -1e-6]
            if not tru:
                raise KhongTinhDuoc(f"khớp {t}: không thấy mặt trụ con lăn nào quanh trục của {b}")
            self.con_lan[t] = max(tru)
            # Vách phải thẳng đứng, nếu không một mặt cắt không nói thay cho cả bề dày.
            lech = []
            for cao in (-0.25, 0.25):
                w = self.hinh[a].vach(ha, cao)
                if w:
                    kia = Vach(*w)
                    lech.append(max(abs(kia.cach(p)[0]) for p in v[0][:: max(1, len(v[0]) // 300)]))
            self.vach_noi[t] = {"cam": a, "con_lan": b, "so_doan": len(v[0]), "vong_mm": v[1], "ban_kinh_do_mm": self.con_lan[t][0], "ban_kinh_khai_mm": k.get("r"), "vach_nghieng_mm": min(lech) if lech else None}

    def cho(self, goc, q):
        """Chỗ đứng của mọi chi tiết."""
        ra = {t: self.dat[t] for t in self.noi["khung"]}
        an = dict(zip(self.an, q))
        an[self.noi["dan"]] = math.radians(goc)
        for t, xuoi in self.nhanh:
            loai, (a, b), (ha, hb), _ = self.khop[t]
            v = an.get(t, 0.0)
            if loai == "revolute":
                c, s = math.cos(v), math.sin(v)
                m = ((c, -s, 0.0, 0.0), (s, c, 0.0, 0.0), (0.0, 0.0, 1.0, 0.0))
            else:
                m = ((1.0, 0.0, 0.0, 0.0), (0.0, 1.0, 0.0, 0.0), (0.0, 0.0, 1.0, v if loai == "prismatic" else 0.0))
            if loai == "fixed":
                m = nhan(nhan(nghich(self.dat[a]), self.dat[b]), ((1.0, 0, 0, 0), (0, 1.0, 0, 0), (0, 0, 1.0, 0)))
                ra[b if xuoi else a] = nhan(ra[a], m) if xuoi else nhan(ra[b], nghich(m))
            elif xuoi:
                ra[b] = nhan(nhan(nhan(ra[a], ha), m), nghich(hb))
            else:
                ra[a] = nhan(nhan(nhan(ra[b], hb), nghich(m)), nghich(ha))
        return ra

    def _hieu(self, cho):
        """Từng điều kiện khép kín trước khi hỏi vách cam: số thực, hoặc (tên khớp cam, tâm con lăn trong hệ cam)."""
        ra = []
        for t in self.dong:
            loai, (a, b), (ha, hb), _ = self.khop[t]
            ma, mb = nhan(cho[a], ha), nhan(cho[b], hb)
            m = nhan(nghich(ma), mb)
            if loai == "cam_roller":
                if abs(abs(m[2][2]) - 1) > 1e-9:
                    raise KhongTinhDuoc(f"khớp {t}: trục cam và trục con lăn không song song")
                _, _, tu, den = self.con_lan[t]
                h = sorted((m[2][3] + m[2][2] * tu, m[2][3] + m[2][2] * den))
                if not h[0] - 1e-6 <= 0 <= h[1] + 1e-6:
                    raise KhongTinhDuoc(f"khớp {t}: con lăn không đứng ngang vách cam")
                ra.append((t, (m[0][3], m[1][3])))
            elif loai == "point_on_plane":
                ra.append(nghich(m)[2][3])
            elif loai == "pin_in_slot":
                ra.append(nghich(m)[1][3])
            else:
                ra += [m[0][2], m[1][2], m[0][3], m[1][3]]
                if loai != "prismatic":
                    ra.append(m[2][3])
                if loai != "revolute":
                    ra.append(m[1][0])
        return ra

    def _du(self, hieu):
        ra, phap = [], []
        for h in hieu:
            if isinstance(h, tuple):
                d, n = self.vach[h[0]].cach(h[1])
                ra.append(d - self.con_lan[h[0]][0])
                phap.append(n)
            else:
                ra.append(h)
                phap.append(None)
        return ra, phap

    def _jac(self, goc, q, hieu, phap):
        cot = []
        for j in range(len(q)):
            e = 1e-5
            hai = [self._hieu(self.cho(goc, [v + (dau * e if i == j else 0) for i, v in enumerate(q)])) for dau in (1, -1)]
            cot.append([(n[0] * (x[1][0] - y[1][0]) + n[1] * (x[1][1] - y[1][1])) / (2 * e) if n else (x - y) / (2 * e) for x, y, n in zip(*hai, phap)])
        return [list(h) for h in zip(*cot)]

    def _ho(self, goc, con):
        return KhongTinhDuoc(f"còn {con} chuyển động tự do ở {goc}°: chuỗi truyền động không khép, trục không quyết định được đầu công tác")

    def giai(self, goc, q, jac=None):
        """(ẩn, ma trận đạo hàm dùng lại được, phần dư)."""
        if not self.an:
            return q, None, 0.0
        truoc = math.inf
        for lan in range(60):
            hieu = self._hieu(self.cho(goc, q))
            du, phap = self._du(hieu)
            xau = max(map(abs, du), default=0.0)
            if xau <= DU:
                return q, jac or self._jac(goc, q, hieu, phap), xau
            if jac is None or xau > truoc / 4:
                jac = self._jac(goc, q, hieu, phap)
            buoc, hang = _qr(jac, du)
            if buoc is None:
                raise self._ho(goc, len(q) - hang)
            to = max(map(abs, buoc))
            q = [v - b * min(1.0, 2.0 / to) for v, b in zip(q, buoc)]
            truoc = xau
        raise KhongTinhDuoc(f"không giải được ở {goc}°, còn hở {xau:.3g}")

    def dau_cong_tac(self, cho):
        d = self.noi["dau"]
        return di(nghich(cho[d["trong"]]), di(cho[d["on"]], d["diem"]))

    def nhay(self, goc, q):
        """Đầu công tác xê dịch bao nhiêu mm khi vách của từng cam sai 1 mm. Không khép thì báo, kể cả khi phần dư đã bằng 0."""
        if not self.an:
            return {}
        hieu = self._hieu(self.cho(goc, q))
        du, phap = self._du(hieu)
        jac = self._jac(goc, q, hieu, phap)
        _, hang = _qr(jac, du) if jac else (None, 0)
        if hang < len(q):
            raise self._ho(goc, len(q) - hang)
        p0, ra = self.dau_cong_tac(self.cho(goc, q)), {}
        for i, h in enumerate(hieu):
            if isinstance(h, tuple):
                b, _ = _qr(jac, [1e-3 * (k == i) for k in range(len(hieu))])
                ra[h[0]] = math.dist(p0, self.dau_cong_tac(self.cho(goc, [v + c for v, c in zip(q, b)]))) / 1e-3
        return ra

    # -------------------------------------------------------------- khớp có hình thật không

    def soi_khop(self):
        """Mỗi khớp: đã thấy hình nào đỡ nó, hoặc thiếu gì. Đo ở chỗ đứng lúc đặt."""
        return {t: {"loai": k[0], "thay": s, "du": bool(s)} for t, k in self.khop.items() for s in [getattr(self, "_soi_" + k[0])(t)]}

    def _soi_revolute(self, t):
        _, (a, b), (ha, hb), _ = self.khop[t]
        ma, mb = nhan(self.dat[a], ha), nhan(self.dat[b], hb)
        doi = nhan(nghich(self.dat[b]), ma)  # cùng một trục, nhìn từ hệ của b
        for r, lo, z0, z1 in self.hinh[a].tru_quanh(ha):
            for s, lo2, y0, y1 in self.hinh[b].tru_quanh(doi):
                if lo != lo2 and 0 <= (r - s if lo else s - r) <= KHE and min(z1, y1) - max(z0, y0) > 0.5:
                    return f"cổ trục {min(r, s) * 2:g} trong lỗ {max(r, s) * 2:g} mm"
        return None

    def _soi_prismatic(self, t):
        _, (a, b), (ha, _), _ = self.khop[t]
        w = _huong(nhan(self.dat[a], ha), (0, 0, 1))
        phap = []
        for pa, na in self.hinh[a].phang:
            pa, na = di(self.dat[a], pa), _huong(self.dat[a], na)
            if abs(_tich(na, w)) > 1e-6:
                continue
            for pb, nb in self.hinh[b].phang:
                nb = _huong(self.dat[b], nb)
                if _tich(na, nb) < -1 + 1e-9 and -1e-6 <= _tich(_tru(di(self.dat[b], pb), pa), na) <= KHE and all(math.hypot(*_huu(na, n)) > 0.1 for n in phap):
                    phap.append(na)
        if len(phap) >= 2:
            return "hai cặp mặt phẳng dẫn hướng"
        for c in self.hinh[a].tru:
            if abs(abs(_tich(_huong(self.dat[a], c["huong"]), w)) - 1) > 1e-9:
                continue
            for d in self.hinh[b].tru:
                chan = _tru(di(self.dat[b], d["chan"]), di(self.dat[a], c["chan"]))
                if c["lo"] != d["lo"] and abs(abs(_tich(_huong(self.dat[b], d["huong"]), w)) - 1) < 1e-9 and math.hypot(*_huu(chan, w)) < 1e-5 and 0 <= (c["r"] - d["r"]) * (1 if c["lo"] else -1) <= KHE:
                    return f"trục trượt {min(c['r'], d['r']) * 2:g} trong lỗ {max(c['r'], d['r']) * 2:g} mm"
        return None

    def _soi_fixed(self, t):
        import doc_step

        _, (a, b), _, _ = self.khop[t]
        from OCP.TopLoc import TopLoc_Location
        from OCP.gp import gp_Trsf

        hinh = []
        for v in (a, b):
            g = gp_Trsf()
            g.SetValues(*(c for h in self.dat[v] for c in h))
            k = self.hinh[v].khoi
            hinh.append(doc_step.Khoi(k.shape.Moved(TopLoc_Location(g)), v, v, None))
        xa = doc_step.cach(*hinh)
        return "hai khối áp vào nhau" if xa <= 0.01 else None

    def _soi_cam_roller(self, t):
        v = self.vach_noi[t]
        if v["vach_nghieng_mm"] is None or v["vach_nghieng_mm"] > 1e-4:
            return None
        khai = v["ban_kinh_khai_mm"]
        if khai is not None and abs(khai - v["ban_kinh_do_mm"]) > 1e-4:
            return None
        return f"vách cam {v['so_doan']} đoạn, con lăn bán kính {v['ban_kinh_do_mm']:g} mm"

    def _soi_point_on_plane(self, t):
        _, (a, b), (ha, hb), _ = self.khop[t]
        ma, mb = nhan(self.dat[a], ha), nhan(self.dat[b], hb)
        p, n = di(ma, (0, 0, 0)), _huong(mb, (0, 0, 1))
        for q, m in self.hinh[b].phang:
            m = _huong(self.dat[b], m)
            if abs(abs(_tich(m, n)) - 1) > 1e-9:
                continue
            xa = _tich(_tru(p, di(self.dat[b], q)), m)  # điểm cao bao nhiêu trên mặt, phía ngoài vật liệu
            if abs(xa) <= 1e-4 and self.hinh[a].xa(di(nghich(self.dat[a]), p)) <= 0.01:
                return "điểm nằm trên mặt phẳng"
            for c in self.hinh[a].tru:
                w, chan = _huong(self.dat[a], c["huong"]), di(self.dat[a], c["chan"])
                if not c["lo"] and abs(_tich(w, m)) < 1e-9 and abs(c["r"] - xa) <= 1e-4 and math.hypot(*_huu(_tru(p, chan), w)) < 1e-4:
                    return f"con lăn bán kính {c['r']:g} mm trên mặt phẳng"
        return None

    def _soi_pin_in_slot(self, t):
        _, (a, b), (ha, hb), _ = self.khop[t]
        w = _huong(nhan(self.dat[b], hb), (0, 1, 0))
        p = di(nhan(self.dat[a], ha), (0, 0, 0))
        chot = [r for r, lo, _, _ in self.hinh[a].tru_quanh(ha) if not lo]
        vach = [_tich(_tru(di(self.dat[b], q), p), w) for q, m in self.hinh[b].phang if abs(abs(_tich(_huong(self.dat[b], m), w)) - 1) < 1e-9]
        for r in chot:
            if any(0 <= v - r <= KHE for v in vach) and any(0 <= -v - r <= KHE for v in vach):
                return f"chốt {2 * r:g} mm giữa hai thành rãnh"
        return None


def chay(noi, thu_muc, goc):
    cc = CoCau(noi, thu_muc)
    q, jac, _ = cc.giai(0.0, cc.dau)
    cc.nhay(0.0, q)
    lai = cc.cho(0.0, q)
    lech_dat = max(math.dist(di(lai[t], p), di(cc.dat[t], p)) for t in cc.dat for p in ((0, 0, 0), (10, 0, 0), (0, 10, 0), (0, 0, 10)))
    ket, nhay, xau, cu, doc = {}, {}, 0.0, 0.0, [0.0] * len(q)

    def toi(g):
        """Đi tới góc g, đoán trước bằng đà của lần vừa rồi. Đoán sai chỉ tốn thêm vòng lặp, phần dư vẫn phải đạt."""
        nonlocal q, jac, cu, doc
        moi, jac, du = cc.giai(g, [v + k * (g - cu) for v, k in zip(q, doc)], jac)
        if g != cu:
            doc = [(m - v) / (g - cu) for m, v in zip(moi, q)]
        q, cu = moi, g
        return du

    for g in sorted(set(goc) | {float(x) for x in range(0, 361, 5)}):
        while g - cu > 1.0:
            toi(cu + 1.0)
        xau = max(xau, toi(g))
        cho = cc.cho(g, q)
        ket[g] = (cc.dau_cong_tac(cho), cho)
        if g % 5 == 0 and g < 360:
            for t, v in cc.nhay(g, q).items():
                nhay[t] = max(nhay.get(t, 0.0), v)
    khop = cc.soi_khop()
    d = noi["dau"]
    khop["dau_cong_tac"] = {"loai": "dau", "thay": None, "du": False}
    if cc.hinh[d["on"]].xa(d["diem"]) <= 0.01:
        khop["dau_cong_tac"] = {"loai": "dau", "thay": "điểm nằm trên khối của đầu công tác", "du": True}
    thieu = [t for t, k in khop.items() if not k["du"]]
    bao = {
        "schema": "hardware-studio.tai-lap-tu-step", "version": 1, "nguon": "STEP từng chi tiết, khớp và góc; không nhận mục tiêu, bảng tọa độ hay tư thế nào",
        "tep": cc.tep, "khop": khop, "chuoi_truyen_dong": {"dat": not thieu or None, "chua_thay_hinh": thieu},
        "cam": cc.vach_noi, "tu_the_dat_lech_mm": lech_dat, "phan_du_mm": xau,
        "sai_so_xap_xi": {"mm": sum(nhay[t] * (v["vong_mm"] + 1e-7) for t, v in cc.vach_noi.items()) + xau, "cach_tinh": "võng của dây thay vách cam cộng 1e-7 mm của phép cắt, nhân độ nhạy lớn nhất đo mỗi 5°"},
        "chua_xet": ["va chạm", "lực giữ con lăn trên vách cam và điểm trên mặt phẳng: coi như luôn áp", "độ rơ và dung sai", "khoảng giữa các góc đã tính"],
    }
    return ket, bao


def so_step(noi, thu_muc, cho, path):
    """So chỗ đứng đã tính với một STEP cả cụm ở đúng góc đó: từng đỉnh của chi tiết phải có ở trong khối cùng tên."""
    import doc_step

    co = {}
    for k in doc_step.doc(path)["khoi"] if isinstance(path, Path) else path["khoi"]:
        co.setdefault(k.name, []).append(k)
    ra = {}
    for t, v in noi["vat"].items():
        o, r = co.get(v.get("ten", t), []), ChiTiet(Path(thu_muc) / v["tep"]).khoi
        if len(o) != 1:
            ra[t] = {"lech_mm": None, "vi_sao": f"có {len(o)} khối mang tên này"}
            continue
        dinh = o[0].dinh
        xa = max(min(math.dist(di(cho[t], p), q) for q in dinh) for p in r.dinh)
        ra[t] = {"lech_mm": xa, "cung_the_tich": abs(o[0].the_tich - r.the_tich) <= 1e-6 * r.the_tich, "so_dinh": len(dinh)}
    return ra


def doc_goc(path):
    with open(path, encoding="utf-8", newline="") as f:
        hang = list(csv.reader(f))
    if not hang or hang[0][:1] != ["goc"] or len(hang) < 2:
        raise KhongTinhDuoc("bảng góc phải có tiêu đề goc")
    g = [float(h[0]) for h in hang[1:]]
    if not all(math.isfinite(x) and 0 <= x <= 3600 for x in g):
        raise KhongTinhDuoc("góc phải là số từ 0 tới 3600")
    return g


def main():
    a = argparse.ArgumentParser()
    a.add_argument("noi"), a.add_argument("step"), a.add_argument("goc")
    a.add_argument("--ra", required=True), a.add_argument("--ghi", required=True)
    a.add_argument("--so", action="append", default=[], metavar="GOC=TEP", help="STEP cả cụm ở một góc, để so chỗ đứng từng khối")
    a = a.parse_args()
    try:
        so = [(float(x.split("=", 1)[0]), Path(x.split("=", 1)[1])) for x in a.so]
        goc = doc_goc(a.goc)
        noi = json.loads(Path(a.noi).read_text(encoding="utf-8"))
        ket, bao = chay(noi, a.step, goc + [g for g, _ in so])
    except (KhongTinhDuoc, KeyError, ValueError, OSError) as e:
        Path(a.ghi).write_text(json.dumps({"schema": "hardware-studio.tai-lap-tu-step", "version": 1, "khong_tinh_duoc": f"{e}" if isinstance(e, KhongTinhDuoc) else f"{type(e).__name__}: {e}"}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"KHÔNG TÍNH ĐƯỢC: {e}", file=sys.stderr)
        return 2
    with open(a.ra, "w", encoding="utf-8", newline="\n") as f:
        f.write("goc,x,y,z\n")
        f.writelines(f"{g!r},{','.join(repr(c) for c in ket[g][0])}\n" for g in goc)
    # Đường đã ghi xong mới mở STEP cả cụm: chúng chỉ để đối chiếu, không góp vào phép tính.
    if so:
        bao["so_voi_step"] = [{"goc": g, "tep": p.name, "sha256": hashlib.sha256(p.read_bytes()).hexdigest(), "vat": so_step(noi, a.step, ket[g][1], p)} for g, p in so]
    bao["duong_sha256"] = hashlib.sha256(Path(a.ra).read_bytes()).hexdigest()
    Path(a.ghi).write_text(json.dumps(bao, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    thieu = bao["chuoi_truyen_dong"]["chua_thay_hinh"]
    print(f"{len(goc)} góc, sai số xấp xỉ không quá {bao['sai_so_xap_xi']['mm']:.2g} mm" + (f"; CHƯA THẤY HÌNH của {', '.join(thieu)}" if thieu else ""))
    return 3 if thieu else 0


if __name__ == "__main__":
    for x in (sys.stdout, sys.stderr):  # python -I bỏ qua PYTHONIOENCODING; Windows mặc định không có chữ Việt
        x.reconfigure(encoding="utf-8")
    sys.exit(main())
