# SPDX-License-Identifier: MIT
"""Thử những phần của bai.py không cần hình: lời từ chối đúng chỗ, và ứng dụng nói khác số tính lại."""
import copy
import hashlib
import json
import re
import sys
import tempfile
import unittest
import unittest.mock
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent)]
import bai  # noqa: E402
import cham  # noqa: E402
import cham_truc as ct  # noqa: E402
import de_bai as db  # noqa: E402
import ghim  # noqa: E402
import phan_vi_du as pv  # noqa: E402
import test_cham_truc as thu  # noqa: E402

DOC = {"vi_sao": "quá dốc", "doan": 7, "goc": [180, 180.05], "cad": {"code": "path_infeasible", "problems": [{"code": "x", "segment": "d7", "from": 180, "to": 180.05, "reason": "bán kính cong"}]}}
LOP = ("mechanical", "drive", "quantization", "geometry", "timing", "stepLoss", "total")


def lam():
    """Một lần chạy sạch: bảng tính lại, và ứng dụng nói đúng y như vậy."""
    so = {"xy_max": 0.03, "xy_rms": 0.01, "z_theo_lich": 0.02, "z_ve": 0.0, "z_chuyen": 2.5, "xy_nhac_ha": 0.01, "khep": 0.0, "so_vong": 3, "mat_buoc": 0.0, "dung_han": 0.5, "dung_pha": 0}
    muc = ct.nguong(nhip=312.5)
    dong = {ten: {"lech": v, "nguong": muc[ten], "dat": True, "trang_thai": "PASS"} for ten, v in so.items()}
    dong["thu_tu"] = {"lech": None, "nguong": None, "dat": True, "trang_thai": "PASS"}
    k = {"dat": True, "ket_luan": "PASS", "dong": dong, "so_xung": 9600, "khoang_xet_us": [5000.0, 3005000.0]}
    bang = {"order": {"status": "PASS"}, **{khoa: {"status": "PASS", "value": so[ten], "limit": muc[ten]} for ten, khoa in bai.DOI.items()}}
    bao = {"overall": "PASS", "layers": {n: {"state": "PASS", "worst": {"mm": 0.0}} for n in LOP}}
    bao["layers"]["total"]["checks"] = bang
    return k, bao


GHIM = {"policy": {"id": "hsa.timed-policy/v2", "sha256": "5" * 64}, "contractSha256": "6" * 64}
BAN = {"cad3d": "7" * 40, "labwired": "8" * 40}
#: một máy nhỏ: trục, một con trượt mang đầu bút, và một con trượt thứ hai chạy theo trục mà không ai chấm
KHOP = {"turn": {"type": "revolute", "base": {"on": "khung"}, "moving": {"on": "truc"}}, "ray": {"type": "prismatic", "base": {"on": "khung"}, "moving": {"on": "truot"}}, "day": {"type": "cam_roller", "cam": {"on": "truc"}, "roller": {"on": "truot"}},
        "gan": {"type": "fixed", "base": {"on": "truot"}, "moving": {"on": "but"}}, "ray_phu": {"type": "prismatic", "base": {"on": "khung"}, "moving": {"on": "tay_phu"}}, "day_phu": {"type": "pin_in_slot", "pin": {"on": "truc"}, "slot": {"on": "tay_phu"}}}
MAY = {"motion": {"ground": ["khung"], "driver": {"joint": "turn"}, "joints": KHOP, "probes": {"dau": {"on": "but"}}}}
GOI = {"project.json": json.dumps({"model": MAY}).encode(), "path-proof.json": b'{"status": "PASS"}', "target.json": b'{"tool": "dau", "frame": "khung"}', "manifest.json": json.dumps({"contentHash": "c" * 64, "revision": "R1"}).encode()}
KY = bai.ky_vong(b"byte cua goi", GOI, BAN, GHIM)


def lam_tich():
    """Một chuỗi sạch trọn vẹn: trace 3200 bước, cấu hình, báo cáo trang và báo cáo tích hợp, cùng cách ghi với các ca sửa."""
    t, ch = thu.lam(3200)
    t["for"] = bai.cua_trace(KY)
    chay = {"buoc": 3200, "loi": None, "tep": {"trace": "t.json"}}
    chu = json.dumps(t)
    xung, spt, _ = ct.doc_trace(chu, ch, t["for"])
    k = ct.cham(db.CHUAN, xung, spt, thu.HOAN_HAO)
    bang = {"order": {"status": "PASS"}, **{khoa: {"status": "PASS", "value": k["dong"][ten]["lech"], "limit": k["dong"][ten]["nguong"]} for ten, khoa in bai.DOI.items()}}
    bao = {"overall": "PASS", "layers": {n: {"state": "PASS", "worst": {"mm": 0.0}} for n in LOP}}
    bao["layers"]["total"]["checks"] = bang
    ma = lambda x: hashlib.sha256(x.encode()).hexdigest()
    tich = {
        "schema": bai.TICH_HOP, "physicallyMeasured": False, **{n: dict(v) for n, v in KY.items()},
        "schedule": {"startUs": k["khoang_xet_us"][0], "cycleUs": 1000000, "turns": 3, "stepsPerTurn": 3200, "tickUs": 1}, "turnEnds": k["cuoi_vong"],
        "traces": [{"file": "t.json", "sha256": ma(chu), "configSha256": ma(ch), "commands": "firmware_simulated", "firmwareSha256": "f" * 64}],
        "layers": {n: {"status": "PASS", "basis": "inherited" if n == "mechanical" else "recomputed"} for n in (*LOP[:-1], "onPath", "onTime", "timed")}, "checks": bang, "overall": "PASS",
    }
    return chay, chu, ch, json.dumps(tich), bao


def ca_chuoi(chay, trace, cau_hinh, tich, bao):
    """Đúng các bước mà bai.main đi qua. @returns (cham đạt không, [câu lỗi])"""
    try:
        xung, spt, _ = ct.doc_trace(trace, cau_hinh, bai.cua_trace(KY))
    except ct.TraceSai as e:
        return False, [str(e)]
    k = ct.cham(db.CHUAN, xung, spt, thu.HOAN_HAO)
    truot = [d["viec"] for d in k["dong"].values() if not d["dat"]]
    return k["dat"], truot + bai.so_ung_dung(chay, k, bao) + bai.so_tich_hop(chay, KY, tich, trace.encode(), cau_hinh.encode(), bao, k, GOI)


class ThuBai(unittest.TestCase):
    def test_tu_choi(self):
        self.assertIsNone(bai.tu_choi(DOC))
        for sua in ({"code": "search_exhausted"}, {"problems": []}, {"problems": [{**DOC["cad"]["problems"][0], "segment": "d3", "from": 60, "to": 90}]}, {"problems": [{**DOC["cad"]["problems"][0], "reason": ""}]}):
            self.assertIsNotNone(bai.tu_choi({**DOC, "cad": {**DOC["cad"], **sua}}), sua)

    def test_ung_dung_noi_sai(self):
        k, bao = lam()
        self.assertEqual(bai.so_ung_dung({"loi": None}, k, bao), [])
        for ten, khoa in bai.DOI.items():  # từng dòng một: số khác, trạng thái khác, ngưỡng khác, thiếu dòng
            for sua in ({"value": 0.77}, {"status": "FAIL"}, {"limit": 9}, {"value": None}):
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

    def test_phan_vi_du_qc(self):
        """Bảy phản ví dụ của QC vòng 10.1 và ca hụt một bước: từng ca một, băm lại, đi trọn chuỗi. Đối chứng cùng cách ghi phải sạch."""
        chay, *tep, bao = lam_tich()
        self.assertEqual(ca_chuoi(chay, *tep, bao), (True, []))
        self.assertEqual(ca_chuoi(chay, *pv.goi(None, None, *tep), bao), (True, []))
        self.assertEqual(len(pv.QC), 8)
        for ten, o_dau, sua, can in pv.QC:
            with self.subTest(ten):
                _, loi = ca_chuoi(chay, *pv.goi(sua, o_dau, *tep), bao)
                self.assertTrue(loi)
                for chu in can:
                    self.assertIn(chu, " ".join(loi))
        dat, loi = ca_chuoi(chay, *pv.goi(pv.cat_xung_cuoi, pv.TRACE, *tep), bao)
        self.assertFalse(dat)

    def test_tich_hop_tung_truong(self):
        chay, *tep, bao = lam_tich()
        khac = "9" * 64
        for duong, v in (("schema", "hsa.path-integration/v2"), ("physicallyMeasured", True), ("policy.id", "hsa.timed-policy/v1"), ("proof.sha256", khac), ("proof.packageSha256", khac), ("proof.contentHash", khac), ("proof.targetSha256", khac), ("proof.revision", "R2"), ("programs.cad3dCommit", "x"), ("programs.labCommit", "x"),
                         ("schedule", None), ("schedule.startUs", 1), ("schedule.turns", 2), ("schedule.stepsPerTurn", 800), ("schedule.tickUs", 1000), ("turnEnds.2.model", 9600), ("turnEnds.2.behindSteps", 1), ("turnEnds.1.offUs", 9), ("layers.onTime.status", "FAIL"), ("layers.onPath.basis", "inherited"), ("scope.notJudged", []), ("scope.unverifiedJoints", []), ("scope.machine", "PASS"), ("scope.tool", "la"), ("traces", []), ("traces.0.file", "la.json"), ("traces.0.configSha256", khac), ("traces.0.commands", "schedule"), ("traces.0.firmwareSha256", None),
                         ("layers.mechanical.status", "FAIL"), ("layers.timed.status", "FAIL"), ("checks.zMax.value", 0.9), ("checks.zMax.status", "FAIL"), ("checks.deadline.limit", 1e9), ("checks.phase.value", 1), ("overall", "FAIL")):
            def sua(d):
                *tren, cuoi = [int(x) if x.isdigit() else x for x in duong.split(".")]
                for x in tren:
                    d = d[x]
                d[cuoi] = v
            with self.subTest(duong):
                # Hàm goi tự băm lại configSha256, nên trường đó phải thử khi không băm lại.
                goi = pv.goi(sua, pv.TICH, *tep, bam_lai=False) if duong.endswith("configSha256") else pv.goi(sua, pv.TICH, *tep)
                self.assertIn(re.sub(r"\.(\d)", r"[\1]", duong).removesuffix(".status"), " ".join(ca_chuoi(chay, *goi, bao)[1]))
        hai = lambda d: d["traces"].append(copy.deepcopy(d["traces"][0]))
        self.assertIn("traces.length là 2", ca_chuoi(chay, *pv.goi(hai, pv.TICH, *tep), bao)[1][0])
        # Không băm lại thì chính mã tệp lộ ra.
        _, loi = ca_chuoi(chay, *pv.goi(lambda d: d.update(id="khac"), pv.TRACE, *tep, bam_lai=False), bao)
        self.assertIn("traces[0].sha256", loi[0])

    def test_ma_dung_cua_moc_khac(self):
        """Báo cáo nêu mã có thật, nhưng của R2: mọi mã đều hợp lệ, chỉ là không phải của gói này."""
        chay, *tep, bao = lam_tich()
        r2 = bai.ky_vong(b"goi R2", {**GOI, "manifest.json": json.dumps({"contentHash": "d" * 64, "revision": "R2"}).encode()}, BAN, GHIM)
        _, loi = ca_chuoi(chay, *pv.goi(lambda d: d["proof"].update(r2["proof"]), pv.TICH, *tep), bao)
        self.assertEqual([x.split(" ")[2] for x in loi], ["proof.packageSha256", "proof.contentHash", "proof.revision"])

    def test_pham_vi(self):
        """Con trượt thứ hai chuyển động mà không có phần nào trong chỗ đứng của đầu bút: phải bị nêu tên."""
        self.assertEqual(KY["scope"], {"tool": "dau", "frame": "khung", "notJudged": ["tay_phu"], "unverifiedJoints": ["day", "day_phu", "ray", "ray_phu", "turn"], "machine": "NOT_JUDGED"})

    def test_ke_them_chi_tiet_chua_cham(self):
        """Kể thêm chi tiết chuyển động có thật thì được; kể thiếu, kể hai lần, kể chi tiết đứng yên hay không có thì không."""
        chay, *tep, bao = lam_tich()
        dong = sorted(bai.pham_vi.chuyen_dong(json.loads(GOI["project.json"])["model"]))
        self.assertIn("tay_phu", dong)
        self.assertGreater(len(dong), 1)
        for ds, sach in ((dong, True), ([], False), (dong[:1] * 2, False), (["tay_phu", "khung"], False), (["tay_phu", "ma"], False)):
            with self.subTest(ds):
                _, loi = ca_chuoi(chay, *pv.goi(lambda d: d["scope"].update(notJudged=ds), pv.TICH, *tep), bao)
                self.assertEqual("scope.notJudged" not in " ".join(loi), sach, loi)

    def test_ghim(self):
        with tempfile.TemporaryDirectory() as noi:
            g = Path(noi) / "ghim"
            g.mkdir()
            cs, cu = b'{"id": "thu/v1"}', b"{}"
            hd = json.dumps({"extends": {"sha256": hashlib.sha256(cu).hexdigest()}}).encode()
            (g / "timed-policy.v2.json").write_bytes(cs)
            (g / "round11-contract.json").write_bytes(hd)
            (g / "round10-contract.json").write_bytes(cu)
            ma = lambda x: hashlib.sha256(x).hexdigest()
            muc = {"schema": "x", "cad3d": "7" * 40, "hop_dong": {"tep": "round11-contract.json", "sha256": ma(hd)}, "hop_dong_vong_10": {"tep": "round10-contract.json", "sha256": ma(cu)}, "chinh_sach": {"tep": "timed-policy.v2.json", "sha256": ma(cs)}}
            ghi = lambda **them: (g / "ghim.json").write_text(json.dumps({**muc, **them}))
            lab = Path(noi) / "lab"
            lab.mkdir()
            chot = lambda sha: (lab / "tieu-chi.json").write_text(json.dumps({"chinh_sach_theo_gio": {"id": "thu/v1", "sha256": sha}}))
            ghi()
            chot(ma(cs))
            with unittest.mock.patch.object(ghim, "HERE", lab):
                self.assertEqual(ghim.doc(g, "7" * 40), {"policy": {"id": "thu/v1", "sha256": ma(cs)}, "contractSha256": ma(hd)})
                with self.assertRaisesRegex(ghim.GhimSai, "bộ ghim của cad3d"):
                    ghim.doc(g, "8" * 40)
                chot("0" * 64)
                with self.assertRaisesRegex(ghim.GhimSai, "Mạch Lab chốt"):
                    ghim.doc(g, "7" * 40)
                chot(ma(cs))
                (g / "round11-contract.json").write_bytes(hd + b" ")
                with self.assertRaisesRegex(ghim.GhimSai, "round11-contract.json có mã"):
                    ghim.doc(g, "7" * 40)
                with self.assertRaisesRegex(ghim.GhimSai, "không có"):
                    ghim.doc(Path(noi) / "trong", "7" * 40)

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

    def test_du_bai_cua_seed(self):
        """Bỏ bớt một đề bị từ chối hay một hồ sơ biến thể thì chưa chấm xong; trước đây nó vẫn ra PASS."""
        v = db.bien_the("7")
        du = {"seed": "7", "tu_choi": [{"ten": k["de"]["ten"]} for k in v["khong_the"]], "bai": [{"ten": t} for t in ("chuan", "chuan-r2", *(f"bien-the-{i}" for i in range(1, len(v["lam_duoc"]) + 1)))]}
        self.assertEqual(bai.thieu_bai(du), [])
        for muc in ("tu_choi", "bai"):
            for i, x in enumerate(du[muc]):
                thieu = bai.thieu_bai({**du, muc: du[muc][:i] + du[muc][i + 1:]})
                self.assertTrue(len(thieu) == 1 and thieu[0].endswith(x["ten"]), (x, thieu))
                self.assertEqual(len(bai.thieu_bai({**du, muc: [*du[muc], x]})), 1, "trùng tên")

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
