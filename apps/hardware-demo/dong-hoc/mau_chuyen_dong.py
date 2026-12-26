# SPDX-License-Identifier: MIT
"""CHỈ ĐỂ THỬ BỘ KIỂM. Dựng câu trả lời và tệp STEP đúng, hoặc cố ý sai một điều.

Không gì ở đây là kết quả của CAD3D, và không gì trong này đi vào ứng dụng hay bộ cài.
"""

import copy
import hashlib
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "cham-hinh")]
import loi_giai as lg  # noqa: E402

MODEL, KHAC = "a" * 64, "b" * 64


def ma(model, goc):
    return hashlib.sha256("\n".join(["hsa.pose/v1", model, "%.9f" % goc]).encode()).hexdigest()


def tra_loi(cc, goc, model=MODEL, revision="R1"):
    ds = []
    for g in goc:
        vat, do = lg.tu_the(cc, g)
        ds.append({"goc": g, "model": model, "revision": revision, "ma": ma(model, g), "do": {k: list(v) for k, v in do.items()}, "vat": {k: [list(h) for h in m] for k, m in vat.items()},
                   "residual": 0.0, "kinematicSolved": True, "geometryVerified": False, "physicallyMeasured": False, "commandSource": "test"})
    return {"model": model, "revision": revision, "solver": "mau/1", "tu_the": ds}


def viet_step(path, cc, goc, sai=None, doi_ten=None):
    import hinh
    import mau
    from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut, BRepAlgoAPI_Fuse
    from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform
    from OCP.gp import gp_Trsf, gp_Vec

    def lang(h, z0, z1):
        t = gp_Trsf()
        t.SetTranslation(gp_Vec(0, 0, z0))
        dat = lambda s: BRepBuilderAPI_Transform(s, t, True).Shape()
        if isinstance(h, hinh.Tron):
            return mau.tru(h.x, h.y, z0, h.r, z1 - z0)
        if isinstance(h, hinh.Hop):
            return dat(mau.lang_tru([(h.x0, h.y0), (h.x1, h.y0), (h.x1, h.y1), (h.x0, h.y1)], z1 - z0))
        a, b = h.cung
        ngang = [(h.x - h.nua, h.y - h.r), (h.x + h.nua, h.y - h.r), (h.x + h.nua, h.y + h.r), (h.x - h.nua, h.y + h.r)] if h.doc == "x" else [(h.x - h.r, h.y - h.nua), (h.x + h.r, h.y - h.nua), (h.x + h.r, h.y + h.nua), (h.x - h.r, h.y + h.nua)]
        return [dat(mau.lang_tru(ngang, z1 - z0)), *(mau.tru(x, y, z0, r, z1 - z0) for x, y, r, _ in (a, b))]

    vat, _ = lg.tu_the(cc, goc)
    phan = []
    for ten, c in hinh.chi_tiet(cc).items():
        s = None
        for dau, h, z0, z1 in c.buoc:
            if dau > 0:
                m = lang(h, z0, z1)
                s = m if s is None else BRepAlgoAPI_Fuse(s, m).Shape()
            else:
                m = lang(h, z0 - 1 if s is not None and z0 == c.hop[2] else z0, z1 + 1)
                for x in m if isinstance(m, list) else [m]:
                    s = BRepAlgoAPI_Cut(s, x).Shape()
        if sai == ("khoi-dich", ten):
            t = gp_Trsf()
            t.SetTranslation(gp_Vec(0.002, 0, 0))
            s = BRepBuilderAPI_Transform(s, t, True).Shape()
        phan.append(((doi_ten or {}).get(ten, ten), ten, s, vat[ten]))
    mau.viet_cum(path, phan)


def nhan(path, goc, model=MODEL, revision="R1", version=3, ma_ghi=None):
    n = {"goc": goc, "ma": ma_ghi or ma(model, goc), "model": model, "revision": revision, "version": version, "luc": "2026-12-26T03:00:00Z", "sha256": hashlib.sha256(Path(path).read_bytes()).hexdigest()}
    to = Path(path).with_suffix(".nhan.json")
    to.write_text(json.dumps(n), encoding="utf-8")
    return to.name


def hong(tep, lam):
    t = copy.deepcopy(tep)
    lam(t)
    return t
