# SPDX-License-Identifier: MIT
"""Chấm trọn một lượt của e2e/duong.mjs, từ những tệp nó ghi lại. Cần Open CASCADE.

    python -I bai.py THƯ_MỤC_DUONG --ghi KQ.json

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
import kiem_duong as kd  # noqa: E402

P, F, B = "PASS", "FAIL", "BLOCKED"
GAN = 2e-3  # mm: hai cách tính cùng một số, một bên từ bộ giải của CAD3D, một bên từ mặt cắt STEP
#: dòng của bộ chấm -> tên điều kiện trong báo cáo của ứng dụng
DOI = {"xy_max": "xyMax", "xy_rms": "xyRms", "z_theo_lich": "zMax", "z_ve": "zDrawing", "z_chuyen": "zClear", "xy_nhac_ha": "xyLifting", "khep": "closing", "so_vong": "turns"}
#: Kết quả chốt trước cho bài chuẩn: (số bước, lỗi chèn, nguồn) -> các dòng phải trượt; rỗng là phải đạt.
PHAI_CO = {(3200, None, "firmware_simulated"): set(), (800, None, "firmware_simulated"): {"xy_max"}, (3200, None, "schedule"): {"z_theo_lich"}}
TICH_HOP = "hsa.path-integration/v2"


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
    thu_tu = (bang.get("order") or {}).get("status")
    ra = [] if thu_tu == k["dong"]["thu_tu"]["trang_thai"] else [f"order: ứng dụng {thu_tu}, tính lại {k['dong']['thu_tu']['trang_thai']}"]
    for ten, khoa in DOI.items():
        d, c = k["dong"][ten], bang.get(khoa)
        if not c:
            ra.append(f"{khoa}: ứng dụng không có dòng này")
            continue
        if c["limit"] != d["nguong"]:
            ra.append(f"{khoa}: ứng dụng dùng ngưỡng {c['limit']}, phải là {d['nguong']}")
        if c["status"] != d["trang_thai"]:
            ra.append(f"{khoa}: ứng dụng {c['status']}, tính lại {d['trang_thai']}")
        if (c["value"] is None) != (d["lech"] is None) or (d["lech"] is not None and abs(c["value"] - d["lech"]) > GAN):
            ra.append(f"{khoa}: ứng dụng {c['value']}, tính lại {d['lech']}")
    return ra


def so_mong_doi(t, k):
    """Lần chạy này có ra đúng kết quả đã chốt trước không. Lần không chốt trước thì không nói gì."""
    can = PHAI_CO.get((t["buoc"], None if not t["loi"] else "", t.get("nguon", "firmware_simulated")))
    if can is None:
        return []
    co = {ten for ten, d in k["dong"].items() if d["trang_thai"] == F}
    if co == can and (k["ket_luan"] == P) == (not can):
        return []
    return [f"phải trượt đúng ở {sorted(can)}, thực tế trượt ở {sorted(co)}" if can else f"phải đạt mọi dòng, thực tế trượt ở {sorted(co)} ({k['ket_luan']})"]


def so_tich_hop(t, chuan, ban, chu, trace, cau_hinh, bao, k, goi):
    """Báo cáo tích hợp: đúng những tệp nó nêu tên, đúng số, và kết luận không cao hơn phần thấp nhất của nó.

    Mã băm chỉ nói tệp chưa đổi. Sửa một số rồi băm lại thì mã vẫn khớp, nên từng số cũng được tính lại.
    """
    d = json.loads(chu)
    ra, sha = [], lambda x: hashlib.sha256(x).hexdigest()
    can = lambda dung, sao: dung or ra.append(f"tích hợp: {sao}")
    pr, tr = d["proof"], d["traces"]
    can(d["physicallyMeasured"] is False, "tự nhận là đo thật")
    can(pr["packageSha256"] == chuan["goi_sha256"] and pr["contentHash"] == chuan["moc"], "của hồ sơ khác")
    can(pr["sha256"] == sha(goi["path-proof.json"]) and pr["targetSha256"] == sha(goi["target.json"]), "bằng chứng hoặc đường mục tiêu khác tệp trong hồ sơ")
    can(d["programs"]["cad3dCommit"] == ban["cad3d"] and d["programs"]["labCommit"] == ban["labwired"], "của cặp chương trình khác")
    can(d["policy"]["id"] == "hsa.timed-policy/v1", "chính sách ngưỡng lạ")
    khai = json.loads(trace)["source"]
    can(len(tr) == 1 and tr[0]["sha256"] == sha(trace) and tr[0]["configSha256"] == sha(cau_hinh) and tr[0]["commands"] == khai["commands"] and tr[0]["firmwareSha256"] == khai["firmwareSha256"], "trace nêu trong báo cáo không phải tệp này")
    tang = d["layers"]
    can(tang["mechanical"]["status"] == json.loads(goi["path-proof.json"])["status"], "tầng cơ khí khác path-proof.json")
    can({n: x["status"] for n, x in tang.items()} == {("timed" if n == "total" else n): x["state"] for n, x in bao["layers"].items()}, "các tầng khác báo cáo hiện trên trang")
    can(khai["commands"] == "firmware_simulated" or tang["drive"]["status"] != P, "trace thử mà tầng firmware vẫn đạt")
    if k:
        ra += [f"tích hợp: {x}" for x in _so_bang(d["checks"], k)]
        lich = d["schedule"]
        can(lich and lich["stepsPerTurn"] == t["buoc"] and lich["turns"] == cham.TC["chay_theo_thoi_gian"]["so_vong"] and abs(lich["startUs"] - k["khoang_xet_us"][0]) <= 1, f"lịch {lich}")
    thay = {x["status"] for x in tang.values()} | {x["status"] for x in d["checks"].values()}
    thap = next((s for s in (F, B, cham_truc.I) if s in thay), P)
    can(d["overall"] == thap, f"kết luận {d['overall']}, phần thấp nhất là {thap}")
    can(d["overall"] == bao["overall"], f"kết luận {d['overall']}, trang nói {bao['overall']}")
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


def main(argv):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("noi")
    p.add_argument("--ghi", required=True)
    a = p.parse_args(argv)
    sys.path.append(str(HERE.parent / "cham-hinh"))
    try:
        import doc_step  # noqa: F401
    except ImportError as e:
        print(f"CHƯA CHẤM: không dùng được Open CASCADE ({e}). Cần Python 3.13 và đúng các bản trong cham-hinh/requirements.txt", file=sys.stderr)
        return 2
    noi = Path(a.noi)
    bai = json.loads((noi / "bai.json").read_text(encoding="utf-8"))
    ra = {"schema": "hardware-studio.cham-bai-ve/v1", "seed": bai["seed"], "ban": bai["ban"], "chinh_sach": {"tieu_chi": cham.TC["phien_ban"], "ma": hashlib.sha256((HERE / "tieu-chi.json").read_bytes()).hexdigest()}, "may_cham": {"python": platform.python_version(), "he": f"{platform.system()} {platform.machine()}", **{x: version(x) for x in ("cadquery-ocp", "vtk")}}, "viec": []}
    ma = 0

    def viec(ten, sao, loi, them=None, chua=False):
        nonlocal ma
        tt = B if chua else F if loi else P
        ma = 1 if tt == F else max(ma, 2) if tt == B and ma != 1 else ma
        ra["viec"].append({"ten": ten, "trang_thai": tt, "vi_sao": loi or sao, **(them or {})})
        print(f"{'đúng' if tt == P else 'SAI ' if tt == F else 'CHƯA'}  {ten}: {loi or sao}")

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
    goi = kd.mo((noi / chuan["goi"]).read_bytes())
    dich = kd.sha(goi["target.json"])
    de, _ = _hoi(noi, chuan)
    da_chay = set()
    for t in bai["truc"]:
        doc = lambda x: (noi / x).read_bytes().decode("utf-8")
        da_chay.add((t["buoc"], None if not t["loi"] else "", t.get("nguon", "firmware_simulated")))
        nguon = t.get("nguon", "firmware_simulated")
        bao, tich = json.loads(doc(t["bao"])), doc(t["tep"]["integration"])
        cu_qua = ban_cu(bao, json.loads(tich))
        them_tich = lambda k: [] if cu_qua else so_tich_hop(t, chuan, bai["ban"], tich, doc(t["tep"]["trace"]).encode(), doc(t["tep"]["config"]).encode(), bao, k, goi)
        try:
            xung, n, _ = cham_truc.doc_trace(doc(t["tep"]["trace"]), doc(t["tep"]["config"]), chuan["moc"], dich, nguon)
            dung = cham_truc.dung_giua_chung(xung, n, cham_truc.tra(duong))
            k = cham_truc.cham(de, xung, n, cham_truc.tra(duong), json.loads(doc(t["tep"]["trace"]))["events"][0]["model"]["steps"], json.loads(goi["target.json"]))
            if dung:
                loi = so_lan_dung(t, dung, bao) + ([] if cu_qua else _so_bang(bao["layers"]["total"]["checks"], k)) + them_tich(k)
                if cu_qua and not loi:
                    viec(f"trục {t['ten']}", "", f"firmware dừng ở xung {dung['so_xung']} đúng như ứng dụng nói; {cu_qua}", {"dung": dung}, chua=True)
                    continue
                viec(f"trục {t['ten']}", f"mất {dung['buoc_mat']} bước, lệch tới {dung['mat_buoc_mm']:.4f} mm; firmware dừng ở xung {dung['so_xung']}, ứng dụng nói đúng như vậy", "; ".join(loi) or None, {"dung": dung, "cham": k})
                continue
        except cham_truc.TraceSai as e:
            viec(f"trục {t['ten']}", "", str(e))
            continue
        loi = so_mong_doi(t, k) + ([] if cu_qua else so_ung_dung(t, k, bao)) + them_tich(k)
        truot = [d["viec"] for d in k["dong"].values() if not d["dat"]]
        if cu_qua and not loi:
            viec(f"trục {t['ten']}", "", f"tính lại từ trace: {'ĐẠT' if k['dat'] else 'KHÔNG ĐẠT'}{': ' + ', '.join(truot) if truot else ''}; {cu_qua}", {"cham": k}, chua=True)
            continue
        viec(f"trục {t['ten']}", f"{'ĐẠT' if k['dat'] else 'KHÔNG ĐẠT'}{': ' + ', '.join(truot) if truot else ''}; XY {k['dong']['xy_max']['lech']:.4f}, Z {k['dong']['z_theo_lich']['lech']:.4f} mm; ứng dụng nói đúng từng dòng", "; ".join(loi) or None, {"cham": k})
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
