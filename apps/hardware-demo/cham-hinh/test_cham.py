# SPDX-License-Identifier: MIT
"""Thử chính bộ chấm: khối đúng phải qua, mỗi điều sai phải bị bắt đúng chỗ.

    python -I test_cham.py
"""

import json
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

    def bai(self, viec, **them):
        (self.tep.parent / "bai.json").write_text(json.dumps({"seed": 1, "viec": viec, **them}), encoding="utf-8")
        return cham.cham_bai(self.tep.parent)

    def test_ca_thu_muc(self):
        thu = self.tep.parent
        so = {**R1, "goc_dau": 13.0}
        dat = [("a", (0, 0, 1), 0, (0, 0, 0)), ("b", (0, 0, 1), 90, (100, 0, 0)), ("c", (1, 0, 0), 50, (0, 90, 4))]
        mau.viet_cum(thu / "R1.step", mau.gia_do(**so))
        mau.viet_cum(thu / "sai.step", mau.gia_do(**so, sai="mot-ong-dich-1mm"))
        mau.viet_cum(thu / "l.step", mau.chu_l(dat))
        for g in ("gia", "bich", "ong"):
            mau.viet_da_khoi(thu / f"{g}.step", [("x", "x", mau.chi_tiet(g, **so), mau.dich(0, 0))])
        l = {"ten": "chữ L", "tep": "l.step", "loai": "chu-l", "mong": "PASS", "dat": [dict(zip(("ten", "truc", "do", "dich"), d)) for d in dat]}
        viec = [{"ten": "R1", "tep": "R1.step", "loai": "cum", "so": so, "mong": "PASS"}, {"ten": "dời ống", "tep": "sai.step", "loai": "cum", "so": so, "mong": "FAIL"}, l,
                *({"ten": g, "tep": f"{g}.step", "loai": "chi-tiet", "goc": g, "so": so, "mong": "PASS"} for g in ("gia", "bich", "ong"))]
        r = self.bai(viec)
        self.assertEqual((r["ket_qua"], r["chua_cham"]), ("PASS", []), [(k["viec"]["ten"], k["sai"][:2]) for k in r["viec"] if k["ket_qua"] != k["mong_ket_qua"]])
        self.assertEqual(self.bai(viec[1:])["chua_cham"], ["R1.step"])  # bỏ sót một tệp là chưa đạt
        self.assertEqual(self.bai([{**viec[1], "mong": "PASS"}, viec[0], *viec[2:]])["ket_qua"], "FAIL")
        lech = {**l, "dat": [l["dat"][0], {**l["dat"][1], "do": -90}, l["dat"][2]]}
        self.assertEqual(self.bai([lech, *viec[:2], *viec[3:]])["ket_qua"], "FAIL")
        with self.assertRaises(doc_step.KhongDocDuoc):
            self.bai([{**viec[0], "tep": "../R1.step"}])

    def test_manifest_va_bom_so_voi_khoi_do_duoc(self):
        thu, so = self.tep.parent, {**R1, "goc_dau": 13.0}
        mau.viet_cum(thu / "R1.step", mau.gia_do(**so))
        khoi = doc_step.doc(thu / "R1.step")["khoi"]
        goc = lambda k: {0: "gia", 1: "bich"}.get(next(j for j, i in cham.cham_cum(thu / "R1.step", **so)[1].items() if khoi[i] is k or khoi[i].name == k.name), "ong")
        lan = [{"id": k.name, "part": goc(k), "origin": [h[3] for h in k.transform], "rotation": [h[:3] for h in k.transform]} for k in khoi]
        dung = {"occurrences": lan, "definitions": [{"id": g, "quantity": n} for g, n in (("gia", 1), ("bich", 1), ("ong", 5))]}
        ke = lambda g: " ".join(o["id"] for o in lan if o["part"] == g)
        bom = "item,part,quantity,occurrences\n" + "".join(f"{i},{g},{n},{ke(g)}\n" for i, (g, n) in enumerate((("gia", 1), ("bich", 1), ("ong", 5)), 1))
        viec = {"ten": "R1", "tep": "R1.step", "loai": "cum", "so": so, "mong": "PASS", "manifest": "m.json", "bom": "b.csv"}

        def sai(sua=lambda m: None, bom=bom):
            m = json.loads(json.dumps(dung))
            sua(m)
            (thu / "m.json").write_text(json.dumps(m), encoding="utf-8")
            (thu / "b.csv").write_text(bom, encoding="utf-8")
            return " | ".join(d["viec"] for d in self.bai([viec])["viec"][0]["sai"])

        ong = [i for i, o in enumerate(lan) if o["part"] == "ong"]
        doi = lambda m: m["occurrences"][ong[0]].update(id=lan[ong[1]]["id"]) or m["occurrences"][ong[1]].update(id=lan[ong[0]]["id"])
        self.assertEqual(sai(), "")
        self.assertIn("chỗ đứng manifest ghi", sai(lambda m: m["occurrences"][ong[0]]["origin"].__setitem__(0, 0.5)))
        self.assertIn("chỗ đứng manifest ghi", sai(doi))
        self.assertIn("đúng số lần đặt", sai(lambda m: m["occurrences"].pop()))
        self.assertIn("manifest: số lượng", sai(lambda m: m["definitions"][2].update(quantity=4)))
        self.assertIn("BOM: số lượng", sai(bom=bom.replace("ong,5", "ong,6")))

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
