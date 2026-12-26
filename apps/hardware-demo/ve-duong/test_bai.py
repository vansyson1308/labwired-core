# SPDX-License-Identifier: MIT
"""Thử những phần của bai.py không cần hình: lời từ chối đúng chỗ, và ứng dụng nói khác số tính lại."""
import copy
import sys
import unittest
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent)]
import bai  # noqa: E402
import cham  # noqa: E402
import de_bai as db  # noqa: E402

DOC = {"vi_sao": "quá dốc", "doan": 7, "goc": [180, 180.05], "cad": {"code": "path_infeasible", "problems": [{"code": "x", "segment": "d7", "from": 180, "to": 180.05, "reason": "bán kính cong"}]}}
BAO = {"overall": "PASS", "layers": {"total": {"state": "PASS", "worst": {"mm": 0.03}}, "stepLoss": {"state": "PASS", "worst": {"mm": 0.0}}, "drive": {"state": "PASS"}, "timing": {"state": "PASS"}}}
K = {"dat": True, "dong": [{"dat": True, "lech": 0.0301}, {"dat": True, "lech": 0.01}, {"dat": True, "lech": 0.0}, {"dat": True, "lech": 2.5}]}


class ThuBai(unittest.TestCase):
    def test_tu_choi(self):
        self.assertIsNone(bai.tu_choi(DOC))
        for sua in ({"code": "search_exhausted"}, {"problems": []}, {"problems": [{**DOC["cad"]["problems"][0], "segment": "d3", "from": 60, "to": 90}]}, {"problems": [{**DOC["cad"]["problems"][0], "reason": ""}]}):
            self.assertIsNotNone(bai.tu_choi({**DOC, "cad": {**DOC["cad"], **sua}}), sua)

    def test_ung_dung_noi_sai(self):
        t = {"loi": None}
        self.assertEqual(bai.so_ung_dung(t, K, BAO), [])
        sai = copy.deepcopy(BAO)
        sai["layers"]["total"]["worst"]["mm"] = 0.01
        self.assertTrue(bai.so_ung_dung(t, K, sai))
        self.assertTrue(bai.so_ung_dung(t, {"dat": False, "dong": [{"dat": False, "lech": 0.0301}, *K["dong"][1:]]}, BAO))
        self.assertTrue(bai.so_ung_dung({"loi": {"count": 1}}, K, BAO))

    def test_dung_giua_chung(self):
        k = {"mat_buoc_mm": 1.9}
        dung = {"overall": "FAIL", "layers": {"total": {"state": "INCONCLUSIVE"}, "timing": {"state": "INCONCLUSIVE"}, "drive": {"state": "FAIL"}, "stepLoss": {"state": "FAIL", "worst": {"mm": 1.9}}}}
        self.assertEqual(bai.so_lan_dung({"loi": {"count": 20}}, k, dung), [])
        self.assertTrue(bai.so_lan_dung({"loi": None}, k, dung))
        self.assertTrue(bai.so_lan_dung({"loi": {"count": 20}}, k, BAO))

    def test_sinh_de(self):
        """Mỗi seed ra đúng một bộ đề; mọi đề làm được đều hợp lệ, R2 chỉ khác một điểm, đề hở bị chính lịch từ chối."""
        thay = set()
        for seed in map(str, range(200)):
            b = db.bien_the(seed)
            self.assertEqual(b, db.bien_the(seed))
            thay.add(db.ma(b["lam_duoc"][0]))
            for de in b["lam_duoc"]:
                ds = db.doan(de)
                self.assertGreaterEqual(min(d["den"] - d["tu"] for d in ds), 1, de)
            self.assertEqual([list(map(len, db.net(de))) for de in b["lam_duoc"]], [[3, 2], [3, 3], [4]])
            with self.assertRaises(db.DeSai) as e:
                db.doan(b["khong_the"][1]["de"])
            self.assertEqual(e.exception.doan, b["khong_the"][1]["doan"])
            r2 = db.sua_mot_diem(db.CHUAN, seed)
            self.assertEqual([t for t in r2["diem"] if r2["diem"][t] != db.CHUAN["diem"][t]], ["C"])
            self.assertEqual(r2["moc"], db.CHUAN["moc"])
        self.assertEqual(len(thay), 200)
        self.assertGreaterEqual(sum(l == cham.LE for _, l in cham.cac_goc(db.CHUAN, "s")), 100)


if __name__ == "__main__":
    unittest.main()
