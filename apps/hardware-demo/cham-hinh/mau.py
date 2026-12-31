# SPDX-License-Identifier: MIT
"""CHỈ ĐỂ THỬ BỘ CHẤM. Dựng tệp STEP bằng Open CASCADE, đúng hoặc cố ý sai một điều.

Không tệp nào ở đây là kết quả của CAD3D, và không gì trong này đi vào ứng dụng hay bộ cài.
"""

import math

import ky_vong as kv
from OCP.BRep import BRep_Builder
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut, BRepAlgoAPI_Fuse
from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeFace, BRepBuilderAPI_MakePolygon
from OCP.BRepPrimAPI import BRepPrimAPI_MakeCylinder, BRepPrimAPI_MakePrism
from OCP.gp import gp_Ax2, gp_Dir, gp_Pnt, gp_Trsf, gp_Vec
from OCP.Interface import Interface_Static
from OCP.STEPCAFControl import STEPCAFControl_Writer
from OCP.STEPControl import STEPControl_AsIs, STEPControl_Writer
from OCP.TCollection import TCollection_ExtendedString
from OCP.TDataStd import TDataStd_Name
from OCP.TDocStd import TDocStd_Document
from OCP.TopLoc import TopLoc_Location
from OCP.TopoDS import TopoDS_Compound
from OCP.XCAFDoc import XCAFDoc_DocumentTool


def tru(x, y, z, r, h):
    return BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(x, y, z), gp_Dir(0, 0, 1)), r, h).Shape()


def lang_tru(da_giac, cao):
    p = BRepBuilderAPI_MakePolygon()
    for x, y in da_giac:
        p.Add(gp_Pnt(x, y, 0))
    p.Close()
    return BRepPrimAPI_MakePrism(BRepBuilderAPI_MakeFace(p.Wire()).Face(), gp_Vec(0, 0, cao)).Shape()


def tru_di(shape, *bo):
    for b in bo:
        shape = BRepAlgoAPI_Cut(shape, b).Shape()
    return shape


def dat(m):
    t = gp_Trsf()
    t.SetValues(*(float(v) for row in m for v in row))
    return t


def dich(x, y, z=0):
    return [[1, 0, 0, x], [0, 1, 0, y], [0, 0, 1, z]]


def gia_do(n, x, d, goc_dau=13.0, sai=None):
    """[(tên, tên gốc, hình cục bộ, ma trận đặt)]. `sai` là một điều cố ý làm hỏng."""
    lo = kv.vong_lo(n, x, -goc_dau if sai == "nguoc-dau-goc" else goc_dau)
    lo_gia = [(a + 1, b) if sai == "mot-lo-gia-lech" and k == 0 else (a, b) for k, (a, b) in enumerate(lo)]
    gia = tru_di(lang_tru(kv.DA_GIAC, 8), tru(x, 3, -1, d / 2, 10), *(tru(a, b, -1, 4.2, 10) for a, b in lo_gia))
    bich = tru_di(tru(0, 0, 0, 38, 6), tru(0, 0, -1, d / 2, 8), *(tru(a - x, b - 3, -1, 4.2, 8) for a, b in lo))
    ong = tru_di(tru(0, 0, 0, 4, 14), tru(0, 0, -1, 2, 16))
    out = [("bracket", "bracket", gia, dich(0, 0)), ("flange", "flange", bich, dich(x, 3, 7 if sai == "bich-lun" else 8))]
    for k, (a, b) in enumerate(lo):
        out.append((f"bushing-{k + 1}", "bushing", ong, dich(a + 1 if sai == "mot-ong-dich-1mm" and k == 0 else a, b)))
    if sai == "thieu-mot-ong":
        out.pop()
    if sai == "hop-nhat":
        out[:2] = [("bracket", "bracket", BRepAlgoAPI_Fuse(gia, bich.Moved(TopLoc_Location(dat(dich(x, 3, 8))))).Shape(), dich(0, 0))]
    return out


def chi_tiet(goc, **so):
    """Hình cục bộ của một chi tiết gốc."""
    return next(shape for _, of, shape, _ in gia_do(**so) if of == {"gia": "bracket", "bich": "flange", "ong": "bushing"}[goc])


def chu_l(dat):
    a, b, r = kv.LO_L
    l = tru_di(lang_tru(kv.CHU_L, kv.DAY_L), tru(a, b, -1, r, kv.DAY_L + 2))
    return [(ten, "l", l, ma_tran_quay(truc, do, t)) for ten, truc, do, t in dat]


def viet_cum(path, phan):
    """STEP có cây lắp ráp: mỗi chi tiết gốc một lần, mỗi lần đặt chỉ tới nó."""
    doc = TDocStd_Document(TCollection_ExtendedString("mau"))
    tool = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
    ca, goc = tool.NewShape(), {}
    TDataStd_Name.Set_s(ca, TCollection_ExtendedString("cum"))
    for ten, of, shape, m in phan:
        if of not in goc:
            goc[of] = tool.AddShape(shape, False)
            TDataStd_Name.Set_s(goc[of], TCollection_ExtendedString(of))
        TDataStd_Name.Set_s(tool.AddComponent(ca, goc[of], TopLoc_Location(dat(m))), TCollection_ExtendedString(ten))
    tool.UpdateAssemblies()
    w = STEPCAFControl_Writer()
    w.Transfer(doc)
    w.Write(str(path))


def viet_da_khoi(path, phan):
    """STEP chỉ có nhiều khối cạnh nhau, không có cây lắp ráp."""
    b, c = BRep_Builder(), TopoDS_Compound()
    b.MakeCompound(c)
    for _, _, shape, m in phan:
        b.Add(c, shape.Moved(TopLoc_Location(dat(m))))
    w = STEPControl_Writer()
    truoc = Interface_Static.IVal_s("write.step.assembly")
    Interface_Static.SetIVal_s("write.step.assembly", 0)
    w.Transfer(c, STEPControl_AsIs)
    w.Write(str(path))
    Interface_Static.SetIVal_s("write.step.assembly", truoc)


# Một khối không trùng với chính nó qua bất kỳ phép đối xứng nào, để bắt nhầm dấu và nhầm thứ tự.
CHU_L = [(0, 0), (30, 0), (30, 6), (10, 6), (6, 17), (0, 17)]


def ma_tran_quay(truc, do, t):
    r = kv.quay(truc, do)
    return [[*r[i], t[i]] for i in range(3)]


def chuyen_vi(m):
    return [[m[0][0], m[1][0], m[2][0], m[0][3]], [m[0][1], m[1][1], m[2][1], m[1][3]], [m[0][2], m[1][2], m[2][2], m[2][3]]]


def dich_truoc_quay_sau(m):
    t = [m[i][3] for i in range(3)]
    return [[*m[i][:3], sum(m[i][j] * t[j] for j in range(3))] for i in range(3)]
