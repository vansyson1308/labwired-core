# SPDX-License-Identifier: MIT
"""Đọc một tệp STEP bằng Open CASCADE và trả về số đo của từng khối.

Trình đọc này không chung mã với kernel của CAD3D và không đọc manifest, bảng số hay báo cáo nào.
Mọi độ dài là mm. Mỗi khối được đo ở đúng chỗ nó đứng trong tệp.
"""

import math
from itertools import combinations

from OCP.Bnd import Bnd_Box
from OCP.BRep import BRep_Tool
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.BRepAlgoAPI import BRepAlgoAPI_Common
from OCP.BRepBndLib import BRepBndLib
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepClass3d import BRepClass3d_SolidClassifier
from OCP.BRepExtrema import BRepExtrema_DistShapeShape
from OCP.BRepGProp import BRepGProp
from OCP.collections import Sequence_TCollection_AsciiString, Sequence_TDF_Label
from OCP.GeomAbs import GeomAbs_Cylinder, GeomAbs_Plane
from OCP.gp import gp_Pnt, gp_Trsf
from OCP.GProp import GProp_GProps
from OCP.IFSelect import IFSelect_RetDone
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.STEPControl import STEPControl_Reader
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDataStd import TDataStd_Name
from OCP.TDF import TDF_Label, TDF_Tool
from OCP.TCollection import TCollection_AsciiString
from OCP.TDocStd import TDocStd_Document
from OCP.TopAbs import TopAbs_FACE, TopAbs_IN, TopAbs_REVERSED, TopAbs_SOLID, TopAbs_VERTEX
from OCP.TopExp import TopExp_Explorer
from OCP.TopoDS import TopoDS
from OCP.XCAFDoc import XCAFDoc_DocumentTool, XCAFDoc_ShapeTool


class KhongDocDuoc(Exception):
    """Tệp không đọc được, hoặc không nói bằng mm."""


def _tung(shape, kind):
    e = TopExp_Explorer(shape, kind)
    while e.More():
        yield e.Current()
        e.Next()


def _ten(label):
    n = TDataStd_Name()
    return n.Get().ToExtString() if label.FindAttribute(TDataStd_Name.GetID_s(), n) else None


def _ma(label):
    s = TCollection_AsciiString()
    TDF_Tool.Entry_s(label, s)
    return s.ToCString()


def _don_vi(path):
    r = STEPControl_Reader()
    if r.ReadFile(str(path)) != IFSelect_RetDone:
        raise KhongDocDuoc(f"{path}: Open CASCADE không đọc được")
    dai, goc, khoi = (Sequence_TCollection_AsciiString() for _ in range(3))
    r.FileUnits(dai, goc, khoi)
    said = {dai.Value(i + 1).ToCString().lower() for i in range(dai.Length())}
    if said != {"millimetre"}:
        raise KhongDocDuoc(f"{path}: đơn vị dài là {sorted(said)}, không phải mm")


def _ma_tran(t):
    """Bốn cột nhân vào vectơ cột: hàng thứ i là [R(i,0..2), T(i)]."""
    return [[t.Value(i + 1, j + 1) for j in range(4)] for i in range(3)]


class Khoi:
    """Một khối đặc trong tệp: tên, nơi đứng, và cách hỏi số đo của nó."""

    def __init__(self, shape, name, definition, transform):
        self.shape, self.name, self.definition, self.transform = shape, name, definition, transform

    @property
    def hop_le(self):
        return BRepCheck_Analyzer(self.shape).IsValid()

    @property
    def the_tich(self):
        p = GProp_GProps()
        BRepGProp.VolumeProperties_s(self.shape, p, 1e-12, False, False)
        return p.Mass()

    @property
    def hop(self):
        b = Bnd_Box()
        b.SetGap(0.0)
        BRepBndLib.AddOptimal_s(self.shape, b, False, False)
        return [*b.CornerMin().Coord(), *b.CornerMax().Coord()]

    @property
    def dinh(self):
        """Mọi đỉnh, mỗi chỗ một lần."""
        out = []
        for v in _tung(self.shape, TopAbs_VERTEX):
            p = BRep_Tool.Pnt_s(TopoDS.Vertex(v)).Coord()
            if all(math.dist(p, q) > 1e-7 for q in out):
                out.append(p)
        return out

    @property
    def mat_tru(self):
        """Từng mặt trụ B-rep. Một lỗ vật lý có thể là một, hai hay nhiều mặt như vậy."""
        out = []
        for f in _tung(self.shape, TopAbs_FACE):
            face = TopoDS.Face(f)
            s = BRepAdaptor_Surface(face)
            if s.GetType() != GeomAbs_Cylinder:
                continue
            c = s.Cylinder()
            at, way = c.Axis().Location(), c.Axis().Direction()
            out.append({
                "tam": at.Coord(), "huong": way.Coord(), "r": c.Radius(),
                "dau": sorted((s.FirstVParameter(), s.LastVParameter())),
                "cung": s.LastUParameter() - s.FirstUParameter(),
                # Mặt nhìn ra xa trục trừ khi nó bị đảo, hoặc hệ trục của nó là hệ tay trái.
                "lo": (face.Orientation() == TopAbs_REVERSED) == c.Direct(),
            })
        return out

    @property
    def mat_khac(self):
        """Số mặt không phẳng cũng không trụ."""
        return sum(BRepAdaptor_Surface(TopoDS.Face(f)).GetType() not in (GeomAbs_Cylinder, GeomAbs_Plane) for f in _tung(self.shape, TopAbs_FACE))

    def chua(self, points):
        """Điểm nào nằm trong lòng khối."""
        c = BRepClass3d_SolidClassifier(self.shape)
        out = []
        for p in points:
            c.Perform(gp_Pnt(*p), 1e-7)
            out.append(c.State() == TopAbs_IN)
        return out

    def tru(self):
        """Gộp các mặt trụ cùng trục, cùng bán kính, cùng phía thành từng trụ vật lý."""
        groups = []
        for f in self.mat_tru:
            for g in groups:
                if g["lo"] == f["lo"] and abs(g["r"] - f["r"]) < 1e-7 and _cung_truc(g, f):
                    g["mat"].append(f)
                    break
            else:
                groups.append({k: f[k] for k in ("tam", "huong", "r", "lo")} | {"mat": [f]})
        out = []
        for g in groups:
            # Hai đầu tính theo hướng dương chung, để mặt vẽ ngược trục không làm sai.
            way = _duong(g["huong"])
            heights = []
            for f in g["mat"]:
                s = sum(a * b for a, b in zip(f["huong"], way))
                at = sum(a * b for a, b in zip(f["tam"], way))
                heights.append(tuple(sorted(at + s * v for v in f["dau"])))
            foot = [p - sum(a * b for a, b in zip(g["tam"], way)) * w for p, w in zip(g["tam"], way)]
            low, high = min(h[0] for h in heights), max(h[1] for h in heights)
            swept = sum(f["cung"] * (h[1] - h[0]) for f, h in zip(g["mat"], heights))
            out.append({"chan": foot, "huong": way, "r": g["r"], "lo": g["lo"], "tu": low, "den": high, "so_mat": len(g["mat"]),
                        "tron_vong": abs(swept - 2 * math.pi * (high - low)) < 1e-6 * max(1.0, high - low)})
        return out


def _duong(way):
    first = next(c for c in reversed(way) if abs(c) > 1e-9)
    return [c / math.copysign(1, first) for c in way]


def _cung_truc(a, b):
    if abs(abs(sum(x * y for x, y in zip(a["huong"], b["huong"]))) - 1) > 1e-9:
        return False
    d = [y - x for x, y in zip(a["tam"], b["tam"])]
    along = sum(x * y for x, y in zip(d, a["huong"]))
    return math.dist(d, [along * w for w in a["huong"]]) < 1e-7


def doc(path):
    """{"cau_truc": "assembly" | "da-khoi", "dinh_nghia": số, "khoi": [Khoi]}

    "assembly" chỉ khi tệp thật sự có cây lắp ráp mà Open CASCADE dựng lại được: chi tiết gốc nằm một
    chỗ và mỗi lần đặt chỉ tới nó. Tệp chỉ có nhiều khối cạnh nhau là "da-khoi".
    """
    _don_vi(path)
    document = TDocStd_Document(TCollection_ExtendedString("doc"))
    r = STEPCAFControl_Reader()
    r.SetNameMode(True)
    if r.ReadFile(str(path)) != IFSelect_RetDone or not r.Transfer(document):
        raise KhongDocDuoc(f"{path}: Open CASCADE không dựng lại được khối")
    tool = XCAFDoc_DocumentTool.ShapeTool_s(document.Main())
    free = Sequence_TDF_Label()
    tool.GetFreeShapes(free)
    out, kinds, tree = [], set(), False

    def go(label, before):
        nonlocal tree
        of, placed = TDF_Label(), before
        if XCAFDoc_ShapeTool.GetReferredShape_s(label, of):
            placed = before.Multiplied(XCAFDoc_ShapeTool.GetLocation_s(label).Transformation())
        else:
            of = label
        if XCAFDoc_ShapeTool.IsAssembly_s(of):
            tree = True
            parts = Sequence_TDF_Label()
            XCAFDoc_ShapeTool.GetComponents_s(of, parts, False)
            for i in range(parts.Length()):
                go(parts.Value(i + 1), placed)
            return
        own = _ma(of)
        from OCP.TopLoc import TopLoc_Location
        for k, solid in enumerate(_tung(XCAFDoc_ShapeTool.GetShape_s(of), TopAbs_SOLID)):
            kinds.add((own, k))
            out.append(Khoi(solid.Moved(TopLoc_Location(placed)), _ten(label) or _ten(of), _ten(of), _ma_tran(placed)))

    for i in range(free.Length()):
        go(free.Value(i + 1), gp_Trsf())
    # `document` phải sống cùng các khối, nếu không nhãn và hình mất theo.
    return {"cau_truc": "assembly" if tree else "da-khoi", "dinh_nghia": len(kinds), "khoi": out, "giu": document}


def chung(a, b):
    """Thể tích hai khối cùng chiếm."""
    op = BRepAlgoAPI_Common(a.shape, b.shape)
    if not op.IsDone():
        raise RuntimeError("Open CASCADE không trả lời được hai khối có giao nhau không")
    p = GProp_GProps()
    BRepGProp.VolumeProperties_s(op.Shape(), p, 1e-9, False, False)
    return abs(p.Mass())


def cach(a, b):
    d = BRepExtrema_DistShapeShape(a.shape, b.shape)
    if not d.IsDone():
        raise RuntimeError("Open CASCADE không đo được khoảng cách")
    return d.Value()


def tung_cap(khoi):
    return combinations(range(len(khoi)), 2)
