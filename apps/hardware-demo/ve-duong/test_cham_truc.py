# SPDX-License-Identifier: MIT
"""Thử bộ chấm lần chạy trục bằng trace tự viết: đúng phải ra đúng số, từng chỗ hỏng phải bị thấy."""
import copy
import hashlib
import json
import math
import os
import sys
import unittest
import unittest.mock
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent)]
import bai  # noqa: E402
import cham_truc as ct  # noqa: E402
import de_bai as db  # noqa: E402
import phan_vi_du as pv  # noqa: E402

CAN = {"contentHash": "c" * 64, "targetSha256": "d" * 64, "proofSha256": "e" * 64}
DS = db.doan(db.CHUAN)
HOAN_HAO = lambda goc: db.tai(DS, goc)[0]


def lam(spt=800, mat=(), tre=lambda k: 0, vong=3):
    """Trace của một máy quay đều. `mat` là các xung (từ 1) mà mô hình không đi theo."""
    ch = json.dumps({"config": {"stepsPerTurn": spt, "ticks": 2e6 / spt, "speedDegPerS": 360, "fault": None, "program": [{"do": "home"}, {"do": "turn", "degrees": 360 * vong}]}, "firmware": {"sha256": "f" * 64}})
    nhip, e, that = 1e6 / spt, [], 0
    o = lambda n: {"steps": n, "angleDeg": n * 360 / spt, "angleMod360Deg": n * 360 / spt % 360}
    dat = lambda us, kind, n: e.append({"seq": len(e), "tUs": us, "kind": kind, **o(n), "model": o(that), "observed": None})
    dat(1000, "start", 0)
    e[0]["observed"] = {"sensor": "goc", "angleDeg": None, "active": True}
    for k in range(1, spt * vong + 1):
        that += k not in mat
        dat(round(5000 + nhip * k) + tre(k), "step", k)
    dat(e[-1]["tUs"] + 10, "stop", spt * vong)
    g = math.gcd(360, spt)
    return {"schema": "hsa.drive-trace/v1", "id": "truc_thu", "physicallyMeasured": False, "clock": {"unit": "us", "cycleUs": 1000000, "startUs": round(e[1]["tUs"] - nhip)}, "sensors": [{"id": "goc", "kind": "home", "model": "thử"}], "source": {"commands": "firmware_simulated", "firmwareSha256": "f" * 64, "configSha256": hashlib.sha256(ch.encode()).hexdigest()}, "for": dict(CAN), "drive": {"step": {"num": 360 // g, "den": spt // g}, "zeroDeg": 0, "turn": "ccw_seen_from_plus_z"}, "events": e}, ch


def _goc(m, spt=3200):
    return {"steps": m, "angleDeg": m * 360 / spt, "angleMod360Deg": m * 360 / spt % 360}


def cham(t, ch, tai=HOAN_HAO, de=db.CHUAN, nguon="firmware_simulated", **them):
    xung, spt, _ = ct.doc_trace(json.dumps(t), ch, CAN, nguon)
    return ct.cham(de, xung, spt, tai, **them)


def xau(k):
    return {ten: d["trang_thai"] for ten, d in k["dong"].items() if d["trang_thai"] != ct.P}


def trong(*loai):
    """Tư thế đúng mục tiêu, trừ trong các loại đoạn này thì cộng thêm (dx, dy, dz)."""
    def lam_(dx=0.0, dy=0.0, dz=0.0):
        def o(goc):
            p, d = db.tai(DS, goc)
            return (p[0] + dx, p[1] + dy, p[2] + dz) if d["loai"] in loai else p
        return o
    return lam_


class ThuChamTruc(unittest.TestCase):
    def test_may_hoan_hao(self):
        """Đầu bút đúng tuyệt đối: ngay trước mỗi xung nó chậm trọn một bước. 800 bước thì quá ngưỡng, 3200 thì không."""
        nhanh = max(math.dist(HOAN_HAO(k * 0.45)[:2], HOAN_HAO(k * 0.45 + 0.45)[:2]) for k in range(800))
        a = cham(*lam(800))
        self.assertAlmostEqual(a["dong"]["xy_max"]["lech"], nhanh, places=6)
        self.assertGreater(nhanh, 0.10)
        self.assertFalse(a["dat"])
        self.assertEqual(a["rieng_mm"]["mat_buoc"]["mm"], 0)
        self.assertLess(a["dong"]["khep"]["lech"], 1e-9)
        b = cham(*lam(3200))
        self.assertTrue(b["dat"], b["dong"])
        self.assertAlmostEqual(b["dong"]["xy_max"]["lech"], nhanh / 4, delta=2e-3)

    def test_mat_buoc(self):
        a = cham(*lam(3200, mat={800}))
        self.assertTrue(0 < a["rieng_mm"]["mat_buoc"]["mm"] < 0.10)
        self.assertGreater(a["dong"]["khep"]["lech"], 0 - 1e-12)
        b = cham(*lam(3200, mat=set(range(800, 860))))
        self.assertFalse(b["dong"]["mat_buoc"]["dat"])
        self.assertFalse(b["dat"])

    def test_dung_giua_chung(self):
        t, ch = lam(800, mat=set(range(201, 221)), vong=1)
        xung, spt, _ = ct.doc_trace(json.dumps(t), ch, CAN)
        k = ct.dung_giua_chung(xung, spt, HOAN_HAO)
        self.assertEqual((k["so_xung"], k["buoc_mat"]), (800, 20))
        self.assertAlmostEqual(k["mat_buoc_mm"], max(math.dist(HOAN_HAO(n * 0.45)[:2], HOAN_HAO((n - min(20, max(0, n - 200))) * 0.45)[:2]) for n in range(801)), places=9)
        self.assertIsNone(ct.dung_giua_chung(ct.doc_trace(json.dumps((a := lam(800))[0]), a[1], CAN)[0], 800, HOAN_HAO))

    def test_tre_nhip(self):
        a = cham(*lam(3200, tre=lambda k: 2000 if k > 100 else 0))
        self.assertGreaterEqual(a["nhip_lech_nhat_us"], 1999)
        self.assertGreater(a["rieng_mm"]["dinh_thoi"]["mm"], 0.10)
        self.assertFalse(a["dat"])

    def test_ha_but_khi_chuyen(self):
        thap = lambda g: (*HOAN_HAO(g)[:2], min(HOAN_HAO(g)[2], 1.9))
        a = cham(*lam(3200), tai=thap)
        self.assertFalse(a["dong"]["z_chuyen"]["dat"])

    def test_p0_z_theo_gio(self):
        """QC: dời giờ một cụm xung lúc bút đang hạ. XY không đổi một chút nào, chỉ Z thấy."""
        t, ch = lam(3200)
        a, b = cham(t, ch), cham(ct.dich_cum(t), ch, nguon="schedule")
        self.assertTrue(a["dat"], xau(a))
        self.assertEqual((b["dat"], b["ket_luan"], xau(b)), (False, ct.F, {"z_theo_lich": ct.F}))
        self.assertEqual(a["dong"]["xy_max"]["lech"], b["dong"]["xy_max"]["lech"])
        self.assertGreater(b["dong"]["z_theo_lich"]["lech"], 0.18)
        with self.assertRaises(ct.TraceSai):  # trace thử không được nhận là lần chạy firmware
            cham(ct.dich_cum(t), ch)

    def test_tung_dieu_kien(self):
        """Mỗi điều kiện bị phạm một mình, sát hai phía của ngưỡng."""
        for ten, lam_, duoi, tren in (("z_ve", lambda v: trong("ve")(dz=v), 0.0499, 0.0501), ("xy_nhac_ha", lambda v: trong("nhac")(dx=v), 0.0499, 0.0501), ("z_theo_lich", lambda v: trong("chuyen")(dz=v), 0.0999, 0.1001)):
            with self.subTest(ten):
                self.assertEqual(xau(cham(*lam(3200), tai=lam_(duoi))), {})
                self.assertEqual(xau(cham(*lam(3200), tai=lam_(tren))), {ten: ct.F})
        thap = json.loads(json.dumps(db.CHUAN))
        thap["z_cao"] = 2.05
        thap["moc"] = [[g, d, 2.05 if z else 0.0] for g, d, z in thap["moc"]]
        ds = db.doan(thap)
        for cao, cho in ((2.0, {}), (1.9999, {"z_chuyen": ct.F})):
            def tai(goc, cao=cao):
                p, d = db.tai(ds, goc)
                return (p[0], p[1], cao) if d["loai"] == "chuyen" else p
            self.assertEqual(xau(cham(*lam(3200), tai=tai, de=thap)), cho)

    def test_rms(self):
        """Răng cưa của trục bước: trung bình bình phương là 1/3 bình phương quãng một bước; trung bình s'² là 10/7."""
        for spt in (800, 3200):
            can = math.sqrt(sum((math.dist(d["a"][:2], d["b"][:2]) / (d["den"] - d["tu"]) * 360 / spt) ** 2 / 3 * 10 / 7 * (d["den"] - d["tu"]) / 360 for d in DS))
            self.assertAlmostEqual(cham(*lam(spt))["dong"]["xy_rms"]["lech"] / can, 1, delta=0.01)
        lech = lambda goc: (lambda p, d: (p[0] + 0.065, p[1], p[2]) if d["loai"] not in ("nhac", "ha") and 1 < goc % 30 < 29 else p)(*db.tai(DS, goc))
        self.assertEqual(xau(cham(*lam(3200), tai=lech)), {"xy_rms": ct.F})

    def test_nguyen_ham(self):
        """Nguyên hàm và Simpson phải ra cùng một số, và cùng số với tổng mịn."""
        for d in DS:
            thay = (d["a"][0] + 0.03, d["a"][1] - 0.02)
            g = lambda u: math.dist(thay, [p + (q - p) * db.s(u) for p, q in zip(d["a"][:2], d["b"][:2])]) ** 2
            for u0, u1 in ((0.0, 1.0), (0.2, 0.7), (0.5, 0.5009), (0.5, 0.5011)):
                n = 2000
                min_ = sum(g(u0 + (u1 - u0) * (i + 0.5) / n) for i in range(n)) / n
                self.assertAlmostEqual(ct._binh_phuong(thay, d, u0, u1), min_, delta=1e-5 * (1 + min_))

    def test_khep_tung_vong(self):
        """Vòng đầu khép lệch rồi tự bù lại ngay sau đó. Đề bỏ khoảng dừng cuối để lệch pha ở đó còn thấy được."""
        de = {**db.CHUAN, "moc": [*db.CHUAN["moc"][:-2], db.CHUAN["moc"][-1]]}
        ds = db.doan(de)
        tai = lambda goc: db.tai(ds, goc)[0]

        def hut(n):
            t, ch = lam(3200)
            for e in t["events"]:
                if 3180 < e["steps"] < 3220 and e["kind"] == "step":
                    m = e["steps"] - n
                    e["model"] = _goc(m)
            return t, ch
        # Hụt 5 bước thì chỗ khép vẫn trong ngưỡng; chỉ phép đếm bước ở cuối vòng nói trục đã mất đồng bộ.
        self.assertEqual(xau(cham(*hut(5), tai=tai, de=de)), {"dung_pha": ct.F})
        k = cham(*hut(60), tai=tai, de=de)
        self.assertEqual(xau(k), {"khep": ct.F, "dung_pha": ct.F})
        self.assertAlmostEqual(k["dong"]["khep"]["goc"], 360, places=6)

    def test_so_vong(self):
        ch = lam(800, vong=1)
        self.assertEqual(xau(cham(*lam(3200, vong=1), so_vong=1)), {"so_vong": ct.I})
        self.assertEqual(cham(*lam(3200, vong=1), so_vong=1)["ket_luan"], ct.I)
        self.assertEqual(xau(cham(*ch))["thu_tu"], ct.F)
        # Đủ xung ở sự kiện cuối, nhưng hết giờ rồi mới phát xong.
        self.assertEqual(cham(*lam(3200, tre=lambda k: max(0, k - 9400) * 400))["dong"]["thu_tu"]["trang_thai"], ct.F)
        thua = lam(3200)
        for e in thua[0]["events"]:
            if e["steps"] >= 9000:
                m = e["steps"] + 3200
                e["model"] = _goc(m)
        self.assertEqual(cham(*thua)["dong"]["thu_tu"]["trang_thai"], ct.F)

    @unittest.skipUnless(os.environ.get("CAD3D_SRC"), "chưa đặt CAD3D_SRC tới checkout đã ghim")
    def test_dap_so_cua_cad3d(self):
        """Các lịch chạy mà CAD3D tính đáp số bằng công thức kín. Đầu bút trùng mục tiêu, nên mọi sai số là của giờ."""
        mau = Path(os.environ["CAD3D_SRC"]) / "apps/parametric/tests/fixtures"
        bo, moi = (json.loads((mau / n / "timed-cases.json").read_text(encoding="utf-8")) for n in ("round10-1", "round11"))
        self.assertTrue(len(bo["cases"]) >= 10 and len(bo["since9"]) >= 5 and len(moi["cases"]) >= 20)
        bo_qua = []
        for c in [*bo["cases"], *bo["since9"], *moi["cases"]]:
            r, pha = c["run"], c["target"].get("phase", 0)
            if pha and r.get("zeroDeg") != 0:  # trục của Lab luôn rời gốc ở 0°
                bo_qua.append(c["name"])
                continue
            de, tai, cac_doan = db.CHUAN, HOAN_HAO, None
            if "whole" in c["target"]:
                w = c["target"]["whole"]
                if w["levels"]["drawing"]:  # bộ chấm này chỉ nhận đề vẽ ở Z = 0, xem ho_tro
                    bo_qua.append(c["name"])
                    continue
                diem = [w["start"], *w["segments"]]
                de = {"diem": {str(i): x["at"][:2] for i, x in enumerate(diem)}, "moc": [[x.get("to", 0), str(i), x["at"][2]] for i, x in enumerate(diem)]}
                tai = lambda goc, ds=db.doan(de): db.tai(ds, goc)[0]
            if pha:  # vòng của đề bắt đầu ở 340°, nên lúc 0° đang ở giữa một đoạn: đoạn đó nằm ở cả hai đầu vòng
                doi = [{**d, "tu": d["tu"] + k + pha, "den": d["den"] + k + pha} for k in (-360, 0) for d in DS]
                cac_doan = [d for d in doi if d["den"] > 0 and d["tu"] < 360]
                tai = lambda goc: HOAN_HAO((goc - pha) % 360)
            spt, xung = r["stepsPerTurn"], []
            for n in range(1, spt * r["turns"] - r.get("missing", 0) + 1):
                mat = r["lost"]["steps"] if "lost" in r and n >= r["lost"]["after"] else 0
                tre = next((x["byUs"] for x in r.get("moved", []) if x["from"] <= n <= x["to"]), 0)
                us = r["startUs"] + n * r["cycleUs"] / spt
                xung.append(((math.floor(us + 1e-9) if r.get("wholeUs") else us) + tre, n, n - mat + r.get("ahead", 0)))
            dich = {"tolerance": {"xyMax": c["target"].get("xyMax", 0.1)}}
            with unittest.mock.patch.dict(ct.TC, do_moi_giay=360e6 / r["cycleUs"]), unittest.mock.patch.object(db, "doan", (lambda _: cac_doan) if cac_doan else db.doan):
                k = ct.cham(de, xung, spt, tai, dich=dich, so_vong=r["turns"], lech_dau=r.get("ahead", 0))
            if "turnEnds" in c:  # đáp số của vòng 10 không biết hạn và pha, nên lời chung của nó không phải lời chung bây giờ
                self.assertEqual((k["ket_luan"], k["tren_duong"], k["dung_lich"]), (c["timed"], c["onPath"], c["onTime"]), c["name"])
                self.assertEqual(len(k["cuoi_vong"]), len(c["turnEnds"]), c["name"])
                for co, can in zip(k["cuoi_vong"], c["turnEnds"]):
                    for ten, so in can.items():
                        with self.subTest(f"{c['name']} vòng {can['turn']} {ten}"):
                            self.assertEqual(co[ten] is None, so is None)
                            if so is not None:
                                self.assertAlmostEqual(co[ten], so, delta=1e-6)
            for ten, khoa in {**bai.DOI, "thu_tu": "order"}.items():
                if khoa not in c["checks"]:  # đáp số của bản 1 chưa có hai dòng này
                    continue
                d, can = k["dong"][ten], c["checks"][khoa]
                with self.subTest(f"{c['name']} {khoa}"):
                    self.assertEqual(d["trang_thai"], can["status"], d)
                    self.assertTrue(d["nguong"] == can["limit"] or abs(d["nguong"] - can["limit"]) <= 1e-9, d)
                    if can["value"] is not None:
                        self.assertAlmostEqual(d["lech"], can["value"], delta=1e-6 if khoa == "deadline" else 1e-9)
                    if can["angleDeg"] is not None and (can["value"] is None or can["value"] > 1e-9):
                        xa = abs(d["goc"] - can["angleDeg"]) % 360
                        self.assertLess(min(xa, 360 - xa), 1e-6, d)
        self.assertEqual(bo_qua, ["anotherPhase", "anotherPhase", "drawnHigherUp", "drawnHigherUpAndTooLow"])

    def test_nguong_cua_de(self):
        rong = {"tolerance": {"zMax": 0.5, "xyMax": 0.5}, "levels": {"clear": 1}}
        self.assertEqual(ct.nguong(rong), ct.nguong())
        chat = cham(*lam(3200), dich={"tolerance": {"zMax": 0.01}, "levels": {"clear": 2.4}})
        self.assertEqual((xau(chat), chat["dong"]["z_theo_lich"]["nguong"], chat["dong"]["z_chuyen"]["nguong"]), ({"z_theo_lich": ct.F}, 0.01, 2.4))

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
            "hai_xung_cung_gio": lambda x: x["events"][50].update(tUs=x["events"][49]["tUs"]),
            "goc_cho_cong_tac": lambda x: x["events"][0]["observed"].update(angleDeg=0.0),
            "quen_ve_goc": lambda x: x["events"][0].update(observed=None),
            "nguon_thu": lambda x: x["source"].update(commands="schedule"),
            "chu_ky": lambda x: x["clock"].update(cycleUs=2000000),
            "bang_chung_khac": lambda x: x["for"].update(proofSha256="0" * 64),
            "goc_trong_vong": lambda x: x["events"][1].update(angleMod360Deg=123),
            "goc_trong_vong_cua_mo_hinh": lambda x: x["events"][1]["model"].update(angleMod360Deg=123),
            "goc_khong": lambda x: x["drive"].update(zeroDeg=90),
            "chieu": lambda x: x["drive"].update(turn="cw"),
            "gio_dau": lambda x: x["clock"].update(startUs=x["clock"]["startUs"] - 5),
            "don_vi_gio": lambda x: x["clock"].update(unit="ms"),
            "cam_bien_la": lambda x: x["events"][0]["observed"].update(sensor="la"),
            "khong_co_mo_hinh": lambda x: x["events"][9].update(model=None),
        }
        for ten, sua in hong.items():
            with self.subTest(ten):
                x = copy.deepcopy(t)
                sua(x)
                with self.assertRaises(ct.TraceSai):
                    cham(x, ch)
        ngan = xau(cham(*lam(800, vong=2)))
        self.assertEqual((ngan["thu_tu"], ngan["so_vong"]), (ct.F, ct.F))

    def test_dung_han(self):
        """Xung cuối vòng muộn đúng một nhịp cộng 1 µs thì đạt, hơn nữa thì trượt. Đầu bút đứng yên nên không dòng nào khác thấy."""
        nhip = 1e6 / 3200
        for v in (1, 2, 3):
            for us, cho in ((nhip + 1, {}), (nhip + 1.001, {"dung_han": ct.F}), (-nhip - 1, {}), (-nhip - 1.001, {"dung_han": ct.F})):
                xung = [(5000 + k * nhip + (us if k == v * 3200 else 0), k, k) for k in range(1, 9601)]
                xung[v * 3200:v * 3200 + 2] = [(t + 200, a, b) if us > 0 else (t, a, b) for t, a, b in xung[v * 3200:v * 3200 + 2]]
                if us < 0:  # hai xung ngay trước phải nhường chỗ, giờ vẫn tăng
                    xung[v * 3200 - 3:v * 3200 - 1] = [(xung[v * 3200 - 1][0] - 200 + 100 * i, a, b) for i, (_, a, b) in enumerate(xung[v * 3200 - 3:v * 3200 - 1])]
                k = ct.cham(db.CHUAN, xung, 3200, HOAN_HAO)
                self.assertEqual(xau(k), cho, (v, us))
                if abs(us) > nhip:
                    self.assertAlmostEqual(k["dong"]["dung_han"]["lech"], abs(us), places=6)
                    self.assertAlmostEqual(k["cuoi_vong"][v - 1]["offUs"], us, places=6)
                    self.assertAlmostEqual(k["dong"]["dung_han"]["nguong"], nhip + 1, places=9)
        muon = lam(3200)
        pv.tre_cum_cuoi(muon[0])
        sach, tre = cham(*lam(3200)), cham(*muon)
        self.assertEqual(xau(tre), {"dung_han": ct.F})
        for ten in ("xy_max", "z_theo_lich", "khep", "mat_buoc"):
            self.assertEqual(sach["dong"][ten]["lech"], tre["dong"][ten]["lech"], ten)

    def test_dung_pha(self):
        t, ch = lam(3200)
        pv.mo_hinh_hut(t)
        k = cham(t, ch)
        self.assertEqual((xau(k), k["dong"]["dung_pha"]["lech"], k["dong"]["khep"]["lech"]), ({"dung_pha": ct.F}, 1, 0.0))
        # Lệch sẵn lúc vừa về gốc nằm nguyên trong XY và Z, không phải mất đồng bộ.
        xung = [(5000 + n * 312.5, n, n - 1) for n in range(1, 9601)]
        self.assertTrue(ct.cham(db.CHUAN, xung, 3200, HOAN_HAO, lech_dau=-1)["dong"]["dung_pha"]["dat"])

    def test_thieu_xung_cuoi(self):
        t, ch = lam(3200)
        pv.cat_xung_cuoi(t)
        k = cham(t, ch)
        self.assertEqual([(k["dong"][n]["trang_thai"], k["dong"][n]["lech"]) for n in ("dung_han", "dung_pha", "thu_tu")], [(ct.F, None)] * 3)
        self.assertIn("9600", k["dong"]["dung_han"]["vi_sao"])

    def test_ho_tro(self):
        dich = {"start": {"angle": 0}, "levels": {"drawing": 0}, "turn": "ccw_seen_from_plus_z", "law": "poly345"}
        ch = lam(800)[1]
        self.assertIsNone(ct.ho_tro(dich, ch))
        for ten, d in (("target.start.angle là 30", {"start": {"angle": 30}}), ("target.levels.drawing là 1", {"levels": {"drawing": 1}}), ("target.turn", {"turn": "cw"}), ("target.law", {"law": "linear"})):
            with self.assertRaisesRegex(ct.KhongHoTro, ten):
                ct.ho_tro({**dich, **d}, ch)
        for ten, sua in (("config.speedDegPerS là 180", {"speedDegPerS": 180}), ("config.program", {"program": [{"do": "home"}, {"do": "turn", "degrees": -1080}]}), ("config.program", {"program": [{"do": "turn", "degrees": 1080}]}), ("config.program", {"program": None})):
            c = json.loads(ch)
            c["config"].update(sua)
            with self.assertRaisesRegex(ct.KhongHoTro, ten):
                ct.ho_tro(dich, json.dumps(c))


if __name__ == "__main__":
    unittest.main()
