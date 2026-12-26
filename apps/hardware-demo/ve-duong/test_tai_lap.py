# SPDX-License-Identifier: MIT
"""Thử bộ tái lập trên máy tự dựng: đúng thì tìm lại đúng đường, hỏng chỗ nào phải thấy chỗ đó.

Mỗi máy chạy trong tiến trình riêng, thư mục riêng chỉ có STEP, khớp và góc. Đề không nằm trong đó.
"""

import json
import math
import os
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "dong-hoc"), str(HERE.parent / "cham-hinh")]
import cham  # noqa: E402
import de_bai as db  # noqa: E402
import tai_lap  # noqa: E402

KHAC = db.bien_the("thu-bo-tai-lap")["lam_duoc"][0]
# tên: (đề dựng máy, điều cố ý sai, mã thoát, chấm theo đề chuẩn có đạt không)
CA = {
    "đúng": (db.CHUAN, None, 0, True),
    "cam X lệch pha 10°": (db.CHUAN, "pha-x", 0, False),
    "tráo cam X và cam Y": (db.CHUAN, "trao-truc", 0, False),
    "cam Y mất đoạn DE": (db.CHUAN, "xoa-doan", 0, False),
    "máy của đề khác, cùng tên tệp": (KHAC, None, 0, False),
    "thiếu một khớp trong chuỗi": (db.CHUAN, "thieu-khop", 2, None),
    "trục cam ghi inch thành mm": (db.CHUAN, "sai-don-vi", 2, None),
    "con đẩy không có thanh dẫn": (db.CHUAN, "thieu-hinh", 3, "đường như máy đúng"),
}
MOI = {**os.environ, "PYTHONIOENCODING": "utf-8"}


def chay(tep, *a):
    return subprocess.run([sys.executable, "-I", str(HERE / tep), *map(str, a)], capture_output=True, encoding="utf-8", env=MOI)


def mot(ten, goc_csv, noi_chay):
    """Dựng máy ở một thư mục, chép đúng những thứ bộ tái lập được nhận sang thư mục khác rồi chạy."""
    de, sai, _, _ = CA[ten]
    d = Path(noi_chay)
    lenh = f"import json,sys; sys.path.insert(0, {str(HERE)!r}); import mau_may; mau_may.viet({str(d / 'vao')!r}, json.loads(sys.stdin.read()), {sai!r})"
    subprocess.run([sys.executable, "-I", "-c", lenh], input=json.dumps(de), encoding="utf-8", check=True, stdout=subprocess.DEVNULL)
    if isinstance(CA[ten][3], str):  # chỉ hỏi về khớp, đường thì so vài góc
        goc_csv = "goc\n0\n47.3\n200\n"
    (d / "vao" / "goc.csv").write_text(goc_csv, encoding="utf-8")
    kq = chay("tai_lap.py", d / "vao" / "noi.json", d / "vao", d / "vao" / "goc.csv", "--ra", d / "duong.csv", "--ghi", d / "bao.json")
    return kq, json.loads((d / "bao.json").read_text(encoding="utf-8")), (d / "duong.csv").exists()


class ThuTaiLap(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tam = tempfile.TemporaryDirectory()
        t = Path(cls.tam.name)
        (t / "de.json").write_text(json.dumps(db.CHUAN), encoding="utf-8")
        cls.goc = chay("cham.py", "goc", t / "de.json", "tai-lap").stdout
        (t / "goc.csv").write_text(cls.goc, encoding="utf-8")
        with ThreadPoolExecutor(min(len(CA), os.cpu_count() or 1)) as p:
            viec = {ten: p.submit(mot, ten, cls.goc, t / f"m{i}") for i, ten in enumerate(CA) if (t / f"m{i}").mkdir() is None}
            cls.kq = {ten: v.result() for ten, v in viec.items()}
        cls.thu = {ten: t / f"m{i}" for i, ten in enumerate(CA)}
        cls.t = t

    @classmethod
    def tearDownClass(cls):
        cls.tam.cleanup()

    def test_tung_may(self):
        for ten, (_, _, ma, dat) in CA.items():
            with self.subTest(ten):
                kq, bao, co = self.kq[ten]
                self.assertEqual(kq.returncode, ma, kq.stderr[-600:])
                self.assertEqual(co, dat is not None)
                if dat is None:
                    self.assertTrue(bao["khong_tinh_duoc"])
                    continue
                self.assertLess(bao["sai_so_xap_xi"]["mm"], 1e-4)
                self.assertLess(bao["tu_the_dat_lech_mm"], 1e-3 if ten != "cam X lệch pha 10°" else math.inf)
                if isinstance(dat, str):
                    ds = db.doan(db.CHUAN)
                    self.assertLess(max(math.dist(p[1:], db.tai(ds, p[0])[0]) for p in cham.doc_duong(self.thu[ten] / "duong.csv")), 0.002)
                    continue
                c = chay("cham.py", "bai", self.t / "de.json", self.thu[ten] / "duong.csv", self.t / "goc.csv")
                self.assertEqual(c.returncode, 0 if dat else 1, c.stdout + c.stderr)

    def test_noi_dung_cho_hong(self):
        self.assertIn("chuyển động tự do", self.kq["thiếu một khớp trong chuỗi"][1]["khong_tinh_duoc"])
        self.assertIn("cam", self.kq["trục cam ghi inch thành mm"][1]["khong_tinh_duoc"])
        c = self.kq["con đẩy không có thanh dẫn"][1]["chuoi_truyen_dong"]
        self.assertEqual(c, {"dat": None, "chua_thay_hinh": ["dan_day_y"]})
        self.assertIs(self.kq["đúng"][1]["chuoi_truyen_dong"]["dat"], True)

    def test_may_dung_tim_lai_dung_duong(self):
        hoi = cham.doc_goc(self.t / "goc.csv")
        kq = cham.cham(db.CHUAN, hoi, cham.doc_duong(self.thu["đúng"] / "duong.csv"))
        self.assertLess(max(d["lech"] for d in kq["dong"] if d["viec"].startswith("XY")), 0.002)

    def test_so_voi_step_ca_cum(self):
        import mau_may

        v = self.thu["đúng"] / "vao"
        noi = json.loads((v / "noi.json").read_text(encoding="utf-8"))
        ket, _ = tai_lap.chay(noi, v, [47.3])
        mau_may.viet_cum(self.t / "cum.step", v, ket[47.3][1])
        so = tai_lap.so_step(noi, v, ket[47.3][1], self.t / "cum.step")
        self.assertEqual(set(so), set(noi["vat"]))
        self.assertLess(max(k["lech_mm"] for k in so.values()), 1e-6)
        self.assertTrue(all(k["cung_the_tich"] for k in so.values()))
        self.assertGreater(tai_lap.so_step(noi, v, tai_lap.chay(noi, v, [48.3])[0][48.3][1], self.t / "cum.step")["truc"]["lech_mm"], 0.05)

    def test_vach_hoi_ca_vong(self):
        """Con lăn to hơn chỗ lõm thì tì hai bên, không chìm tới đáy lõm."""
        ps = [((10 - 3 * math.exp(-((a - 180) / 6) ** 2)) * math.cos(math.radians(a)), (10 - 3 * math.exp(-((a - 180) / 6) ** 2)) * math.sin(math.radians(a))) for a in (i / 10 for i in range(3600))]
        v = tai_lap.Vach(ps, 0.0)
        self.assertLess(v.cach((-11.0, 0.0))[0], 11.0 - 7.0 - 0.5)
        self.assertLess(v.cach((-6.0, 0.0))[0], 0)
        self.assertGreater(v.cach((-7.5, 0.0))[0], 0)


if __name__ == "__main__":
    unittest.main()
