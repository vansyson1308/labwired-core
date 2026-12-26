# SPDX-License-Identifier: MIT
"""Thử đề và bộ chấm. Đường ở đây sinh từ chính lịch (TEST ONLY) rồi làm hỏng một chỗ: không nói gì về cơ cấu nào."""

import json
import math
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import cham  # noqa: E402
import de_bai as db  # noqa: E402

HOI = cham.cac_goc(db.CHUAN, "thu")


def ly_tuong(de, hoi, lam=lambda g, p, d: p):
    ds = db.doan(de)
    return [(g, *lam(g, *db.tai(ds, g))) for g, _ in hoi]


def hong(kq):
    return {d["viec"].split(",")[0] for d in kq["dong"] if d["dat"] is False}


class De(unittest.TestCase):
    def test_bang_cua_de(self):
        ds = db.doan(db.CHUAN)
        self.assertEqual([d["loai"] for d in ds], ["ha", "ve", "ve", "nhac", "chuyen", "ha", "ve", "nhac", "chuyen", "dung"])
        for goc, mong in ((0, (-4, -2, 2.5)), (15, (-4, -2, 1.25)), (30, (-4, -2, 0)), (45, (-3, 0, 0)), (60, (-2, 2, 0)), (90, (0, 1, 0)), (120, (0, 1, 2.5)), (150, (1, -1, 2.5)), (195, (2.5, 0, 0)), (285, (0, -0.5, 2.5)), (345, (-4, -2, 2.5)), (360, (-4, -2, 2.5))):
            for a, b in zip(db.tai(ds, goc)[0], mong):
                self.assertAlmostEqual(a, b, places=12, msg=str(goc))
        self.assertAlmostEqual(db.s(0.25), 0.103515625, places=15)  # 10/64 − 15/256 + 6/1024
        self.assertEqual(db.net(db.CHUAN), [["A", "B", "C"], ["D", "E"]])

    def test_bien_the(self):
        self.assertEqual(db.bien_the("a"), db.bien_the("a"))
        self.assertNotEqual(db.bien_the("a"), db.bien_the("b"))
        for i in range(300):
            v = db.bien_the(i)
            for de in v["lam_duoc"]:
                ds = db.doan(de)
                self.assertEqual([p["b"] for p in ds[:-1]], [q["a"] for q in ds[1:]])
                self.assertTrue(all(d["den"] - d["tu"] > 3 for d in ds), de)
                self.assertGreaterEqual(de["z_cao"], 2.3)
            self.assertNotEqual(len(v["lam_duoc"][1]["moc"]), len(db.CHUAN["moc"]))
            ep, ho = v["khong_the"]
            self.assertLess(db.doan(ep["de"])[6]["den"] - 180, 0.1)
            with self.assertRaises(db.DeSai) as e:
                db.doan(ho["de"])
            self.assertEqual(e.exception.doan, 10)


class Cham(unittest.TestCase):
    def xet(self, lam=lambda g, p, d: p):
        return cham.cham(db.CHUAN, HOI, ly_tuong(db.CHUAN, HOI, lam))

    def test_dung_thi_dat(self):
        kq = self.xet()
        self.assertTrue(kq["dat"], hong(kq))
        self.assertGreaterEqual(sum(l == "le" for _, l in HOI), 100)
        self.assertEqual(sum(l == "luoi" for _, l in HOI), 3600)
        self.assertIn("chưa được chứng minh", kq["chua_chung_minh"])

    def test_tung_loi(self):
        ds = db.doan(db.CHUAN)
        lap = {g % 360 for g, l in HOI if l == "vong"}
        mot = next(g for g, l in HOI if l == "le" and 40 < g < 80 and g not in lap)
        ca = {
            "lệch 0,11 mm ở đúng một góc lẻ": (lambda g, p, d: (p[0] + (0.11 if g == mot else 0), *p[1:]), {"XY lớn nhất"}),
            "cả đường lệch 0,06 mm": (lambda g, p, d: (p[0] + 0.06, *p[1:]), {"XY trung bình bình phương trên lưới đều", "XY khi nhấc hạ"}),
            "trễ pha 10°": (lambda g, p, d: db.tai(ds, g - 10)[0], None),
            "một cam lệch pha: chỉ X trễ 10°": (lambda g, p, d: (db.tai(ds, g - 10)[0][0], *p[1:]), None),
            "đi tắt theo đường thẳng, đúng hình nhưng sai góc": (lambda g, p, d: tuple(a + (b - a) * ((g % 360) - d["tu"]) / (d["den"] - d["tu"]) for a, b in zip(d["a"], d["b"])), None),
            "không nhấc khi chuyển": (lambda g, p, d: (*p[:2], 0.0 if d["loai"] == "chuyen" else p[2]), {"Z ít nhất khi chuyển trên cao", "Z so với lịch", "Số nét và hai đầu từng nét"}),
            "chạm sâu 0,06 mm": (lambda g, p, d: (*p[:2], p[2] - 0.06), {"|Z| khi vẽ"}),
            "inch ghi là mm": (lambda g, p, d: tuple(c / 25.4 for c in p), None),
            "tráo X và Y": (lambda g, p, d: (p[1], p[0], p[2]), None),
            "vòng hai trôi 0,02 mm": (lambda g, p, d: (p[0] + 0.02 * (g // 360 if g != 360 else 0), *p[1:]), {"Khép chu kỳ XYZ"}),
        }
        for ten, (lam, mong) in ca.items():
            with self.subTest(ten):
                kq = self.xet(lam)
                self.assertFalse(kq["dat"])
                if mong is not None:
                    self.assertEqual(hong(kq), mong)

    def test_thieu_thi_chua_cham(self):
        du = ly_tuong(db.CHUAN, HOI)
        for ten, hoi, duong in (("bớt một hàng", HOI, du[:-1]), ("đổi thứ tự", HOI, [du[1], du[0], *du[2:]]), ("bỏ cả góc lẻ", [h for h in HOI if h[1] != "le"], [p for h, p in zip(HOI, du) if h[1] != "le"]), ("bỏ vòng ba", [h for h in HOI if h[0] < 720], [p for p in du if p[0] < 720]), ("bỏ biên 90°", [h for h in HOI if h != (90, "bien")], [p for h, p in zip(HOI, du) if h != (90, "bien")])):
            with self.subTest(ten), self.assertRaises(cham.ChuaCham):
                cham.cham(db.CHUAN, hoi, duong)

    def test_dong_lenh(self):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            (t / "de.json").write_text(json.dumps(db.CHUAN), encoding="utf-8")
            chay = lambda *a: subprocess.run([sys.executable, "-I", str(HERE / "cham.py"), *map(str, a)], capture_output=True, encoding="utf-8", env={"PYTHONIOENCODING": "utf-8", "PATH": ""})
            goc = chay("goc", t / "de.json", "thu").stdout
            self.assertNotIn("x", goc.splitlines()[0])
            (t / "goc.csv").write_text(goc, encoding="utf-8")
            hoi = cham.doc_goc(t / "goc.csv")
            self.assertEqual(hoi, HOI)
            viet = lambda ps: (t / "d.csv").write_text("goc,x,y,z\n" + "".join(",".join(map(repr, p)) + "\n" for p in ps), encoding="utf-8")
            viet(ly_tuong(db.CHUAN, hoi))
            self.assertEqual(chay("bai", t / "de.json", t / "d.csv", t / "goc.csv", "--ghi", t / "kq.json").returncode, 0)
            self.assertTrue(json.loads((t / "kq.json").read_text(encoding="utf-8"))["dat"])
            viet(ly_tuong(db.CHUAN, hoi, lambda g, p, d: (p[0] + 1, *p[1:])))
            self.assertEqual(chay("bai", t / "de.json", t / "d.csv", t / "goc.csv").returncode, 1)
            (t / "d.csv").write_text("goc,x,y,z\n0,nan,0,0\n", encoding="utf-8")
            self.assertEqual(chay("bai", t / "de.json", t / "d.csv", t / "goc.csv").returncode, 2)


if __name__ == "__main__":
    unittest.main()
