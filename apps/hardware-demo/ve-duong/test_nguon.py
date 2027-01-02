# SPDX-License-Identifier: MIT
"""Thử bộ đọc nguồn từng đoạn: hồ sơ đúng phải qua, tráo nguồn hay sửa trị phải bị thấy."""
import copy
import json
import os
import sys
import unittest
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent)]
import nguon  # noqa: E402

MA = "a" * 64
DICH = {
    "start": {"angle": 0, "at": [0, 0, 2.5]}, "law": "poly345", "turn": "ccw_seen_from_plus_z",
    "segments": [{"id": "ha", "kind": "lower", "to": 60, "at": [0, 0, 0]}, {"id": "net", "kind": "draw", "to": 120, "at": [3, 0, 0]}, {"id": "nhac", "kind": "lift", "to": 180, "at": [3, 0, 2.5]}, {"id": "ve", "kind": "travel", "to": 360, "at": [0, 0, 2.5]}],
}
KHAI = {"start.xy": "user", "segments.net.xy": "user", "segments.net.kind": "user", "segments.net.to": "agent", "segments.ve.kind": "agent"}


def lam():
    so = {"target": {"value": MA, "source": {"by": "unknown"}}}
    for k, (tri, luat) in nguon.cac_cho(DICH).items():
        if k in KHAI:
            n = {"by": KHAI[k], "evidence": {"kind": "told", "words": "lời khai"}}
        elif luat:
            n = {"by": "derived", "from": [f"target.{luat}"], "evidence": {"kind": "rule"}}
        else:
            n = {"by": "unknown"}
        so[f"target.{k}"] = {"value": tri, "source": n}
    return {"schema": nguon.MOI, "identityVerified": False, "figures": so, "assumptions": []}


class ThuNguon(unittest.TestCase):
    def test_dung(self):
        k = nguon.xet(lam(), DICH, MA, KHAI)
        self.assertEqual((k["muc"], k["sai"]), ("tung_cho", []))
        self.assertEqual((k["dem"]["user"], k["dem"]["agent"]), (3, 2))

    def test_hong(self):
        c = "target.segments.net"
        hong = {
            "trao_nguoi": (lambda f: (f[f"{c}.xy"]["source"].update(by="agent"), f[f"{c}.to"]["source"].update(by="user")), "đã khai"),
            "sua_tri": (lambda f: f[f"{c}.xy"].update(value=[-3, 0]), "đường mục tiêu là"),
            "bo_cho": (lambda f: f.pop(f"{c}.to"), "thiếu nguồn"),
            "them_doan": (lambda f: f.update({"target.segments.la.to": f[f"{c}.to"]}), "không có"),
            "ma_khac": (lambda f: f["target"].update(value="b" * 64), "mã của cả đường"),
            "khong_chung_cu": (lambda f: f[f"{c}.xy"].update(source={"by": "user"}), "chứng cứ"),
            "gia_thuong_dung": (lambda f: f[f"{c}.to"].update(source={"by": "default", "evidence": {"kind": "usual"}}), "thường dùng"),
            "sai_luat": (lambda f: f["target.segments.nhac.xy"]["source"].update({"from": ["target.start.xy"]}), "luật là"),
            "vong_tron": (lambda f: f["target.start.z"].update(source={"by": "derived", "from": ["target.segments.ve.z"], "evidence": {"kind": "told", "words": "…"}}), "vòng tròn"),
        }
        for ten, (sua, cau) in hong.items():
            with self.subTest(ten):
                s = lam()
                sua(s["figures"])
                sai = nguon.xet(s, DICH, MA, KHAI)["sai"]
                self.assertTrue(any(cau in x for x in sai), sai)

    def test_goi_cu(self):
        k = nguon.xet({"schema": nguon.CU, "figures": {"target": {"source": {"by": "user"}}}}, DICH, MA)
        self.assertEqual((k["muc"], k["sai"]), ("ca_duong", []))
        self.assertIn("không có chi tiết", k["noi"])

    @unittest.skipUnless(os.environ.get("CAD3D_SRC"), "chưa đặt CAD3D_SRC tới checkout đã ghim")
    def test_mau_cua_cad3d(self):
        mau = Path(os.environ["CAD3D_SRC"]) / "apps/parametric/tests/fixtures"
        doc = lambda t: json.loads((mau / t).read_text(encoding="utf-8"))
        tot, dich = doc("round10-1/sources.mixed.json"), doc("round10/two-strokes.target.json")
        ma = tot["figures"]["target"]["value"]
        self.assertEqual(nguon.xet(tot, dich, ma)["sai"], [])
        hong = doc("round10-1/bad-sources.json")["cases"]
        self.assertGreaterEqual(len(hong), 16)
        for c in hong:
            s = copy.deepcopy(tot) | c.get("top", {})
            f, t = s["figures"], c.get("figure")
            if "copyOf" in c:
                f[t] = copy.deepcopy(f[c["copyOf"]])
            if c.get("remove"):
                del f[t]
            for k in ("source", "value"):
                if k in c:
                    f[t][k] = c[k]
            with self.subTest(c["name"]):
                self.assertTrue(nguon.xet(s, dich, ma)["sai"] if s["schema"] == nguon.MOI else s["schema"] != nguon.MOI)


if __name__ == "__main__":
    unittest.main()
