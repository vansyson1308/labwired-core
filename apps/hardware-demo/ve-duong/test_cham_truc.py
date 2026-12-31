# SPDX-License-Identifier: MIT
"""Thử bộ chấm lần chạy trục bằng trace tự viết: đúng phải ra đúng số, từng chỗ hỏng phải bị thấy."""
import copy
import hashlib
import json
import math
import sys
import unittest
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent)]
import cham_truc as ct  # noqa: E402
import de_bai as db  # noqa: E402

MOC, DICH = "c" * 64, "d" * 64
DS = db.doan(db.CHUAN)
HOAN_HAO = lambda goc: db.tai(DS, goc)[0]


def lam(spt=800, mat=(), tre=lambda k: 0, vong=3):
    """Trace của một máy quay đều. `mat` là các xung (từ 1) mà mô hình không đi theo."""
    ch = json.dumps({"config": {"stepsPerTurn": spt}, "firmware": {"sha256": "f" * 64}})
    nhip, e, that = 1e6 / spt, [], 0
    o = lambda n: {"steps": n, "angleDeg": n * 360 / spt}
    dat = lambda us, kind, n: e.append({"seq": len(e), "tUs": us, "kind": kind, **o(n), "model": o(that)})
    dat(1000, "start", 0)
    for k in range(1, spt * vong + 1):
        that += k not in mat
        dat(round(5000 + nhip * k) + tre(k), "step", k)
    dat(e[-1]["tUs"] + 10, "stop", spt * vong)
    g = math.gcd(360, spt)
    return {"schema": "hsa.drive-trace/v1", "physicallyMeasured": False, "source": {"commands": "firmware_simulated", "firmwareSha256": "f" * 64, "configSha256": hashlib.sha256(ch.encode()).hexdigest()}, "for": {"contentHash": MOC, "targetSha256": DICH}, "drive": {"step": {"num": 360 // g, "den": spt // g}}, "events": e}, ch


def cham(t, ch, tai=HOAN_HAO):
    xung, spt, _ = ct.doc_trace(json.dumps(t), ch, MOC, DICH)
    return ct.cham(db.CHUAN, xung, spt, tai)


class ThuChamTruc(unittest.TestCase):
    def test_may_hoan_hao(self):
        """Đầu bút đúng tuyệt đối: ngay trước mỗi xung nó chậm trọn một bước. 800 bước thì quá ngưỡng, 3200 thì không."""
        nhanh = max(math.dist(HOAN_HAO(k * 0.45)[:2], HOAN_HAO(k * 0.45 + 0.45)[:2]) for k in range(800))
        a = cham(*lam(800))
        self.assertAlmostEqual(a["dong"][0]["lech"], nhanh, places=6)
        self.assertGreater(nhanh, 0.10)
        self.assertFalse(a["dat"])
        self.assertEqual(a["rieng_mm"]["mat_buoc"]["mm"], 0)
        self.assertLess(a["khep_moi_vong_mm"], 1e-9)
        b = cham(*lam(3200))
        self.assertTrue(b["dat"], b["dong"])
        self.assertAlmostEqual(b["dong"][0]["lech"], nhanh / 4, delta=2e-3)

    def test_mat_buoc(self):
        a = cham(*lam(3200, mat={800}))
        self.assertTrue(0 < a["rieng_mm"]["mat_buoc"]["mm"] < 0.10)
        self.assertGreater(a["khep_moi_vong_mm"], 0 - 1e-12)
        b = cham(*lam(3200, mat=set(range(800, 860))))
        self.assertFalse(b["dong"][2]["dat"])
        self.assertFalse(b["dat"])

    def test_dung_giua_chung(self):
        t, ch = lam(800, mat=set(range(201, 221)), vong=1)
        xung, spt, _ = ct.doc_trace(json.dumps(t), ch, MOC, DICH)
        k = ct.dung_giua_chung(xung, spt, HOAN_HAO)
        self.assertEqual((k["so_xung"], k["buoc_mat"]), (800, 20))
        self.assertAlmostEqual(k["mat_buoc_mm"], max(math.dist(HOAN_HAO(n * 0.45)[:2], HOAN_HAO((n - min(20, max(0, n - 200))) * 0.45)[:2]) for n in range(801)), places=9)
        self.assertIsNone(ct.dung_giua_chung(ct.doc_trace(json.dumps((a := lam(800))[0]), a[1], MOC, DICH)[0], 800, HOAN_HAO))

    def test_tre_nhip(self):
        a = cham(*lam(3200, tre=lambda k: 2000 if k > 100 else 0))
        self.assertGreaterEqual(a["nhip_lech_nhat_us"], 1999)
        self.assertGreater(a["rieng_mm"]["dinh_thoi"]["mm"], 0.10)
        self.assertFalse(a["dat"])

    def test_ha_but_khi_chuyen(self):
        thap = lambda g: (*HOAN_HAO(g)[:2], min(HOAN_HAO(g)[2], 1.9))
        a = cham(*lam(3200), tai=thap)
        self.assertFalse(a["dong"][3]["dat"])

    def test_trace_sai(self):
        t, ch = lam(800)
        hong = {
            "do_that": lambda x: x.update(physicallyMeasured=True),
            "co_cau_khac": lambda x: x["for"].update(contentHash="e" * 64),
            "dich_khac": lambda x: x["for"].update(targetSha256="e" * 64),
            "cau_hinh": lambda x: x["source"].update(configSha256="0" * 64),
            "co_buoc": lambda x: x["drive"]["step"].update(num=1),
            "goc_noi_sai": lambda x: x["events"][50].update(angleDeg=1.0),
            "bo_mot_xung": lambda x: (x["events"].pop(50), [e.update(seq=i) for i, e in enumerate(x["events"])]),
            "nguoc_gio": lambda x: x["events"][50].update(tUs=0),
        }
        for ten, sua in hong.items():
            with self.subTest(ten):
                x = copy.deepcopy(t)
                sua(x)
                with self.assertRaises(ct.TraceSai):
                    cham(x, ch)
        with self.assertRaises(ct.TraceSai):
            cham(*lam(800, vong=2))


if __name__ == "__main__":
    unittest.main()
