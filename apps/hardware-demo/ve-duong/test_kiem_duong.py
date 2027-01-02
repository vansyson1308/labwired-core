# SPDX-License-Identifier: MIT
"""Thử bộ chấm hồ sơ bằng một hồ sơ GIẢ: máy ba cam của mau_may.py, bảng tọa độ do bộ tái lập viết ra, bằng
chứng và phép quét ghi tay là PASS. Đạt ở đây chỉ nói bộ chấm thấy đúng chỗ hỏng, không nói gì về CAD3D."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "dong-hoc"), str(HERE.parent / "cham-hinh")]
import cham  # noqa: E402
import de_bai as db  # noqa: E402
import kiem_duong as kd  # noqa: E402
import mau_may  # noqa: E402
import noi_cum  # noqa: E402
import tai_lap  # noqa: E402

LOAI = {v: k for k, v in noi_cum.LOAI_DOAN.items()}


def muc_tieu(de):
    ds = db.doan(de)
    return {"schema": "hsa.path-target/v1", "frame": "giay", "tool": "dau", "units": {"length": "mm", "angle": "deg"}, "turn": noi_cum.CHIEU, "law": noi_cum.LUAT, "start": {"angle": 0, "at": list(ds[0]["a"])}, "segments": [{"id": f"d{i}", "kind": LOAI[d["loai"]], "to": d["den"], "at": list(d["b"])} for i, d in enumerate(ds, 1)]}


def goi_gia(de, goc=(0.0, 45.0), moi_do=2):
    """ZIP có dạng của docs/round10-contract.json, dựng từ một máy tự làm."""
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        mau_may.viet(t, de)
        noi = json.loads((t / "noi.json").read_text(encoding="utf-8"))
        luoi = [i / moi_do for i in range(round(360 * moi_do) + 1)]
        ket, _ = tai_lap.chay(noi, t, luoi)
        tep = {p.name: p.read_bytes() for p in t.glob("part_*.step")}
        for g in goc:
            mau_may.viet_cum(t / "c.step", t, ket[g][1])
            tep[f"pose_{g:g}.step"] = (t / "c.step").read_bytes()
    ben = lambda b: {"on": b["on"], "origin": b["goc"], "axis": b["truc"], "x": b["x"]}
    # Thứ tự hai mặt của noi.json trùng thứ tự tên trong BEN.
    tep["assembly.json"] = json.dumps({
        "schema": "hsa.assembly/v1", "contentHash": "c" * 64, "lengthUnit": "mm", "angleUnit": "deg", "frame": noi["dau"]["trong"], "tool": "dau", "zero": {"angle": 0},
        "ground": noi["khung"], "driver": {"joint": noi["dan"], "from": 0, "to": 360, "unit": "deg"}, "probes": [{"id": "dau", "on": noi["dau"]["on"], "point": noi["dau"]["diem"], "in": noi["dau"]["trong"]}],
        "parts": [{"id": k, "part": k, "file": v["tep"], "rotation": [h[:3] for h in v["dat"]], "origin": [h[3] for h in v["dat"]]} for k, v in noi["vat"].items()],
        # Như CAD3D: khớp cố định không ghi mặt nào, chỉ ghi hai chi tiết.
        "joints": [{"id": k, "type": v["loai"], "between": [b["on"] for b in v["ben"]], **({"anchors": dict(zip(noi_cum.BEN[v["loai"]], map(ben, v["ben"])))} if v["loai"] != "fixed" else {}), **({"radius": v["r"]} if "r" in v else {})} for k, v in noi["khop"].items()],
    }).encode()
    tep["target.json"] = json.dumps(muc_tieu(de)).encode()
    tep["samples.csv"] = ("angle.deg,x.mm,y.mm,z.mm,of\n" + "".join(f"{g!r},{','.join(map(repr, ket[g][0]))},grid\n" for g in luoi)).encode()
    cung = [[b["on"] for b in v["ben"]] for v in noi["khop"].values() if v["loai"] == "fixed"]
    tep["sources.json"], tep["scan.json"] = json.dumps({"schema": "hsa.sources/v1", "assumptions": [{"code": "held_fixed", "between": c} for c in cung]}).encode(), b'{"gia": true}'
    ok = {"status": "PASS", "worstMm": 0.001, "limitMm": 0.05}
    tep["path-proof.json"] = json.dumps({
        "schema": "hsa.path-proof/v1", "physicallyMeasured": False, "contentHash": "c" * 64, "status": "PASS", "target": {"sha256": ""}, "samples": {"file": "samples.csv", "sha256": ""}, "sources": {"file": "sources.json", "sha256": ""},
        "geometry": {"files": [{"name": n, "sha256": ""} for n in tep if n.startswith("part_")]}, "assumptions": [{"id": "held_fixed", "of": c} for c in cung], "layers": {n: {"status": "PASS", "why": "giả", "codes": []} for n in noi_cum.CO},
        "checks": {**{n: ok for n in ("xyMax", "xyRms", "zMax", "zDrawing", "xyLifting", "closing", "turns")}, "zClear": {**ok, "worstMm": 2.5, "limitMm": 2}}, "unproved": {"intervals": [], "degrees": 0},
    }).encode()
    tep["manifest.json"] = json.dumps({"contentHash": "c" * 64, "revision": "R1", "files": [{"path": n} for n in tep], "poses": [{"angle": g, "file": f"pose_{g:g}.step"} for g in goc]}).encode()
    kd.bam_lai(tep)
    return kd.dong(tep)


class ThuKiemDuong(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.hoi = cham.cac_goc(db.CHUAN, "kiem")
        cls.goi = goi_gia(db.CHUAN)
        cls.cu = goi_gia(db.sua_mot_diem(db.CHUAN, "kiem"), goc=(), moi_do=0.1)  # chỉ lấy một tệp cam của nó

    def test_goi_dung(self):
        k = kd.kiem(self.goi, db.CHUAN, self.hoi, moc="c" * 64, goi_sha=kd.sha(self.goi))
        self.assertEqual({t: v["trang_thai"] for t, v in k["tang"].items()}, dict.fromkeys(["ma_bam", "dung_mau", "dung_ban", "dung_de", "bang_chung", "chuoi_truyen_dong", "duong_tu_step", "bang_toa_do", "step_tu_the"], "PASS"), json.dumps(k["tang"], ensure_ascii=False)[:3000])
        self.assertEqual(k["ket_luan"], "PASS")

    def test_khong_biet_thi_khong_dat(self):
        """Không cho mã để so thì tầng đó bị chặn, và cả hồ sơ không được gọi là đạt."""
        k = kd.kiem(self.goi, db.CHUAN, self.hoi, nhanh=True)
        self.assertEqual((k["tang"]["dung_ban"]["trang_thai"], k["ket_luan"]), ("BLOCKED", "BLOCKED"))

    def test_trang_thai_la(self):
        """Bằng chứng ghi NOT_RUN hay để trống thì hồ sơ chưa được chấm; trước đây nó lọt thành PASS."""
        for st in ("NOT_RUN", None, "pass"):
            tep = kd.mo(self.goi)
            p = json.loads(tep["path-proof.json"])
            p["status"] = st
            for tang in p["layers"].values():  # khớp với nhau: chỉ sửa một chỗ thì đã bị bắt vì tự nói ngược
                tang["status"] = st
            tep["path-proof.json"] = json.dumps(p).encode()
            kd.bam_lai(tep)
            z = kd.dong(tep)
            k = kd.kiem(z, db.CHUAN, self.hoi, moc="c" * 64, goi_sha=kd.sha(z), chi_vo=True)
            self.assertEqual(k["tang"]["bang_chung"]["trang_thai"], "BLOCKED", st)
        self.assertEqual([kd.tong(x) for x in (["PASS"], [], ["PASS", "NOT_RUN"], ["PASS", None], ["BLOCKED", "FAIL"])], ["PASS", "BLOCKED", "BLOCKED", "BLOCKED", "FAIL"])

    def test_thieu_step_da_khai(self):
        """manifest khai hai góc STEP, gói chỉ còn một: góc mất phải được nêu, không được bỏ qua."""
        tep = kd.mo(self.goi)
        m = json.loads(tep["manifest.json"])
        mat = m["poses"][1]["file"]
        del tep[mat]
        m["files"] = [f for f in m["files"] if f["path"] != mat]
        tep["manifest.json"] = json.dumps(m).encode()
        kd.bam_lai(tep)
        z = kd.dong(tep)
        k = kd.kiem(z, db.CHUAN, self.hoi, moc="c" * 64, goi_sha=kd.sha(z), nhanh=True)
        self.assertEqual((k["tang"]["step_tu_the"]["trang_thai"], k["ket_luan"]), ("FAIL", "FAIL"))
        self.assertIn(mat, k["tang"]["step_tu_the"]["vi_sao"])

    def test_pha(self):
        k = kd.pha(self.goi, db.CHUAN, self.hoi, self.cu)
        self.assertEqual([h["cach"] for h in k["hang"] if not h["bi_bat"]], [])
        self.assertNotIn("FAIL", k["doi_chung"].values())
        for h in k["hang"]:
            with self.subTest(h["cach"], bam_lai=h["tinh_lai_ma_bam"]):
                if not h["tinh_lai_ma_bam"]:
                    self.assertIn("ma_bam", h["cau_truc"])
                    self.assertIsNone(h["ngu_nghia"])
                elif h["cach"] == "bo-phep-quet":
                    self.assertEqual((h["cau_truc"], h["ngu_nghia"]), (["dung_mau"], []))
                else:
                    self.assertTrue(h["ngu_nghia"], h)

    def test_hong_san_thi_khong_tinh_la_bat(self):
        tep = kd.mo(self.goi)
        m = json.loads(tep["manifest.json"])
        m["files"].append({"path": "khong-co.txt", "sha256": "0" * 64})
        tep["manifest.json"] = json.dumps(m).encode()
        k = kd.pha(kd.dong(tep), db.CHUAN, self.hoi[:1], chi=["xoa-mot-doan-muc-tieu"])
        self.assertFalse(k["dat"])
        self.assertTrue(all("ma_bam" not in h["cau_truc"] for h in k["hang"]))

    def test_khop_co_dinh_phai_noi_ra(self):
        """Chưa vẽ then thì cả bằng chứng lẫn sources.json phải nói; thiếu ở một nơi là sai."""
        for ten in ("path-proof.json", "sources.json"):
            tep = kd.mo(self.goi)
            o = json.loads(tep[ten])
            o["assumptions"] = []
            tep[ten] = json.dumps(o).encode()
            kd.bam_lai(tep)
            t = kd.kiem(kd.dong(tep), db.CHUAN, self.hoi[:1], nhanh=True, chi_vo=True)["tang"]["bang_chung"]
            self.assertEqual(t["trang_thai"], "FAIL", t)
            self.assertIn(ten, t["vi_sao"])

    def test_bang_chung_tu_noi_nguoc(self):
        tep = kd.mo(self.goi)
        for sua in (lambda p: p["layers"]["clearance"].update(status="INCONCLUSIVE", codes=["x"]), lambda p: p["checks"]["xyMax"].update(worstMm=None), lambda p: p["unproved"].update(degrees=3), lambda p: p.update(physicallyMeasured=True)):
            p = json.loads(tep["path-proof.json"])
            self.assertEqual(noi_cum.bang_chung_mau_thuan(p), [])
            sua(p)
            self.assertTrue(noi_cum.bang_chung_mau_thuan(p))


if __name__ == "__main__":
    unittest.main()
