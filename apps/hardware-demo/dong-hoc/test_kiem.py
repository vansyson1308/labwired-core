# SPDX-License-Identifier: MIT
"""Thử chính bộ kiểm: câu trả lời đúng phải qua, mỗi điều sai phải bị bắt đúng chỗ.

    python -I test_kiem.py          phần STEP cần Open CASCADE; thiếu thì những phép đó là lỗi, không bị bỏ qua
    python -I test_kiem.py TinhToan chỉ phần toán, không cần gì ngoài Python
"""

import json
import math
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kiem  # noqa: E402
import loi_giai as lg  # noqa: E402
import mau_chuyen_dong as mau  # noqa: E402

R1 = {"loai": "hai-ranh", "rA": 12, "phaA": 0, "rB": 8, "phaB": 30}
MA_0 = "69509ff7608f7167917bbbf01113ce34c09cab4e8cc9f1d4a38eb986ef41ac6b"
MA_37 = "64b66fe9d554dff4053190ca7bcca8fdf129cc6aa72468bb44f5381332a6d206"
R2 = {**R1, "rB": 10, "phaB": -15}
NGHIENG = {"truc": [1, 2, 3], "do": 37, "dich": [-20, 35, 12]}
TAY_QUAY = {"loai": "tay-quay", "r": 10, "l": 34, "e": 4}
CU_LIT = {"loai": "cu-lit", "r": 10, "d": 30, "L": 48}
MOI = [R1, R2, {**R1, "dat": NGHIENG}, {**R1, "chieu": -1}, {**R2, "dat": NGHIENG, "chieu": -1}, TAY_QUAY, {**TAY_QUAY, "dat": NGHIENG}, CU_LIT, {**CU_LIT, "chieu": -1}]
CHAM = {"loai": "chot-tru", "R": 100, "r": 0.5, "z": [0, 6], "vat_can": [{"ten": "tru1", "rho": 100, "goc": 2.5, "r": 0.5, "z": [2, 8]}]}
DAY = [*range(0, 361, 15), 12.5, 12.5, 12.5, 200.25, 0, 359.9]


class TinhToan(unittest.TestCase):
    def quy_dao(self, cc, goc=DAY, lam=None, **viec):
        tep = mau.tra_loi(cc, goc)
        v = {"goc": goc, "co_cau": cc, "model": mau.MODEL, "revision": "R1", **viec}
        return kiem.kiem_quy_dao(v, mau.hong(tep, lam) if lam else tep)

    def bat(self, noi, lam, cc=R1, goc=DAY, **viec):
        b, _ = self.quy_dao(cc, goc, lam, **viec)
        self.assertIn(noi, " | ".join(d["viec"] for d in b.sai))
        return b

    def test_dap_an_trung_de_bai(self):
        for goc, (x, y) in {0: (12, 4), 90: (0, 4 * math.sqrt(3)), 180: (-12, -4), 270: (0, -4 * math.sqrt(3)), 360: (12, 4)}.items():
            do = lg.tu_the(R1, goc)[1]
            self.assertLess(math.dist((do["A"][0], do["B"][1]), (x, y)), 1e-14)
            self.assertEqual([do["A"][1:], do["B"][0]], [(0, 0), 0])
        self.assertAlmostEqual(lg.tu_the(R1, 90)[1]["B"][1], 6.928203, places=6)
        for cc, dai in ((R1, 16), (R2, 20)):
            # Đỉnh của Y không rơi vào góc nguyên ở mọi pha, nên lấy lưới mịn.
            y = [lg.tu_the(cc, g / 4)[1]["B"][1] for g in range(1441)]
            x = [lg.tu_the(cc, g / 4)[1]["A"][0] for g in range(1441)]
            self.assertAlmostEqual(max(y) - min(y), dai, places=4)
            self.assertAlmostEqual(max(x) - min(x), 24, places=12)

    def test_cong_thuc_giu_dung_rang_buoc(self):
        """Mỗi đáp án phải thỏa chính các khớp của đề, kiểm bằng hình học chứ không bằng công thức kia."""
        for g in (0, 17.3, 90, 143.75, 222.2, 359):
            for cc in MOI:
                vat, do = lg.tu_the(cc, g)
                for m in vat.values():
                    cot = [[m[i][j] for i in range(3)] for j in range(3)]
                    for i in range(3):
                        for j in range(3):
                            self.assertAlmostEqual(sum(a * b for a, b in zip(cot[i], cot[j])), float(i == j), places=12)
                    cheo = [cot[0][1] * cot[1][2] - cot[0][2] * cot[1][1], cot[0][2] * cot[1][0] - cot[0][0] * cot[1][2], cot[0][0] * cot[1][1] - cot[0][1] * cot[1][0]]
                    self.assertLess(math.dist(cheo, cot[2]), 1e-12)
                trong = lambda ten, p: lg.di(lg.nghich(vat[ten]), p)
                if cc["loai"] == "hai-ranh":
                    for chot, ten, ngang in ((lg.di(vat["rotor"], (cc["rA"] * lg.cos_do(cc["phaA"]), cc["rA"] * lg.sin_do(cc["phaA"]), 0)), "truotA", 0), (lg.di(vat["rotor"], (cc["rB"] * lg.cos_do(cc["phaB"]), cc["rB"] * lg.sin_do(cc["phaB"]), 0)), "truotB", 1)):
                        self.assertAlmostEqual(trong(ten, chot)[ngang], 0, places=12)
                elif cc["loai"] == "tay-quay":
                    self.assertLess(math.dist(lg.di(vat["rotor"], (cc["r"], 0, 0)), lg.di(vat["thanh"], (0, 0, 0))), 1e-12)
                    self.assertLess(math.dist(lg.di(vat["thanh"], (cc["l"], 0, 0)), lg.di(vat["truot"], (0, 0, 0))), 1e-12)
                else:
                    self.assertAlmostEqual(trong("can", lg.di(vat["rotor"], (cc["r"], 0, 0)))[1], 0, places=12)
                    self.assertLess(math.dist(lg.di(vat["can"], (0, 0, 0)), lg.di(vat["khung"], (-cc["d"], 0, 0))), 1e-12)

    def test_dat_ca_cum_khong_doi_duong_di_ben_trong(self):
        f = lg.dat_cum(NGHIENG)
        for g in DAY:
            trong, ngoai = lg.tu_the(R1, g)[1], lg.tu_the({**R1, "dat": NGHIENG}, g)[1]
            for k in trong:
                self.assertLess(math.dist(lg.di(lg.nghich(f), ngoai[k]), trong[k]), 1e-12)

    def test_quay_theo_tay_phai(self):
        self.assertLess(math.dist(lg.di(lg.quay((0, 0, 1), 90), (1, 0, 0)), (0, 1, 0)), 1e-15)
        self.assertLess(math.dist(lg.di(lg.quay((1, 0, 0), 90), (0, 1, 0)), (0, 0, 1)), 1e-15)
        self.assertEqual(lg.quay_z(33.3), lg.quay((0, 0, 5), 33.3))

    def test_cau_tra_loi_dung_thi_qua(self):
        for cc in MOI:
            b, _ = self.quy_dao(cc)
            self.assertEqual(b.sai, [], cc)

    def test_bat_tung_dieu_sai(self):
        def dat(k, v):
            return lambda t: [p.__setitem__(k, v) for p in t["tu_the"]]

        self.bat("đủ số tư thế", lambda t: t["tu_the"].pop(5))
        self.bat("đúng thứ tự", lambda t: t["tu_the"].insert(3, t["tu_the"].pop(9)))
        self.bat("từng tư thế thuộc đúng mô hình", lambda t: t["tu_the"][4].__setitem__("model", mau.KHAC))
        self.bat("từng tư thế thuộc đúng mô hình", lambda t: t["tu_the"][4].__setitem__("revision", "R2"))
        self.bat("một phiên bản bộ giải", lambda t: t["tu_the"][4].__setitem__("solver", "mau/2"))
        self.bat("kinematicSolved", lambda t: t["tu_the"][2].pop("kinematicSolved"))
        self.bat("kinematicSolved", dat("kinematicSolved", "true"))
        self.bat("physicallyMeasured", dat("physicallyMeasured", True))
        self.bat("nguồn góc", dat("commandSource", "measured"))
        self.bat("residual", dat("residual", None))
        self.bat("đầu đo A đúng công thức", lambda t: t["tu_the"][7]["do"]["A"].__setitem__(0, t["tu_the"][7]["do"]["A"][0] + 2e-5))
        self.bat("đầu đo B đúng công thức", lambda t: t["tu_the"][7]["do"].pop("B"))
        self.bat("đầu đo B đúng công thức", lambda t: t["tu_the"][7]["do"]["B"].__setitem__(2, float("nan")))
        self.bat("mọi lần đặt", lambda t: t["tu_the"][7]["vat"].pop("rotor"))
        self.bat("mọi lần đặt", lambda t: t["tu_the"][7]["vat"].__setitem__("rotor", [list(h) for h in lg.quay_z(106)]))
        # Tráo tọa độ giữa hai góc mà giữ nhãn góc: thứ tự nhãn đúng, chỗ đứng sai.
        self.bat("đầu đo A đúng công thức", lambda t: (lambda a, b: (a.update(do=b["do"]), None))(t["tu_the"][3], t["tu_the"][9]))
        self.bat("cùng một góc luôn cho cùng một chỗ", lambda t: t["tu_the"][-2]["do"]["A"].__setitem__(1, 1e-7))
        self.bat("một mã tư thế không chỉ hai", lambda t: t["tu_the"][3].__setitem__("ma", t["tu_the"][4]["ma"]))
        self.bat("mã tư thế tính lại", lambda t: t["tu_the"][3].__setitem__("ma", mau.ma(mau.KHAC, t["tu_the"][3]["goc"])))

    def test_dau_do_trong_he_cua_khung(self):
        """Quay cả cụm thì số trong hệ của khung không đổi: chép số của hệ cụm vào đó là sai."""
        cc = {**R1, "dat": NGHIENG}
        khung = [p["do"] for p in mau.tra_loi(R1, DAY)["tu_the"]]
        ghi = lambda ds: lambda t: [p.__setitem__("do_khung", d) for p, d in zip(t["tu_the"], ds)]
        self.assertEqual(self.quy_dao(cc, lam=ghi(khung))[0].sai, [])
        self.bat("đầu đo trong hệ của khung", ghi([p["do"] for p in mau.tra_loi(cc, DAY)["tu_the"]]), cc=cc)
        self.bat("đầu đo trong hệ của khung", ghi([*khung[:-1], {}]), cc=cc)

    def test_dung_so_nhung_cua_bai_khac(self):
        """Lời giải của mốc khác, chiều khác, chỗ đặt khác, hay độ dời thay vì tọa độ: đều phải bị bắt."""
        for hoi, tra in ((R2, R1), ({**R1, "chieu": -1}, R1), ({**R1, "dat": NGHIENG}, R1), (TAY_QUAY, {**TAY_QUAY, "e": 0})):
            b = kiem.kiem_quy_dao({"goc": DAY, "co_cau": hoi, "model": mau.MODEL, "revision": "R1"}, mau.tra_loi(tra, DAY))[0]
            self.assertIn("mọi lần đặt", " ".join(d["viec"] for d in b.sai))
        self.bat("đầu đo A đúng công thức", lambda t: [p["do"]["A"].__setitem__(0, p["do"]["A"][0] - 12) for p in t["tu_the"]])

    # ------------------------------------------------------------------ va chạm giữa mẫu

    def va_cham(self, cc=CHAM, tu=0, den=5, phu="continuous", con=0, cap=None, model=mau.MODEL):
        viec = {"co_cau": cc, "tu": 0, "den": 5, "model": mau.MODEL}
        return kiem.kiem_va_cham(viec, {"model": model, "tu": tu, "den": den, "pathCoverage": phu, "chua_xac_minh": con, "cap": cap if cap is not None else [self.cap()]})[0]

    def cap(self, **khac):
        return {"giua": ["tru1", "rotor"], "ket_luan": "overlap", "khoang": [[1.9, 3.1]], "goc_chung_kien": 2.5, **khac}

    def test_khoang_lan_that(self):
        tu, den = lg.khoang_lan(CHAM, CHAM["vat_can"][0])
        self.assertAlmostEqual(den - tu, 4 * math.degrees(math.asin(1 / 200)), places=12)
        self.assertGreater(tu, 0)
        self.assertLess(den, 5)
        for g in (0, 5, tu - 1e-6, den + 1e-6):
            self.assertEqual(lg.the_tich_lan(CHAM, CHAM["vat_can"][0], g), 0)
        self.assertAlmostEqual(lg.the_tich_lan(CHAM, CHAM["vat_can"][0], 2.5), math.pi * 0.25 * 4, places=12)
        cao = {**CHAM["vat_can"][0], "z": [6, 8]}  # chỉ chạm mặt theo Z thì không lấn
        self.assertIsNone(lg.khoang_lan(CHAM, cao))

    def test_loi_khai_va_cham(self):
        self.assertEqual(self.va_cham().sai, [])
        self.assertEqual(self.va_cham(phu="inconclusive", con=3).sai, [])
        sai = lambda **k: " | ".join(d["viec"] for d in self.va_cham(**k).sai)
        self.assertIn("bắt được chỗ lấn", sai(cap=[]))
        self.assertIn("bắt được chỗ lấn", sai(cap=[self.cap(ket_luan="apart")]))
        self.assertIn("bắt được chỗ lấn", sai(phu="sampled", con=1, cap=[self.cap(ket_luan="inconclusive")]))
        self.assertIn("góc chứng kiến", sai(cap=[self.cap(goc_chung_kien=1.5)]))
        self.assertIn("góc chứng kiến", sai(cap=[self.cap(goc_chung_kien=None)]))
        self.assertIn("khoảng nghi vấn", sai(cap=[self.cap(khoang=[[0, 1]])]))
        self.assertIn("khoảng nghi vấn", sai(cap=[self.cap(khoang=[[1, 9]])]))
        self.assertIn("không còn khoảng nào", sai(con=2))
        self.assertIn("còn bao nhiêu khoảng", sai(phu="inconclusive", con=0))
        self.assertIn("đúng mô hình", sai(model=mau.KHAC))
        self.assertIn("đúng đoạn", sai(den=4))
        self.assertIn("mức phủ", sai(phu="xong"))
        self.assertIn("cặp nào khác", sai(cap=[self.cap(), {"giua": ["khung", "rotor"], "ket_luan": "contact"}]))
        self.assertIn("kể hai lần", sai(cap=[self.cap(), self.cap()]))

    def test_co_cau_khong_vat_can(self):
        sach = {"loai": "hai-ranh", "rA": 12, "phaA": 0, "rB": 8, "phaB": 30}
        roi = self.cap(giua=["rotor", "truotA"], ket_luan="apart", khoang=[], goc_chung_kien=None)
        self.assertEqual(self.va_cham(sach, cap=[roi]).sai, [])
        self.assertFalse(self.va_cham(sach, cap=[{**roi, "ket_luan": "overlap"}]).dat)
        self.assertFalse(self.va_cham(sach, cap=[{**roi, "ket_luan": "contact"}]).dat)

    def test_vat_can_lech_va_vat_can_sat(self):
        lech = {**CHAM, "vat_can": [{**CHAM["vat_can"][0], "goc": 1.13, "rho": 100.3}]}
        self.assertIn("góc chứng kiến", " ".join(d["viec"] for d in self.va_cham(lech).sai))
        self.assertEqual(self.va_cham(lech, cap=[self.cap(khoang=[[1, 1.3]], goc_chung_kien=1.2)]).sai, [])
        sat = {**CHAM, "vat_can": [{**CHAM["vat_can"][0], "rho": 101.02}]}
        self.assertAlmostEqual(lg.khe_nho_nhat(sat, sat["vat_can"][0], 0, 5), 0.02, places=12)
        for k, dung in (("apart", True), ("inconclusive", True), ("contact", False), ("overlap", False)):
            self.assertEqual(self.va_cham(sat, phu="inconclusive", con=1, cap=[self.cap(ket_luan=k)]).dat, dung, k)
        self.assertTrue(self.va_cham(sat, cap=[]).dat)
        self.assertFalse(self.va_cham(sat, phu="sampled", cap=[]).dat)
        self.assertFalse(self.va_cham(sat, phu="sampled", cap=[self.cap(ket_luan="apart")]).dat)

    # ------------------------------------------------------------------ CSV và cả thư mục bài

    def test_csv(self):
        goc = [0, 90, 12.5]
        cot = {"goc": "goc_do", "model": "ma_mo_hinh", "do": {"A": ["ax", "ay", "az"], "B": ["bx", "by", "bz"]}}
        dong = ["# ghi chú, có dấu phẩy", "goc_do,ma_mo_hinh,ax,ay,az,bx,by,bz"]
        for g in goc:
            do = lg.tu_the(R1, g)[1]
            dong.append(",".join([repr(g), mau.MODEL, *(repr(x) for k in "AB" for x in do[k])]))
        v = {"goc": goc, "co_cau": R1, "model": mau.MODEL, "cot": cot}
        qd = mau.tra_loi(R1, goc)
        self.assertEqual(kiem.kiem_bang(v, "\ufeff" + "\r\n".join(dong), qd).sai, [])
        self.assertFalse(kiem.kiem_bang(v, "\n".join(dong[:-1]), qd).dat)
        self.assertFalse(kiem.kiem_bang(v, "\n".join([*dong[:2], dong[3], dong[2], dong[4]]), qd).dat)
        self.assertFalse(kiem.kiem_bang(v, "\n".join(dong).replace(mau.MODEL, mau.KHAC, 1), qd).dat)

    def bai(self, thu, lam=None, day=None):
        import random

        nhay = list(range(0, 360, 7))
        random.Random(1).shuffle(nhay)
        day = day or {"xuoi": list(range(361)), "dao": list(range(360, -1, -1)), "dung": [40, 40, 40, 41], "lap": [10, 200, 10, 55], "nhay": nhay, "le": [k * 9.37 + 0.21 for k in range(38)]}
        viec = []
        for k, goc in day.items():
            (thu / f"{k}.json").write_text(json.dumps(mau.tra_loi(R1, goc)), encoding="utf-8")
            viec.append({"ten": k, "loai": "quy-dao", "nhom": "R1", "day": k, "goc": goc, "co_cau": R1, "model": mau.MODEL, "revision": "R1", "tep": f"{k}.json", "mong": "PASS"})
        bai = {"seed": "thu", "day": day, "viec": viec}
        if lam:
            lam(bai)
        (thu / "bai.json").write_text(json.dumps(bai), encoding="utf-8")
        return kiem.kiem_bai(thu)

    def test_ca_thu_muc(self):
        with tempfile.TemporaryDirectory() as t:
            thu = Path(t)
            self.assertEqual(self.bai(thu)["ket_qua"], "PASS")
            (thu / "la.csv").write_text("x", encoding="utf-8")
            r = self.bai(thu)
            self.assertEqual((r["ket_qua"], r["chua_kiem_tep"]), ("FAIL", ["la.csv"]))
            (thu / "la.csv").unlink()
            self.assertEqual(self.bai(thu, lambda b: b["viec"][0].update(mong="FAIL"))["ket_qua"], "FAIL")
            self.assertEqual(self.bai(thu, lambda b: b["day"].pop("le"))["ket_qua"], "FAIL")
            self.assertEqual(self.bai(thu, lambda b: b["day"].update(le=b["day"]["le"][:36]))["ket_qua"], "FAIL")
            r = self.bai(thu, lambda b: b.update(bat_buoc=["R1"]))
            self.assertEqual([d["viec"] for d in r["viec"][0]["sai"]], ["R1: STEP ở bốn góc vuông và ít nhất hai góc lẻ"])
            self.assertEqual(kiem.main(["bai", str(thu / "khong-co")]), 2)


class TepStep(unittest.TestCase):
    def setUp(self):
        self._t = tempfile.TemporaryDirectory()
        self.addCleanup(self._t.cleanup)
        self.thu = Path(self._t.name)

    def step(self, cc, goc, hoi=None, sai=None, giai=None, nhan=None, **viec):
        import kiem_step

        path = self.thu / "tư thế.step"
        mau.viet_step(path, cc, goc, sai)
        v = {"co_cau": hoi or cc, "goc": goc, "model": mau.MODEL, "revision": "R1", "version": 3, **viec}
        if nhan is not None:
            v["nhan"] = mau.nhan(path, **{"goc": goc, **nhan})
        return kiem_step.kiem(v, path, giai or mau.tra_loi(cc, [goc]))[0]

    def noi(self, b):
        self.assertFalse(b.dat)
        return " | ".join(d["viec"] for d in b.sai)

    def test_dung_thi_qua(self):
        for cc, goc in ((R1, 0), (R1, 90), (R1, 123.4), (R2, 270), ({**R2, "dat": NGHIENG, "chieu": -1}, 61.7), ({**TAY_QUAY, "dat": NGHIENG}, 200.3), (TAY_QUAY, 180), (CU_LIT, 77.7)):
            b = self.step(cc, goc, nhan={})
            self.assertEqual(b.sai, [], (cc, goc))
            self.assertGreater(len(b.dong), 60)

    def test_ma_tran_dung_nhung_khoi_bi_dich(self):
        """Khối của con trượt dời 0,002 mm trong hệ của nó; ma trận trong tệp vẫn y nguyên."""
        b = self.step(R1, 33.3, sai=("khoi-dich", "truotA"))
        sai = self.noi(b)
        self.assertIn("đầu đo A: đo trong STEP đúng công thức", sai)
        self.assertIn("đầu đo A: đo trong STEP trùng bộ giải", sai)
        self.assertIn("truotA: khối trong tệp đứng đúng chỗ bộ giải nói", sai)
        self.assertNotIn("ma trận ghi trong tệp", sai)

    def test_goc_khac_va_moc_khac(self):
        self.assertIn("đầu đo A", self.noi(self.step(R1, 90, hoi={**R1, "chieu": -1})).replace("đầu đo B", "đầu đo A"))
        self.assertIn("rotor", self.noi(self.step(R1, 90, hoi=R2)))
        b = self.step(R1, 90, giai=mau.tra_loi(R1, [90.01]))
        self.assertIn("bộ giải có trả tư thế", self.noi(b))
        self.assertIn("bộ giải có trả tư thế", self.noi(self.step(R1, 90, giai=mau.tra_loi(R1, [90], model=mau.KHAC))))

    def test_nhan(self):
        self.assertIn("nhãn: đúng góc", self.noi(self.step(R1, 90, nhan={"goc": 270})))
        self.assertIn("nhãn: đúng mô hình", self.noi(self.step(R1, 90, nhan={"model": mau.KHAC})))
        self.assertIn("nhãn: đúng mô hình", self.noi(self.step(R1, 90, nhan={"version": 4})))
        self.assertIn("nhãn: mã tư thế", self.noi(self.step(R1, 90, nhan={"ma_ghi": mau.ma(mau.MODEL, 270)})))

    def test_ma_tu_the(self):
        # Hai số tính sẵn bằng sha256sum, để công thức ở đây và ở bộ kiểm không cùng sai một kiểu.
        self.assertEqual(kiem.ma_tu_the("a" * 64, -0.0), MA_0)
        self.assertEqual(kiem.ma_tu_the("a" * 64, 37.5), MA_37)

    def test_va_cham_trong_step(self):
        for goc in (0, 2.3, 2.5, 5):
            self.assertEqual(self.step(CHAM, goc).sai, [], goc)
        lech = {**CHAM, "vat_can": [{**CHAM["vat_can"][0], "goc": 1.13, "rho": 100.3}]}
        self.assertEqual(self.step(lech, 1.2).sai, [])
        self.assertIn("tru1", self.noi(self.step(CHAM, 2.3, hoi=lech)))


if __name__ == "__main__":
    unittest.main()
