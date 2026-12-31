# SPDX-License-Identifier: MIT
"""Chấm một hồ sơ hành trình của bài vẽ, từng tầng riêng. Cần Open CASCADE.

    python -I kiem_duong.py goi HO_SO.zip DE.json GOC.csv --ghi KQ.json [--cad CAD.csv] [--moc MÃ] [--goi-sha256 MÃ]
    python -I kiem_duong.py pha HO_SO.zip DE.json GOC.csv --ghi KQ.json [--cu HO_SO_CU.zip]

`goi`: mã băm; đúng đề; bằng chứng có tự nói ngược không; đường tính lại chỉ từ STEP, khớp và góc trong một
tiến trình và thư mục riêng không có đề hay bảng tọa độ; chấm đường đó; so nó với bảng tọa độ và STEP ở từng
góc trong hồ sơ. `pha`: làm hỏng hồ sơ đúng một chỗ, có và không tính lại mã băm, rồi xem tầng nào thấy.
`--moc` và `--goi-sha256` là mã của mốc và của gói mà phía ứng dụng đang giữ.

Mỗi tầng là PASS, FAIL, INCONCLUSIVE hoặc BLOCKED. Mã thoát: 0 mọi tầng PASS, 1 có tầng FAIL, 2 còn tầng
chưa kết luận hoặc bị chặn. Không tầng nào nói về khoảng giữa các góc đã thử, trừ lời quét của CAD3D được chép lại.
"""

import argparse
import csv
import hashlib
import io
import json
import math
import os
import subprocess
import sys
import tempfile
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "cham-hinh"), str(HERE.parent / "dong-hoc")]
import cham  # noqa: E402
import nguon  # noqa: E402
import noi_cum  # noqa: E402

P, F, I, B = "PASS", "FAIL", "INCONCLUSIVE", "BLOCKED"
CAU_TRUC = ("ma_bam", "dung_mau")  # còn lại là ngữ nghĩa: phải hiểu hình, khớp hay đề mới thấy
sha = lambda b: hashlib.sha256(b).hexdigest()
doc = lambda b: json.loads(b.decode("utf-8"))


def mo(zip_bytes):
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
        ten = z.namelist()
        if len(set(ten)) != len(ten):
            raise ValueError("ZIP có hai tệp cùng tên")
        return {t: z.read(t) for t in ten}


def dong(tep):
    ra = io.BytesIO()
    with zipfile.ZipFile(ra, "w", zipfile.ZIP_DEFLATED) as z:
        for t, b in tep.items():
            z.writestr(t, b)
    return ra.getvalue()


def bang(b):
    """samples.csv thành {góc: (x, y, z)}."""
    r = csv.reader(io.StringIO(b.decode("utf-8")))
    if [c.strip() for c in next(r)[:4]] != ["angle.deg", "x.mm", "y.mm", "z.mm"]:
        raise ValueError("samples.csv không có tiêu đề angle.deg,x.mm,y.mm,z.mm")
    return {float(h[0]): tuple(map(float, h[1:4])) for h in r if h}


def tai_lap(tep, goc, cum_step):
    """Chạy tai_lap.py ở một thư mục chỉ có STEP từng chi tiết, khớp và góc. @returns (mã thoát, báo, đường)"""
    noi = noi_cum.cum(doc(tep["assembly.json"]))
    with tempfile.TemporaryDirectory() as t:
        t = Path(t)
        (t / "vao").mkdir()
        for v in noi["vat"].values():
            if v["tep"] not in tep:
                raise noi_cum.ThieuTruong(f"hồ sơ không có {v['tep']}")
            (t / "vao" / Path(v["tep"]).name).write_bytes(tep[v["tep"]])
            v["tep"] = Path(v["tep"]).name
        (t / "noi.json").write_text(json.dumps(noi), encoding="utf-8")
        (t / "goc.csv").write_text("goc\n" + "".join(f"{g!r}\n" for g in goc), encoding="utf-8")
        so = []
        for i, (g, b) in enumerate(cum_step):
            (t / f"cum-{i}.step").write_bytes(b)
            so += ["--so", f"{g!r}={t / f'cum-{i}.step'}"]
        r = subprocess.run([sys.executable, "-I", str(HERE / "tai_lap.py"), str(t / "noi.json"), str(t / "vao"), str(t / "goc.csv"), "--ra", str(t / "duong.csv"), "--ghi", str(t / "bao.json"), *so], capture_output=True, encoding="utf-8", env={**os.environ, "PYTHONIOENCODING": "utf-8"})
        if not (t / "bao.json").exists():
            raise RuntimeError(r.stderr[-800:])
        return r.returncode, doc((t / "bao.json").read_bytes()), cham.doc_duong(t / "duong.csv") if (t / "duong.csv").exists() else None


def cham_duong(de, hoi, duong):
    kq = cham.cham(de, hoi, duong)
    hong = [d for d in kq["dong"] if d["dat"] is False]
    cau = lambda d: f"{d['viec']} {d['lech']:.4g}, ngưỡng {d['nguong']:g}" + (f", ở {d['goc']:g}° đoạn {d['doan']}" if "goc" in d else "")
    return (F if hong else P), "; ".join(map(cau, hong)) or cau(kq["dong"][0]), {"dong": kq["dong"], "goc_xau_nhat": kq["goc_xau_nhat"], "chua_chung_minh": kq["chua_chung_minh"]}


def lech(a, b):
    """Chỗ hai bảng xa nhau nhất ở những góc cả hai cùng có: (mm, góc, số góc)."""
    chung = [g for g in a if g in b]
    if not chung:
        return None, None, 0
    g = max(chung, key=lambda g: math.dist(a[g], b[g]))
    return math.dist(a[g], b[g]), g, len(chung)


def kiem(zip_bytes, de, hoi, *, cad=None, moc=None, goi_sha=None, nguon_khai=None, nhanh=False, chi_vo=False):
    """`nhanh` bớt góc đối chiếu, không bớt góc chấm. `chi_vo` chỉ xem các tầng không cần tính lại đường."""
    tang = {}

    def ghi(ten, tt, vi_sao, **them):
        tang[ten] = {"trang_thai": tt, "vi_sao": vi_sao, **them}

    def an_toan(ten, viec):
        try:
            viec()
        except Exception as e:  # noqa: BLE001 - tệp hỏng kiểu gì cũng phải thành một câu, không được thành PASS
            ghi(ten, B, f"{e}" if isinstance(e, noi_cum.ThieuTruong) else f"{type(e).__name__}: {e}")

    tep = mo(zip_bytes)

    def ma_bam():
        m = doc(tep["manifest.json"])
        khai = {f["path"]: f["sha256"] for f in m["files"]}
        sai = [t for t, s in khai.items() if t not in tep or sha(tep[t]) != s] + [t for t in tep if t not in khai and t != "manifest.json"]
        p = doc(tep["path-proof.json"])
        for ten, s in [("target.json", p["target"]["sha256"]), (p["samples"]["file"], p["samples"]["sha256"]), *([(p["sources"]["file"], p["sources"]["sha256"])] if p["sources"] else []), *((f["name"], f["sha256"]) for f in p["geometry"]["files"])]:
            if ten not in tep or sha(tep[ten]) != s:
                sai.append(f"{ten} theo path-proof.json")
        if p["contentHash"] != m["contentHash"]:
            sai.append("contentHash của bằng chứng và của manifest")
        if doc(tep["assembly.json"])["contentHash"] != m["contentHash"]:
            sai.append("contentHash của assembly.json và của manifest")
        ghi("ma_bam", F if sai else P, f"không khớp: {', '.join(sai)}" if sai else f"{len(khai)} tệp")

    def dung_mau():
        thieu = [t for t in ("manifest.json", "target.json", "path-proof.json", "samples.csv", "assembly.json", "sources.json", "scan.json") if t not in tep]
        ghi("dung_mau", F if thieu else P, f"thiếu {', '.join(thieu)}" if thieu else "đủ tệp")

    def dung_ban():
        co = {"contentHash": doc(tep["manifest.json"])["contentHash"], "gói": sha(zip_bytes)}
        khac = [k for k, v in (("contentHash", moc), ("gói", goi_sha)) if v and co[k] != v]
        ghi("dung_ban", F if khac else P if moc or goi_sha else B, f"khác bản mà ứng dụng đang giữ: {', '.join(khac)}" if khac else "đúng bản mà ứng dụng đang giữ" if moc or goi_sha else "không được cho mã nào để so")

    def dung_de():
        sai = noi_cum.khac_de(doc(tep["target.json"]), de)
        ghi("dung_de", F if sai else P, f"đường mục tiêu khác đề: {', '.join(sai)}" if sai else "đúng từng đoạn")

    def bang_chung():
        p = doc(tep["path-proof.json"])
        sai = noi_cum.bang_chung_mau_thuan(p)
        # Khớp cố định là điều được coi là đúng: chưa vẽ then hay chốt nào. Gói phải tự nói ra, ở cả hai tệp.
        cung = {tuple(sorted(k["between"])) for k in doc(tep["assembly.json"])["joints"] if k["type"] == "fixed"}
        for ten, giu in (("path-proof.json", [a["of"] for a in p.get("assumptions", []) if a["id"] == "held_fixed"]), ("sources.json", [a["between"] for a in doc(tep["sources.json"]).get("assumptions", []) if a["code"] == "held_fixed"])):
            chua = cung - {tuple(sorted(x)) for x in giu}
            if chua:
                sai.append(f"{ten} không nói thứ giữ cứng {', '.join(' và '.join(c) for c in sorted(chua))} chưa được vẽ")
        # Trạng thái lạ hay để trống thì chưa phải là đạt: bên CAD chưa kết luận.
        la = p["status"] not in (P, F, B, I)
        ghi("bang_chung", F if sai else B if la else p["status"], f"tự nói ngược: {'; '.join(sai)}" if sai else f"trạng thái {p['status']!r} không phải một kết luận" if la else "chép lời CAD3D: " + ", ".join(f"{n} {p['layers'][n]['status']}" for n in noi_cum.CO), chep_tu="path-proof.json", chua_chung_minh=p.get("unproved"))

    nguon_ra = {}

    def nguon_doan():
        k = nguon.xet(doc(tep["sources.json"]), doc(tep["target.json"]), sha(tep["target.json"]), nguon_khai)
        nguon_ra.update(muc=k["muc"], dem=k["dem"], noi=k["noi"])
        if k["muc"] in ("ca_duong", "khong_co") and not nguon_khai:
            return  # gói cũ: nói ở mục "nguon", không có gì để chấm và cũng không được tính là đạt
        ghi("nguon_tung_doan", F if k["sai"] or k["muc"] != "tung_cho" else P, "; ".join(k["sai"][:4]) or k["noi"], **k)

    for ten, viec in (("ma_bam", ma_bam), ("dung_mau", dung_mau), ("dung_ban", dung_ban), ("dung_de", dung_de), ("bang_chung", bang_chung), ("nguon_tung_doan", nguon_doan)):
        an_toan(ten, viec)
    if chi_vo:
        return {"ket_luan": None, "tang": tang}

    ket = {}

    def chuoi():
        m = doc(tep["manifest.json"])
        ket["mau"] = bang(tep["samples.csv"])
        co = sorted(ket["mau"])
        doi_chieu = co[:: max(1, len(co) // (60 if nhanh else 600))]
        thieu = [str(p.get("file")) for p in m.get("poses", []) if p.get("file") not in tep]
        if thieu:
            ket["thieu_step"] = thieu
        cum_step = [(float(p["angle"]), tep[p["file"]]) for p in m.get("poses", []) if p.get("file") in tep]
        ma, bao, duong = tai_lap(tep, [g for g, _ in hoi] + doi_chieu, cum_step[:1] if nhanh else cum_step)
        ket.update(bao=bao, duong=duong, so_buoc=len(cum_step))
        them = {k: bao[k] for k in ("khop", "sai_so_xap_xi", "tu_the_dat_lech_mm", "chua_xet") if k in bao}
        if ma == 2:
            ghi("chuoi_truyen_dong", F, f"không tính lại được đường từ hình: {bao['khong_tinh_duoc']}")
        elif ma == 3:
            ghi("chuoi_truyen_dong", B, f"có khớp không thấy hình đỡ: {', '.join(bao['chuoi_truyen_dong']['chua_thay_hinh'])}", **them)
        elif ma == 0:
            lech_dat = bao["tu_the_dat_lech_mm"]
            ok = lech_dat <= cham.TC["step_so_replay_mm"]
            ghi("chuoi_truyen_dong", P if ok else F, "mọi khớp có hình thật tới đầu công tác" if ok else f"chỗ đứng ghi ở 0° lệch {lech_dat:.4g} mm so với chỗ các khớp cho phép", **them)
        else:
            raise RuntimeError(f"bộ tái lập dừng với mã {ma}")

    an_toan("chuoi_truyen_dong", chuoi)
    duong = ket.get("duong")

    def duong_tu_step():
        tt, vi, them = cham_duong(de, hoi, duong[: len(hoi)])
        ghi("duong_tu_step", tt, vi, **them)

    def khop_bang():
        d, g, n = lech(ket["mau"], {g: (x, y, z) for g, x, y, z in duong})
        ghi("bang_toa_do", B if d is None else P if d <= cham.TC["step_so_replay_mm"] else F, "không có góc chung" if d is None else f"samples.csv xa đường tính lại nhiều nhất {d:.3g} mm ở {g:g}°, {n} góc", lech_mm=d)

    def tu_the():
        if ket.get("thieu_step"):
            return ghi("step_tu_the", F, f"manifest khai mà gói không có: {', '.join(ket['thieu_step'][:4])}")
        hang = [(s["goc"], t, v["lech_mm"], v.get("cung_the_tich"), v.get("vi_sao")) for s in ket["bao"].get("so_voi_step", []) for t, v in s["vat"].items()]
        if not hang:
            return ghi("step_tu_the", B, "hồ sơ không có STEP cả cụm ở góc nào")
        xau = [h for h in hang if h[2] is None or h[2] > cham.TC["step_so_replay_mm"] or not h[3]]
        return ghi("step_tu_the", F if xau else P, "; ".join(f"{t} ở {g:g}°: {v or f'lệch {d:.4g} mm'}" for g, t, d, _, v in xau[:4]) or f"{len({h[0] for h in hang})} góc, lệch nhiều nhất {max(h[2] for h in hang):.3g} mm")

    for ten, viec in (("duong_tu_step", duong_tu_step), ("bang_toa_do", khop_bang), ("step_tu_the", tu_the)):
        if duong is None:
            ghi(ten, B, "không có đường tính lại từ STEP để chấm")
        else:
            an_toan(ten, viec)
    if cad is not None:
        def loi_giai():
            tt, vi, them = cham_duong(de, hoi, cad)
            d, g, _ = lech({g: (x, y, z) for g, x, y, z in cad}, {g: (x, y, z) for g, x, y, z in duong or []})
            xa = d is not None and d > cham.TC["step_so_replay_mm"]
            ghi("loi_giai_cad", F if xa else tt, f"xa đường tính lại {d:.3g} mm ở {g:g}°" if xa else vi, lech_voi_tai_lap_mm=d, **them)
        an_toan("loi_giai_cad", loi_giai)
    tt = [t["trang_thai"] for t in tang.values()]
    return {"schema": "hardware-studio.kiem-duong/v1", "goi_sha256": sha(zip_bytes), "de": de["ten"], "nguon": nguon_ra, "ket_luan": tong(tt), "tang": tang}


def tong(tt):
    """Kết luận chung của các tầng. Không có tầng nào, hay có trạng thái ngoài bốn chữ, thì chưa phải là đạt."""
    return next((x for x in (F, B, I) if x in tt), P if tt and set(tt) == {P} else B)


# ------------------------------------------------------------------ làm hỏng

def bam_lai(tep):
    """Tính lại mọi mã băm, từ trong ra ngoài, như một người cố giấu chỗ sửa."""
    if "path-proof.json" in tep:
        p = doc(tep["path-proof.json"])
        dat = lambda o, ten: o.update(sha256=sha(tep[ten])) if ten in tep else None
        dat(p["target"], "target.json"), dat(p["samples"], p["samples"]["file"])
        if p["sources"]:
            dat(p["sources"], p["sources"]["file"])
        p["geometry"]["files"] = [{**f, "sha256": sha(tep[f["name"]])} for f in p["geometry"]["files"] if f["name"] in tep]
        tep["path-proof.json"] = json.dumps(p, ensure_ascii=False).encode()
    m = doc(tep["manifest.json"])
    m["files"] = [{**f, "sha256": sha(tep[f["path"]]), "bytes": len(tep[f["path"]])} for f in m["files"] if f["path"] in tep]
    tep["manifest.json"] = json.dumps(m, ensure_ascii=False).encode()


def _cam(tep):
    """[(id chi tiết có vách cam, tệp, trục, gốc)], mỗi chi tiết một lần."""
    noi = noi_cum.cum(doc(tep["assembly.json"]))
    ra = {}
    for k in noi["khop"].values():
        if k["loai"] == "cam_roller":
            b = k["ben"][0]
            ra.setdefault(b["on"], (noi["vat"][b["on"]]["tep"], b["truc"], b["goc"]))
    return list(ra.values())


def _doi_khoi(tep, ten, phep):
    """Đổi khối trong một STEP bằng một gp_Trsf rồi ghi lại, giữ tên tệp."""
    from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform
    from OCP.STEPControl import STEPControl_AsIs, STEPControl_Reader, STEPControl_Writer

    with tempfile.TemporaryDirectory() as t:
        f = Path(t) / "k.step"
        f.write_bytes(tep[ten])
        r = STEPControl_Reader()
        r.ReadFile(str(f))
        r.TransferRoots()
        w = STEPControl_Writer()
        w.Transfer(BRepBuilderAPI_Transform(r.OneShape(), phep, True).Shape(), STEPControl_AsIs)
        w.Write(str(f))
        tep[ten] = f.read_bytes()


def xoay_cam(tep):
    from OCP.gp import gp_Ax1, gp_Dir, gp_Pnt, gp_Trsf

    ten, truc, goc = _cam(tep)[0]
    q = gp_Trsf()
    q.SetRotation(gp_Ax1(gp_Pnt(*goc), gp_Dir(*truc)), math.radians(10))
    _doi_khoi(tep, ten, q)


def sai_don_vi(tep):
    from OCP.gp import gp_Pnt, gp_Trsf

    q = gp_Trsf()
    q.SetScale(gp_Pnt(0, 0, 0), 1 / 25.4)
    _doi_khoi(tep, _cam(tep)[0][0], q)


def _sua(ten_tep, viec):
    def lam(tep):
        o = doc(tep[ten_tep])
        viec(o)
        tep[ten_tep] = json.dumps(o, ensure_ascii=False).encode()
    return lam


def doi_bang(tep, viec):
    """Đổi ba tọa độ của từng hàng trong samples.csv, giữ nguyên góc và mọi cột khác."""
    dau, *hang = tep["samples.csv"].decode("utf-8").splitlines()
    moi = [[g, *map(repr, viec(float(g), float(x), float(y), float(z))), *con] for g, x, y, z, *con in (h.split(",") for h in hang if h)]
    tep["samples.csv"] = "\n".join([dau, *map(",".join, moi), ""]).encode()


def trao_truc(tep):
    """Tọa độ X và Y của đầu công tác đổi chỗ cho nhau, trong bảng và trong khớp dẫn."""
    doi_bang(tep, lambda g, x, y, z: (y, x, z))

    def viec(a):
        d = noi_cum.dau(a)["point"]
        d[0], d[1] = d[1], d[0]
    _sua("assembly.json", viec)(tep)


def bo_khop(a):
    k = a["joints"]
    if isinstance(k, dict):
        del k[next(t for t, v in k.items() if v["type"] == "cam_roller")]
    else:
        k.remove(next(v for v in k if v["type"] == "cam_roller"))


def pha_san(de, cu):
    """{tên: hàm sửa tại chỗ}. Mỗi cách đổi đúng một điều; `csv-ly-tuong` giấu một cam lệch pha bằng bảng đẹp."""
    import de_bai

    def csv_ly_tuong(tep):
        ds = de_bai.doan(de)
        doi_bang(tep, lambda g, *_: map(float, de_bai.tai(ds, g)[0]))
        xoay_cam(tep)

    ra = {"cam-lech-pha-10": xoay_cam, "trao-truc": trao_truc, "thieu-khop-truyen-dong": _sua("assembly.json", bo_khop), "sai-don-vi": sai_don_vi, "csv-thay-bang-duong-ly-tuong": csv_ly_tuong, "xoa-mot-doan-muc-tieu": _sua("target.json", lambda t: t["segments"].pop(1)), "bo-phep-quet": lambda tep: tep.pop("scan.json", None)}
    if cu:
        def tep_cu(tep):
            ten = _cam(tep)[0][0]
            tep[ten] = mo(cu)[ten]
        ra["cam-cu-cung-ten-tep"] = tep_cu
    return ra


def pha_nguon(khai):
    """Sửa ai cho một chỗ của đường mục tiêu, giữ nguyên hình. Chỉ thử được khi gói có nguồn từng chỗ và biết đã khai gì."""
    if not khai:
        return {}
    cho = next(k for k, a in khai.items() if k.endswith(".xy") and a == "user" and k.startswith("segments."))
    f = f"target.{cho}"
    return {
        "nguon-doi-nguoi": _sua("sources.json", lambda s: s["figures"][f].update(source={"by": "agent", "evidence": {"kind": "told", "words": "x"}})),
        "nguon-ghi-tri-khac": _sua("sources.json", lambda s: s["figures"][f].update(value=[v + 1 for v in s["figures"][f]["value"]])),
    }


def pha(zip_bytes, de, hoi, cu=None, chi=None, nguon_khai=None):
    goc = mo(zip_bytes)
    moc = doc(goc["manifest.json"])["contentHash"]
    viec = [("goc", True, zip_bytes)]
    for ten, lam in {**pha_san(de, cu), **pha_nguon(nguon_khai)}.items():
        if chi and ten not in chi:
            continue
        for lai in (False, True):
            tep = dict(goc)
            lam(tep)
            if tep == goc:
                raise RuntimeError(f"{ten}: không đổi gì")
            if lai:
                bam_lai(tep)
            viec.append((ten, lai, dong(tep)))
    with ThreadPoolExecutor(os.cpu_count() or 1) as p:
        # Chưa băm lại thì chỉ hỏi tầng cấu trúc: hình bên trong y hệt bản đã băm lại, tính lần nữa không thêm gì.
        kq = list(p.map(lambda v: kiem(v[2], de, hoi, moc=moc, nguon_khai=nguon_khai, nhanh=True, chi_vo=not v[1]), viec))
    # Đối chứng: tầng nào hỏng sẵn với hồ sơ nguyên vẹn thì không được tính là đã bắt được chỗ sửa.
    san = {t: v["trang_thai"] for t, v in kq[0]["tang"].items()}
    hang = []
    for (ten, lai, _), k in zip(viec[1:], kq[1:]):
        thay = [t for t, v in k["tang"].items() if v["trang_thai"] == F and san[t] != F and (lai or t in CAU_TRUC)]
        hang.append({"cach": ten, "tinh_lai_ma_bam": lai, "bi_bat": bool(thay), "cau_truc": [t for t in thay if t in CAU_TRUC], "ngu_nghia": [t for t in thay if t not in CAU_TRUC] if lai else None, "vi_sao": {t: k["tang"][t]["vi_sao"] for t in thay}})
    return {"schema": "hardware-studio.kiem-duong-pha/v1", "goi_sha256": sha(zip_bytes), "doi_chung": san, "dat": all(h["bi_bat"] for h in hang) and F not in san.values(), "hang": hang}


def main(argv):
    p = argparse.ArgumentParser(description=__doc__)
    v = p.add_subparsers(dest="viec", required=True)
    for ten in ("goi", "pha"):
        a = v.add_parser(ten)
        for x in ("goi", "de", "goc"):
            a.add_argument(x)
        a.add_argument("--ghi", required=True)
        if ten == "goi":
            a.add_argument("--cad"), a.add_argument("--moc"), a.add_argument("--goi-sha256")
        else:
            a.add_argument("--cu")
    a = p.parse_args(argv)
    de = json.loads(Path(a.de).read_text(encoding="utf-8"))
    hoi, z = cham.doc_goc(a.goc), Path(a.goi).read_bytes()
    if a.viec == "goi":
        kq = kiem(z, de, hoi, cad=cham.doc_duong(a.cad) if a.cad else None, moc=a.moc, goi_sha=a.goi_sha256)
        for t, k in kq["tang"].items():
            print(f"{k['trang_thai']:<13} {t}: {k['vi_sao']}")
        ma = {P: 0, F: 1}.get(kq["ket_luan"], 2)
    else:
        kq = pha(z, de, hoi, Path(a.cu).read_bytes() if a.cu else None)
        print("Đối chứng, hồ sơ nguyên vẹn: " + ", ".join(f"{t} {v}" for t, v in kq["doi_chung"].items()))
        for h in kq["hang"]:
            print(f"{'BẮT ĐƯỢC' if h['bi_bat'] else 'LỌT'}  {h['cach']}{', băm lại' if h['tinh_lai_ma_bam'] else ''}: cấu trúc [{', '.join(h['cau_truc'])}], ngữ nghĩa " + ("không hỏi" if h["ngu_nghia"] is None else f"[{', '.join(h['ngu_nghia'])}]"))
        ma = 0 if kq["dat"] else 1
    Path(a.ghi).write_text(json.dumps(kq, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return ma


if __name__ == "__main__":
    for x in (sys.stdout, sys.stderr):  # python -I bỏ qua PYTHONIOENCODING; Windows mặc định không có chữ Việt
        x.reconfigure(encoding="utf-8")
    sys.exit(main(sys.argv[1:]))
