# SPDX-License-Identifier: MIT
"""Mở STEP của cả cụm tại một góc bằng Open CASCADE, đo từng khối rồi so với công thức, với tư thế mà bộ
giải trả về, và với nhãn đi kèm tệp. Ma trận ghi trong tệp chỉ là một lời khai: chỗ đứng được đo trên
mặt trụ và trên vật liệu thật của khối.
"""

import hashlib
import json
import math
import random
import sys
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "cham-hinh")]
import doc_step  # noqa: E402
import hinh  # noqa: E402
import loi_giai as lg  # noqa: E402
from kiem import TC, Bang, _dat, _diem, _thu, cung_goc, ma_tu_the  # noqa: E402

LAN = 1e-6  # mm³, sai số tính của phép giao


def _hai_dau(m, t):
    return [lg.di(m, (t[0], t[1], z)) for z in t[3:5]]


def _tru(b, ten, k, ct, m):
    """Mỗi mặt trụ của đề có đúng một trụ trong tệp, đúng trục, đúng bán kính, đúng hai đầu."""
    con, tam = k.tru(), {}
    for i, t in enumerate(ct.tru):
        mong = _hai_dau(m, t)

        def xa(c):
            do = [[p + s * w for p, w in zip(c["chan"], c["huong"])] for s in (c["tu"], c["den"])]
            return min(max(math.dist(do[0], mong[0]), math.dist(do[1], mong[1])), max(math.dist(do[1], mong[0]), math.dist(do[0], mong[1])))

        ung = sorted((c for c in con if c["lo"] == t[5] and abs(c["r"] - t[2]) <= TC["vi_tri_mm"]), key=xa)
        loai = f"{ten}: {'lỗ' if t[5] else 'thành trụ'} R{t[2]:g} thứ {i + 1}"
        if not b.xet(f"{loai} có trong tệp", bool(ung)):
            continue
        c = ung[0]
        con.remove(c)
        b.xet(f"{loai} đúng trục và hai đầu", xa(c) <= TC["vi_tri_mm"], lech_mm=xa(c), cho_phep=TC["vi_tri_mm"])
        b.xet(f"{loai} {'tròn đủ vòng' if t[6] == 360 else 'là nửa vòng'}", c["tron_vong"] == (t[6] == 360))
        # Trung điểm hai đầu: không phụ thuộc chiều trục mà tệp chọn.
        tam[i] = [p + (c["tu"] + c["den"]) / 2 * w for p, w in zip(c["chan"], c["huong"])]
    b.xet(f"{ten}: không có mặt trụ nào ngoài đề", not con, thua=[{"chan": c["chan"], "r": c["r"], "lo": c["lo"]} for c in con])
    return tam


def _vat_lieu(b, ten, k, ct, m, r):
    """Điểm ngẫu nhiên trong hộp, và điểm sát hai bên từng mặt trụ, từng thành phẳng: có vật liệu đúng chỗ không."""
    h, e = ct.hop, TC["sat_be_mat_mm"]
    diem = [tuple(r.uniform(h[a] - 1, h[a + 3] + 1) for a in range(3)) for _ in range(TC["diem_thu_moi_khoi"])]
    for x, y, rr, z0, z1, _, _ in ct.tru:
        for d in (-e, e):
            for _ in range(8):
                g = r.uniform(0, 2 * math.pi)
                diem.append((x + (rr + d) * math.cos(g), y + (rr + d) * math.sin(g), z0 + (z1 - z0) * r.uniform(0.2, 0.8)))
    for _, p, z0, z1 in ct.buoc:
        if isinstance(p, hinh.Hop):
            z = z0 + (z1 - z0) * r.uniform(0.2, 0.8)
            for d in (-e, e):
                s = r.uniform(0.1, 0.9)
                diem += [(p.x0 + d, p.y0 + s * (p.y1 - p.y0), z), (p.x1 + d, p.y0 + s * (p.y1 - p.y0), z), (p.x0 + s * (p.x1 - p.x0), p.y0 + d, z), (p.x0 + s * (p.x1 - p.x0), p.y1 + d, z)]
    lac = [p for p, trong in zip(diem, k.chua([lg.di(m, p) for p in diem])) if trong != ct.trong(p)]
    b.xet(f"{ten}: {len(diem)} điểm đúng chỗ có, chỗ không có vật liệu", not lac, sai=len(lac), vi_du=lac[:2])


def _nhan(b, viec, path):
    """Tệp phải đi kèm lời nói nó là góc nào của mô hình nào, và lời đó phải là của đúng những byte này."""
    n = json.loads((path.parent / viec["nhan"]).read_text(encoding="utf-8"))
    b.xet("nhãn: đúng góc", isinstance(n.get("goc"), (int, float)) and cung_goc(n["goc"], viec["goc"]), do=n.get("goc"), mong=viec["goc"])
    b.xet("nhãn: đúng mô hình, mốc và phiên bản", all(n.get(k) == viec.get(k) for k in ("model", "revision", "version")), do=[n.get(k) for k in ("model", "revision", "version")], mong=[viec.get(k) for k in ("model", "revision", "version")])
    b.xet("nhãn: mã tư thế đúng của mô hình và góc này", n.get("ma") == ma_tu_the(viec["model"], viec["goc"]), do=n.get("ma"))
    b.xet("nhãn: mã SHA-256 là của đúng tệp này", n.get("sha256") == hashlib.sha256(path.read_bytes()).hexdigest())
    try:
        luc = datetime.fromisoformat(str(n.get("luc")).replace("Z", "+00:00")).tzinfo is not None
    except ValueError:
        luc = False
    b.xet("nhãn: có thời điểm xuất, kèm múi giờ", luc, do=n.get("luc"))


def kiem(viec, path, quy_dao=None):
    b, cc, g = Bang(), viec["co_cau"], viec["goc"]
    if viec.get("nhan"):
        _nhan(b, viec, path)
    tep = doc_step.doc(path)
    ct, (vat, do) = hinh.chi_tiet(cc), lg.tu_the(cc, g)
    ten_cad = {k: viec.get("ten_vat", {}).get(k, k) for k in ct}
    co = {}
    for k in tep["khoi"]:
        co.setdefault(k.name, []).append(k)
    b.xet("đủ số khối", len(tep["khoi"]) == len(ct), do=len(tep["khoi"]), mong=len(ct))
    b.xet("STEP có cây lắp ráp", tep["cau_truc"] == "assembly", do=tep["cau_truc"])
    giai = None
    if quy_dao is not None:
        ung = [p for p in quy_dao["tu_the"] if cung_goc(p["goc"], g) and p.get("model") == viec["model"]]
        if b.xet("bộ giải có trả tư thế ở đúng góc này của đúng mô hình", bool(ung)):
            giai = ung[0]
    r, tam, khoi = random.Random(f"{viec.get('seed')} {g}"), {}, {}
    for ten, c in ct.items():
        o = co.get(ten_cad[ten], [])
        if not b.xet(f"{ten}: có đúng một khối mang tên này", len(o) == 1, do=len(o)):
            continue
        k = khoi[ten] = o[0]
        b.xet(f"{ten}: khối hợp lệ, chỉ có mặt phẳng và mặt trụ", k.hop_le and k.mat_khac == 0)
        b.xet(f"{ten}: thể tích", abs(k.the_tich - c.the_tich) <= TC["the_tich_tuong_doi"] * c.the_tich, do=k.the_tich, mong=c.the_tich)
        tam[ten] = _tru(b, ten, k, c, vat[ten])
        _vat_lieu(b, ten, k, c, vat[ten], r)
        khai = [list(h) for h in k.transform]
        b.xet(f"{ten}: ma trận ghi trong tệp trùng công thức", max(math.dist(p, q) for p, q in zip(_thu(khai), _thu(vat[ten]))) <= TC["vi_tri_mm"])
        if giai is not None:
            m = (giai.get("vat") or {}).get(ten)
            if b.xet(f"{ten}: bộ giải có phép đặt", _dat(m)):
                # Chỗ bộ giải nói so với chỗ khối thật đứng trong tệp, không qua công thức.
                lech = max((math.dist(lg.di(m, (t[0], t[1], (t[3] + t[4]) / 2)), tam[ten][i]) for i, t in enumerate(c.tru) if i in tam[ten]), default=math.inf)
                b.xet(f"{ten}: khối trong tệp đứng đúng chỗ bộ giải nói", lech <= 2 * TC["vi_tri_mm"], lech_mm=lech)
    f = lg.dat_cum(cc.get("dat"))
    ve, thay = lg.nghich(f), {}
    for k, (ten, mat) in hinh.DAU_DO[cc["loai"]].items():
        if not b.xet(f"đầu đo {k}: đo được trong tệp", ten in tam and all(i in tam[ten] for i in mat)):
            continue
        giua = [sum(tam[ten][i][a] for i in mat) / len(mat) for a in range(3)]
        q = lg.di(ve, giua)
        thay[k] = lg.di(f, (q[0], q[1], 0.0))  # hình chiếu xuống mặt phẳng đo của cụm
        b.xet(f"đầu đo {k}: đo trong STEP đúng công thức", math.dist(thay[k], do[k]) <= TC["vi_tri_mm"], do=thay[k], mong=do[k], lech_mm=math.dist(thay[k], do[k]))
        if giai is not None:
            p = (giai.get("do") or {}).get(k)
            b.xet(f"đầu đo {k}: đo trong STEP trùng bộ giải", _diem(p) and math.dist(thay[k], p) <= 2 * TC["vi_tri_mm"], bo_giai=p)
    ten = list(khoi)
    mong_lan = {frozenset(("rotor", v["ten"])): lg.the_tich_lan(cc, v, g) for v in cc.get("vat_can", [])}
    lan = {}
    for i, x in enumerate(ten):
        for y in ten[i + 1 :]:
            v, mong = doc_step.chung(khoi[x], khoi[y]), mong_lan.get(frozenset((x, y)), 0.0)
            if v > LAN or mong > LAN:
                lan[f"{x}, {y}"] = v
                b.xet(f"{x} và {y}: phần chiếm chung đúng công thức", abs(v - mong) <= max(LAN, TC["the_tich_lan_tuong_doi"] * mong), do_mm3=v, mong_mm3=mong)
    b.xet("mọi cặp khối: chỉ lấn nhau ở chỗ đề đã tính", all(mong_lan.get(frozenset(k.split(", ")), 0.0) > LAN for k in lan), lan=lan)
    return b, {"goc": g, "dau_do_step": thay, "lan_mm3": lan, "so_khoi": len(tep["khoi"])}
