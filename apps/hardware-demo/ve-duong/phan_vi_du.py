# SPDX-License-Identifier: MIT
"""Các bằng chứng tự mâu thuẫn mà QC độc lập đã tìm ra ở vòng 10.1, viết thành hàm sửa. TEST ONLY.

Mỗi mục sửa đúng một chỗ của một lần chạy đang sạch. Sửa trace thì mã băm trong báo cáo tích hợp được tính lại,
nên mã vẫn khớp: chỉ nội dung là sai. Không mục nào ở đây là lần chạy của firmware.

Mỗi mục là (tên, tệp bị sửa, hàm sửa, những chữ mà lời báo lỗi phải nêu: đường dẫn trường và giá trị đã thấy).
"""
import copy
import hashlib
import json

KHONG = "0" * 64
#: thời điểm trễ của cụm cuối, µs; bản QC dùng tròn một giây
TRE = 1_000_000


def _o(d, duong):
    for x in duong:
        d = d[x]
    return d


def _dat(*duong, v):
    def sua(d):
        _o(d, duong[:-1])[duong[-1]] = v(_o(d, duong)) if callable(v) else v
    return sua


def tre_cum_cuoi(t, us=TRE):
    """Mọi sự kiện đã đủ số bước, gồm xung cuối, cảm biến và lúc dừng, cùng muộn đi `us`."""
    cuoi = t["events"][-1]["steps"]
    for e in t["events"]:
        if e["steps"] == cuoi:
            e["tUs"] += us


def mo_hinh_hut(t, tu=9500, buoc=1):
    """Từ xung `tu`, trục của mô hình đứng sau lệnh `buoc` bước. Ở khoảng dừng cuối, đầu công tác không hề nhúc nhích."""
    d = t["drive"]["step"]
    for e in t["events"]:
        if e["steps"] >= tu:
            n = e["steps"] - buoc
            a = n * d["num"] / d["den"]
            e["model"] = {"steps": n, "angleDeg": a, "angleMod360Deg": a % 360}


def cat_xung_cuoi(t):
    cuoi = t["events"][-1]["steps"]
    giu = [e for e in t["events"] if e["steps"] < cuoi]
    giu.append({**copy.deepcopy(giu[-1]), "kind": "stop", "observed": None})
    t["events"] = [{**e, "seq": i} for i, e in enumerate(giu)]


TICH, TRACE = "integration", "trace"
#: bảy phản ví dụ của QC, rồi ca mô hình hụt một bước mà QC bảo thử thêm
QC = [
    ("policy.sha256 toàn số 0", TICH, _dat("policy", "sha256", v=KHONG), ("policy.sha256", KHONG)),
    ("programs.contractSha256 toàn số 0", TICH, _dat("programs", "contractSha256", v=KHONG), ("programs.contractSha256", KHONG)),
    ("schedule.cycleUs giảm một nửa", TICH, _dat("schedule", "cycleUs", v=500000), ("schedule.cycleUs", "500000")),
    ("trace.for.proofSha256 toàn số 0", TRACE, _dat("for", "proofSha256", v=KHONG), ("for.proofSha256", KHONG)),
    ("events[1].angleMod360Deg là 123", TRACE, _dat("events", 1, "angleMod360Deg", v=123), ("events[1].angleMod360Deg", "123")),
    ("drive.zeroDeg là 90 mà góc giữ nguyên", TRACE, _dat("drive", "zeroDeg", v=90), ("drive.zeroDeg", "90")),
    ("cụm cuối trễ một giây", TRACE, tre_cum_cuoi, ("đúng hạn",)),
    ("mô hình hụt một bước ở khoảng dừng cuối", TRACE, mo_hinh_hut, ("đúng pha",)),
]


def goi(sua, o_dau, trace, cau_hinh, tich, bam_lai=True):
    """(trace, cấu hình, tích hợp) dạng chữ, sau khi sửa. `sua=None` là đối chứng: đi qua đúng cách ghi đó mà không đổi gì."""
    d = {TRACE: json.loads(trace), "config": json.loads(cau_hinh), TICH: json.loads(tich)}
    if sua:
        sua(d[o_dau])
    ghi = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":")) + "\n"
    ma = lambda x: hashlib.sha256(x.encode()).hexdigest()
    if bam_lai:
        chu_ch = ghi(d["config"])
        d[TRACE]["source"]["configSha256"] = ma(chu_ch)
        chu = ghi(d[TRACE])
        for x in d[TICH]["traces"][:1]:
            x.update(sha256=ma(chu), configSha256=ma(chu_ch))
    else:
        chu, chu_ch = ghi(d[TRACE]), cau_hinh
    return chu, chu_ch, ghi(d[TICH])
