# SPDX-License-Identifier: MIT
"""Chấm một tệp STEP với khối mong đợi tính ở phía Lab.

    python -I cham.py cum TEP.step --n 5 --x -6 --d 20 [--goc 13] [--ghi KET-QUA.json]
    python -I cham.py cum TEP.step --seed 12345
    python -I cham.py bien-the --seed 12345 --ghi BIEN-THE.json
    python -I cham.py bai THU_MUC [--ghi KET-QUA.json]

`bai` chấm cả một thư mục theo `bai.json` trong đó: mỗi việc là một tệp STEP, bộ số đã yêu cầu CAD3D
dựng, và kết quả phải ra (PASS, hoặc FAIL cho tệp cố ý sửa sai). Việc có `manifest` và `bom` thì hai
tệp đó cũng bị so với khối đo được.

Mã thoát: 0 đúng, 1 sai ít nhất một điều, 2 chưa chấm được (thiếu Open CASCADE hay tệp không đọc được).
Dung sai khai trước, không đổi theo tệp: 1e-6 mm cho độ dài, 1e-9 tương đối cho thể tích.
"""

import argparse
import csv
import io
import json
import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import ky_vong  # noqa: E402

DAI, THE_TICH = 1e-6, 1e-9
CHUNG = 1e-6  # mm³ hai chi tiết được phép cùng chiếm: chỉ là sai số tính
DIEM = 400  # số điểm thử mỗi khối


class Bang:
    def __init__(self):
        self.dong = []

    def xet(self, viec, dung, **so):
        self.dong.append({"viec": viec, "dat": bool(dung), **so})
        return bool(dung)

    def gan(self, viec, do, mong, sai=DAI):
        lech = max((abs(a - b) for a, b in zip(do, mong, strict=True)), default=0.0)
        return self.xet(viec, lech <= sai, lech=lech, do=list(do), mong=list(mong), cho_phep=sai)

    @property
    def dat(self):
        return bool(self.dong) and all(d["dat"] for d in self.dong)

    @property
    def sai(self):
        return [d for d in self.dong if not d["dat"]]


def _ghep(khoi, mong):
    """Khối nào ứng với chỗ nào. Ghép theo chỗ đứng và thể tích đo được, không theo tên trong tệp."""
    gia = lambda k, m: math.dist(k["hop"], m.hop) + abs(k["the_tich"] - m.the_tich) ** (1 / 3)
    con, out = list(range(len(khoi))), {}
    for cost, i, j in sorted((gia(k, m), i, j) for i, k in enumerate(khoi) for j, m in enumerate(mong)):
        if i in con and j not in out:
            out[j] = i
            con.remove(i)
    return out, con


def _tru(bang, ten, do, mong):
    con = list(do)
    for t in mong:
        loai = "lỗ" if t.lo else "thành trụ"
        xa = lambda c: math.dist(c["chan"], t.chan) + abs(c["r"] - t.r)
        ung = sorted((c for c in con if c["lo"] == t.lo), key=xa)
        if not bang.xet(f"{ten}: có {loai} bán kính {t.r:g}", bool(ung)):
            continue
        c = ung[0]
        con.remove(c)
        bang.gan(f"{ten}: {loai} R{t.r:g} đúng trục", [*c["chan"], *c["huong"]], [*t.chan, *t.huong])
        bang.gan(f"{ten}: {loai} R{t.r:g} đúng bán kính và hai đầu", [c["r"], c["tu"], c["den"]], [t.r, t.tu, t.den])
        bang.xet(f"{ten}: {loai} R{t.r:g} tròn đủ vòng", c["tron_vong"], so_mat=c["so_mat"])
    bang.xet(f"{ten}: không có trụ nào ngoài đề", not con, thua=[{"chan": c["chan"], "r": c["r"], "lo": c["lo"]} for c in con])


def _dinh(bang, ten, k, m):
    # Đỉnh nằm trên một trụ là mối nối của đường tròn, do người viết STEP chọn chỗ.
    def tren_tru(p):
        for c in k["tru"]:
            doc = sum(a * b for a, b in zip(p, c["huong"]))
            chan = [a - doc * w for a, w in zip(p, c["huong"])]
            if abs(math.dist(chan, c["chan"]) - c["r"]) < DAI:
                return True
        return False

    thang = [p for p in k["dinh"] if not tren_tru(p)]
    lech = [min((math.dist(p, q) for q in thang), default=math.inf) for p in m.dinh]
    bang.xet(f"{ten}: {len(m.dinh)} đỉnh của biên dạng đúng chỗ", len(thang) == len(m.dinh) and max(lech, default=0) <= DAI, lech=max(lech, default=0.0), do=len(thang), mong=len(m.dinh))


def cham_khoi(khoi, mong, khe, seed=1):
    """@param khoi danh sách doc_step.Khoi  @param mong danh sách ky_vong.Mong  @param khe {(gốc, gốc): mm}"""
    import doc_step

    b = Bang()
    b.xet("đủ số khối", len(khoi) == len(mong), do=len(khoi), mong=len(mong))
    do = [{"the_tich": k.the_tich, "hop": k.hop, "tru": k.tru(), "dinh": k.dinh} for k in khoi]
    ghep, thua = _ghep(do, mong)
    r = random.Random(seed)
    for j, m in enumerate(mong):
        if j not in ghep:
            b.xet(f"{m.ten}: có trong tệp", False)
            continue
        i = ghep[j]
        k, d = khoi[i], do[i]
        b.xet(f"{m.ten}: khối hợp lệ", k.hop_le)
        b.xet(f"{m.ten}: chỉ có mặt phẳng và mặt trụ", k.mat_khac == 0)
        b.gan(f"{m.ten}: thể tích", [d["the_tich"]], [m.the_tich], THE_TICH * m.the_tich)
        b.gan(f"{m.ten}: hộp bao", d["hop"], m.hop)
        _tru(b, m.ten, d["tru"], m.tru)
        _dinh(b, m.ten, d, m)
        # Phép này không dựa vào mặt nào: chỉ hỏi vật liệu có ở điểm đó không.
        diem = [tuple(r.uniform(m.hop[a] - 1, m.hop[a + 3] + 1) for a in range(3)) for _ in range(DIEM)]
        lac = [p for p, trong in zip(diem, k.chua(diem)) if trong != m.trong(p)]
        b.xet(f"{m.ten}: {DIEM} điểm ngẫu nhiên đúng chỗ có, chỗ không", not lac, sai=len(lac), vi_du=lac[:2])
    if thua:
        b.xet("không có khối nào ngoài đề", False, thua=[khoi[i].name for i in thua])
    gan = []
    if khe is not None:
        nhom = {}
        for j, i in ghep.items():
            nhom[i] = mong[j]
        for i, j in doc_step.tung_cap(khoi):
            v = doc_step.chung(khoi[i], khoi[j])
            if v > CHUNG:
                b.xet(f"{khoi[i].name} và {khoi[j].name}: không chiếm chung chỗ", False, chung_mm3=v)
            if i in nhom and j in nhom:
                cap = tuple(sorted((nhom[i].goc, nhom[j].goc)))
                gan.append((cap, doc_step.cach(khoi[i], khoi[j])))
        b.xet("mọi cặp khối: không chiếm chung chỗ", not any("chung_mm3" in d for d in b.dong), so_cap=len(gan))
        for cap, mm in sorted(khe.items()):
            co = [v for c, v in gan if c == cap]
            b.gan(f"khe hở nhỏ nhất {cap[0]}–{cap[1]}", [min(co, default=math.inf)], [mm])
    return b, ghep


def cham_cum(path, n, x, d, goc_dau=13.0, seed=1):
    """Chấm STEP cả cụm giá đỡ. Trả về bảng, phép ghép, và những gì đọc được."""
    import doc_step

    tep = doc_step.doc(path)
    mong = ky_vong.cum_gia_do(n, x, d, goc_dau)
    b, ghep = cham_khoi(tep["khoi"], mong, ky_vong.khe_ho(n), seed)
    hop = [k.hop for k in tep["khoi"]]
    if hop:
        ca = [min(h[i] for h in hop) for i in range(3)] + [max(h[i] for h in hop) for i in range(3, 6)]
        b.gan("cả cụm: hộp bao 148 × 100 × 14", [ca[3] - ca[0], ca[4] - ca[1], ca[5] - ca[2]], [148, 100, 14])
    if tep["cau_truc"] == "assembly":
        b.xet("ba chi tiết gốc, mỗi ống là một lần đặt", tep["dinh_nghia"] == 3, do=tep["dinh_nghia"], mong=3)
    return b, ghep, tep, mong


def tom_tat(b, tep, mong, **them):
    """Báo cáo để lưu: số đo, số tính, và điều gì chưa nói được."""
    lo = sum(len([t for t in k.tru() if t["lo"]]) for k in tep["khoi"])
    mat = sum(len([f for f in k.mat_tru if f["lo"]]) for k in tep["khoi"])
    return {
        "schema": "hardware-studio.cham-hinh", "version": 1, "ket_qua": "PASS" if b.dat else "FAIL", **them,
        "trinh_doc": "Open CASCADE qua cadquery-ocp", "dung_sai": {"dai_mm": DAI, "the_tich_tuong_doi": THE_TICH, "chung_mm3": CHUNG},
        "cau_truc_step": tep["cau_truc"], "so_khoi": len(tep["khoi"]), "chi_tiet_goc_trong_step": tep["dinh_nghia"],
        "lo_vat_ly": lo, "mat_tru_brep_cua_lo": mat, "so_phep": len(b.dong), "sai": b.sai, "phep": b.dong,
        "khoi": [{"ten": k.name, "the_tich": k.the_tich, "hop": k.hop, "ma_tran": k.transform} for k in tep["khoi"]],
        "chua_kiem": ["lắp được ngoài đời", "độ bền", "dung sai gia công"],
    }


def cham_ho_so(b, tep, mong, ghep, manifest, bom):
    """Lời của manifest và bom.csv so với khối đo được trong STEP. Không so mã băm: mã khớp không nói được chỗ đứng đúng.

    Tên và ma trận phải đi cùng nhau: hai ống giống hệt nhau đổi tên cho nhau cũng là sai.
    """
    noi = {o["id"]: o for o in manifest["occurrences"]}
    b.xet("manifest: đúng số lần đặt, không trùng tên", len(noi) == len(manifest["occurrences"]) == len(mong), do=len(noi), mong=len(mong))
    b.xet("manifest: tên từng lần đặt trùng tên trong STEP", sorted(noi) == sorted(k.name for k in tep["khoi"]), manifest=sorted(noi), step=sorted(k.name for k in tep["khoi"]))
    dem = {}
    for j, m in enumerate(mong):
        dem[m.goc] = dem.get(m.goc, 0) + 1
        k = tep["khoi"][ghep[j]] if j in ghep else None
        o = noi.get(k.name) if k else None
        if not b.xet(f"{m.ten}: manifest có nói về khối này, đúng chi tiết gốc", o is not None and o["part"] == m.goc, manifest=o and o["part"], mong=m.goc):
            continue
        b.gan(f"{m.ten}: chỗ đứng manifest ghi trùng chỗ đứng trong STEP", [v for i in range(3) for v in (*o["rotation"][i], o["origin"][i])], [v for h in k.transform for v in h])
    b.xet("manifest: số lượng từng chi tiết", {d["id"]: d["quantity"] for d in manifest["definitions"]} == dem, do={d["id"]: d["quantity"] for d in manifest["definitions"]}, mong=dem)
    dong = list(csv.DictReader(io.StringIO(bom)))
    b.xet("BOM: số lượng từng chi tiết", {d["part"]: int(d["quantity"]) for d in dong} == dem and len(dong) == len(dem), do={d["part"]: d["quantity"] for d in dong}, mong=dem)
    b.xet("BOM: kể đúng tên từng lần đặt", sorted(t for d in dong for t in d["occurrences"].split()) == sorted(noi))


def _trong(thu_muc, ten):
    """Tên tệp chỉ được là tên trong thư mục đó."""
    import doc_step

    path = thu_muc / ten
    if path.resolve().parent != thu_muc.resolve():
        raise doc_step.KhongDocDuoc(f"{ten}: nằm ngoài thư mục chấm")
    return path


def cham_mot(viec, thu_muc):
    """Một việc của bai.json."""
    import doc_step

    path = _trong(thu_muc, viec["tep"])
    if viec["loai"] == "cum":
        b, ghep, tep, mong = cham_cum(path, **viec["so"])
    else:
        tep = doc_step.doc(path)
        mong = [ky_vong.chi_tiet(viec["goc"], **viec["so"])] if viec["loai"] == "chi-tiet" else ky_vong.chu_l([(d["ten"], d["truc"], d["do"], d["dich"]) for d in viec["dat"]], viec.get("day", ky_vong.DAY_L))
        b, ghep = cham_khoi(tep["khoi"], mong, {} if len(mong) > 1 else None)
        if viec["loai"] == "chu-l" and tep["cau_truc"] == "assembly":
            b.xet("một chi tiết gốc, đặt nhiều lần", tep["dinh_nghia"] == 1, do=tep["dinh_nghia"], mong=1)
    if "manifest" in viec:
        # Tệp STEP một chi tiết không có cụm; manifest chỉ so với STEP của cả cụm, có tên và phép đặt.
        if tep["cau_truc"] != "assembly":
            b.xet("STEP có cấu trúc cụm để so với manifest", False, cau_truc=tep["cau_truc"])
        else:
            cham_ho_so(b, tep, mong, ghep, json.loads(_trong(thu_muc, viec["manifest"]).read_text(encoding="utf-8")), _trong(thu_muc, viec["bom"]).read_text(encoding="utf-8"))
    return tom_tat(b, tep, mong, viec=viec)


def cham_bai(thu_muc):
    """Mọi việc của một thư mục. Đạt chỉ khi có ít nhất một việc, mỗi việc ra đúng kết quả phải ra, và mọi tệp STEP đều được chấm."""
    bai = json.loads((thu_muc / "bai.json").read_text(encoding="utf-8"))
    ket = [{**cham_mot(v, thu_muc), "mong_ket_qua": v["mong"]} for v in bai["viec"]]
    bo_sot = sorted({p.name for p in thu_muc.iterdir() if p.suffix.lower() in (".step", ".stp")} - {v["tep"] for v in bai["viec"]})
    dung = bool(ket) and not bo_sot and all(k["ket_qua"] == k["mong_ket_qua"] for k in ket)
    return {"schema": "hardware-studio.cham-bai", "version": 1, "ket_qua": "PASS" if dung else "FAIL", "seed": bai.get("seed"), "cad3d": bai.get("cad3d"), "chua_cham": bo_sot, "viec": ket}


def main(argv):
    p = argparse.ArgumentParser()
    p.add_argument("viec", choices=["cum", "bai", "bien-the"])
    p.add_argument("tep", type=Path, nargs="?")
    p.add_argument("--n", type=int)
    p.add_argument("--x", type=float)
    p.add_argument("--d", type=float)
    p.add_argument("--goc", type=float, default=13.0)
    p.add_argument("--seed", type=int)
    p.add_argument("--ghi", type=Path)
    a = p.parse_args(argv)
    ghi = lambda r: a.ghi and a.ghi.write_text(json.dumps(r, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if a.viec == "bien-the":
        if a.seed is None:
            p.error("cần --seed")
        so = ky_vong.bien_the(a.seed)
        ghi(so)
        print(json.dumps(so))
        return 0
    if a.tep is None:
        p.error("thiếu tệp hoặc thư mục")
    try:
        import doc_step
    except ImportError as e:
        print(f"CHƯA CHẤM: không dùng được Open CASCADE ({e}). Cần Python 3.13 và đúng các bản trong cham-hinh/requirements.txt", file=sys.stderr)
        return 2
    if a.viec == "bai":
        try:
            r = cham_bai(a.tep)
        except (doc_step.KhongDocDuoc, OSError, KeyError, ValueError) as e:
            print(f"CHƯA CHẤM: {e!r}", file=sys.stderr)
            return 2
        ghi(r)
        for k in r["viec"]:
            print(f"{'đúng' if k['ket_qua'] == k['mong_ket_qua'] else 'KHÔNG ĐÚNG'}  {k['viec']['ten']}: {k['ket_qua']}, phải là {k['mong_ket_qua']}; {k['so_phep'] - len(k['sai'])}/{k['so_phep']} phép, {k['so_khoi']} khối, STEP {k['cau_truc_step']}, {k['lo_vat_ly']} lỗ vật lý trên {k['mat_tru_brep_cua_lo']} mặt trụ")
            for d in k["sai"][:6]:
                print(f"      {d['viec']}")
        for t in r["chua_cham"]:
            print(f"KHÔNG ĐÚNG  {t}: có trong thư mục mà không việc nào nhắc tới")
        print(f"{r['ket_qua']}: {len(r['viec'])} tệp, seed {r['seed']}")
        return 0 if r["ket_qua"] == "PASS" else 1
    so = {"n": a.n, "x": a.x, "d": a.d, "goc_dau": a.goc} if a.seed is None else {k: v for k, v in ky_vong.bien_the(a.seed).items() if k != "seed"}
    if None in so.values():
        p.error("cần --n, --x và --d, hoặc --seed")
    try:
        b, _, tep, mong = cham_cum(a.tep, **so)
    except doc_step.KhongDocDuoc as e:
        print(f"CHƯA CHẤM: {e}", file=sys.stderr)
        return 2
    r = tom_tat(b, tep, mong, so=so, seed=a.seed)
    ghi(r)
    for d in b.sai:
        print(f"  SAI  {d['viec']}: " + ", ".join(f"{k}={v}" for k, v in d.items() if k not in ("viec", "dat")))
    print(f"{r['ket_qua']}: {len(b.dong) - len(b.sai)}/{len(b.dong)} phép, {r['so_khoi']} khối, STEP {tep['cau_truc']}, {r['lo_vat_ly']} lỗ vật lý trên {r['mat_tru_brep_cua_lo']} mặt trụ")
    return 0 if b.dat else 1


if __name__ == "__main__":
    for x in (sys.stdout, sys.stderr):  # python -I bỏ qua PYTHONIOENCODING; Windows mặc định không có chữ Việt
        x.reconfigure(encoding="utf-8")
    sys.exit(main(sys.argv[1:]))
