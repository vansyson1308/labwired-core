# SPDX-License-Identifier: MIT
"""Chấm trọn một lượt của e2e/duong.mjs, từ những tệp nó ghi lại. Cần Open CASCADE.

    python -I bai.py THƯ_MỤC_DUONG --ghi KQ.json [--ghim THƯ_MỤC] [--cad-sha SHA] [--lab-sha SHA]

`--ghim` là hợp đồng và chính sách của đúng commit CAD3D (ghim.py); mặc định là thư mục ghim cạnh chuong-trinh trong
gói bằng chứng. `--cad-sha` và `--lab-sha` là hai commit mà người chấm lấy ở nơi khác: khác thì không chấm.

Mã thoát: 0 mọi việc như phải có, 1 có việc sai, 2 còn việc chưa chấm được. Kết quả phải có của từng lần chạy trục
được ghi trước trong PHAI_CO và xét riêng: 3200 bước sạch phải đạt, 800 bước sạch phải trượt đúng vì XY. Một mức
đạt không bù cho mức kia. Ứng dụng phải nói đúng từng dòng của bảng, không chỉ đúng câu kết luận.
"""

import argparse
import hashlib
import json
import platform
import sys
from concurrent.futures import ProcessPoolExecutor
from importlib.metadata import version
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE)]
import cham  # noqa: E402
import cham_truc  # noqa: E402
import de_bai  # noqa: E402
import ghim  # noqa: E402
import pham_vi  # noqa: E402
import kiem_duong as kd  # noqa: E402

P, F, B = "PASS", "FAIL", "BLOCKED"
GAN = 2e-3  # mm: hai cách tính cùng một số, một bên từ bộ giải của CAD3D, một bên từ mặt cắt STEP
#: dòng của bộ chấm -> tên điều kiện trong báo cáo của ứng dụng
DOI = {"xy_max": "xyMax", "xy_rms": "xyRms", "z_theo_lich": "zMax", "z_ve": "zDrawing", "z_chuyen": "zClear", "xy_nhac_ha": "xyLifting", "khep": "closing", "so_vong": "turns", "dung_han": "deadline", "dung_pha": "phase"}
#: Kết quả chốt trước cho bài chuẩn: (số bước, lỗi chèn, nguồn) -> các dòng phải trượt; rỗng là phải đạt.
PHAI_CO = {(3200, None, "firmware_simulated"): set(), (800, None, "firmware_simulated"): {"xy_max"}, (3200, None, "schedule"): {"z_theo_lich"}}
TICH_HOP = "hsa.path-integration/v3"


def thieu_bai(bai):
    """So với bộ đề sinh lại từ seed: mọi đề không làm được phải bị từ chối, mọi đề làm được phải có hồ sơ. @returns [tên]"""
    v = de_bai.bien_the(bai["seed"])
    can = [f"từ chối {k['de']['ten']}" for k in v["khong_the"]] + ["hồ sơ chuan", "hồ sơ chuan-r2"] + [f"hồ sơ bien-the-{i}" for i in range(1, len(v["lam_duoc"]) + 1)]
    co = [f"từ chối {t['ten']}" for t in bai["tu_choi"]] + [f"hồ sơ {b['ten']}" for b in bai["bai"]]
    return [x for x in can if co.count(x) != 1]


def tu_choi(t):
    """Một đề không thể phải bị từ chối đúng lý do và đúng chỗ. @returns câu lỗi hoặc None"""
    can = {"quá dốc": ("path_infeasible", None), "không khép kín": ("invalid_target", "target_open")}[t["vi_sao"]]
    c = t["cad"]
    if c["code"] != can[0]:
        return f"mã {c['code']}, chờ {can[0]}"
    ds = [p for p in c["problems"] if can[1] is None or p["code"] == can[1]]
    if not ds or not all(p.get("reason") for p in ds):
        return "không nêu lý do"
    tu, den = t["goc"]
    dung = lambda p: f"d{t['doan']}" == p.get("segment") or (p.get("from") is not None and p["from"] < den and p["to"] > tu)
    return None if any(map(dung, ds)) else f"không chỉ đúng đoạn {t['doan']}, {tu}° tới {den}°"


def _hoi(noi, b):
    return json.loads((noi / b["de"]).read_text(encoding="utf-8")), cham.doc_goc(noi / b["goc"])


def _goi(viec):
    noi, b = Path(viec[0]), viec[1]
    de, hoi = _hoi(noi, b)
    return kd.kiem((noi / b["goi"]).read_bytes(), de, hoi, cad=cham.doc_duong(noi / b["cad"]), moc=b["moc"], goi_sha=b["goi_sha256"], nguon_khai=b.get("nguon_khai"))


def _pha(viec):
    noi, b, cu = Path(viec[0]), viec[1], viec[2]
    de, hoi = _hoi(noi, b)
    return kd.pha((noi / b["goi"]).read_bytes(), de, hoi, (noi / cu).read_bytes() if cu else None, nguon_khai=b.get("nguon_khai"))


def _duong(viec):
    """Đầu bút ở mọi góc trục dừng được, tính lại từ STEP."""
    noi, b, spt = Path(viec[0]), viec[1], viec[2]
    _, bao, duong = kd.tai_lap(kd.mo((noi / b["goi"]).read_bytes()), cham_truc.goc_can(spt), [])
    if duong is None:
        raise RuntimeError(json.dumps(bao, ensure_ascii=False)[:600])
    return {p[0]: tuple(p[1:4]) for p in duong}


def ban_cu(bao, tich):
    """Câu nói báo cáo của ứng dụng thuộc bản cũ, hoặc None. Lời đạt của bản cũ không trả lời câu hỏi hiện nay:
    không phải sai, mà là thiếu, nên việc đó là CHƯA chấm được chứ không thành ĐẠT."""
    if tich.get("schema") == TICH_HOP and bao["layers"]["total"].get("checks"):
        return None
    return f"báo cáo của ứng dụng là {tich.get('schema')}, chưa có bảng điều kiện theo thời gian; phải chạy lại bằng bản mới"


def so_ung_dung(t, k, bao):
    """Ứng dụng tự nói gì về lần chạy này, có đúng với số vừa tính không, từng dòng một. @returns [câu lỗi]"""
    tang = bao["layers"]
    ra = _so_bang(tang["total"]["checks"], k)
    tat = [d["trang_thai"] for ten, d in k["dong"].items() if ten != "mat_buoc"]
    can = F if F in tat else cham_truc.I if cham_truc.I in tat else P
    if tang["total"]["state"] != can:
        ra.append(f"total: ứng dụng {tang['total']['state']}, tính lại {can}")
    so, mat = (tang["stepLoss"]["worst"] or {}).get("mm"), k["dong"]["mat_buoc"]
    if so is None or abs(so - mat["lech"]) > GAN or (tang["stepLoss"]["state"] == P) != mat["dat"]:
        ra.append(f"stepLoss: ứng dụng {tang['stepLoss']['state']} {so}, tính lại {mat['lech']:.5f} mm")
    if t["loi"] and mat["lech"] <= 0:
        ra.append("chèn mất bước mà không thấy lệch")
    if k["ket_luan"] != P and bao["overall"] == P:
        ra.append("không đạt mà ứng dụng vẫn nói đạt cả chuỗi")
    return ra


def _so_bang(bang, k):
    """Bảng của ứng dụng đặt cạnh bảng tính lại: cùng ngưỡng, cùng số, cùng trạng thái ở từng dòng."""
    ra = []

    def khac(duong, thay, phai):
        ra.append(f"{duong}: ứng dụng nói {json.dumps(thay)}, tính lại {json.dumps(phai)}")

    thu_tu = (bang.get("order") or {}).get("status")
    if thu_tu != k["dong"]["thu_tu"]["trang_thai"]:
        khac("order.status", thu_tu, k["dong"]["thu_tu"]["trang_thai"])
    for ten, khoa in DOI.items():
        d, c = k["dong"][ten], bang.get(khoa)
        if not c:
            ra.append(f"{khoa}: ứng dụng không có dòng này")
            continue
        if (c["limit"] is None) != (d["nguong"] is None) or abs(c["limit"] - d["nguong"]) > 1e-9:
            khac(f"{khoa}.limit", c["limit"], d["nguong"])
        if c["status"] != d["trang_thai"]:
            khac(f"{khoa}.status", c["status"], d["trang_thai"])
        if (c["value"] is None) != (d["lech"] is None) or (d["lech"] is not None and abs(c["value"] - d["lech"]) > GAN):
            khac(f"{khoa}.value", c["value"], d["lech"])
    return ra


def so_mong_doi(t, k):
    """Lần chạy này có ra đúng kết quả đã chốt trước không. Lần không chốt trước thì không nói gì."""
    can = PHAI_CO.get((t["buoc"], None if not t["loi"] else "", t.get("nguon", "firmware_simulated")))
    if can is None:
        return []
    co = {ten for ten, d in k["dong"].items() if d["trang_thai"] == F}
    if co == can and (k["ket_luan"] == P) == (not can):
        return []
    ten = lambda ds: ", ".join(k["dong"][x].get("viec", x) for x in sorted(ds)) or "không dòng nào"
    return [f"phải trượt đúng ở: {ten(can)}; thực tế: {ten(co)}" if can else f"phải đạt mọi dòng, thực tế {k['ket_luan']} ở: {ten(co)}"]


def ky_vong(goi_byte, goi, ban, g):
    """Những mã mà một báo cáo tích hợp PHẢI nêu, băm lại từ các byte trong gói và từ bộ ghim; không lấy từ báo cáo."""
    m, dich = json.loads(goi["manifest.json"]), json.loads(goi["target.json"])
    return {
        "scope": pham_vi.pham_vi(json.loads(goi["project.json"])["model"], dich["tool"], dich["frame"]),
        "policy": g["policy"],
        "proof": {"sha256": kd.sha(goi["path-proof.json"]), "packageSha256": kd.sha(goi_byte), "contentHash": m["contentHash"], "targetSha256": kd.sha(goi["target.json"]), "revision": m["revision"]},
        "programs": {"cad3dCommit": ban["cad3d"], "labCommit": ban["labwired"], "contractSha256": g["contractSha256"]},
    }


def cua_trace(can):
    """Phần của ky_vong mà chính trace cũng phải nêu."""
    p = can["proof"]
    return {"contentHash": p["contentHash"], "targetSha256": p["targetSha256"], "proofSha256": p["sha256"]}


def so_tich_hop(t, can, chu, trace, cau_hinh, bao, k, goi):
    """Báo cáo tích hợp: đúng những tệp nó nêu tên, đúng số, và kết luận không cao hơn phần thấp nhất của nó.

    Mã băm chỉ nói tệp chưa đổi. Sửa một số rồi băm lại thì mã vẫn khớp, nên từng số cũng được tính lại, và từng mã
    được đối với `can`. Mỗi lỗi nêu đường dẫn trường, giá trị thấy và giá trị phải có.
    """
    d = json.loads(chu)
    ra, sha = [], lambda x: hashlib.sha256(x).hexdigest()

    def bang(duong, thay, phai, gan=0):
        so = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
        dung = abs(thay - phai) <= gan if so(thay) and so(phai) else thay is phai if isinstance(phai, bool) or phai is None else thay == phai
        if not dung:
            ra.append(f"tích hợp: {duong} là {json.dumps(thay, ensure_ascii=False)}, phải là {json.dumps(phai, ensure_ascii=False)}")

    dong = pham_vi.chuyen_dong(json.loads(goi["project.json"])["model"])
    bang("schema", d.get("schema"), TICH_HOP)
    bang("physicallyMeasured", d.get("physicallyMeasured"), False)
    for phan, muc in can.items():
        for ten, v in muc.items():
            co = (d.get(phan) or {}).get(ten)
            if (phan, ten) == ("scope", "notJudged") and isinstance(co, list) and set(v) <= set(co) <= dong and len(set(co)) == len(co):
                continue  # kể thêm chi tiết chuyển động có thật là nói ít đi, không phải nói quá
            bang(f"{phan}.{ten}", sorted(co) if isinstance(v, list) and isinstance(co, list) else co, v)
    khai, tr = json.loads(trace)["source"], d["traces"]
    bang("traces.length", len(tr), 1)
    for i, x in enumerate(tr):
        for ten, v in (("file", t.get("ten_trace") or t["tep"]["trace"]), ("sha256", sha(trace)), ("configSha256", sha(cau_hinh)), ("commands", khai["commands"]), ("firmwareSha256", khai["firmwareSha256"])):
            bang(f"traces[{i}].{ten}", x.get(ten), v)
    tang = d["layers"]
    bang("layers.mechanical.status", tang["mechanical"]["status"], json.loads(goi["path-proof.json"])["status"])
    phai = {"timed" if n == "total" else n: x["state"] for n, x in bao["layers"].items()}
    if k:
        phai |= {"onPath": k["tren_duong"], "onTime": k["dung_lich"], "timed": k["ket_luan"]}
    bang("layers", sorted(tang), sorted({*phai, "onPath", "onTime"}))
    for ten, x in phai.items():
        x = B if ten == "drive" and khai["commands"] != "firmware_simulated" else x
        t_ = tang.get(ten) or {}
        bang(f"layers.{ten}.status", t_.get("status"), x)
        bang(f"layers.{ten}.basis", t_.get("basis"), None if x == B else "inherited" if ten == "mechanical" else "recomputed")
    if khai["commands"] != "firmware_simulated" and tang["drive"]["status"] == P:
        ra.append("tích hợp: layers.drive.status là PASS mà trace là nguồn thử")
    if k:
        ra += [f"tích hợp: checks.{x}" for x in _so_bang(d["checks"], k)]
        lich = d["schedule"] or {}
        for ten, v in (("stepsPerTurn", t["buoc"]), ("turns", cham.TC["chay_theo_thoi_gian"]["so_vong"]), ("cycleUs", k["chu_ky_us"]), ("startUs", k["khoang_xet_us"][0]), ("tickUs", cham.TC["chay_theo_thoi_gian"]["dong_ho_us"])):
            bang(f"schedule.{ten}", lich.get(ten), v, 1e-6)
        bang("turnEnds.length", len(d["turnEnds"]), len(k["cuoi_vong"]))
        for i, (co, phai) in enumerate(zip(d["turnEnds"], k["cuoi_vong"])):
            for ten, v in phai.items():
                bang(f"turnEnds[{i}].{ten}", co.get(ten), v, 1e-6)
    thay = {x["status"] for x in tang.values()} | {x["status"] for x in d["checks"].values()}
    bang("overall", d["overall"], next((s for s in (F, B, cham_truc.I) if s in thay), P))
    bang("overall so với trang", d["overall"], bao["overall"])
    return ra


def so_lan_dung(t, k, bao):
    """Lần chạy bị dừng giữa chừng chỉ đúng khi đã chèn lỗi, và ứng dụng không được nói gì hơn phần đã chạy."""
    ra = [] if t["loi"] else ["không chèn lỗi nào mà trục dừng giữa chừng"]
    l = bao["layers"]
    if l["drive"]["state"] != F or bao["overall"] != F:
        ra.append(f"dừng giữa chừng mà ứng dụng nói drive {l['drive']['state']}, chung {bao['overall']}")
    if l["total"]["state"] == P:
        ra.append("chưa chạy đủ vòng mà ứng dụng vẫn cho đạt theo thời gian")
    if abs((l["stepLoss"]["worst"] or {}).get("mm", 1e9) - k["mat_buoc_mm"]) > GAN:
        ra.append(f"stepLoss: ứng dụng {l['stepLoss']['worst']}, tính lại {k['mat_buoc_mm']:.5f} mm")
    if (l["stepLoss"]["state"] == P) != (k["mat_buoc_mm"] <= cham_truc.TC["mat_buoc_xy_mm"]):
        ra.append(f"stepLoss: ứng dụng {l['stepLoss']['state']}")
    return ra


def xet_truc(t, doc, can, de, dich, goi, duong):
    """Một lần chạy: trace, cấu hình, báo cáo của trang và báo cáo tích hợp, tất cả đối với các byte trong gói.

    @param doc hàm đọc một tệp theo tên thành chữ. @returns các đối số còn lại của `viec`: (sao, lỗi, thêm, chưa chấm)
    """
    trace, cau_hinh, chu_tich, bao = doc(t["tep"]["trace"]), doc(t["tep"]["config"]), doc(t["tep"]["integration"]), json.loads(doc(t["bao"]))
    cu_qua = ban_cu(bao, json.loads(chu_tich))
    them_tich = lambda k: [] if cu_qua else so_tich_hop(t, can, chu_tich, trace.encode(), cau_hinh.encode(), bao, k, goi)
    try:
        cham_truc.ho_tro(dich, cau_hinh)
        xung, n, c = cham_truc.doc_trace(trace, cau_hinh, cua_trace(can), t.get("nguon", "firmware_simulated"))
        if c.get("fault") != t["loi"]:
            raise cham_truc.TraceSai(f"config.fault là {json.dumps(c.get('fault'))}, lần chạy khai {json.dumps(t['loi'])}")
        dung = cham_truc.dung_giua_chung(xung, n, duong)
        k = cham_truc.cham(de, xung, n, duong, json.loads(trace)["events"][0]["model"]["steps"], dich)
    except cham_truc.KhongHoTro as e:
        return "", f"ngoài phạm vi, không chấm: {e}", None, True
    except cham_truc.TraceSai as e:
        return "", str(e), None, False
    if dung:
        loi = so_lan_dung(t, dung, bao) + ([] if cu_qua else _so_bang(bao["layers"]["total"]["checks"], k)) + them_tich(k)
        if cu_qua and not loi:
            return "", f"firmware dừng ở xung {dung['so_xung']} đúng như ứng dụng nói; {cu_qua}", {"dung": dung}, True
        return f"mất {dung['buoc_mat']} bước, lệch tới {dung['mat_buoc_mm']:.4f} mm; firmware dừng ở xung {dung['so_xung']}, ứng dụng nói đúng như vậy", "; ".join(loi) or None, {"dung": dung, "cham": k}, False
    loi = so_mong_doi(t, k) + ([] if cu_qua else so_ung_dung(t, k, bao)) + them_tich(k)
    truot = [d["viec"] for d in k["dong"].values() if not d["dat"]]
    noi_gi = f"{'ĐẠT' if k['dat'] else 'KHÔNG ĐẠT'}{': ' + ', '.join(truot) if truot else ''}"
    if cu_qua and not loi:
        return "", f"tính lại từ trace: {noi_gi}; {cu_qua}", {"cham": k}, True
    return f"{noi_gi}; XY {k['dong']['xy_max']['lech']:.4f}, Z {k['dong']['z_theo_lich']['lech']:.4f} mm; ứng dụng nói đúng từng dòng", "; ".join(loi) or None, {"cham": k}, False


def ghim_cua(a, bai):
    """Mã của hợp đồng và chính sách, cho đúng hai commit mà người chấm chờ."""
    for ten, cho in (("cad3d", a.cad_sha), ("labwired", a.lab_sha)):
        if cho and cho != bai["ban"][ten]:
            raise ghim.GhimSai(f"dữ liệu là của {ten} {bai['ban'][ten]}, người chấm chờ {cho}")
    return ghim.doc(a.ghim, bai["ban"]["cad3d"])


def main(argv):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("noi")
    p.add_argument("--ghi", required=True)
    p.add_argument("--ghim", default=HERE.parent.parent / "ghim")
    p.add_argument("--cad-sha")
    p.add_argument("--lab-sha")
    a = p.parse_args(argv)
    sys.path.append(str(HERE.parent / "cham-hinh"))
    try:
        import doc_step  # noqa: F401
    except ImportError as e:
        print(f"CHƯA CHẤM: không dùng được Open CASCADE ({e}). Cần Python 3.13 và đúng các bản trong cham-hinh/requirements.txt", file=sys.stderr)
        return 2
    noi = Path(a.noi)
    bai = json.loads((noi / "bai.json").read_text(encoding="utf-8"))
    try:
        g = ghim_cua(a, bai)
    except ghim.GhimSai as e:
        print(f"CHƯA CHẤM: {e}", file=sys.stderr)
        return 2
    ra = {"schema": "hardware-studio.cham-bai-ve/v2", "ghim": g, "seed": bai["seed"], "ban": bai["ban"], "chinh_sach": {"tieu_chi": cham.TC["phien_ban"], "ma": hashlib.sha256((HERE / "tieu-chi.json").read_bytes()).hexdigest()}, "may_cham": {"python": platform.python_version(), "he": f"{platform.system()} {platform.machine()}", **{x: version(x) for x in ("cadquery-ocp", "vtk")}}, "viec": []}
    ma = 0

    def viec(ten, sao, loi, them=None, chua=False):
        nonlocal ma
        tt = B if chua else F if loi else P
        ma = 1 if tt == F else max(ma, 2) if tt == B and ma != 1 else ma
        ra["viec"].append({"ten": ten, "trang_thai": tt, "vi_sao": loi or sao, **(them or {})})
        print(f"{'đúng' if tt == P else 'SAI ' if tt == F else 'CHƯA'}  {ten}: {loi or sao}")

    thieu = thieu_bai(bai)
    viec("đủ mọi bài của seed, mỗi bài một lần", f"{len(bai['tu_choi'])} đề bị từ chối, {len(bai['bai'])} hồ sơ", f"thiếu hoặc trùng {', '.join(thieu)}" if thieu else None, chua=bool(thieu))
    for t in bai["tu_choi"]:
        viec(f"từ chối {t['ten']}", f"{t['cad']['code']}, đúng đoạn {t['doan']}", tu_choi(t))
    pha = json.loads((noi / bai["lech_pha"]["cad"]).read_text(encoding="utf-8"))
    viec("CAD3D tự thấy lệch pha", f"{pha.get('status') or pha.get('code')}", "CAD3D vẫn cho PASS" if pha.get("status") == P else None if bai["lech_pha"]["neu_ten"][:1] == [bai["lech_pha"]["cam"]] else f"không nêu đúng {bai['lech_pha']['cam']}, nêu {bai['lech_pha']['neu_ten']}")
    r1 = bai["r1"]
    viec("R1 sau khi có R2 và mở lại", "xuất lại đúng từng byte", None if r1["goi_sha256"] == r1["xuat_lai_sau_khi_mo_lai"] else "gói R1 đã khác")
    chuan = next(b for b in bai["bai"] if b["ten"] == "chuan")
    cu = next((b["goi"] for b in bai["bai"] if b["ten"] == "chuan-r2"), None)
    spt = max((t["buoc"] for t in bai["truc"]), default=0)
    with ProcessPoolExecutor(4) as x:
        goi = [(b, x.submit(_goi, (str(noi), b))) for b in bai["bai"]]
        f_pha = x.submit(_pha, (str(noi), chuan, cu))
        f_duong = x.submit(_duong, (str(noi), chuan, spt)) if spt else None
        for b, f in goi:
            k = f.result()
            hong = {t: v["vi_sao"] for t, v in k["tang"].items() if v["trang_thai"] != P}
            viec(f"hồ sơ {b['ten']}", f"đủ {len(k['tang'])} tầng", "; ".join(f"{t}: {v}" for t, v in hong.items()) or None, {"cham": k}, chua=k["ket_luan"] not in (P, F))
        k = f_pha.result()
        lot = [h["cach"] for h in k["hang"] if not h["bi_bat"]]
        viec("làm hỏng hồ sơ từng chỗ", f"bắt được {len(k['hang'])}/{len(k['hang'])}", f"lọt {', '.join(lot)}" if lot else None if k["dat"] else "đối chứng đã hỏng sẵn", {"pha": k})
        duong = f_duong.result() if f_duong else None
    goi_byte = (noi / chuan["goi"]).read_bytes()
    goi = kd.mo(goi_byte)
    can, dich = ky_vong(goi_byte, goi, bai["ban"], g), json.loads(goi["target.json"])
    de, _ = _hoi(noi, chuan)
    da_chay = set()
    for t in bai["truc"]:
        da_chay.add((t["buoc"], None if not t["loi"] else "", t.get("nguon", "firmware_simulated")))
        viec(f"trục {t['ten']}", *xet_truc(t, lambda x: (noi / x).read_bytes().decode("utf-8"), can, de, dich, goi, cham_truc.tra(duong)))
    trung = sorted({t["ten"] for t in bai["truc"] if [x["ten"] for x in bai["truc"]].count(t["ten"]) > 1})
    if trung:
        viec("mỗi lần chạy một tên", "", f"trùng {', '.join(trung)}")
    # Mỗi kết quả chốt trước phải có đúng một lần chạy đứng sau nó; thiếu một lần là chưa chấm xong, không phải đạt.
    thieu = [k for k in PHAI_CO if k not in da_chay]
    viec("đủ các lần chạy đã chốt kết quả trước", f"{len(PHAI_CO)} lần", f"thiếu {thieu}" if thieu else None, chua=bool(thieu))
    ra["ket_luan"] = {0: P, 1: F}.get(ma, B)
    Path(a.ghi).write_text(json.dumps(ra, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{ra['ket_luan']}: {len(ra['viec'])} việc, seed {bai['seed']}")
    return ma


if __name__ == "__main__":
    for x in (sys.stdout, sys.stderr):  # python -I bỏ qua PYTHONIOENCODING; Windows mặc định không có chữ Việt
        x.reconfigure(encoding="utf-8")
    sys.exit(main(sys.argv[1:]))
