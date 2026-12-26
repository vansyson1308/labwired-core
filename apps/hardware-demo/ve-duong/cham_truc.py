# SPDX-License-Identifier: MIT
"""Chấm một lần chạy trục có firmware mô phỏng, theo thời gian, từ chính trace xung.

Chỉ đọc trace (hsa.drive-trace/v1), cấu hình, đề và đường đã tính lại từ STEP. Không đọc báo cáo của ứng
dụng để tính; báo cáo chỉ được đem so sau cùng. Lịch lý tưởng: quay đều 360°/s, gốc thời gian là xung đầu
trừ một nhịp; giữa hai xung trục đứng ở xung trước. Bốn sai số tách riêng như hợp đồng của CAD3D:

    danh nghĩa   đường(góc lý tưởng) − mục tiêu(góc lý tưởng), chấm ở kiem_duong.py
    lượng tử     đường(bước gần nhất với góc lý tưởng) − đường(góc lý tưởng)
    định thời    đường(góc đã phát) − đường(bước gần nhất với góc lý tưởng)
    mất bước     đường(góc thật của mô hình) − đường(góc đã phát)

và tổng của chúng so thẳng với mục tiêu. Không nói gì về bước thật hay vi bước của động cơ thật.
"""

import hashlib
import json
import math
import sys
from bisect import bisect_right
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE)]
import de_bai  # noqa: E402

TC = json.loads((HERE / "tieu-chi.json").read_text(encoding="utf-8"))["chay_theo_thoi_gian"]
P, F, I = "PASS", "FAIL", "INCONCLUSIVE"


class TraceSai(ValueError):
    """Trace tự nó không nhất quán, hoặc không phải của lần chạy này."""


def doc_trace(chu, cau_hinh, moc, dich):
    """Kiểm trace rồi trả (xung, buoc): xung là [(µs, số bước đã phát, số bước thật của mô hình)]."""
    t, c = json.loads(chu), json.loads(cau_hinh)
    can = lambda dung, sao: dung or (_ for _ in ()).throw(TraceSai(sao))
    can(t.get("schema") == "hsa.drive-trace/v1" and t.get("physicallyMeasured") is False, "sai schema hoặc tự nhận là đo thật")
    can(t["source"]["commands"] == "firmware_simulated", "lệnh không do firmware mô phỏng phát ra")
    can(hashlib.sha256(cau_hinh.encode()).hexdigest() == t["source"]["configSha256"], "mã cấu hình không khớp tệp cấu hình")
    can(c["firmware"]["sha256"] == t["source"]["firmwareSha256"], "mã firmware ở hai nơi khác nhau")
    can(t["for"]["contentHash"] == moc, "trace của cơ cấu khác")
    can(t["for"]["targetSha256"] == dich, "trace của đường mục tiêu khác")
    spt = c["config"]["stepsPerTurn"]
    can(t["drive"]["step"]["num"] * spt == 360 * t["drive"]["step"]["den"], "cỡ bước không khớp số bước mỗi vòng")
    e = t["events"]
    can([x["seq"] for x in e] == list(range(len(e))) and all(a["tUs"] <= b["tUs"] for a, b in zip(e, e[1:])), "thứ tự sự kiện")
    can(all(isinstance(x["tUs"], int) for x in e), "thời gian không phải micro giây nguyên")
    can(e[0]["kind"] == "start" and e[-1]["kind"] == "stop" and e[0]["steps"] == 0, "thiếu đầu hoặc cuối")
    truoc, xung = 0, []
    for x in e:
        doi = x["steps"] - truoc
        can((abs(doi) == 1) if x["kind"] == "step" else doi == 0, f"sự kiện {x['seq']} nhảy {doi} bước")
        for v in (x, x["model"]):
            can(abs(v["angleDeg"] - v["steps"] * 360 / spt) <= 1e-9, f"góc ở sự kiện {x['seq']} không khớp số bước")
        if x["kind"] == "step":
            xung.append((x["tUs"], x["steps"], x["model"]["steps"]))
        truoc = x["steps"]
    return xung, spt, c["config"]


def goc_can(spt):
    """Mọi góc mà trục này dừng được trong một vòng; góc lý tưởng giữa hai bước thì nội suy trên lưới này."""
    return [k * 360 / spt for k in range(spt)]


def cham(de, xung, spt, tai_goc, lech_dau=0):
    """`tai_goc(độ trong [0, 360))` là đầu bút tính lại từ STEP. `lech_dau` là số bước mô hình lệch lúc vừa về gốc."""
    ds = de_bai.doan(de)
    vong = TC["so_vong"]
    nhip = 1e6 * 360 / TC["do_moi_giay"] / spt
    if [n for _, n, _ in xung] != list(range(1, spt * vong + 1)):
        raise TraceSai(f"cần đúng {spt * vong} xung tiến, trace có {len(xung)}, dừng ở bước {xung[-1][1] if xung else 0}")
    dau, luc = xung[0][0] - nhip, [x[0] for x in xung]
    cho = lambda n: tai_goc((n % spt) * 360 / spt)
    phang = lambda a, b: math.dist(a[:2], b[:2])
    xau = {k: (0.0, None) for k in ("tong_xy", "tong_z", "luong_tu", "dinh_thoi", "mat_buoc", "nhip")}
    chuyen = (math.inf, None)

    def xet(us, k, luoi):
        """Ở micro giây `us`, đã phát `k` xung."""
        nonlocal chuyen
        ly = (us - dau) / nhip  # góc lý tưởng, tính bằng bước
        phat, that = (xung[k - 1][1:] if k else (0, lech_dau))
        muc, d = de_bai.tai(ds, ly * 360 / spt)
        thay, gui, gan = cho(that), cho(phat), cho(math.floor(ly + 0.5))
        for ten, v in (("tong_xy", phang(thay, muc)), ("tong_z", abs(thay[2] - muc[2])), ("luong_tu", phang(gan, tai_goc(ly * 360 / spt % 360))), ("dinh_thoi", phang(gui, gan)), ("mat_buoc", phang(thay, gui))):
            if v > xau[ten][0]:
                xau[ten] = (v, us)
        if d["loai"] == "chuyen" and thay[2] < chuyen[0]:
            chuyen = (thay[2], us)
        return phang(thay, muc) ** 2 if luoi else 0.0

    het = dau + nhip * spt * vong
    tong, n, us = [], 0, dau
    while us < het:
        tong.append(xet(us, bisect_right(luc, us), True))
        n += 1
        us = dau + n * TC["luoi_us"]
    for k, t in enumerate(luc):  # ngay trước và ngay sau từng sườn
        if t < het:
            xet(t, k, False), xet(t, k + 1, False)
        tre = abs(t - (dau + nhip * (k + 1)))
        if tre > xau["nhip"][0]:
            xau["nhip"] = (tre, t)
    rms = math.sqrt(math.fsum(tong) / n)
    dong = [
        {"viec": "XY theo thời gian, lớn nhất", "lech": xau["tong_xy"][0], "nguong": TC["xy_max_mm"], "us": xau["tong_xy"][1]},
        {"viec": "XY theo thời gian, trung bình bình phương", "lech": rms, "nguong": TC["xy_rms_mm"]},
        {"viec": "Mất bước, XY lớn nhất", "lech": xau["mat_buoc"][0], "nguong": TC["mat_buoc_xy_mm"], "us": xau["mat_buoc"][1]},
        {"viec": "Z ít nhất khi chuyển trên cao", "lech": chuyen[0], "nguong": TC["z_chuyen_it_nhat_mm"], "us": chuyen[1], "it_nhat": True},
    ]
    for d in dong:
        d["dat"] = d["lech"] >= d["nguong"] if d.get("it_nhat") else d["lech"] <= d["nguong"]
    khep = max(math.dist(cho(xung[spt * v - 1][2]), cho(lech_dau)) for v in range(1, vong + 1))
    return {"dat": all(d["dat"] for d in dong), "dong": dong, "rieng_mm": {k: {"mm": xau[k][0], "us": xau[k][1]} for k in ("luong_tu", "dinh_thoi", "mat_buoc", "tong_z")}, "nhip_lech_nhat_us": xau["nhip"][0], "khep_moi_vong_mm": khep, "so_xung": len(xung), "so_diem_luoi": n}


def dung_giua_chung(xung, spt, tai_goc):
    """Lần chạy dừng trước khi đủ vòng: chỉ còn nói được phần mất bước. @returns None nếu nó đã chạy đủ."""
    if [n for _, n, _ in xung] != list(range(1, len(xung) + 1)):
        raise TraceSai("các xung không nối tiếp từ 1")
    if len(xung) >= spt * TC["so_vong"]:
        return None
    cho = lambda n: tai_goc((n % spt) * 360 / spt)
    mm, us = max((math.dist(cho(that)[:2], cho(phat)[:2]), us) for us, phat, that in xung)
    return {"so_xung": len(xung), "mat_buoc_mm": mm, "us": us, "buoc_mat": xung[-1][1] - xung[-1][2]}


def tra(duong):
    """Bảng {góc: điểm} đều trên một vòng thành hàm; giữa hai góc thì nội suy thẳng, chỉ dùng cho góc lý tưởng."""
    n = len(duong)
    ds = [duong[k * 360 / n] for k in range(n)]

    def o(goc):
        v = goc / 360 * n
        k = round(v)
        if abs(v - k) < 1e-6:
            return ds[k % n]
        k = math.floor(v)
        return tuple(a + (b - a) * (v - k) for a, b in zip(ds[k % n], ds[(k + 1) % n]))

    return o
