# SPDX-License-Identifier: MIT
"""Thử những phần của bai.py không cần hình: lời từ chối đúng chỗ, và ứng dụng nói khác số tính lại."""
import copy
import hashlib
import json
import sys
import unittest
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent)]
import bai  # noqa: E402
import cham  # noqa: E402
import cham_truc as ct  # noqa: E402
import de_bai as db  # noqa: E402

DOC = {"vi_sao": "quá dốc", "doan": 7, "goc": [180, 180.05], "cad": {"code": "path_infeasible", "problems": [{"code": "x", "segment": "d7", "from": 180, "to": 180.05, "reason": "bán kính cong"}]}}
LOP = ("mechanical", "drive", "quantization", "geometry", "timing", "stepLoss", "total")


def lam():
    """Một lần chạy sạch: bảng tính lại, và ứng dụng nói đúng y như vậy."""
    so = {"xy_max": 0.03, "xy_rms": 0.01, "z_theo_lich": 0.02, "z_ve": 0.0, "z_chuyen": 2.5, "xy_nhac_ha": 0.01, "khep": 0.0, "so_vong": 3, "mat_buoc": 0.0}
    muc = ct.nguong()
    dong = {ten: {"lech": v, "nguong": muc[ten], "dat": True, "trang_thai": "PASS"} for ten, v in so.items()}
    dong["thu_tu"] = {"lech": None, "nguong": None, "dat": True, "trang_thai": "PASS"}
    k = {"dat": True, "ket_luan": "PASS", "dong": dong, "so_xung": 9600, "khoang_xet_us": [5000.0, 3005000.0]}
    bang = {"order": {"status": "PASS"}, **{khoa: {"status": "PASS", "value": so[ten], "limit": muc[ten]} for ten, khoa in bai.DOI.items()}}
    bao = {"overall": "PASS", "layers": {n: {"state": "PASS", "worst": {"mm": 0.0}} for n in LOP}}
    bao["layers"]["total"]["checks"] = bang
    return k, bao


def lam_tich(bao):
    goi = {"path-proof.json": b'{"status": "PASS"}', "target.json": b"{}"}
    trace, ch = json.dumps({"source": {"commands": "firmware_simulated", "firmwareSha256": "f" * 64}}).encode(), b"{}"
    sha = lambda x: hashlib.sha256(x).hexdigest()
    chuan, ban = {"goi_sha256": "a", "moc": "b"}, {"cad3d": "c", "labwired": "d"}
    tich = {"schema": bai.TICH_HOP, "physicallyMeasured": False, "proof": {"packageSha256": "a", "contentHash": "b", "sha256": sha(goi["path-proof.json"]), "targetSha256": sha(goi["target.json"])},
            "programs": {"cad3dCommit": "c", "labCommit": "d"}, "policy": {"id": "hsa.timed-policy/v1"}, "traces": [{"sha256": sha(trace), "configSha256": sha(ch), "commands": "firmware_simulated", "firmwareSha256": "f" * 64}],
            "layers": {("timed" if n == "total" else n): {"status": "PASS"} for n in LOP}, "checks": bao["layers"]["total"]["checks"], "schedule": {"startUs": 5000, "turns": 3, "stepsPerTurn": 3200, "cycleUs": 1000000}, "overall": "PASS"}
    return lambda t, d, b, k: bai.so_tich_hop(t, chuan, ban, json.dumps(d), trace, ch, b, k, goi), tich


class ThuBai(unittest.TestCase):
    def test_tu_choi(self):
        self.assertIsNone(bai.tu_choi(DOC))
        for sua in ({"code": "search_exhausted"}, {"problems": []}, {"problems": [{**DOC["cad"]["problems"][0], "segment": "d3", "from": 60, "to": 90}]}, {"problems": [{**DOC["cad"]["problems"][0], "reason": ""}]}):
            self.assertIsNotNone(bai.tu_choi({**DOC, "cad": {**DOC["cad"], **sua}}), sua)

    def test_ung_dung_noi_sai(self):
        k, bao = lam()
        self.assertEqual(bai.so_ung_dung({"loi": None}, k, bao), [])
        for ten, khoa in bai.DOI.items():  # từng dòng một: số khác, trạng thái khác, ngưỡng khác, thiếu dòng
            for sua in ({"value": 0.5}, {"status": "FAIL"}, {"limit": 9}, {"value": None}):
                b = copy.deepcopy(bao)
                b["layers"]["total"]["checks"][khoa].update(sua)
                self.assertTrue(bai.so_ung_dung({"loi": None}, k, b), (khoa, sua))
            b = copy.deepcopy(bao)
            del b["layers"]["total"]["checks"][khoa]
            self.assertTrue(bai.so_ung_dung({"loi": None}, k, b), khoa)
            xau = copy.deepcopy(k)  # bộ chấm thấy trượt mà ứng dụng vẫn nói đạt
            xau["dong"][ten].update(dat=False, trang_thai="FAIL")
            xau.update(dat=False, ket_luan="FAIL")
            self.assertTrue(bai.so_ung_dung({"loi": None}, xau, bao), ten)
        self.assertTrue(bai.so_ung_dung({"loi": {"count": 1}}, k, bao))

    def test_ket_qua_chot_truoc(self):
        """Mức mịn đạt không che được việc mức thô ra khác điều đã chốt, và ngược lại."""
        k, _ = lam()
        tho = copy.deepcopy(k)
        tho["dong"]["xy_max"].update(dat=False, trang_thai="FAIL")
        tho.update(dat=False, ket_luan="FAIL")
        chay = lambda buoc, k, **them: bai.so_mong_doi({"buoc": buoc, "loi": None, **them}, k)
        self.assertEqual((chay(3200, k), chay(800, tho)), ([], []))
        self.assertTrue(chay(800, k) and chay(3200, tho) and chay(3200, k, nguon="schedule") and chay(3200, tho, nguon="schedule"))

    def test_tich_hop(self):
        k, bao = lam()
        t = {"buoc": 3200}
        so, tich = lam_tich(bao)
        self.assertEqual(so(t, tich, bao, k), [])
        for duong, v in (("proof.sha256", "0"), ("proof.contentHash", "0"), ("programs.cad3dCommit", "0"), ("policy.id", "x"), ("layers.mechanical.status", "FAIL"), ("layers.timed.status", "FAIL"), ("checks.zMax.value", 0.9), ("checks.zMax.status", "FAIL"), ("overall", "FAIL"), ("schedule", None), ("traces", []), ("physicallyMeasured", True)):
            d = copy.deepcopy(tich)
            o = d
            *tren, cuoi = duong.split(".")
            for x in tren:
                o = o[x]
            o[cuoi] = v
            self.assertTrue(so(t, d, bao, k), duong)

    def test_ban_cu(self):
        _, bao = lam()
        self.assertIsNone(bai.ban_cu(bao, {"schema": bai.TICH_HOP}))
        self.assertIn("v1", bai.ban_cu(bao, {"schema": "hsa.path-integration/v1"}))
        del bao["layers"]["total"]["checks"]
        self.assertTrue(bai.ban_cu(bao, {"schema": bai.TICH_HOP}))

    def test_dung_giua_chung(self):
        k = {"mat_buoc_mm": 1.9}
        dung = {"overall": "FAIL", "layers": {"total": {"state": "INCONCLUSIVE"}, "timing": {"state": "INCONCLUSIVE"}, "drive": {"state": "FAIL"}, "stepLoss": {"state": "FAIL", "worst": {"mm": 1.9}}}}
        self.assertEqual(bai.so_lan_dung({"loi": {"count": 20}}, k, dung), [])
        self.assertTrue(bai.so_lan_dung({"loi": None}, k, dung))
        self.assertTrue(bai.so_lan_dung({"loi": {"count": 20}}, k, lam()[1]))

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
