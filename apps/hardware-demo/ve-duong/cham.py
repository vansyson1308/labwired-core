# SPDX-License-Identifier: MIT
"""Chấm một đường đầu công tác so với lịch của đề. Chỉ dùng thư viện chuẩn của Python.

    python -I cham.py sinh SEED THƯ_MỤC                    mọi đề của một seed, kèm các góc phải trả lời
    python -I cham.py goc DE.json SEED > goc.csv          các góc phải trả lời, không kèm tọa độ mục tiêu
    python -I cham.py bai DE.json DUONG.csv GOC.csv [--ghi KQ.json]

DUONG.csv có tiêu đề goc,x,y,z và đúng một hàng cho mỗi góc trong GOC.csv, theo đúng thứ tự. Bộ chấm so
ở góc tương ứng, không tìm điểm gần nhất trên đường. Mã thoát: 0 đạt, 1 không đạt, 2 chưa chấm được.
Không câu nào ở đây nói gì về khoảng giữa hai góc đã thử.
"""

import argparse
import csv
import json
import math
import random
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import de_bai  # noqa: E402

TC = json.loads((HERE / "tieu-chi.json").read_text(encoding="utf-8"))
LUOI, BIEN, LE, VONG = "luoi", "bien", "le", "vong"


class ChuaCham(Exception):
    """Thiếu dữ liệu hay sai dạng: không chấm được, không phải không đạt và càng không phải đạt."""


def cac_goc(de, seed):
    """[(góc, loại)]: lưới đều nửa mở, mọi biên và hai bên biên, góc lẻ theo seed, rồi các vòng sau."""
    ds = de_bai.doan(de)
    n = round(360 / TC["luoi_do"])
    ra = [(round(i * 360 / n, 6), LUOI) for i in range(n)]
    e = TC["sat_bien_do"]
    for g in sorted({d["tu"] for d in ds} | {360}):
        ra += [(round(x, 6), BIEN) for x in (g - e, g, g + e) if 0 <= x <= 360]
    r = random.Random(f"goc le {seed}")
    le = set()
    while len(le) < TC["goc_le_it_nhat"] + 20:
        g = round(r.uniform(0, 360), 6)
        if min(g / TC["luoi_do"] % 1, 1 - g / TC["luoi_do"] % 1) > 0.05:
            le.add(g)
    ra += [(g, LE) for g in sorted(le)]
    moc = sorted({float(d["tu"]) for d in ds} | set(sorted(le)[::10]))
    ra += [(round(g + 360 * v, 6), VONG) for v in range(1, TC["so_vong"]) for g in moc]
    return ra


def sinh(seed, thu_muc):
    """Bài chuẩn, bản sửa một điểm của nó, và các biến thể; mỗi bài một đề và một bảng góc. Thư mục phải trống."""
    ra = Path(thu_muc)
    ra.mkdir(parents=True, exist_ok=True)
    if any(ra.iterdir()):
        raise ChuaCham(f"{ra} không trống")
    v = de_bai.bien_the(seed)
    bai = {"chuan": de_bai.CHUAN, "chuan-r2": de_bai.sua_mot_diem(de_bai.CHUAN, seed), **{f"bien-the-{i}": d for i, d in enumerate(v["lam_duoc"], 1)}}
    for ten, de in bai.items():
        (ra / f"{ten}.json").write_text(json.dumps(de, ensure_ascii=False) + "\n", encoding="utf-8")
        (ra / f"{ten}.goc.csv").write_text("goc,loai\n" + "".join(f"{g!r},{loai}\n" for g, loai in cac_goc(de, seed)), encoding="utf-8")
    muc = {"seed": seed, "lam_duoc": list(bai), "khong_the": v["khong_the"]}
    (ra / "muc-luc.json").write_text(json.dumps(muc, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def doc_goc(path):
    with open(path, encoding="utf-8", newline="") as f:
        return [(float(h["goc"]), h["loai"]) for h in csv.DictReader(f)]


def doc_duong(path):
    with open(path, encoding="utf-8", newline="") as f:
        r = csv.DictReader(f)
        if not r.fieldnames or [c.strip() for c in r.fieldnames[:4]] != ["goc", "x", "y", "z"]:
            raise ChuaCham("DUONG.csv phải có bốn cột đầu goc,x,y,z")
        ra = []
        for i, h in enumerate(r, 2):
            try:
                p = tuple(float(h[c]) for c in ("goc", "x", "y", "z"))
            except (TypeError, ValueError):
                raise ChuaCham(f"dòng {i} thiếu số") from None
            if not all(map(math.isfinite, p)):
                raise ChuaCham(f"dòng {i} có số không hữu hạn")
            ra.append(p)
    return ra


def khop(hoi, duong):
    if len(duong) != len(hoi):
        raise ChuaCham(f"hỏi {len(hoi)} góc, trả {len(duong)}")
    for (g, _), p in zip(hoi, duong):
        if abs(g - p[0]) > TC["goc_trung_nhau_do"]:
            raise ChuaCham(f"hỏi góc {g}, trả góc {p[0]}")


def _nang(ds):
    """Sai số lớn nhất và nơi nó xảy ra; danh sách rỗng là chưa có gì để chấm."""
    return max(ds, key=lambda x: x["lech"]) if ds else None


def cham(de, hoi, duong):
    """@returns {"dat", "dong": [{viec, dat, lech, nguong, goc?, doan?}], ...}; mọi ngưỡng lấy từ tieu-chi.json."""
    khop(hoi, duong)
    ds = de_bai.doan(de)
    so_doan = {id(d): i for i, d in enumerate(ds, 1)}
    if sum(loai == LE for _, loai in hoi) < TC["goc_le_it_nhat"]:
        raise ChuaCham("chưa đủ góc lẻ")
    if [g for g, loai in hoi if loai == LUOI] != [g for g, loai in cac_goc(de, "") if loai == LUOI]:
        raise ChuaCham("lưới góc không đủ một vòng")
    bien = {g for g, loai in hoi if loai == BIEN}
    if not {float(d["tu"]) for d in ds} <= bien:
        raise ChuaCham("thiếu góc biên")

    diem = []
    for (g, loai), (_, x, y, z) in zip(hoi, duong):
        muc, d = de_bai.tai(ds, g)
        xy = math.hypot(x - muc[0], y - muc[1])
        diem.append({"goc": g, "loai": loai, "doan": so_doan[id(d)], "viec": d["loai"], "xy": xy, "dz": abs(z - muc[2]), "p": (x, y, z), "muc": muc})
    dong = []

    def xet(viec, tap, do, nguong, it_nhat=False):
        n = _nang([{"goc": q["goc"], "doan": q["doan"], "lech": -do(q) if it_nhat else do(q)} for q in tap])
        if n is None:
            return dong.append({"viec": viec, "dat": None, "vi_sao": "đề không có đoạn loại này"})
        lech = -n["lech"] if it_nhat else n["lech"]
        return dong.append({"viec": viec, "dat": lech >= nguong if it_nhat else lech <= nguong, "lech": lech, "nguong": nguong, "goc": n["goc"], "doan": n["doan"], "so_goc": len(tap)})

    mot = [q for q in diem if q["loai"] != VONG]
    luoi = [q for q in diem if q["loai"] == LUOI]
    xet("XY lớn nhất, mọi góc đã thử", diem, lambda q: q["xy"], TC["xy_max_mm"])
    rms = math.sqrt(math.fsum(q["xy"] ** 2 for q in luoi) / len(luoi))
    dong.append({"viec": "XY trung bình bình phương trên lưới đều", "dat": rms <= TC["xy_rms_mm"], "lech": rms, "nguong": TC["xy_rms_mm"], "so_goc": len(luoi)})
    xet("|Z| khi vẽ", [q for q in diem if q["viec"] == "ve"], lambda q: abs(q["p"][2]), TC["z_ve_mm"])
    xet("Z ít nhất khi chuyển trên cao", [q for q in diem if q["viec"] == "chuyen"], lambda q: q["p"][2], TC["z_chuyen_it_nhat_mm"], it_nhat=True)
    xet("Z so với lịch, kể cả nhấc hạ", diem, lambda q: q["dz"], TC["z_theo_lich_mm"])
    xet("XY khi nhấc hạ", [q for q in diem if q["viec"] in ("nhac", "ha")], lambda q: q["xy"], TC["xy_khi_nhac_ha_mm"])

    # Khép kín: cùng góc ở vòng sau phải là cùng chỗ, và 360° phải là 0°. Không dùng tới mục tiêu.
    dau = {q["goc"]: q for q in reversed(mot)}
    kep = []
    for q in diem:
        goc = 0.0 if q["goc"] == 360 else round(q["goc"] % 360, 6) if q["loai"] == VONG else None
        if goc in dau:
            kep.append({"goc": q["goc"], "doan": q["doan"], "do": math.dist(q["p"], dau[goc]["p"])})
    vong = {int(q["goc"] // 360) for q in diem if q["loai"] == VONG}
    if not set(range(1, TC["so_vong"])) <= vong:
        raise ChuaCham(f"chưa đủ {TC['so_vong']} vòng")
    xet("Khép chu kỳ XYZ, ba vòng", kep, lambda q: q["do"], TC["khep_kin_mm"])

    # Đếm nét chỉ từ đường đã trả lời: một nét là một lần đầu bút ở dưới nửa độ cao nhấc mà có đi ngang.
    ha, thay = de["z_cao"] / 2, []
    dang = None
    for q in luoi:
        if q["p"][2] < ha:
            dang = [*(dang or []), q]
        elif dang:
            thay.append(dang)
            dang = None
    if dang:
        thay.append(dang)
    dai = [sum(math.dist(a["p"][:2], b["p"][:2]) for a, b in zip(n, n[1:])) for n in thay]
    that = [(n, d) for n, d in zip(thay, dai) if d > 2 * TC["xy_khi_nhac_ha_mm"]]
    mong = de_bai.net(de)
    dong.append({"viec": "Số nét và hai đầu từng nét", "dat": len(that) == len(mong) and all(math.dist(n[0]["p"][:2], de["diem"][m[0]]) <= TC["xy_max_mm"] and math.dist(n[-1]["p"][:2], de["diem"][m[-1]]) <= TC["xy_max_mm"] for (n, _), m in zip(that, mong)), "lech": len(that), "nguong": len(mong), "net": [{"tu": n[0]["goc"], "den": n[-1]["goc"], "dai_mm": d} for n, d in that]})
    return {
        "schema": "hardware-studio.cham-ve-duong/v1", "de": de_bai.ma(de), "ten": de["ten"], "dat": all(d["dat"] is not False for d in dong), "dong": dong,
        "so_goc": len(diem), "goc_xau_nhat": _nang([{"goc": q["goc"], "doan": q["doan"], "lech": q["xy"]} for q in diem]),
        "chua_chung_minh": f"Chỉ thử {len(diem)} góc rời. Khoảng giữa các góc, dài nhất {TC['luoi_do']}°, chưa được chứng minh.", "diem": diem,
    }


def main(argv):
    p = argparse.ArgumentParser(description=__doc__)
    viec = p.add_subparsers(dest="viec", required=True)
    g = viec.add_parser("goc")
    g.add_argument("de")
    g.add_argument("seed")
    t = viec.add_parser("sinh")
    t.add_argument("seed")
    t.add_argument("thu_muc")
    b = viec.add_parser("bai")
    for x in ("de", "duong", "goc"):
        b.add_argument(x)
    b.add_argument("--ghi")
    a = p.parse_args(argv)
    try:
        if a.viec == "sinh":
            sinh(a.seed, a.thu_muc)
            return 0
        de = json.loads(Path(a.de).read_text(encoding="utf-8"))
        if a.viec == "goc":
            print("goc,loai")
            for goc, loai in cac_goc(de, a.seed):
                print(f"{goc!r},{loai}")
            return 0
        kq = cham(de, doc_goc(a.goc), doc_duong(a.duong))
    except (ChuaCham, de_bai.DeSai, OSError, KeyError, json.JSONDecodeError) as e:
        print(f"CHƯA CHẤM ĐƯỢC: {e}", file=sys.stderr)
        return 2
    kq.pop("diem")
    for d in kq["dong"]:
        so = "" if d["dat"] is None else f"  {d['lech']:.6g} (ngưỡng {d['nguong']:g})" + (f" ở {d['goc']:g}°, đoạn {d['doan']}" if "goc" in d else "")
        print(f"{'—' if d['dat'] is None else 'ĐẠT' if d['dat'] else 'KHÔNG'}  {d['viec']}{so}")
    print(kq["chua_chung_minh"])
    if a.ghi:
        Path(a.ghi).write_text(json.dumps(kq, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return 0 if kq["dat"] else 1


if __name__ == "__main__":
    for x in (sys.stdout, sys.stderr):  # python -I bỏ qua PYTHONIOENCODING; Windows mặc định không có chữ Việt
        x.reconfigure(encoding="utf-8")
    sys.exit(main(sys.argv[1:]))
