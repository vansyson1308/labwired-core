# SPDX-License-Identifier: MIT
"""Thử chính bộ chấm: khối đúng phải qua, mỗi điều sai phải bị bắt đúng chỗ.

    python -I test_cham.py
"""

import math
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cham  # noqa: E402
import doc_step  # noqa: E402
import ky_vong as kv  # noqa: E402
import mau  # noqa: E402

R1, R2 = {"n": 5, "x": -6, "d": 20}, {"n": 7, "x": 4, "d": 24}


class ThuBoCham(unittest.TestCase):
    def setUp(self):
        self._t = tempfile.TemporaryDirectory()
        self.addCleanup(self._t.cleanup)
        self.tep = Path(self._t.name) / "cụm thử.step"

    def cham(self, so, sai=None, viet=mau.viet_cum, **khac):
        viet(self.tep, mau.gia_do(**{**so, **khac}, sai=sai))
        return cham.cham_cum(self.tep, **so)

    def sai(self, so, sai, **khac):
        b = self.cham(so, sai, **khac)[0]
        self.assertFalse(b.dat, f"không bắt được: {sai}")
        return " | ".join(d["viec"] for d in b.sai)

    def test_cong_thuc_trung_de_bai(self):
        for so, n in ((R1, 5), (R2, 7)):
            gia, bich, *ong = kv.cum_gia_do(**so)
            s = math.pi * ((so["d"] / 2) ** 2 + n * 4.2**2)
            self.assertAlmostEqual(gia.the_tich, (14800 - 72 - s) * 8, places=6)
            self.assertAlmostEqual(bich.the_tich, (math.pi * 38**2 - s) * 6, places=6)
            self.assertEqual(len(ong), n)
            self.assertAlmostEqual(ong[0].the_tich, math.pi * 12 * 14, places=9)

    def test_hai_moc_dung(self):
        for so, khoi in ((R1, 7), (R2, 9)):
            for viet, cau_truc in ((mau.viet_cum, "assembly"), (mau.viet_da_khoi, "da-khoi")):
                b, _, tep, _ = self.cham(so, viet=viet)
                self.assertEqual(b.sai, [])
                self.assertEqual((tep["cau_truc"], len(tep["khoi"])), (cau_truc, khoi))

    def test_bien_the_tu_seed(self):
        so = kv.bien_the(20261226)
        self.assertEqual(so, kv.bien_the(20261226))
        self.assertTrue(so["n"] in (4, 6, 8) and -8 <= so["x"] <= 8 and 16 <= so["d"] <= 26 and so["goc_dau"] != 13)
        so.pop("seed")
        self.assertEqual(self.cham(so)[0].sai, [])

    def test_bat_tung_dieu_sai(self):
        self.assertIn("ống 1", self.sai(R1, "mot-ong-dich-1mm"))
        self.assertIn("không chiếm chung chỗ", self.sai(R1, "mot-ong-dich-1mm"))
        # Thể tích vẫn đúng: chỉ chỗ đứng của trục là sai.
        lech = self.sai(R1, "mot-lo-gia-lech")
        self.assertIn("giá đỡ: lỗ R4.2 đúng trục", lech)
        self.assertNotIn("giá đỡ: thể tích", lech)
        self.assertIn("đúng trục", self.sai(R1, "nguoc-dau-goc"))
        self.assertIn("đủ số khối", self.sai(R1, "thieu-mot-ong"))
        self.assertIn("đủ số khối", self.sai(R1, "hop-nhat"))
        self.assertIn("bích", self.sai(R1, "bich-lun"))

    def test_sai_mot_so(self):
        self.assertIn("đủ số khối", self.sai(R1, None, n=6))
        self.assertIn("bán kính", self.sai(R1, None, d=20.001))
        self.assertIn("đúng trục", self.sai(R1, None, x=-5.999))
        self.assertIn("đúng trục", self.sai(R1, None, goc_dau=13.001))

    def test_quay_vat_bat_doi_xung(self):
        m = mau.ma_tran_quay((1, 2, 3), 37, (11, -5, 8))
        mong = [kv.dun(mau.CHU_L, 5, "chữ L", "l", m)]
        for ten, dat, dung in (("đúng", m, True), ("chuyển vị", mau.chuyen_vi(m), False), ("dịch trước quay sau", mau.dich_truoc_quay_sau(m), False), ("ngược dấu", mau.ma_tran_quay((1, 2, 3), -37, (11, -5, 8)), False)):
            mau.viet_cum(self.tep, [("l-1", "l", mau.lang_tru(mau.CHU_L, 5), dat)])
            b, _ = cham.cham_khoi(doc_step.doc(self.tep)["khoi"], mong, None)
            self.assertEqual(b.dat, dung, f"{ten}: {b.sai}")

    def test_tep_khong_doc_duoc_la_chua_cham(self):
        self.tep.write_text("không phải STEP", encoding="utf-8")
        self.assertEqual(cham.main(["cum", str(self.tep), "--n", "5", "--x", "-6", "--d", "20"]), 2)

    def test_don_vi_khac_mm(self):
        mau.viet_cum(self.tep, mau.gia_do(**R1))
        self.tep.write_text(self.tep.read_text(encoding="utf-8").replace("SI_UNIT(.MILLI.,.METRE.)", "SI_UNIT($,.METRE.)"), encoding="utf-8")
        with self.assertRaises(doc_step.KhongDocDuoc):
            doc_step.doc(self.tep)


if __name__ == "__main__":
    unittest.main(verbosity=1)
