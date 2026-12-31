# SPDX-License-Identifier: MIT
"""Chấm trọn một lượt của e2e/duong.mjs, từ những tệp nó ghi lại. Cần Open CASCADE.

    python -I bai.py THƯ_MỤC_DUONG --ghi KQ.json

Mã thoát: 0 mọi việc như phải có, 1 có việc sai, 2 còn việc chưa chấm được. Lần chạy 800 bước mỗi vòng được
phép không đạt ngưỡng: điều phải đúng là ứng dụng nói y như bộ chấm, và có ít nhất một mức bước đạt.
"""

import argparse
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE)]
import cham  # noqa: E402
import cham_truc  # noqa: E402
import kiem_duong as kd  # noqa: E402

P, F, B = "PASS", "FAIL", "BLOCKED"
GAN = 2e-3  # mm: hai cách tính cùng một số, một bên từ bộ giải của CAD3D, một bên từ mặt cắt STEP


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
    return kd.kiem((noi / b["goi"]).read_bytes(), de, hoi, cad=cham.doc_duong(noi / b["cad"]), moc=b["moc"], goi_sha=b["goi_sha256"])


def _pha(viec):
    noi, b, cu = Path(viec[0]), viec[1], viec[2]
    de, hoi = _hoi(noi, b)
    return kd.pha((noi / b["goi"]).read_bytes(), de, hoi, (noi / cu).read_bytes() if cu else None)


def _duong(viec):
    """Đầu bút ở mọi góc trục dừng được, tính lại từ STEP."""
    noi, b, spt = Path(viec[0]), viec[1], viec[2]
    _, bao, duong = kd.tai_lap(kd.mo((noi / b["goi"]).read_bytes()), cham_truc.goc_can(spt), [])
    if duong is None:
        raise RuntimeError(json.dumps(bao, ensure_ascii=False)[:600])
    return {p[0]: tuple(p[1:4]) for p in duong}


def so_ung_dung(t, k, bao):
    """Ứng dụng tự nói gì về lần chạy này, có đúng với số vừa tính không. @returns [câu lỗi]"""
    ra = []
    for tang, dong in (("total", k["dong"][0]), ("stepLoss", k["dong"][2])):
        l = bao["layers"][tang]
        so = (l["worst"] or {}).get("mm")
        if so is None or abs(so - dong["lech"]) > GAN:
            ra.append(f"{tang}: ứng dụng {so}, tính lại {dong['lech']:.5f} mm")
    dat = k["dong"][0]["dat"] and k["dong"][1]["dat"] and k["dong"][3]["dat"]
    if (bao["layers"]["total"]["state"] == P) != dat:
        ra.append(f"total: ứng dụng {bao['layers']['total']['state']}, tính lại {'đạt' if dat else 'không đạt'}")
    if t["loi"] and k["dong"][2]["lech"] <= 0:
        ra.append("chèn mất bước mà không thấy lệch")
    if not k["dat"] and bao["overall"] == P:
        ra.append("không đạt mà ứng dụng vẫn nói đạt cả chuỗi")
    return ra


def so_lan_dung(t, k, bao):
    """Lần chạy bị dừng giữa chừng chỉ đúng khi đã chèn lỗi, và ứng dụng không được nói gì hơn phần đã chạy."""
    ra = [] if t["loi"] else ["không chèn lỗi nào mà trục dừng giữa chừng"]
    l = bao["layers"]
    if l["drive"]["state"] != F or bao["overall"] != F:
        ra.append(f"dừng giữa chừng mà ứng dụng nói drive {l['drive']['state']}, chung {bao['overall']}")
    if l["total"]["state"] == P or l["timing"]["state"] == P:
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
    noi = Path(a.noi)
    bai = json.loads((noi / "bai.json").read_text(encoding="utf-8"))
    ra = {"schema": "hardware-studio.cham-bai-ve/v1", "seed": bai["seed"], "ban": bai["ban"], "viec": []}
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
    dich = kd.sha(kd.mo((noi / chuan["goi"]).read_bytes())["target.json"])
    de, _ = _hoi(noi, chuan)
    dat = []
    for t in bai["truc"]:
        doc = lambda x: (noi / x).read_bytes().decode("utf-8")
        try:
            xung, n, _ = cham_truc.doc_trace(doc(t["tep"]["trace"]), doc(t["tep"]["config"]), chuan["moc"], dich)
            dung = cham_truc.dung_giua_chung(xung, n, cham_truc.tra(duong))
            if dung:
                loi = so_lan_dung(t, dung, json.loads(doc(t["bao"])))
                viec(f"trục {t['ten']}", f"mất {dung['buoc_mat']} bước, lệch tới {dung['mat_buoc_mm']:.4f} mm; firmware dừng ở xung {dung['so_xung']}, ứng dụng nói đúng như vậy", "; ".join(loi) or None, {"dung": dung})
                continue
            k = cham_truc.cham(de, xung, n, cham_truc.tra(duong), json.loads(doc(t["tep"]["trace"]))["events"][0]["model"]["steps"])
        except cham_truc.TraceSai as e:
            viec(f"trục {t['ten']}", "", str(e))
            continue
        loi = so_ung_dung(t, k, json.loads(doc(t["bao"])))
        viec(f"trục {t['ten']}", f"{'ĐẠT' if k['dat'] else 'KHÔNG ĐẠT'} ngưỡng, XY lớn nhất {k['dong'][0]['lech']:.4f} mm; ứng dụng nói đúng như vậy", "; ".join(loi) or None, {"cham": k})
        if k["dat"] and not t["loi"]:
            dat.append(t["buoc"])
    viec("bài vẽ chạy bằng firmware mô phỏng", f"đạt ở {dat} bước mỗi vòng", None if dat else "không mức bước nào đạt ngưỡng")
    ra["ket_luan"] = {0: P, 1: F}.get(ma, B)
    Path(a.ghi).write_text(json.dumps(ra, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{ra['ket_luan']}: {len(ra['viec'])} việc, seed {bai['seed']}")
    return ma


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
