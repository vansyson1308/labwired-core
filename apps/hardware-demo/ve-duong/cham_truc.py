# SPDX-License-Identifier: MIT
"""Chấm một lần chạy trục có firmware mô phỏng, theo thời gian, từ chính trace xung.

Chỉ đọc trace (hsa.drive-trace/v1), cấu hình, đề và đường đã tính lại từ STEP. Không đọc báo cáo của ứng
dụng để tính; báo cáo chỉ được đem so sau cùng. Lịch lý tưởng: quay đều 360°/s, gốc thời gian là xung đầu
trừ một nhịp; giữa hai xung trục đứng ở xung trước. Khoảng xét là [đầu, đầu + số vòng × chu kỳ), nửa mở. Trong
lúc trục đứng yên, mục tiêu đi trên một đoạn thẳng nên khoảng cách là hàm lồi: xét hai đầu của mỗi khoảng đứng
yên, cắt thêm ở ranh giới đoạn, là đủ cho giá trị lớn nhất thật. Mỗi điều kiện của đề là một dòng; cả bảng phải
đạt. Bốn sai số tách riêng như hợp đồng của CAD3D, chỉ để biết lỗi ở đâu:

    danh nghĩa   đường(góc lý tưởng) − mục tiêu(góc lý tưởng), chấm ở kiem_duong.py
    lượng tử     đường(bước gần nhất với góc lý tưởng) − đường(góc lý tưởng)
    định thời    đường(góc đã phát) − đường(bước gần nhất với góc lý tưởng)
    mất bước     đường(góc thật của mô hình) − đường(góc đã phát)

và tổng của chúng so thẳng với mục tiêu. Không nói gì về bước thật hay vi bước của động cơ thật.

Viết riêng, không gọi và không chép theo-gio.js của Mạch Lab: hai bên chỉ chung tieu-chi.json.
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
#: tên dòng trong bảng: (khóa ngưỡng, là mức ít nhất, đơn vị, chỗ đề tự khai mức riêng)
BANG = {
    "xy_max": ("xy_max_mm", False, "mm", ("tolerance", "xyMax")),
    "xy_rms": ("xy_rms_mm", False, "mm", ("tolerance", "xyRms")),
    "z_theo_lich": ("z_theo_lich_mm", False, "mm", ("tolerance", "zMax")),
    "z_ve": ("z_ve_mm", False, "mm", ("tolerance", "zDrawing")),
    "z_chuyen": ("z_chuyen_it_nhat_mm", True, "mm", ("levels", "clear")),
    "xy_nhac_ha": ("xy_khi_nhac_ha_mm", False, "mm", ("tolerance", "xyLifting")),
    "khep": ("khep_kin_mm", False, "mm", ("tolerance", "closing")),
    "so_vong": ("so_vong", True, "vòng", None),
    "mat_buoc": ("mat_buoc_xy_mm", False, "mm", ("tolerance", "xyMax")),
}


def nguong(dich=None):
    """Mức phải theo: chặt hơn giữa tieu-chi.json và mức đề tự khai trong target.json."""
    ra = {}
    for ten, (khoa, it_nhat, _, cho) in BANG.items():
        v = TC[khoa]
        cua_de = ((dich or {}).get(cho[0]) or {}).get(cho[1]) if cho else None
        if ten == "z_chuyen":  # đếm từ mặt vẽ
            v += ((dich or {}).get("levels") or {}).get("drawing", 0)
        ra[ten] = v if cua_de is None else (max if it_nhat else min)(v, cua_de)
    return ra


class TraceSai(ValueError):
    """Trace tự nó không nhất quán, hoặc không phải của lần chạy này."""


def doc_trace(chu, cau_hinh, moc, dich, nguon="firmware_simulated"):
    """Kiểm trace rồi trả (xung, buoc): xung là [(µs, số bước đã phát, số bước thật của mô hình)].

    `nguon` là nơi mà người gọi biết các lệnh đến từ. Trace của phép thử khai "schedule" và không có mã firmware;
    nó không bao giờ được nhận là lần chạy firmware."""
    t, c = json.loads(chu), json.loads(cau_hinh)
    can = lambda dung, sao: dung or (_ for _ in ()).throw(TraceSai(sao))
    can(t.get("schema") == "hsa.drive-trace/v1" and t.get("physicallyMeasured") is False, "sai schema hoặc tự nhận là đo thật")
    can(t["source"]["commands"] == nguon, f"lệnh khai là {t['source']['commands']}, phải là {nguon}")
    can(hashlib.sha256(cau_hinh.encode()).hexdigest() == t["source"]["configSha256"], "mã cấu hình không khớp tệp cấu hình")
    can(t["source"]["firmwareSha256"] == (c["firmware"]["sha256"] if nguon == "firmware_simulated" else None), "mã firmware ở hai nơi khác nhau")
    can(t["for"]["contentHash"] == moc, "trace của cơ cấu khác")
    can(t["for"]["targetSha256"] == dich, "trace của đường mục tiêu khác")
    spt = c["config"]["stepsPerTurn"]
    can(t["drive"]["step"]["num"] * spt == 360 * t["drive"]["step"]["den"], "cỡ bước không khớp số bước mỗi vòng")
    e = t["events"]
    can([x["seq"] for x in e] == list(range(len(e))) and all(a["tUs"] <= b["tUs"] for a, b in zip(e, e[1:])), "thứ tự sự kiện")
    can(all(isinstance(x["tUs"], int) for x in e), "thời gian không phải micro giây nguyên")
    can(t["clock"]["cycleUs"] * TC["do_moi_giay"] == 360 * 10**6, "chu kỳ khai khác tốc độ của đề")
    # Công tắc gốc là một bit. Nó không biết góc, nên trace không được gán góc cho nó.
    goc_cam = {x["id"] for x in t["sensors"] if x["kind"] == "home"}
    can(not any(x["observed"] and x["observed"]["sensor"] in goc_cam and x["observed"]["angleDeg"] is not None for x in e), "gán góc cho công tắc gốc")
    can(e[0]["kind"] == "start" and e[-1]["kind"] == "stop" and e[0]["steps"] == 0, "thiếu đầu hoặc cuối")
    can(e[0]["observed"] is not None, "không có mốc về gốc lúc bắt đầu")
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


def _nhip(xung):
    """Các xung phải là 1, 2, 3 … và mỗi xung sau xung trước. Hai xung cùng giờ thì không có trạng thái nào để tin."""
    for k, x in enumerate(xung, 1):
        if x[1] != k:
            raise TraceSai(f"sau bước {k - 1} là bước {x[1]}")
        if k > 1 and not x[0] > xung[k - 2][0]:
            raise TraceSai(f"giờ của xung {k} không sau xung trước nó")


def cham(de, xung, spt, tai_goc, lech_dau=0, dich=None, so_vong=None):
    """`tai_goc(độ trong [0, 360))` là đầu bút tính lại từ STEP. `lech_dau` là số bước mô hình lệch lúc vừa về gốc.

    `dich` là target.json của hồ sơ, để lấy mức đề tự khai. `so_vong` là số vòng lịch bảo quay, thường là số vòng
    của đề. Trace có ít xung hơn thì vẫn xét trọn lịch: trục đứng lại mà mục tiêu đi tiếp là lệch thật.
    """
    ds = de_bai.doan(de)
    vong = so_vong or TC["so_vong"]
    muc = nguong(dich)
    _nhip(xung)
    if not xung:
        raise TraceSai("trace không có xung tiến nào")
    chu_ky = 1e6 * 360 / TC["do_moi_giay"]
    nhip = chu_ky / spt
    dau = xung[0][0] - nhip
    het = dau + vong * chu_ky
    cho = lambda n: tai_goc((n % spt) * 360 / spt)
    phang = lambda a, b: math.dist(a[:2], b[:2])
    xau = {}

    def ghi(ten, v, us, phia, it_nhat=False):
        """Số là giá trị xấu nhất đúng từng bit; chỗ là chỗ đầu tiên, vì các vòng chỉ khác nhau ở chữ số cuối."""
        cu = xau.get(ten)
        dau_ = -1 if it_nhat else 1
        if cu is None or (v - cu[3]) * dau_ > 1e-9:
            xau[ten] = (v if cu is None else (min if it_nhat else max)(v, cu[0]), us, phia, v)
        elif (v - cu[0]) * dau_ > 0:
            xau[ten] = (v, *cu[1:])

    # Mọi chỗ cắt trong một vòng, theo góc; lặp lại cho từng vòng.
    cat = [(v * 360 + d["tu"], v * 360 + d["den"], d) for v in range(vong) for d in ds]
    bien = [dau + (c[1] / 360) * chu_ky for c in cat]
    tich = 0.0
    moc = [(dau, 0, lech_dau), *((t, n, m) for t, n, m in xung if t < het)]
    c = 0
    for (t0, phat, that), sau in zip(moc, [*moc[1:], (het, None, None)]):
        thay, gui, a = cho(that), cho(phat), t0
        while a < sau[0]:
            while bien[c] <= a:
                c += 1
            b = min(sau[0], bien[c])
            tu, den, d = cat[c]
            for us, phia in ((a, "sau"), (b, "trước")):
                # Tính thẳng trong đoạn đang xét, nên ở ranh giới vẫn là đoạn sắp hết chứ không phải đoạn kế.
                goc = (us - dau) / chu_ky * 360
                k = de_bai.s(min(1.0, max(0.0, (goc - tu) / (den - tu))))
                can = tuple(p + (q - p) * k for p, q in zip(d["a"], d["b"]))
                gan = cho(math.floor(goc * spt / 360 + 0.5))
                ghi("xy_max", phang(thay, can), us, phia)
                ghi("z_theo_lich", abs(thay[2] - can[2]), us, phia)
                if d["loai"] in ("nhac", "ha"):
                    ghi("xy_nhac_ha", phang(thay, can), us, phia)
                ghi("mat_buoc", phang(thay, gui), us, phia)
                ghi("luong_tu", phang(gan, tai_goc(goc % 360)), us, phia)
                ghi("dinh_thoi", phang(gui, gan), us, phia)
            if d["loai"] == "ve":
                ghi("z_ve", abs(thay[2]), a, "sau")
            if d["loai"] == "chuyen":
                ghi("z_chuyen", thay[2], a, "sau", it_nhat=True)
            tich += _binh_phuong(thay, d, *(((us - dau) / chu_ky * 360 - tu) / (den - tu) for us in (a, b))) * (b - a)
            a = b
    # Hết từng vòng: theo giờ của lịch, trạng thái sau mọi xung có giờ không quá lúc đó, ở đúng số bước thật.
    luc = [x[0] for x in xung]
    goc_dau, lech_buoc = cho(lech_dau), None
    for v in range(1, vong + 1):
        us = dau + v * chu_ky
        n = bisect_right(luc, us)
        that = xung[n - 1][2] if n else lech_dau
        ghi("khep", math.dist(cho(that), goc_dau), us, "sau")
        if abs(n - v * spt) > 1 or abs(that - lech_dau - v * spt) > spt / 2:
            lech_buoc = lech_buoc or f"hết vòng {v} đã phát {n} bước, mô hình đi {that - lech_dau}, phải là {v * spt}"
    xau["xy_rms"] = (math.sqrt(tich / (het - dau)), None, None)
    xau["so_vong"] = (len(xung) // spt, None, None)
    ten_viet = {"xy_max": "XY theo thời gian, lớn nhất", "xy_rms": "XY theo thời gian, trung bình bình phương", "z_theo_lich": "Z lệch lịch, kể cả khi nhấc hạ", "z_ve": "Z khi vẽ", "z_chuyen": "Z ít nhất khi chuyển trên cao", "xy_nhac_ha": "XY khi nhấc hạ", "khep": "Khép XYZ hết từng vòng", "so_vong": "Số vòng liền chạy trọn", "mat_buoc": "Mất bước, XY lớn nhất"}
    dong = {}
    for ten, (_, it_nhat, don_vi, _) in BANG.items():
        o = {"viec": ten_viet[ten], "don_vi": don_vi, "nguong": muc[ten], "it_nhat": it_nhat}
        if ten not in xau:  # đề không có đoạn nào thuộc loại đó
            dong[ten] = {**o, "lech": None, "us": None, "goc": None, "phia": None, "dat": True, "ap_dung": False}
            continue
        v, us, phia = xau[ten][:3]
        dong[ten] = {**o, "lech": v, "us": us, "goc": None if us is None else (us - dau) / chu_ky * 360, "phia": phia, "dat": v >= muc[ten] if it_nhat else v <= muc[ten], "ap_dung": True}
    if len(xung) != spt * vong:
        lech_buoc = f"phát {len(xung)} bước, phải là {spt * vong}"
    dong["thu_tu"] = {"viec": "Xung nối tiếp, đủ và đúng vòng", "don_vi": None, "nguong": None, "it_nhat": False, "lech": None, "us": None, "goc": None, "phia": None, "dat": lech_buoc is None, "ap_dung": True, "vi_sao": lech_buoc}
    for ten, d in dong.items():
        # Phát đúng mà chưa đủ số vòng của đề là chưa kết luận được, không phải phản ví dụ.
        d["trang_thai"] = P if d["dat"] else I if ten == "so_vong" and len(xung) == spt * vong else F
    tre = max((abs(t - (dau + nhip * k)), t) for k, t in enumerate(luc, 1))
    het_thay = {d["trang_thai"] for d in dong.values()}
    return {"dat": het_thay == {P}, "ket_luan": F if F in het_thay else I if I in het_thay else P, "dong": dong, "rieng_mm": {k: {"mm": xau[k][0], "us": xau[k][1]} for k in ("luong_tu", "dinh_thoi", "mat_buoc")}, "nhip_lech_nhat_us": tre[0], "khoang_xet_us": [dau, het], "so_xung": len(xung)}


def _binh_phuong(thay, d, u0, u1):
    """Trung bình bình phương khoảng cách XY tới mục tiêu khi u đi từ u0 tới u1.

    Dọc một đoạn thẳng, bình phương khoảng cách là bậc hai của s, còn s là bậc năm của u, nên tính được nguyên
    hàm: không có lưới mẫu nào để bắt nhịp với xung.
    """
    vx, vy = d["b"][0] - d["a"][0], d["b"][1] - d["a"][1]
    ex, ey = thay[0] - d["a"][0], thay[1] - d["a"][1]
    # |e − v s|² = |e|² − 2 e·v s + |v|² s²
    F1 = lambda u: u**4 * (2.5 + u * (-3.0 + u))
    F2 = lambda u: u**7 * (100 / 7 + u * (-37.5 + u * (345 / 9 + u * (-18.0 + u * 36 / 11))))
    if u1 - u0 < 1e-3:  # hiệu hai nguyên hàm gần nhau mất chữ số: dùng Simpson, sai số cỡ (u1−u0)⁴
        g = lambda u: (ex - vx * de_bai.s(u)) ** 2 + (ey - vy * de_bai.s(u)) ** 2
        return (g(u0) + 4 * g((u0 + u1) / 2) + g(u1)) / 6
    return ex * ex + ey * ey + (-2 * (ex * vx + ey * vy) * (F1(u1) - F1(u0)) + (vx * vx + vy * vy) * (F2(u1) - F2(u0))) / (u1 - u0)


def dich_cum(trace, quanh=133, rong=30, tre_us=3000):
    """Bản sao của trace, chỉ dời giờ một cụm xung của vòng đầu, đúng công thức QC đưa. TEST ONLY.

    Mọi sự kiện cùng giờ hoặc nằm giữa hai xung được dời theo xung đứng trước nó, nên thứ tự và luật của định
    dạng còn nguyên. Nguồn ghi "schedule" và bỏ mã firmware: firmware không hề phát lịch này.
    """
    t = json.loads(json.dumps(trace))
    doi = lambda k: round(tre_us * max(0.0, 1 - abs(k - quanh) / rong))
    truoc = 0
    for e in t["events"]:
        e["tUs"] = truoc = max(truoc, e["tUs"] + doi(e["steps"]))
    t["id"] = f"{t['id']}_test"
    t["source"].update(commands="schedule", firmwareSha256=None, simulator="TEST ONLY: giờ phát xung do phép thử dời")
    return t


def dung_giua_chung(xung, spt, tai_goc):
    """Lần chạy dừng trước khi đủ vòng: chỉ còn nói được phần mất bước. @returns None nếu nó đã chạy đủ."""
    _nhip(xung)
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
