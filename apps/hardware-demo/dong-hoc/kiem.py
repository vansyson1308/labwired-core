# SPDX-License-Identifier: MIT
"""Kiểm hành trình và lời khai va chạm so với công thức ở loi_giai.py. Chỉ dùng thư viện chuẩn của Python.

    python -I kiem.py bai THU_MUC [--ghi KET-QUA.json] [--khong-step]

`THU_MUC/bai.json` là đề do Lab viết: cơ cấu nào, dãy góc nào, mã mô hình nào. Các tệp khác trong đó là
thứ CAD3D hay ứng dụng trả về, đã đổi tên trường sang dạng dưới đây, không đổi số. Đáp án không bao giờ
lấy từ những tệp ấy. Việc STEP cần Open CASCADE; thiếu nó thì cả bài là "chưa kiểm", không phải đạt.

Hành trình: {"model", "revision", "solver", "tu_the": [{"goc", "model", "revision", "ma", "do": {tên: [x,y,z]}, "do_khung"?,
  "vat": {tên: ba hàng [R|T]}, "residual", "kinematicSolved", "geometryVerified", "physicallyMeasured", "commandSource"}]}
Va chạm: {"model", "tu", "den", "pathCoverage", "chua_xac_minh", "cap": [{"giua": [a, b], "ket_luan",
  "khoang": [[từ, đến]], "goc_chung_kien"}]}

Mã thoát: 0 đúng, 1 sai ít nhất một điều, 2 chưa kiểm được.
"""

import argparse
import csv
import hashlib
import io
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import loi_giai as lg  # noqa: E402

TC = json.loads((Path(__file__).resolve().parent / "tieu-chi.json").read_text(encoding="utf-8"))
KET_LUAN = ("overlap", "contact", "apart", "inconclusive")


class Bang:
    def __init__(self):
        self.dong = []

    def xet(self, viec, dung, **so):
        self.dong.append({"viec": viec, "dat": bool(dung), **so})
        return bool(dung)

    @property
    def dat(self):
        return bool(self.dong) and all(d["dat"] for d in self.dong)

    @property
    def sai(self):
        return [d for d in self.dong if not d["dat"]]


def _so(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _diem(v):
    return isinstance(v, list) and len(v) == 3 and all(map(_so, v))


def _dat(m):
    return isinstance(m, list) and len(m) == 3 and all(isinstance(h, list) and len(h) == 4 and all(map(_so, h)) for h in m)


def _thu(m):
    """Bốn điểm cách gốc một tay đòn: sai ở bất kỳ thành phần nào của phép đặt đều hiện thành mm."""
    k = TC["tay_don_mm"]
    return [lg.di(m, p) for p in ((0, 0, 0), (k, 0, 0), (0, k, 0), (0, 0, k))]


def cung_goc(a, b):
    return abs(a - b) <= TC["goc_do"]


def ma_tu_the(model, goc):
    """Mã tư thế theo lời hợp đồng: tính từ mô hình và góc, không từ số liệu của tư thế."""
    return hashlib.sha256(f"hsa.pose/v1\n{model}\n{goc + 0.0:.9f}".encode()).hexdigest()


def _moi(b, viec, ds, dung, noi=lambda p: p.get("goc")):
    """Một dòng cho cả hành trình, kể những chỗ sai đầu tiên."""
    sai = [(i, noi(p)) for i, p in enumerate(ds) if not dung(p)]
    return b.xet(viec, not sai, sai=len(sai), vi_du=sai[:3])


def kiem_quy_dao(viec, tep):
    """Hành trình phải trả đúng từng góc đã hỏi, theo thứ tự đã hỏi, của đúng mô hình, đúng chỗ."""
    b, ds, hoi, cc = Bang(), tep.get("tu_the") or [], viec["goc"], viec["co_cau"]
    b.xet("đủ số tư thế đã hỏi, không thừa không thiếu", len(ds) == len(hoi) > 0, do=len(ds), mong=len(hoi))
    lac = [i for i, (p, g) in enumerate(zip(ds, hoi)) if not (_so(p.get("goc")) and cung_goc(p["goc"], g))]
    b.xet("từng tư thế mang đúng góc đã hỏi, đúng thứ tự", not lac and bool(ds), sai=len(lac), vi_du=[(i, hoi[i], ds[i].get("goc")) for i in lac[:3]])
    b.xet("hành trình thuộc đúng mô hình và mốc đã hỏi", tep.get("model") == viec["model"] and tep.get("revision") == viec.get("revision"), do=[tep.get("model"), tep.get("revision")], mong=[viec["model"], viec.get("revision")])
    _moi(b, "từng tư thế thuộc đúng mô hình và mốc đó", ds, lambda p: p.get("model") == viec["model"] and p.get("revision") == viec.get("revision"))
    b.xet("một phiên bản bộ giải cho cả hành trình", isinstance(tep.get("solver"), str) and bool(tep["solver"]) and all(p.get("solver", tep["solver"]) == tep["solver"] for p in ds), solver=tep.get("solver"))

    # Cùng mã tư thế thì phải cùng mô hình, mốc, góc; khác một điều thì mã phải khác.
    ma, trung = {}, []
    for i, p in enumerate(ds):
        khoa = (p.get("model"), p.get("revision"), round(p["goc"], 9) if _so(p.get("goc")) else None)
        if p.get("ma") is not None and ma.setdefault(p["ma"], khoa) != khoa:
            trung.append(i)
    b.xet("một mã tư thế không chỉ hai tư thế khác nhau", not trung, vi_du=trung[:3])
    _moi(b, "mã tư thế tính lại từ mô hình và góc ra đúng như đã ghi", ds, lambda p: p.get("ma") == ma_tu_the(viec["model"], p["goc"]))

    _moi(b, "đã giải: kinematicSolved là true", ds, lambda p: p.get("kinematicSolved") is True)
    _moi(b, "không ai nhận là đã đo thật: physicallyMeasured là false", ds, lambda p: p.get("physicallyMeasured") is False)
    _moi(b, "nguồn góc được khai, và không phải đo thật", ds, lambda p: isinstance(p.get("commandSource"), str) and p["commandSource"] != "measured")
    _moi(b, "residual có và không âm", ds, lambda p: _so(p.get("residual")) and p["residual"] >= 0)

    lech, lech_vat, thay = {k: [] for k in lg.tu_the(cc, 0.0)[1]}, [], {}
    for p, g in zip(ds, hoi):
        vat, do = lg.tu_the(cc, g)
        for k, mong in do.items():
            co = (p.get("do") or {}).get(k)
            lech[k].append(math.dist(co, mong) if _diem(co) else math.inf)
            thay.setdefault(k, []).append((co if _diem(co) else None, mong, g))
        for k, m in vat.items():
            co = (p.get("vat") or {}).get(k)
            lech_vat.append((max(math.dist(x, y) for x, y in zip(_thu(co), _thu(m))) if _dat(co) else math.inf, k, g))
    so = {}
    for k, v in lech.items():
        xau = max(range(len(v)), key=v.__getitem__) if v else None
        so[k] = {"max_mm": max(v, default=math.inf), "rms_mm": math.sqrt(sum(x * x for x in v) / len(v)) if v else math.inf, "goc_te_nhat": hoi[xau] if v else None}
        b.xet(f"đầu đo {k} đúng công thức ở mọi góc", v and max(v) <= TC["vi_tri_mm"], **so[k], cho_phep=TC["vi_tri_mm"])
        gap = [(co, mong, g) for co, mong, g in thay.get(k, []) if co]
        if len(gap) == len(hoi):
            # Độ dài hộp bao của các điểm: hành trình đo từ câu trả lời, so với chính công thức ở cùng các góc.
            dai = lambda q: [max(p[i] for p in q) - min(p[i] for p in q) for i in range(3)]
            so[k]["hanh_trinh_mm"] = dai([x[0] for x in gap])
            b.xet(f"đầu đo {k}: hành trình đúng", max(abs(x - y) for x, y in zip(so[k]["hanh_trinh_mm"], dai([x[1] for x in gap]))) <= 2 * TC["vi_tri_mm"], do=so[k]["hanh_trinh_mm"])
    if any("do_khung" in p for p in ds):
        # Trong hệ của khung thì quay hay dời cả cụm không đổi gì: đáp án là cơ cấu chưa đặt vào đâu.
        yen = {**cc, "dat": None}
        lech_khung = [math.dist(x, m) if _diem(x) else math.inf for p, g in zip(ds, hoi) for k, m in lg.tu_the(yen, g)[1].items() for x in [(p.get("do_khung") or {}).get(k)]]
        b.xet("đầu đo trong hệ của khung không phụ thuộc chỗ đặt cả cụm", max(lech_khung, default=math.inf) <= TC["vi_tri_mm"], max_mm=max(lech_khung, default=math.inf))
    xau = max(lech_vat, default=(math.inf, None, None), key=lambda x: x[0])
    b.xet("mọi lần đặt đứng đúng chỗ, đúng chiều, ở mọi góc", xau[0] <= TC["vi_tri_mm"], max_mm=xau[0], vat=xau[1], goc=xau[2])

    # Hỏi lại cùng một góc, bất kể trước đó hỏi góc nào, phải ra cùng một câu trả lời.
    dau, khac = {}, 0.0
    for p, g in zip(ds, hoi):
        if not all(map(_diem, (p.get("do") or {"": None}).values())):
            khac = math.inf
            break
        truoc = dau.setdefault(round(g, 9), p["do"])
        khac = max([khac, *(math.dist(p["do"][k], truoc[k]) for k in truoc if k in p["do"])])
    b.xet("cùng một góc luôn cho cùng một chỗ, dù hỏi theo thứ tự nào", khac <= TC["lap_lai_mm"], lech_mm=khac)
    return b, {"dau_do": so, "vat_max_mm": xau[0], "so_goc": len(hoi)}


def kiem_phu(bai):
    """Đề có đủ các dãy góc đã chốt không. Kiểm chính Lab: bớt góc đi thì không còn là bài này."""
    b = Bang()
    for ten, day in (bai.get("day") or {}).items():
        tu, den = TC["goc_nguyen"]
        if ten == "xuoi":
            b.xet("dãy xuôi là đúng 361 góc nguyên", day == list(range(tu, den + 1)))
        elif ten == "dao":
            b.xet("dãy đảo là dãy xuôi đi ngược", day == list(range(den, tu - 1, -1)))
        elif ten == "dung":
            b.xet("dãy dừng có góc đứng yên ít nhất ba lần liền", any(day[i] == day[i + 1] == day[i + 2] for i in range(len(day) - 2)))
        elif ten == "lap":
            b.xet("dãy lặp quay lại góc cũ sau khi đã đi góc khác", any(day[i] in day[: i - 1] and day[i] != day[i - 1] for i in range(2, len(day))))
        elif ten == "nhay":
            b.xet("dãy nhảy không tăng dần cũng không giảm dần", day != sorted(day) and day != sorted(day, reverse=True))
        elif ten == "le":
            le = {g for g in day if g != int(g)}
            b.xet("đủ góc không nguyên", len(le) >= TC["so_goc_le_it_nhat"], do=len(le), mong=TC["so_goc_le_it_nhat"])
    b.xet("đủ mọi dãy đã chốt", sorted(bai.get("day") or {}) == sorted(TC["day_bat_buoc"]), do=sorted(bai.get("day") or {}))
    for ten in bai.get("bat_buoc", []):
        co = [v["day"] for v in bai["viec"] if v["loai"] == "quy-dao" and v.get("nhom") == ten and v.get("goc") == bai["day"].get(v.get("day"))]
        b.xet(f"{ten}: mọi dãy đều được hỏi", sorted(set(co)) == sorted(TC["day_bat_buoc"]), do=sorted(set(co)))
        step = [v["goc"] for v in bai["viec"] if v["loai"] == "step" and v.get("nhom") == ten and v["mong"] == "PASS"]
        le = {g for g in step if g != int(g)}
        b.xet(f"{ten}: STEP ở bốn góc vuông và ít nhất hai góc lẻ", set(TC["step_goc_bat_buoc"]) <= set(step) and len(le) >= TC["step_goc_le_it_nhat"], do=sorted(step))
    return b


def _giao(a, b):
    return max(a[0], b[0]) <= min(a[1], b[1])


def kiem_va_cham(viec, tep):
    """Lời khai trên một đoạn góc. Lấn thật thì phải nói ra, có góc chứng kiến nằm trong khoảng lấn thật."""
    b, cc = Bang(), viec["co_cau"]
    # Cơ cấu không có vật cản: Lab vẽ mọi khe hở dương, nên không cặp nào được báo lấn hay chạm.
    vat_can = cc.get("vat_can", [])
    tu, den = sorted((viec["tu"], viec["den"]))
    b.xet("lời khai thuộc đúng mô hình và đúng đoạn", tep.get("model") == viec["model"] and _so(tep.get("tu")) and _so(tep.get("den")) and cung_goc(tep["tu"], viec["tu"]) and cung_goc(tep["den"], viec["den"]), do=[tep.get("model"), tep.get("tu"), tep.get("den")])
    phu, con = tep.get("pathCoverage"), tep.get("chua_xac_minh")
    b.xet("mức phủ là một trong các mức đã khai", phu in ("continuous", "sampled", "inconclusive", "none"), do=phu)
    if phu == "continuous":
        b.xet("nói đã phủ liên tục thì không còn khoảng nào chưa xác minh", con == 0, do=con)
        b.xet("nói đã phủ liên tục thì không cặp nào còn bỏ ngỏ", all(c.get("ket_luan") != "inconclusive" for c in tep.get("cap", [])))
    else:
        b.xet("chưa phủ liên tục thì nói rõ còn bao nhiêu khoảng", isinstance(con, int) and (con > 0 or phu == "sampled"), do=con)
    noi = {frozenset(c.get("giua") or ()): c for c in tep.get("cap", [])}
    b.xet("không cặp nào được kể hai lần", len(noi) == len(tep.get("cap", [])))
    b.xet("mỗi cặp có một kết luận trong bốn loại", all(c.get("ket_luan") in KET_LUAN for c in noi.values()))
    that = {}
    for can in vat_can:
        ten, k = f"rotor và {can['ten']}", frozenset(("rotor", can["ten"]))
        lan, khe, c = lg.khoang_lan(cc, can), lg.khe_nho_nhat(cc, can, tu, den), noi.get(k)
        chung = lan and next(((max(x, tu), min(y, den)) for q in range(-2, 3) for x, y in [(lan[0] + 360 * q, lan[1] + 360 * q)] if _giao((x, y), (tu, den))), None)
        that[can["ten"]] = {"khoang_lan": chung, "khe_nho_nhat_mm": khe}
        if chung:
            if not b.xet(f"{ten}: bắt được chỗ lấn giữa đoạn", c is not None and c.get("ket_luan") == "overlap", do=c and c.get("ket_luan"), that=chung):
                continue
            g = c.get("goc_chung_kien")
            b.xet(f"{ten}: góc chứng kiến nằm trong khoảng lấn thật", _so(g) and chung[0] - TC["goc_do"] <= g <= chung[1] + TC["goc_do"], do=g, that=chung)
            kh = c.get("khoang") or []
            b.xet(f"{ten}: khoảng nghi vấn nằm trong đoạn và chạm khoảng lấn thật", bool(kh) and all(tu - TC["goc_do"] <= x <= y <= den + TC["goc_do"] for x, y in kh) and any(_giao(x, chung) for x in kh), do=kh, that=chung)
        elif khe > TC["vi_tri_mm"]:
            # Không được kể tên là được; nhưng nếu nói thì không được nói là chạm hay lấn.
            b.xet(f"{ten}: tách rời {khe:.6g} mm, không bị gọi là chạm hay lấn", (c is None and phu == "continuous") or (c is not None and c.get("ket_luan") in ("apart", "inconclusive")), do=c and c.get("ket_luan"), khe=khe)
            if phu == "sampled" and c and c.get("ket_luan") == "apart":
                b.xet(f"{ten}: chỉ thử vài góc thì không nói là tách rời cả đoạn", c.get("lien_tuc") is False, do=c.get("lien_tuc"))
    la = [sorted(k) for k, c in noi.items() if c.get("ket_luan") in ("overlap", "contact") and not any(k == frozenset(("rotor", v["ten"])) for v in vat_can) and sorted(k) not in [sorted(x) for x in viec.get("cham_san", [])]]
    b.xet("không báo lấn hay chạm ở cặp nào khác", not la, la=la)
    return b, that


def kiem_bang(viec, chu, quy_dao):
    """Tệp CSV mà người dùng tải về so với công thức, và với tệp hành trình của cùng lần hỏi."""
    b = Bang()
    dong = list(csv.DictReader(io.StringIO("\n".join(x for x in chu.lstrip("\ufeff").splitlines() if not x.startswith("#")))))
    b.xet("CSV đủ dòng", len(dong) == len(viec["goc"]) > 0, do=len(dong), mong=len(viec["goc"]))
    cot = viec["cot"]
    b.xet("CSV có đủ cột", bool(dong) and all(c in dong[0] for c in [cot["goc"], cot["model"], *(x for v in cot["do"].values() for x in v)]), co=list(dong[0]) if dong else [])
    if not b.dat:
        return b
    b.xet("CSV: từng dòng mang đúng mã mô hình", all(d[cot["model"]] == viec["model"] for d in dong))
    if cot.get("ma"):
        b.xet("CSV: từng dòng mang đúng mã tư thế", all(d.get(cot["ma"]) == ma_tu_the(viec["model"], g) for d, g in zip(dong, viec["goc"])))
    b.xet("CSV: đúng góc, đúng thứ tự", all(cung_goc(float(d[cot["goc"]]), g) for d, g in zip(dong, viec["goc"])))
    lech = [max(math.dist([float(d[x]) for x in cot["do"][k]], m) for k, m in lg.tu_the(viec["co_cau"], g)[1].items()) for d, g in zip(dong, viec["goc"])]
    b.xet("CSV: tọa độ đúng công thức", max(lech) <= TC["vi_tri_mm"], max_mm=max(lech))
    if quy_dao:
        lech = [max(math.dist([float(d[x]) for x in v], p["do"][k]) for k, v in cot["do"].items()) for d, p in zip(dong, quy_dao["tu_the"])]
        b.xet("CSV và hành trình của MCP là cùng một dãy số", max(lech) <= TC["lap_lai_mm"], max_mm=max(lech))
    return b


def _sach(v):
    """JSON không có vô cực: chỗ thiếu số liệu ghi là null."""
    if isinstance(v, float) and not math.isfinite(v):
        return None
    if isinstance(v, dict):
        return {k: _sach(x) for k, x in v.items()}
    return [_sach(x) for x in v] if isinstance(v, (list, tuple)) else v


def _doc(thu_muc, ten):
    path = thu_muc / ten
    if path.resolve().parent != thu_muc.resolve():
        raise ValueError(f"{ten}: nằm ngoài thư mục kiểm")
    return path


def kiem_bai(thu_muc, step=True):
    bai = json.loads((thu_muc / "bai.json").read_text(encoding="utf-8"))
    phu = kiem_phu(bai)
    out, nhac = [{"ten": "đề của Lab phủ đủ tiêu chí đã chốt", "loai": "phu", "mong": "PASS", "bang": phu}], {"bai.json"}
    for v in bai["viec"]:
        nhac.add(v["tep"])
        path, them = _doc(thu_muc, v["tep"]), None
        if v["loai"] == "quy-dao":
            b, them = kiem_quy_dao(v, json.loads(path.read_text(encoding="utf-8")))
        elif v["loai"] == "va-cham":
            b, them = kiem_va_cham(v, json.loads(path.read_text(encoding="utf-8")))
        elif v["loai"] == "csv":
            b = kiem_bang(v, path.read_text(encoding="utf-8"), json.loads(_doc(thu_muc, v["quy_dao"]).read_text(encoding="utf-8")) if v.get("quy_dao") else None)
        elif v["loai"] == "step":
            if not step:
                continue
            import kiem_step

            b, them = kiem_step.kiem(v, path, json.loads(_doc(thu_muc, v["tu_the"]).read_text(encoding="utf-8")) if v.get("tu_the") else None)
            nhac |= {v.get("tu_the"), v.get("nhan")}
        else:
            raise ValueError(f"không có loại việc {v['loai']}")
        out.append({"ten": v["ten"], "loai": v["loai"], "mong": v["mong"], "bang": b, "them": them, "viec": {k: x for k, x in v.items() if k != "goc" or v["loai"] == "step"}})
    # Tệp nào có mặt mà không việc nào nhắc tới thì chưa ai kiểm nó.
    bo_sot = sorted(p.name for p in thu_muc.iterdir() if p.suffix.lower() in (".step", ".stp", ".json", ".csv") and p.name not in nhac and p.name not in bai.get("kem", []))
    ket = [{**{k: x for k, x in o.items() if k != "bang"}, "ket_qua": "PASS" if o["bang"].dat else "FAIL", "so_phep": len(o["bang"].dong), "sai": o["bang"].sai, "phep": o["bang"].dong} for o in out]
    dung = len(ket) > 1 and not bo_sot and all(k["ket_qua"] == k["mong"] for k in ket)
    return {"schema": "hardware-studio.kiem-dong-hoc", "version": 1, "ket_qua": "PASS" if dung else "FAIL", "tieu_chi": TC, "seed": bai.get("seed"), "cad3d": bai.get("cad3d"), "co_step": step, "chua_kiem_tep": bo_sot, "viec": ket,
            "chua_noi_duoc": ["chuyển động của vật thật", "ma sát, độ rơ, độ bền", "những góc nằm giữa các mẫu, trừ khi việc va chạm nói rõ là liên tục"]}


def main(argv):
    p = argparse.ArgumentParser()
    p.add_argument("viec", choices=["bai"])
    p.add_argument("thu_muc", type=Path)
    p.add_argument("--ghi", type=Path)
    p.add_argument("--khong-step", action="store_true", help="bỏ qua các tệp STEP; kết quả ghi rõ co_step: false")
    a = p.parse_args(argv)
    try:
        r = kiem_bai(a.thu_muc, not a.khong_step)
    except ImportError as e:
        print(f"CHƯA KIỂM: không có Open CASCADE ({e})", file=sys.stderr)
        return 2
    except (OSError, KeyError, ValueError, TypeError, AttributeError, RuntimeError) as e:
        print(f"CHƯA KIỂM: {e!r}", file=sys.stderr)
        return 2
    if a.ghi:
        a.ghi.write_text(json.dumps(_sach(r), ensure_ascii=False, indent=1, default=str) + "\n", encoding="utf-8")
    for k in r["viec"]:
        do = " ".join(f"{t} max {x['max_mm']:.3g} rms {x['rms_mm']:.3g} mm" for t, x in ((k.get("them") or {}).get("dau_do") or {}).items())
        print(f"{'đúng' if k['ket_qua'] == k['mong'] else 'KHÔNG ĐÚNG'}  {k['ten']}: {k['ket_qua']}, phải là {k['mong']}; {k['so_phep'] - len(k['sai'])}/{k['so_phep']} phép {do}".rstrip())
        for d in k["sai"][:6]:
            print(f"      {d['viec']}")
    for t in r["chua_kiem_tep"]:
        print(f"KHÔNG ĐÚNG  {t}: có trong thư mục mà không việc nào nhắc tới")
    print(f"{r['ket_qua']}: {len(r['viec'])} việc, seed {r['seed']}{'' if r['co_step'] else ', CHƯA kiểm STEP'}")
    return 0 if r["ket_qua"] == "PASS" else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
